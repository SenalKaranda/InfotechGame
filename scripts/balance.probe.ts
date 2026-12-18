/**
 * Pacing probe (precursor to the M4 balance bot). Plays the tier-1 slice with simple
 * policies and prints a timeline. Run: npm run balance
 */
import { it } from 'vitest';
import { TIER1, TIME } from '../src/content/company';
import { PROJECTS } from '../src/content/projects';
import { computeRates } from '../src/sim/rates';
import { newGame, type GameState } from '../src/sim/state';
import { applyCommand, canBuy, canHire, canStartProject, step, type SimEvent } from '../src/sim/step';

type Policy = (s: GameState, out: SimEvent[]) => void;

const idle: Policy = () => {};

/** A sensible active player: fixes tickets by hand, hires when the queue grows, buys infra ahead of need. */
const active: Policy = (s, out) => {
  const r = computeRates(s);
  if (s.focus >= 1 && s.backlog >= 1) applyCommand(s, { type: 'personalFix' }, out);
  if (s.qbr.pending) applyCommand(s, { type: 'chooseQbr', choice: 'honest' }, out);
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
  if (!s.activeProject && s.budget > 4000) {
    for (const p of PROJECTS) {
      if (!canStartProject(s, p.id)) {
        applyCommand(s, { type: 'startProject', id: p.id }, out);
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
  for (let i = 0; i < Math.round(days / TIME.dt); i++) {
    out.length = 0;
    // Policies act ~twice per game day, like a human glancing at the screen.
    if (i % 10 === 0) policy(s, out);
    step(s, TIME.dt, out);
    outages += out.filter((e) => e.type === 'outageStart').length;
    for (const h of [20, 30, 45, 60]) if (!marks.has(h) && s.company.headcount >= h) marks.set(h, s.day);
    if (i % Math.round(30 / TIME.dt) === 0) {
      const r = computeRates(s);
      lines.push(
        `d${s.day.toFixed(0).padStart(4)} (${((s.day * TIME.secondsPerDay) / 60).toFixed(0).padStart(3)}m) H=${s.company.headcount.toFixed(1).padStart(5)} ` +
          `$${s.budget.toFixed(0).padStart(7)} in/out=${r.incomePerDay.toFixed(0)}/${r.expensePerDay.toFixed(0)} backlog=${s.backlog.toFixed(1).padStart(5)} ` +
          `util=${r.utilization.toFixed(2)} SLA=${(s.kpi.sla * 100).toFixed(0)}% CSAT=${s.kpi.csat.toFixed(0)} up=${(s.kpi.uptime * 100).toFixed(1)}% ` +
          `conf=${s.confidence.toFixed(0)} techs=${s.techs.length} burn=${s.burnout.toFixed(0)} infra=${r.infraUtil.toFixed(2)} auto=${s.automation} debt=${s.techDebt.toFixed(2)}`,
      );
    }
  }
  const fmt = (d?: number) => (d === undefined ? '  never' : `${((d * TIME.secondsPerDay) / 60).toFixed(1).padStart(5)} min`);
  console.log(`\n=== ${name} (${days} days = ${((days * TIME.secondsPerDay) / 60).toFixed(0)} min at 1x) ===`);
  console.log(lines.join('\n'));
  const qbrs = s.qbr.history.map((q) => `${Object.values(q.met).filter(Boolean).length}/4`).join(' ');
  console.log(
    `reach 20: ${fmt(marks.get(20))} | 30: ${fmt(marks.get(30))} | 45: ${fmt(marks.get(45))} | 60 (Series A): ${fmt(marks.get(60))} | outages: ${outages} | QBRs met: ${qbrs} | integrity ${s.integrity}`,
  );
}

it('pacing', () => {
  play('IDLE (never touches anything)', idle, 400);
  play('ACTIVE (sensible player)', active, 400);
  play('ACTIVE seed 99', active, 400, 99);
});
