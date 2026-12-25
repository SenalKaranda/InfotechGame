/**
 * Balance harness (O2). Plays the tier-1 slice with player profiles and checks the results stay
 * inside agreed bands, so a balance regression fails instead of scrolling past.
 *
 *   npm run balance            timelines + the profile matrix + the band checks (20 seeds)
 *   SEEDS=80 npm run balance   more seeds: paired effects under ~1 min need 40+
 *   TRACE=<profile> ...        print the advisor's top line every few days, days 100-200
 *   SIDE=<seed> ...            one seed, good player with and without security, side by side
 *
 * Why profiles: the old probe's bots never answered the eight ordinary cards, so they always took
 * the default (approve the Friday deploy, grant admin rights...). That one habit made security look
 * like a time tax (review finding R3). Every profile here answers cards the way that player would.
 */
import { describe, expect, it } from 'vitest';
import { TIER1, TIME } from '../src/content/company';
import { ITEM, SLOT_ITEMS } from '../src/content/items';
import { PROJECT, PROJECTS } from '../src/content/projects';
import { REQUEST } from '../src/content/requests';
import { advise } from '../src/sim/advisor';
import { computeRates } from '../src/sim/rates';
import { newGame, type GameState } from '../src/sim/state';
import { applyCommand, canBuy, canContract, canExpand, canHire, canStartProject, canStartRequest, step, type SimEvent } from '../src/sim/step';

type Policy = (s: GameState, out: SimEvent[]) => void;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const TRACE = env.TRACE;
const SIDE = env.SIDE;
const SEEDS = Number(env.SEEDS ?? 20);
const DAYS = 400; // Series A lands ~day 170-200; the rest checks nothing collapses after it (O3a)

// ── player habits ──

/** How a player who reads the card answers it: first option that's available, else the default. */
const SENSIBLE: Record<string, string[]> = {
  wifi_tv: ['guest', 'mugs'],
  reply_all: ['lock'],
  shadow_it: ['audit'],
  friday_deploy: ['cab'],
  gift_cards: ['training', 'warn'],
  lost_laptop: ['wipe', 'report'],
  printer: ['fix'],
  admin_rights: ['install'],
  account_takeover: ['contain', 'reset_all'],
  ransomware: ['restore'],
  vendor_breach: ['rotate', 'disclose'],
  exploit: ['patched', 'tonight'],
};
function answerCard(s: GameState, out: SimEvent[]): void {
  if (!s.card) return;
  for (const o of SENSIBLE[s.card.id] ?? []) {
    applyCommand(s, { type: 'chooseCard', option: o }, out);
    if (!s.card) return;
  }
}

function priorities(s: GameState, security: boolean): string[] {
  // Like the advisor: when upkeep eats over a third of the team's time, cut upkeep first.
  const upkeepFirst = computeRates(s).upkeepShare > 0.33;
  const base = upkeepFirst ? ['scripts', 'patching', 'consolidate', 'sso', 'kb', 'sspr', 'image'] : ['kb', 'sspr', 'scripts', 'patching', 'image', 'consolidate', 'sso'];
  if (!security) return base;
  if (!s.flags.secAct) return [...base, 'mfa', 'backups'];
  return upkeepFirst ? ['mfa', 'scripts', 'patching', 'consolidate', 'backups', ...base] : ['mfa', 'backups', ...base];
}

interface Habits {
  /** Skips security projects and enterprise deals. */
  security: boolean;
  /** Takes department requests. */
  requests: boolean;
}

/** A good player: reads cards, fixes tickets by hand, hires ahead of the queue, buys infra ahead of need. */
function good(h: Habits): Policy {
  return (s, out) => {
    const r = computeRates(s);
    if (s.focus >= 1 && s.backlog >= 1) applyCommand(s, { type: 'personalFix' }, out);
    if (s.qbr.pending) applyCommand(s, { type: 'chooseQbr', choice: 'honest' }, out);
    answerCard(s, out);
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
    if (r.infraUtil > 0.85 && ['rack_1', 'rack_2'].some((slot) => s.slots[slot] !== 'proper_rack')) return;
    const wantMoreStaff = r.utilization > 0.8 || s.backlog > 6;
    if (wantMoreStaff && r.freeDesks <= 0 && s.techs.length >= 3 && !canExpand(s) && s.budget > TIER1.annexCost + 3000) applyCommand(s, { type: 'expand' }, out);
    if (wantMoreStaff && r.freeDesks <= 0 && s.budget > 3000) {
      for (const slot of ['it_desk_1', 'it_desk_2', 'it_desk_3', 'it_desk_4', 'it_desk_5', 'it_desk_6']) {
        if (!s.slots[slot] && !canBuy(s, slot, 'standard_desk')) {
          applyCommand(s, { type: 'buyItem', slot, item: 'standard_desk' }, out);
          break;
        }
      }
    }
    if (wantMoreStaff && !canHire(s) && s.budget > TIER1.hireFee + 1500) applyCommand(s, { type: 'hire' }, out);
    if (r.utilization > 1 && r.freeDesks <= 0 && s.techs.length >= 3 && !canContract(s) && s.budget > 6000) applyCommand(s, { type: 'contract' }, out);
    const calmEnough = r.utilization < 0.95 || s.backlog < 8;
    if (h.requests && s.requests.active === null) {
      const startable = s.requests.open.filter((q) => !canStartRequest(s, q.uid)).sort((a, b) => a.expires - b.expires);
      const deal = h.security ? startable.find((q) => REQUEST[q.id].needs?.length) : undefined;
      if (deal && r.utilization < 1 && s.budget - deal.cost > 500) applyCommand(s, { type: 'startRequest', uid: deal.uid }, out);
      else if (r.utilization < 0.85) {
        const projectReady = priorities(s, h.security).some((id) => !canStartProject(s, id));
        const plain = startable.filter((q) => h.security || !REQUEST[q.id].needs?.length);
        const pick = plain.find((q) => q.expires - s.day < 20) ?? (!projectReady ? plain[0] : undefined);
        if (pick && s.budget - pick.cost > 1500) applyCommand(s, { type: 'startRequest', uid: pick.uid }, out);
      }
    }
    if (!s.activeProject && s.budget > 3000 && calmEnough) {
      for (const id of priorities(s, h.security)) {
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
}

/** An average player: reads cards, presents honestly, and otherwise does what the advisor bar says. */
function average(h: Habits): Policy {
  return (s, out) => {
    if (s.focus >= 1 && s.backlog >= 1) applyCommand(s, { type: 'personalFix' }, out);
    if (s.qbr.pending) applyCommand(s, { type: 'chooseQbr', choice: 'honest' }, out);
    answerCard(s, out);
    const skip = (x: NonNullable<ReturnType<typeof advise>[number]['action']>) =>
      (!h.security && ((x.kind === 'project' && PROJECT[x.id].kind === 'security') || (x.kind === 'request' && !!REQUEST[s.requests.open.find((q) => q.uid === x.uid)?.id ?? '']?.needs))) ||
      (!h.requests && x.kind === 'request');
    const a = advise(s, computeRates(s))
      .map((x) => x.action)
      .find((x) => x && !skip(x));
    if (!a) return;
    const quiet: SimEvent[] = [];
    switch (a.kind) {
      case 'slot': {
        const cur = s.slots[a.slot];
        const type = a.slot.startsWith('rack') ? 'rack' : a.slot.startsWith('it_desk') ? 'it_desk' : 'utility';
        const items = SLOT_ITEMS.filter((i) => i.slotType === type && (!cur || i.cost > ITEM[cur].cost)).sort((x, y) => x.cost - y.cost);
        const it = items.find((i) => !canBuy(s, a.slot, i.id));
        if (it) applyCommand(s, { type: 'buyItem', slot: a.slot, item: it.id }, out);
        return;
      }
      case 'project':
        applyCommand(s, { type: 'startProject', id: a.id }, quiet);
        break;
      case 'request':
        applyCommand(s, { type: 'startRequest', uid: a.uid }, quiet);
        break;
      case 'hire':
        applyCommand(s, { type: 'hire' }, quiet);
        break;
      case 'contract':
        applyCommand(s, { type: 'contract' }, quiet);
        break;
      case 'expand':
        applyCommand(s, { type: 'expand' }, quiet);
        break;
      case 'letGo':
        applyCommand(s, { type: 'letGo' }, quiet);
        break;
      case 'fix':
        break;
    }
    out.push(...quiet.filter((e) => e.type !== 'error'));
  };
}

/**
 * A careless player: never reads a card or presents at the board (defaults decide), never fixes a
 * ticket by hand, hires only once the queue is obviously bad, and starts projects in list order.
 */
const careless: Policy = (s, out) => {
  const r = computeRates(s);
  if ((s.backlog > 15 || r.utilization > 1.1) && r.freeDesks > 0 && !canHire(s) && s.budget > TIER1.hireFee + 500) applyCommand(s, { type: 'hire' }, out);
  if (r.freeDesks <= 0 && s.backlog > 15 && s.budget > 3000) {
    const slot = ['it_desk_1', 'it_desk_2', 'it_desk_3'].find((x) => !s.slots[x] && !canBuy(s, x, 'standard_desk'));
    if (slot) applyCommand(s, { type: 'buyItem', slot, item: 'standard_desk' }, out);
  }
  if (r.infraUtil > 0.95) {
    const slot = ['rack_1', 'rack_2'].find((x) => !s.slots[x] && !canBuy(s, x, 'small_rack'));
    if (slot) applyCommand(s, { type: 'buyItem', slot, item: 'small_rack' }, out);
  }
  if (!s.activeProject && s.budget > 4000) {
    const p = PROJECTS.find((x) => !canStartProject(s, x.id));
    if (p) applyCommand(s, { type: 'startProject', id: p.id }, out);
  }
};

/** Plays well, then walks away and never touches it again. What does the game do with nobody there? */
const absentAfter = (day: number, p: Policy): Policy => (s, out) => {
  if (s.day < day) p(s, out);
};

interface Profile {
  key: string;
  label: string;
  policy: Policy;
}
const ALL = { security: true, requests: true };
const PROFILES: Profile[] = [
  { key: 'good', label: 'good player', policy: good(ALL) },
  { key: 'good-nosec', label: 'good, skips security', policy: good({ ...ALL, security: false }) },
  { key: 'good-noreq', label: 'good, skips requests', policy: good({ ...ALL, requests: false }) },
  { key: 'average', label: 'average (follows the bar)', policy: average(ALL) },
  { key: 'average-nosec', label: 'average, skips security', policy: average({ ...ALL, security: false }) },
  { key: 'careless', label: 'careless', policy: careless },
  { key: 'absent', label: 'good for 10 min, then absent', policy: absentAfter(100, good(ALL)) },
];
const PROFILE = Object.fromEntries(PROFILES.map((p) => [p.key, p]));

// ── measuring ──

const toMin = (d: number) => (d * TIME.secondsPerDay) / 60;

interface Run {
  seriesA: number; // minutes at 1x; Infinity = missed
  board: number; // at the end
  csatEnd: number;
  minCsatAfterA: number; // lowest CSAT after Series A (O3a: no collapse)
  outageDays: number;
  incidents: number;
  quits: number;
  globex: boolean;
  fallout: number; // average growth lost to breaches, security act to Series A
  gap: number; // longest stretch between decisions, minutes 6-24
  headcountEnd: number;
}

function measure(policy: Policy, seed: number, days = DAYS): Run {
  const s = newGame(seed);
  const out: SimEvent[] = [];
  let seriesA = Infinity;
  let minCsatAfterA = 100;
  let outageDays = 0;
  let incidents = 0;
  let quits = 0;
  let falloutSum = 0;
  let falloutDays = 0;
  let lastDecision = 60;
  let gap = 0;
  for (let i = 0; i < Math.round(days / TIME.dt); i++) {
    out.length = 0;
    const before = s.activeProject;
    // Players act ~twice per game day, like a human glancing at the screen.
    if (i % 10 === 0) policy(s, out);
    const decided = out.some((e) => ['buy', 'hire', 'contractor', 'expand'].includes(e.type)) || (!before && !!s.activeProject);
    if (decided && s.day >= 60 && s.day <= 240) {
      gap = Math.max(gap, s.day - lastDecision);
      lastDecision = s.day;
    }
    step(s, TIME.dt, out);
    for (const e of out) {
      if (e.type === 'incident') incidents++;
      if (e.type === 'quit') quits++;
    }
    if (s.outage.remaining > 0) outageDays += TIME.dt;
    if (s.flags.secAct && seriesA === Infinity) {
      falloutSum += s.security.fallout * TIME.dt;
      falloutDays += TIME.dt;
    }
    if (seriesA === Infinity && s.company.headcount >= TIER1.milestoneHeadcount) seriesA = toMin(s.day);
    if (seriesA !== Infinity) minCsatAfterA = Math.min(minCsatAfterA, s.kpi.csat);
  }
  gap = Math.max(gap, Math.min(240, s.day) - lastDecision);
  return {
    seriesA,
    board: s.confidence,
    csatEnd: s.kpi.csat,
    minCsatAfterA: seriesA === Infinity ? NaN : minCsatAfterA,
    outageDays,
    incidents,
    quits,
    globex: s.requests.delivered.includes('globex'),
    fallout: falloutDays ? falloutSum / falloutDays : 0,
    gap: toMin(gap),
    headcountEnd: s.company.headcount,
  };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : NaN);
const finite = (xs: number[]) => xs.filter(Number.isFinite);

interface Summary {
  runs: Run[];
  missed: number;
  medianA: number; // over runs that made it
  board: number;
  csatEnd: number;
  minCsatAfterA: number; // median of the per-run lowest CSAT after Series A
}
function summarize(runs: Run[]): Summary {
  return {
    runs,
    missed: runs.filter((r) => r.seriesA === Infinity).length,
    medianA: median(finite(runs.map((r) => r.seriesA))),
    board: avg(runs.map((r) => r.board)),
    csatEnd: avg(runs.map((r) => r.csatEnd)),
    minCsatAfterA: median(finite(runs.map((r) => r.minCsatAfterA))),
  };
}

/**
 * Same seeds, paired. A miss counts: a run that reaches Series A beats one that doesn't.
 * (The old probe dropped any pair with a miss, which hid the worst outcomes.)
 */
function paired(a: Run[], b: Run[]) {
  let faster = 0;
  let slower = 0;
  let ties = 0;
  const d: number[] = [];
  a.forEach((r, i) => {
    const x = r.seriesA;
    const y = b[i].seriesA;
    if (x === Infinity && y === Infinity) ties++;
    else if (x < y - 0.05) faster++;
    else if (x > y + 0.05) slower++;
    else ties++;
    if (Number.isFinite(x) && Number.isFinite(y)) d.push(x - y);
  });
  return { faster, slower, ties, n: a.length, medianD: median(d), onlyAMissed: a.filter((r, i) => r.seriesA === Infinity && b[i].seriesA !== Infinity).length, onlyBMissed: a.filter((r, i) => r.seriesA !== Infinity && b[i].seriesA === Infinity).length };
}

// Run every profile once over the seeds; the tests below read from this.
let cache: Record<string, Summary> | null = null;
function matrix(): Record<string, Summary> {
  if (cache) return cache;
  cache = {};
  for (const p of PROFILES) cache[p.key] = summarize(Array.from({ length: SEEDS }, (_, i) => measure(p.policy, 100 + i)));
  return cache;
}

// ── output ──

function timeline(name: string, policy: Policy, days: number, seed = 7): void {
  const s = newGame(seed);
  const out: SimEvent[] = [];
  const lines: string[] = [];
  for (let i = 0; i < Math.round(days / TIME.dt); i++) {
    out.length = 0;
    if (i % 10 === 0) policy(s, out);
    if (TRACE && name.startsWith(TRACE) && i % 80 === 0 && s.day > 100 && s.day < 200) {
      const top = advise(s, computeRates(s))[0];
      console.log(`  d${s.day.toFixed(0)} $${s.budget.toFixed(0)} :: [${top.id}] ${top.text.slice(0, 90)} -> ${top.action?.kind ?? '-'}`);
    }
    step(s, TIME.dt, out);
    if (i % Math.round(50 / TIME.dt) === 0) {
      const r = computeRates(s);
      lines.push(
        `d${s.day.toFixed(0).padStart(4)} (${toMin(s.day).toFixed(0).padStart(3)}m) H=${s.company.headcount.toFixed(1).padStart(5)} $${s.budget.toFixed(0).padStart(7)} ` +
          `load=${r.utilization.toFixed(2)} skipped=${r.upkeepDeferred.toFixed(1)} SLA=${(s.kpi.sla * 100).toFixed(0)}% CSAT=${s.kpi.csat.toFixed(0)} board=${s.confidence.toFixed(0)} ` +
          `techs=${s.techs.length}+${s.contractors.length}c burn=${s.burnout.toFixed(0)} apps=${s.apps.toFixed(0)} posture=${r.posture.toFixed(0)} grow=${r.growthPerDay.toFixed(2)}/d`,
      );
    }
  }
  console.log(`\n=== ${name}, seed ${seed} ===\n${lines.join('\n')}`);
}

describe('balance', () => {
  it('timelines (one seed each)', () => {
    timeline('good', PROFILE.good.policy, DAYS);
    timeline('careless', careless, DAYS);
    timeline('absent', PROFILE.absent.policy, 300);
  });

  it(`profile matrix (${SEEDS} seeds, ${DAYS} days)`, () => {
    const m = matrix();
    console.log(`\nProfiles over ${SEEDS} seeds. Series A is at ${TIER1.milestoneHeadcount} employees; minutes at 1x.`);
    for (const p of PROFILES) {
      const x = m[p.key];
      const runs = x.runs;
      console.log(
        `${p.label.padEnd(30)} Series A median ${x.medianA.toFixed(1).padStart(5)} min, missed ${String(x.missed).padStart(2)}/${SEEDS} | ` +
          `board ${x.board.toFixed(0).padStart(3)} | CSAT end ${x.csatEnd.toFixed(0).padStart(3)}, worst after A ${Number.isFinite(x.minCsatAfterA) ? x.minCsatAfterA.toFixed(0) : '-'} | ` +
          `outage days ${avg(runs.map((r) => r.outageDays)).toFixed(1)} | incidents ${avg(runs.map((r) => r.incidents)).toFixed(1)} | quits ${avg(runs.map((r) => r.quits)).toFixed(1)} | ` +
          `globex ${runs.filter((r) => r.globex).length}/${SEEDS} | breach growth loss ${(100 * avg(runs.map((r) => r.fallout))).toFixed(0)}% | idle gap ${median(runs.map((r) => r.gap)).toFixed(1)} min`,
      );
    }
    const show = (a: string, b: string) => {
      const q = paired(m[a].runs, m[b].runs);
      console.log(
        `paired "${PROFILE[a].label}" vs "${PROFILE[b].label}": faster ${q.faster}/${q.n}, slower ${q.slower}, ties ${q.ties} | ` +
          `only the first missed ${q.onlyAMissed}, only the second missed ${q.onlyBMissed} | median Δ ${q.medianD.toFixed(1)} min (both made it)`,
      );
    };
    show('good', 'good-nosec');
    show('average', 'average-nosec');
    show('good', 'good-noreq');
    show('good', 'careless');
  });

  /**
   * The bands. Set from measured results with a margin (see ROADMAP, session 4). If a change moves a
   * number out of its band, either the change is wrong or the band needs a deliberate update.
   */
  describe('bands', () => {
    it('a good player reaches Series A every time, in a sensible time', () => {
      const g = matrix().good;
      expect(g.missed).toBe(0);
      expect(g.medianA).toBeGreaterThan(13);
      expect(g.medianA).toBeLessThan(21);
    });
    it('an average player (follows the advisor) gets there nearly always', () => {
      const a = matrix().average;
      expect(a.missed / SEEDS).toBeLessThanOrEqual(0.1);
      expect(a.medianA).toBeLessThan(24);
    });
    it('choices matter: careless play is clearly worse than good play', () => {
      const m = matrix();
      const q = paired(m.good.runs, m.careless.runs);
      expect(q.faster / q.n).toBeGreaterThanOrEqual(0.8);
    });
    it('security pays for a good player (faster in most paired seeds, never a big tax)', () => {
      const m = matrix();
      const q = paired(m.good.runs, m['good-nosec'].runs);
      expect(q.faster).toBeGreaterThan(q.slower);
      expect(m.good.board).toBeGreaterThan(m['good-nosec'].board);
    });
    it('requests pay: delivering them is faster in most paired seeds', () => {
      const m = matrix();
      const q = paired(m.good.runs, m['good-noreq'].runs);
      expect(q.faster).toBeGreaterThan(q.slower * 2);
    });
    it('nothing collapses after Series A (O3a): a good team keeps users reasonably happy', () => {
      const g = matrix().good;
      expect(g.minCsatAfterA).toBeGreaterThan(35);
      expect(g.csatEnd).toBeGreaterThan(45);
    });
  });
});

/** SIDE=<seed>: the same seed with and without security, side by side. */
it.runIf(!!SIDE)('side by side: security vs not, one seed', () => {
  const rows: string[][] = [[], []];
  [good(ALL), good({ ...ALL, security: false })].forEach((policy, k) => {
    const s = newGame(Number(SIDE));
    const out: SimEvent[] = [];
    for (let i = 0; i < Math.round(220 / TIME.dt); i++) {
      out.length = 0;
      if (i % 10 === 0) policy(s, out);
      step(s, TIME.dt, out);
      for (const e of out) if (e.type === 'cardResolved' || e.type === 'project' || e.type === 'hire' || e.type === 'requestDone' || e.type === 'expand') rows[k].push(`    d${s.day.toFixed(0)} ${e.type} ${'id' in e ? e.id : 'name' in e ? e.name : ''}`);
      if (i % 200 === 0 && s.day >= 90) {
        const r = computeRates(s);
        rows[k].push(`d${s.day.toFixed(0)} H=${s.company.headcount.toFixed(1)} $${s.budget.toFixed(0)} techs=${s.techs.length}+${s.contractors.length} load=${r.utilization.toFixed(2)} trust=${(1 - s.security.fallout).toFixed(2)} board=${s.confidence.toFixed(0)} csat=${s.kpi.csat.toFixed(0)}`);
      }
    }
  });
  console.log('--- WITH security ---\n' + rows[0].join('\n') + '\n--- WITHOUT security ---\n' + rows[1].join('\n'));
});
