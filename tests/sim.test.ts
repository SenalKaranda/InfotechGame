import { describe, expect, it } from 'vitest';
import { TIER1, TIER1_SLOTS } from '../src/content/company';
import { CARDS } from '../src/content/events';
import { ITEM } from '../src/content/items';
import { PROJECTS, PROJECT } from '../src/content/projects';
import { catchUp } from '../src/sim/offline';
import { computeRates } from '../src/sim/rates';
import { deserialize, exportString, importString, serialize } from '../src/sim/save';
import { newGame } from '../src/sim/state';
import { applyCommand, step, type SimEvent } from '../src/sim/step';
import { buildStartupLayout } from '../src/scene/layout';

function run(seed: number, days: number, policy?: (s: ReturnType<typeof newGame>, out: SimEvent[]) => void) {
  const s = newGame(seed);
  const out: SimEvent[] = [];
  const steps = Math.round(days / 0.05);
  for (let i = 0; i < steps; i++) {
    out.length = 0;
    policy?.(s, out);
    step(s, 0.05, out);
  }
  return s;
}

describe('determinism', () => {
  it('same seed + same commands → identical state', () => {
    const a = JSON.stringify(run(42, 200));
    const b = JSON.stringify(run(42, 200));
    expect(a).toEqual(b);
  });
  it('different seeds diverge', () => {
    expect(JSON.stringify(run(1, 120))).not.toEqual(JSON.stringify(run(2, 120)));
  });
});

describe('queue model', () => {
  it('uses Little\'s law for wait time and SLA = 50% at the target', () => {
    const s = newGame(7);
    const r0 = computeRates(s);
    s.backlog = r0.capacityPerDay * TIER1.slaTargetDays;
    const r = computeRates(s);
    expect(r.waitDays).toBeCloseTo(TIER1.slaTargetDays, 5);
    expect(r.slaInstant).toBeCloseTo(0.5, 5);
  });
  it('never resolves more tickets than exist', () => {
    const s = newGame(3);
    s.backlog = 0;
    step(s, 0.05, []);
    expect(s.backlog).toBeGreaterThanOrEqual(0);
  });
  it('self-service password reset removes 80% of password tickets', () => {
    const s = newGame(5);
    const before = computeRates(s).categoryInflow.password;
    s.projects.sspr.done = true;
    expect(computeRates(s).categoryInflow.password).toBeCloseTo(before * 0.2, 6);
  });
  it('a backed-up queue slows company growth', () => {
    const calm = newGame(9);
    const swamped = newGame(9);
    swamped.backlog = 40;
    expect(computeRates(swamped).growthPerDay).toBeLessThan(computeRates(calm).growthPerDay);
  });
});

describe('commands', () => {
  it('cannot hire without a free desk; can after buying one', () => {
    const s = newGame(11);
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'hire' }, out);
    expect(s.techs.length).toBe(0);
    expect(out.some((e) => e.type === 'error')).toBe(true);
    applyCommand(s, { type: 'buyItem', slot: 'it_desk_1', item: 'folding_table' }, out);
    applyCommand(s, { type: 'hire' }, out);
    expect(s.techs.length).toBe(1);
    expect(s.budget).toBe(TIER1.startBudget - ITEM.folding_table.cost - TIER1.hireFee);
  });
  it('rejects items in the wrong slot type and downgrades', () => {
    const s = newGame(12);
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'buyItem', slot: 'rack_1', item: 'standard_desk' }, out);
    expect(s.slots.rack_1).toBeNull();
    applyCommand(s, { type: 'buyItem', slot: 'utility_kitchen', item: 'drip_coffee' }, out);
    expect(out.filter((e) => e.type === 'error').length).toBe(2);
  });
  it('projects complete from staff-days and respect prerequisites', () => {
    const s = newGame(13);
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'startProject', id: 'image' }, out);
    expect(s.activeProject).toBeNull();
    applyCommand(s, { type: 'startProject', id: 'kb' }, out);
    expect(s.activeProject).toBe('kb');
    for (let i = 0; i < 2000 && !s.projects.kb.done; i++) step(s, 0.05, out);
    expect(s.projects.kb.done).toBe(true);
    expect(s.automation).toBe(PROJECT.kb.automation);
  });
  it('personal fix spends focus and removes a ticket', () => {
    const s = newGame(14);
    s.backlog = 3;
    applyCommand(s, { type: 'personalFix' }, []);
    expect(s.backlog).toBe(2);
    expect(s.focus).toBe(TIER1.focusMax - 1);
  });
});

describe('cards and QBR', () => {
  it('an ignored card auto-resolves with its default option', () => {
    const s = newGame(21);
    s.card = { id: 'printer', deadline: 1 };
    const out: SimEvent[] = [];
    for (let i = 0; i < 40; i++) step(s, 0.05, out);
    expect(s.card === null || s.card.id !== 'printer' || s.cardLog.length > 0).toBe(true);
    expect(s.cardLog[0]).toMatchObject({ id: 'printer', option: 'fix', auto: true });
  });
  it('a QBR is raised each quarter and resolves (honest by default)', () => {
    const s = run(31, 100);
    expect(s.qbr.history.length).toBe(1);
    expect(s.qbr.history[0].choice).toBe('honest');
  });
  it('spinning costs integrity', () => {
    const s = run(32, 90.2);
    expect(s.qbr.pending).not.toBeNull();
    const before = s.integrity;
    applyCommand(s, { type: 'chooseQbr', choice: 'spin' }, []);
    expect(s.integrity).toBe(before - 4);
  });
});

describe('offline', () => {
  it('simulates at reduced efficiency and resolves cards with defaults', () => {
    const s = newGame(41);
    const rep = catchUp(s, 3600)!;
    expect(rep.simulatedDays).toBeCloseTo((3600 * 0.2) / 6, 5);
    expect(s.card).toBeNull();
    expect(s.qbr.pending).toBeNull();
  });
  it('is capped at 12 hours', () => {
    const rep = catchUp(newGame(42), 48 * 3600)!;
    expect(rep.simulatedDays).toBeCloseTo((12 * 3600 * 0.2) / 6, 5);
  });
  it('hardcore has no offline progress', () => {
    expect(catchUp(newGame(43, 'hardcore'), 3600)).toBeNull();
  });
});

describe('save', () => {
  it('round-trips through JSON and the export string', () => {
    const s = run(51, 50);
    const back = deserialize(serialize(s)).state;
    expect(JSON.stringify(back)).toEqual(JSON.stringify(s));
    expect(JSON.stringify(importString(exportString(s)))).toEqual(JSON.stringify(s));
  });
  it('rejects garbage', () => {
    expect(() => deserialize('{"hello":1}')).toThrow();
  });
});

describe('content integrity (TECH §5)', () => {
  it('every card has exactly one default option, and requirements reference real projects', () => {
    for (const c of CARDS) {
      expect(c.options.filter((o) => o.isDefault).length, c.id).toBe(1);
      for (const o of c.options) if (o.requires?.project) expect(PROJECT[o.requires.project], `${c.id}.${o.id}`).toBeDefined();
    }
  });
  it('project prerequisites exist', () => {
    for (const p of PROJECTS) if (p.requires) expect(PROJECT[p.requires]).toBeDefined();
  });
  it('slot initial items fit their slot type', () => {
    for (const s of TIER1_SLOTS) if (s.initial) expect(ITEM[s.initial].slotType).toBe(s.type);
  });
  it('the office layout places every sim slot with a matching type', () => {
    const layout = buildStartupLayout();
    for (const spec of TIER1_SLOTS) {
      const placed = layout.slots.find((l) => l.id === spec.id);
      expect(placed, spec.id).toBeDefined();
      expect(placed!.type).toBe(spec.type);
    }
  });
});
