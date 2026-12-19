/**
 * Pacing probe (precursor to the M4 balance bot). Plays the tier-1 slice with simple
 * policies and prints a timeline. Run: npm run balance
 */
import { it } from 'vitest';
import { TIER1, TIME } from '../src/content/company';
import { computeRates } from '../src/sim/rates';
import { newGame, type GameState } from '../src/sim/state';
import { applyCommand, canBuy, canContract, canHire, canStartProject, step, type SimEvent } from '../src/sim/step';

type Policy = (s: GameState, out: SimEvent[]) => void;

const idle: Policy = () => {};

/** A sensible active player: fixes tickets by hand, hires when the queue grows, buys infra ahead of need. */
let ignoreSecurity = false;
function priorities(s: GameState): string[] {
  const base = ['kb', 'sspr', 'scripts', 'patching', 'image', 'consolidate', 'sso'];
  if (ignoreSecurity) return base;
  // Once the security act starts, MFA and backups jump the queue.
  return s.flags.secAct ? ['mfa', 'backups', ...base] : [...base, 'mfa', 'backups'];
}

const active: Policy = (s, out) => {
  const r = computeRates(s);
  if (s.focus >= 1 && s.backlog >= 1) applyCommand(s, { type: 'personalFix' }, out);
  if (s.qbr.pending) applyCommand(s, { type: 'chooseQbr', choice: 'honest' }, out);
  // Security incidents: take the safe option when there is one.
  if (s.card) {
    const safe: Record<string, string[]> = { account_takeover: ['contain'], ransomware: ['restore'], vendor_breach: ['rotate'], exploit: ['patched', 'tonight'] };
    for (const o of safe[s.card.id] ?? []) {
      applyCommand(s, { type: 'chooseCard', option: o }, out);
      if (!s.card) break;
    }
  }
  if (r.infraUtil > 0.7) {
    for (const slot of ['rack_1', 'rack_2']) {
      if (!s.slots[slot] && !canBuy(s, slot, 'small_rack')) {
        applyCommand(s, { type: 'buyItem', slot, item: 'small_rack' }, out);
        break;
      }
    }
  }
  if (r.infraUtil > 0.75 && s.slots.rack_1 && s.slots.rack_2) {
    for (const slot of ['rack_1', 'rack_2']) {
      if (s.slots[slot] !== 'proper_rack' && !canBuy(s, slot, 'proper_rack')) {
        applyCommand(s, { type: 'buyItem', slot, item: 'proper_rack' }, out);
        break;
      }
    }
  }
  const wantMoreStaff = r.utilization > 0.8 || s.backlog > 6;
  if (wantMoreStaff && r.freeDesks <= 0 && s.budget > 3000) {
    for (const slot of ['it_desk_1', 'it_desk_2', 'it_desk_3']) {
      if (!s.slots[slot] && !canBuy(s, slot, 'standard_desk')) {
        applyCommand(s, { type: 'buyItem', slot, item: 'standard_desk' }, out);
        break;
      }
    }
  }
  if (wantMoreStaff && !canHire(s) && s.budget > TIER1.hireFee + 1500) applyCommand(s, { type: 'hire' }, out);
  // Desks maxed and still drowning: rent capacity.
  if (r.utilization > 1 && r.freeDesks <= 0 && s.techs.length >= 3 && !canContract(s) && s.budget > 6000) applyCommand(s, { type: 'contract' }, out);
  // Projects in a sensible order, but not while the queue is on fire.
  if (!s.activeProject && s.budget > 3000 && (r.utilization < 0.95 || s.backlog < 8)) {
    for (const id of priorities(s)) {
      if (!canStartProject(s, id)) {
        applyCommand(s, { type: 'startProject', id }, out);
        break;
      }
    }
  }
  if (s.budget > 6000 && s.slots.utility_kitchen !== 'bean_to_cup' && !canBuy(s, 'utility_kitchen', 'bean_to_cup')) {
    applyCommand(s, { type: 'buyItem', slot: 'utility_kitchen', item: 'bean_to_cup' }, out);
  }
};

function play(name: string, policy: Policy, days: number, seed = 7): void {
  const s = newGame(seed);
  const out: SimEvent[] = [];
  const marks = new Map<number, number>();
  const lines: string[] = [];
  let outages = 0;
  let incidents = 0;
  let swept = 0;
  let peakUtil = 0;
  let utilSum = 0;
  let utilN = 0;
  for (let i = 0; i < Math.round(days / TIME.dt); i++) {
    out.length = 0;
    // Policies act ~twice per game day, like a human glancing at the screen.
    if (i % 10 === 0) policy(s, out);
    step(s, TIME.dt, out);
    outages += out.filter((e) => e.type === 'outageStart').length;
    incidents += out.filter((e) => e.type === 'incident').length;
    for (const e of out) if (e.type === 'swept') swept += e.amount;
    if (s.day > 60 && s.day < 220) {
      const u = computeRates(s).utilization;
      peakUtil = Math.max(peakUtil, u);
      utilSum += u;
      utilN++;
    }
    for (const h of [20, 30, 45, 60]) if (!marks.has(h) && s.company.headcount >= h) marks.set(h, s.day);
    if (i % Math.round(30 / TIME.dt) === 0) {
      const r = computeRates(s);
      lines.push(
        `d${s.day.toFixed(0).padStart(4)} (${((s.day * TIME.secondsPerDay) / 60).toFixed(0).padStart(3)}m) H=${s.company.headcount.toFixed(1).padStart(5)} ` +
          `$${s.budget.toFixed(0).padStart(7)} in/out=${r.incomePerDay.toFixed(0)}/${r.expensePerDay.toFixed(0)} backlog=${s.backlog.toFixed(1).padStart(5)} ` +
          `util=${r.utilization.toFixed(2)} SLA=${(s.kpi.sla * 100).toFixed(0)}% CSAT=${s.kpi.csat.toFixed(0)} up=${(s.kpi.uptime * 100).toFixed(1)}% ` +
          `conf=${s.confidence.toFixed(0)} techs=${s.techs.length}+${s.contractors.length}c burn=${s.burnout.toFixed(0)} infra=${r.infraUtil.toFixed(2)} auto=${s.automation} debt=${s.techDebt.toFixed(2)} ` +
          `apps=${s.apps.toFixed(0)} upkeep=${r.upkeepDemand.toFixed(1)}(${(r.upkeepShare * 100).toFixed(0)}%) def=${r.upkeepDeferred.toFixed(1)} posture=${r.posture.toFixed(0)}`,
      );
    }
  }
  const fmt = (d?: number) => (d === undefined ? '  never' : `${((d * TIME.secondsPerDay) / 60).toFixed(1).padStart(5)} min`);
  console.log(`\n=== ${name} (${days} days = ${((days * TIME.secondsPerDay) / 60).toFixed(0)} min at 1x) ===`);
  console.log(lines.join('\n'));
  const qbrs = s.qbr.history.map((q) => `${Object.values(q.met).filter((m) => m === true).length}/${Object.values(q.met).filter((m) => m !== undefined).length}`).join(' ');
  console.log(
    `reach 20: ${fmt(marks.get(20))} | 30: ${fmt(marks.get(30))} | 45: ${fmt(marks.get(45))} | 60 (Series A): ${fmt(marks.get(60))} | outages: ${outages} | QBRs met: ${qbrs} | integrity ${s.integrity}`,
  );
  console.log(
    `incidents: ${incidents} | swept by Finance: $${swept.toFixed(0)} | load days 60-220: mean ${(utilSum / Math.max(1, utilN)).toFixed(2)}, peak ${peakUtil.toFixed(2)} | goals: ${Object.keys(s.flags).filter((f) => f.startsWith('g_')).length}`,
  );
}

it('pacing', () => {
  play('IDLE (never touches anything)', idle, 400);
  play('ACTIVE (sensible player)', active, 400);
  play('ACTIVE seed 99', active, 400, 99);
  ignoreSecurity = true;
  play('ACTIVE but ignores security', active, 400);
  ignoreSecurity = false;
});

/** Averages over many seeds: does ignoring security actually cost anything? */
function stats(policy: Policy, seed: number, days: number) {
  const s = newGame(seed);
  const out: SimEvent[] = [];
  let incidents = 0;
  let outageDays = 0;
  let seriesA = Infinity;
  for (let i = 0; i < Math.round(days / TIME.dt); i++) {
    out.length = 0;
    if (i % 10 === 0) policy(s, out);
    step(s, TIME.dt, out);
    incidents += out.filter((e) => e.type === 'incident').length;
    if (s.outage.remaining > 0) outageDays += TIME.dt;
    if (seriesA === Infinity && s.company.headcount >= 60) seriesA = s.day;
  }
  const major = s.qbr.history.reduce((a, q) => a + (q.incidents ?? 0), 0) + s.security.majorThisQuarter;
  return { incidents, major, outageDays, seriesA: (seriesA * TIME.secondsPerDay) / 60, confidence: s.confidence };
}

it('security matters (20 seeds, 300 days)', () => {
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  for (const ignore of [false, true]) {
    ignoreSecurity = ignore;
    const runs = Array.from({ length: 20 }, (_, i) => stats(active, 100 + i, 300));
    console.log(
      `${ignore ? 'IGNORES security' : 'does security    '}: incidents ${avg(runs.map((r) => r.incidents)).toFixed(1)} | major ${avg(runs.map((r) => r.major)).toFixed(1)} | ` +
        `outage days ${avg(runs.map((r) => r.outageDays)).toFixed(1)} | Series A median ${median(runs.map((r) => r.seriesA)).toFixed(1)} min, missed in ${runs.filter((r) => r.seriesA === Infinity).length}/20 | board ${avg(runs.map((r) => r.confidence)).toFixed(0)}`,
    );
  }
  ignoreSecurity = false;
});
