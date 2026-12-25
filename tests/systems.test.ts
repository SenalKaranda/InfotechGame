import { describe, expect, it } from 'vitest';
import { TIER1 } from '../src/content/company';
import { SECURITY_CARDS } from '../src/content/events';
import { PROJECT } from '../src/content/projects';
import { advise } from '../src/sim/advisor';
import { GOALS, openGoals } from '../src/sim/goals';
import { computeRates } from '../src/sim/rates';
import { deserialize, serialize } from '../src/sim/save';
import { newGame, type GameState } from '../src/sim/state';
import { applyCommand, step, type SimEvent } from '../src/sim/step';

function stepDays(s: GameState, days: number, out: SimEvent[] = []): SimEvent[] {
  for (let i = 0; i < Math.round(days / 0.05); i++) step(s, 0.05, out);
  return out;
}

/** A calm mid-size company with nothing on fire. */
function calm(seed = 1): GameState {
  const s = newGame(seed);
  s.flags.t_welcome = true;
  s.company.headcount = 40;
  s.slots.it_desk_1 = 'standard_desk';
  s.slots.it_desk_2 = 'standard_desk';
  s.slots.rack_1 = 'proper_rack';
  s.techs.push({ id: 1, name: 'A' }, { id: 2, name: 'B' });
  s.nextTechId = 3;
  return s;
}

describe('growth breeds complexity (D35)', () => {
  it('upkeep grows with the square of apps beyond the free ones', () => {
    const s = calm();
    s.techDebt = 0;
    s.apps = TIER1.upkeepFreeApps + 10;
    const a = computeRates(s).upkeepDemand;
    s.apps = TIER1.upkeepFreeApps + 20;
    const b = computeRates(s).upkeepDemand;
    expect(a).toBeCloseTo(100 / TIER1.upkeepScale, 6);
    expect(b / a).toBeCloseTo(4, 6);
  });
  it('upkeep comes out of ticket capacity, capped; the rest is skipped and becomes debt', () => {
    const s = calm();
    s.apps = 60;
    const r = computeRates(s);
    expect(r.upkeepDone).toBeCloseTo(r.staffCapacity * TIER1.upkeepMaxShare, 6);
    expect(r.upkeepDeferred).toBeGreaterThan(0);
    expect(r.capacityPerDay).toBeCloseTo(r.staffCapacity - r.upkeepDone, 6);
    const debt0 = s.techDebt;
    stepDays(s, 2);
    expect(s.techDebt).toBeGreaterThan(debt0);
  });
  it('patch management cuts upkeep by 30%', () => {
    const s = calm();
    s.apps = 20;
    const before = computeRates(s).upkeepDemand;
    s.projects.patching.done = true;
    expect(computeRates(s).upkeepDemand).toBeCloseTo(before * 0.7, 6);
  });
  it('new employees bring new apps; SaaS consolidation retires a quarter and slows growth', () => {
    const s = calm();
    const apps0 = s.apps;
    stepDays(s, 10);
    expect(s.apps).toBeGreaterThan(apps0);
    s.apps = 40;
    s.activeProject = 'consolidate';
    s.projects.consolidate.progress = PROJECT.consolidate.effort - 0.001;
    stepDays(s, 0.05);
    expect(s.projects.consolidate.done).toBe(true);
    expect(s.apps).toBeLessThan(31);
    expect(computeRates(s).mods.appGrowth).toBeCloseTo(0.7, 6);
  });
});

describe('use it or lose it (D36)', () => {
  it('Finance sweeps budget above the carryover cap at quarter end, and only that', () => {
    const s = calm();
    s.day = s.qbr.next - 0.02;
    const cap = computeRates(s).carryoverCap;
    s.budget = cap + 5000;
    const out = stepDays(s, 0.05);
    const swept = out.find((e) => e.type === 'swept');
    expect(swept && swept.type === 'swept' && swept.amount).toBeGreaterThan(4900);
    expect(s.qbr.pending?.swept).toBeGreaterThan(4900);
    expect(s.budget).toBeLessThan(cap + 100);
  });
  it('nothing is swept under the cap', () => {
    const s = calm();
    s.day = s.qbr.next - 0.02;
    s.budget = 1000;
    const out = stepDays(s, 0.05);
    expect(out.some((e) => e.type === 'swept')).toBe(false);
    expect(s.qbr.pending?.swept).toBeUndefined();
  });
  it('Finance warns once per quarter, ~10 days out', () => {
    const s = calm();
    s.day = s.qbr.next - TIER1.sweepWarnDays - 0.5;
    s.budget = 200000;
    stepDays(s, 3);
    const warnings = s.chat.filter((m) => m.from === 'Finance' && m.text.startsWith('Quarter closes'));
    expect(warnings.length).toBe(1);
  });
});

describe('security act (D37)', () => {
  it('no incidents before the act; incidents once the company is a target', () => {
    const s = calm();
    s.company.headcount = 20;
    expect(computeRates(s).incidentPerDay).toBe(0);
    s.company.headcount = 40;
    stepDays(s, 0.05);
    expect(s.flags.secAct).toBe(true);
    expect(computeRates(s).incidentPerDay).toBeGreaterThan(0);
  });
  it('posture is the cut in incident rate; MFA nearly removes account takeovers', () => {
    const s = calm();
    s.flags.secAct = true;
    const bare = computeRates(s);
    expect(bare.posture).toBeCloseTo(0, 6);
    s.projects.mfa.done = true;
    const r = computeRates(s);
    expect(r.incidentWeights.account_takeover).toBeCloseTo(bare.incidentWeights.account_takeover * 0.1, 6);
    expect(r.posture).toBeGreaterThan(10);
    expect(r.incidentPerDay).toBeLessThan(bare.incidentPerDay);
  });
  it('an option you cannot take is refused, not swapped for the default', () => {
    const s = calm();
    s.card = { id: 'ransomware', deadline: s.day + 7 };
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'chooseCard', option: 'restore' }, out);
    expect(out.some((e) => e.type === 'error')).toBe(true);
    expect(s.card?.id).toBe('ransomware');
    s.projects.backups.done = true;
    applyCommand(s, { type: 'chooseCard', option: 'restore' }, out);
    expect(s.card).toBeNull();
    expect(s.cardLog.at(-1)).toMatchObject({ id: 'ransomware', option: 'restore' });
  });
  it('the board counts major incidents at the next review', () => {
    const s = calm();
    s.flags.secAct = true;
    s.card = { id: 'ransomware', deadline: s.day + 7 };
    applyCommand(s, { type: 'chooseCard', option: 'rebuild' }, []);
    expect(s.security.majorThisQuarter).toBe(1);
    s.day = s.qbr.next - 0.02;
    stepDays(s, 0.05);
    expect(s.qbr.pending?.met.security).toBe(false);
    expect(s.qbr.pending?.incidents).toBe(1);
    expect(s.security.majorThisQuarter).toBe(0);
  });
});

describe('contractors', () => {
  it('add capacity without a desk, cost per day, and leave after their term', () => {
    const s = calm();
    s.budget = 50000;
    const before = computeRates(s);
    applyCommand(s, { type: 'contract' }, []);
    applyCommand(s, { type: 'contract' }, []);
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'contract' }, out);
    expect(s.contractors.length).toBe(TIER1.contractorMax);
    expect(out.some((e) => e.type === 'error')).toBe(true);
    const r = computeRates(s);
    expect(r.staffCapacity - before.staffCapacity).toBeCloseTo(2 * TIER1.contractorTicketsPerDay, 6);
    expect(r.expensePerDay - before.expensePerDay).toBeCloseTo(2 * TIER1.contractorPerDay, 6);
    const ended = stepDays(s, TIER1.contractorDays + 0.1).filter((e) => e.type === 'contractEnd');
    expect(ended.length).toBe(2);
    expect(s.contractors.length).toBe(0);
  });
});

describe('goals (D38)', () => {
  it('latch once, pay their reward once, and show in order', () => {
    const s = newGame(3);
    s.flags.t_welcome = true;
    expect(openGoals(s, 1)[0].id).toBe('desk');
    applyCommand(s, { type: 'buyItem', slot: 'it_desk_1', item: 'folding_table' }, []);
    const c0 = s.confidence;
    const out = stepDays(s, 0.1);
    expect(out.filter((e) => e.type === 'goal').map((e) => (e as { id: string }).id)).toEqual(['desk']);
    expect(s.confidence).toBeCloseTo(c0 + GOALS[0].reward, 6);
    expect(stepDays(s, 0.1).some((e) => e.type === 'goal')).toBe(false);
    expect(openGoals(s, 1)[0].id).toBe('hire');
  });
  it('security goals only appear once the act starts', () => {
    const s = newGame(4);
    expect(openGoals(s, 20).some((g) => g.id === 'mfa')).toBe(false);
    s.flags.secAct = true;
    expect(openGoals(s, 20).some((g) => g.id === 'mfa')).toBe(true);
  });
});

describe('advisor (D38)', () => {
  it('names hot servers first, with a way to the server closet', () => {
    const s = calm();
    s.slots.rack_1 = null;
    s.company.headcount = 29;
    const top = advise(s, computeRates(s))[0];
    expect(top.id).toBe('infra');
    expect(top.action).toMatchObject({ kind: 'slot', slot: 'rack_1' });
  });
  it('a growing queue with an empty desk says: hire', () => {
    const s = calm();
    s.techs.pop();
    s.backlog = 30;
    s.apps = 8;
    s.kpi.sla = 0.5;
    const a = advise(s, computeRates(s)).find((x) => x.id === 'queue');
    expect(a?.action?.kind).toBe('hire');
  });
  it('when nothing is wrong, it points at the next goal', () => {
    const s = newGame(5);
    const list = advise(s, computeRates(s));
    expect(list.at(-1)!.id).toBe('ok');
    expect(list.at(-1)!.text).toContain('Put a desk');
  });
});

describe('KPI legibility', () => {
  it('CSAT parts add up to the target the KPI drifts towards', () => {
    const s = calm();
    s.kpi.sla = 0.7;
    s.kpi.csatBonus = 2;
    const r = computeRates(s);
    expect(r.csatParts.reduce((a, p) => a + p.value, 0)).toBeCloseTo(r.csatTarget, 6);
    const before = s.kpi.csat;
    stepDays(s, 0.05);
    expect(Math.sign(s.kpi.csat - before)).toBe(Math.sign(r.csatTarget - before));
  });
});

describe('save v1 → v2 → v3 migration', () => {
  it('adds the new systems to an old save', () => {
    const s = calm();
    const old = JSON.parse(serialize(s));
    old.v = 1;
    for (const k of ['apps', 'contractors', 'nextContractorId', 'security', 'fiscal', 'requests']) delete old.state[k];
    for (const k of ['mfa', 'backups', 'patching', 'sso', 'consolidate']) delete old.state.projects[k];
    for (const k of ['it_desk_4', 'it_desk_5', 'it_desk_6']) delete old.state.slots[k];
    const back = deserialize(JSON.stringify(old)).state;
    expect(back.v).toBe(5);
    expect(back.requests.open).toEqual([]);
    expect(back.security.fallout).toBe(0);
    expect(back.security.ask).toBe(-1);
    expect(back.slots.it_desk_4).toBeNull();
    expect(back.apps).toBeCloseTo(TIER1.appsStart + TIER1.appsPerHire * (40 - TIER1.startHeadcount), 6);
    expect(back.contractors).toEqual([]);
    expect(back.projects.mfa).toEqual({ progress: 0, done: false });
    expect(() => computeRates(back)).not.toThrow();
  });
});

describe('content integrity: security', () => {
  it('every security card has one default, a threat weight and real requirements', () => {
    for (const c of SECURITY_CARDS) {
      expect(c.security, c.id).toBeDefined();
      expect(c.options.filter((o) => o.isDefault).length, c.id).toBe(1);
      for (const o of c.options) if (o.requires?.project) expect(PROJECT[o.requires.project], `${c.id}.${o.id}`).toBeDefined();
      // The default must never need anything: it's what happens when you're away.
      expect(c.options.find((o) => o.isDefault)!.requires, c.id).toBeUndefined();
    }
  });
});
