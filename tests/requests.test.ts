import { describe, expect, it } from 'vitest';
import { TIER1, TIER1_SLOTS, TIME } from '../src/content/company';
import { CARD, SECURITY_CARDS } from '../src/content/events';
import { PROJECTS } from '../src/content/projects';
import { REQUEST, REQUESTS } from '../src/content/requests';
import { advise } from '../src/sim/advisor';
import { optionHint } from '../src/sim/hints';
import { GOALS } from '../src/sim/goals';
import { computeRates } from '../src/sim/rates';
import { deserialize, serialize } from '../src/sim/save';
import { newGame, type GameState } from '../src/sim/state';
import { applyCommand, canBuy, canExpand, canHire, canStartProject, canStartRequest, step, type SimEvent } from '../src/sim/step';

function stepDays(s: GameState, days: number, out: SimEvent[] = []): SimEvent[] {
  for (let i = 0; i < Math.round(days / 0.05); i++) step(s, 0.05, out);
  return out;
}

/** A calm company at 30 people with two techs and room to breathe. */
function calm(seed = 1): GameState {
  const s = newGame(seed);
  s.flags.t_welcome = true;
  s.company.headcount = 30;
  s.slots.it_desk_1 = 'standard_desk';
  s.slots.it_desk_2 = 'standard_desk';
  s.slots.rack_1 = 'proper_rack';
  s.techs.push({ id: 1, name: 'A' }, { id: 2, name: 'B' });
  s.nextTechId = 3;
  s.budget = 30000;
  // Goals pay confidence when they latch; latch them now so they don't muddy the measurements.
  for (const g of GOALS) s.flags[`g_${g.id}`] = true;
  return s;
}

function arrive(s: GameState, id: string) {
  const uid = s.requests.nextUid++;
  s.requests.open.push({ uid, id, cost: REQUEST[id].cost, arrived: s.day, expires: s.day + TIER1.requestLapseDays, progress: 0 });
  return uid;
}

describe('department requests (D39)', () => {
  it('arrive in order once the company is big enough, priced for its size', () => {
    const s = calm();
    const out = stepDays(s, 0.5);
    expect(out.some((e) => e.type === 'request')).toBe(true);
    expect(s.requests.open[0].id).toBe(REQUESTS[0].id);
    const H = s.company.headcount;
    expect(s.requests.open[0].cost).toBe(Math.round((REQUESTS[0].cost * Math.max(1, H / TIER1.requestCostHeadcount)) / 100) * 100);
    expect(s.flags.t_req).toBe(true);
  });

  it('do not arrive in a tiny company', () => {
    const s = newGame(1);
    s.flags.t_welcome = true;
    stepDays(s, 10);
    expect(s.requests.open).toEqual([]);
  });

  it('never more than the open limit at once', () => {
    const s = calm();
    s.company.headcount = 60;
    stepDays(s, 120);
    expect(s.requests.open.length).toBeLessThanOrEqual(TIER1.requestMaxOpen);
  });

  it('delivering one multiplies growth for good and adds apps', () => {
    const s = calm();
    const uid = arrive(s, 'crm');
    const g0 = computeRates(s).growthPerDay;
    const apps0 = s.apps;
    const conf0 = s.confidence;
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'startRequest', uid }, out);
    expect(s.requests.active).toBe(uid);
    // Its own lane: a project can run alongside, and both take team time.
    expect(canStartProject(s, 'kb')).toBeNull();
    expect(computeRates(s).requestCapacity).toBeGreaterThan(0);
    stepDays(s, 40, out);
    expect(out.some((e) => e.type === 'requestDone')).toBe(true);
    expect(s.requests.delivered).toContain('crm');
    expect(s.requests.active).toBeNull();
    expect(s.apps).toBeGreaterThan(apps0 + REQUEST.crm.apps - 0.01);
    expect(s.confidence).toBeGreaterThan(conf0);
    const r = computeRates(s);
    expect(r.enablement).toBeCloseTo(REQUEST.crm.boost, 6);
    // Same conditions, more growth: compare like with like by resetting headcount.
    const t = calm();
    t.requests.delivered = ['crm'];
    expect(computeRates(t).growthPerDay).toBeCloseTo(g0 * (1 + REQUEST.crm.boost), 6);
  });

  it('a request left waiting lapses into shadow IT; one in progress never lapses', () => {
    const s = calm();
    const a = arrive(s, 'crm');
    const b = arrive(s, 'ci');
    applyCommand(s, { type: 'startRequest', uid: b }, []);
    s.requests.nextAt = 1e9;
    const apps0 = s.apps;
    const conf0 = s.confidence;
    s.requests.open.forEach((q) => (q.expires = s.day + 0.2));
    const out = stepDays(s, 1);
    expect(out.filter((e) => e.type === 'requestLapsed').map((e) => (e as { id: string }).id)).toEqual(['crm']);
    expect(s.requests.refused).toContain('crm');
    expect(s.requests.open.map((q) => q.uid)).toEqual([b]);
    expect(s.apps).toBeGreaterThan(apps0 + REQUEST.crm.shadowApps - 0.01);
    expect(s.confidence).toBeLessThan(conf0);
    expect(a).not.toBe(b);
  });

  it('declining costs less confidence than letting it lapse, and the same shadow apps', () => {
    const s = calm();
    const uid = arrive(s, 'site');
    const apps0 = s.apps;
    const conf0 = s.confidence;
    applyCommand(s, { type: 'declineRequest', uid }, []);
    expect(s.requests.open).toEqual([]);
    expect(s.apps).toBe(apps0 + REQUEST.site.shadowApps);
    expect(s.confidence).toBe(conf0 + TIER1.requestDeclineConfidence);
    expect(TIER1.requestDeclineConfidence).toBeGreaterThan(TIER1.requestLapseConfidence);
  });

  it('enterprise deals refuse to start until their security controls are in', () => {
    const s = calm();
    const uid = arrive(s, 'globex');
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'startRequest', uid }, out);
    expect(out.some((e) => e.type === 'error')).toBe(true);
    expect(s.activeProject).toBeNull();
    expect(canStartRequest(s, uid)).toMatch(/MFA/);
    // Globex asks for MFA only (D42), so the cheapest control can pay out before Series A.
    s.projects.mfa.done = true;
    expect(canStartRequest(s, uid)).toBeNull();
    // SOC 2 asks for more.
    const soc = arrive(s, 'soc2');
    expect(canStartRequest(s, soc)).toMatch(/single sign-on|patch/i);
  });

  it('the growth breakdown multiplies out to the growth rate', () => {
    const s = calm();
    s.requests.delivered = ['crm', 'ci'];
    const r = computeRates(s);
    const factor = r.growthParts.slice(1).reduce((a, p) => a * Number(p.value.replace('×', '')), 1);
    expect(TIER1.growthPerDay * factor * s.company.headcount).toBeCloseTo(r.growthPerDay, 2);
  });

  it('the advisor turns slack into a request, and warns before one lapses', () => {
    const s = calm();
    s.flags.g_hire = true;
    const uid = arrive(s, 'crm');
    let top = advise(s, computeRates(s)).find((a) => a.id === 'slack');
    expect(top?.action).toEqual(expect.objectContaining({ kind: 'request', uid }));
    s.requests.open[0].expires = s.day + 5;
    top = advise(s, computeRates(s))[0];
    expect(top.id).toBe('request');
  });

  it('points a blocked deal at the missing control', () => {
    const s = calm();
    s.flags.g_hire = true;
    arrive(s, 'globex');
    const a = advise(s, computeRates(s)).find((x) => x.id === 'deal');
    expect(a?.action).toEqual(expect.objectContaining({ kind: 'project', id: 'mfa' }));
  });
});

describe('IT area expansion (D40)', () => {
  it('annex slots are locked until you expand, and you must fill the IT area first', () => {
    const s = calm();
    expect(canBuy(s, 'it_desk_4', 'folding_table')).toMatch(/Expand/);
    expect(canExpand(s)).toMatch(/Fill/);
    s.slots.it_desk_3 = 'standard_desk';
    expect(canExpand(s)).toBeNull();
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'expand' }, out);
    expect(s.flags.annex).toBe(true);
    expect(s.budget).toBe(30000 - TIER1.annexCost);
    expect(out.some((e) => e.type === 'expand')).toBe(true);
    expect(canBuy(s, 'it_desk_4', 'folding_table')).toBeNull();
    applyCommand(s, { type: 'buyItem', slot: 'it_desk_4', item: 'folding_table' }, []);
    s.techs.push({ id: 3, name: 'C' });
    expect(canHire(s)).toBeNull();
  });

  it('the advisor suggests expanding when every desk is full and staffed', () => {
    const s = calm();
    s.slots.it_desk_3 = 'standard_desk';
    s.techs.push({ id: 3, name: 'C' });
    s.backlog = 30;
    s.kpi.sla = 0.3;
    s.company.headcount = 90;
    s.apps = 20;
    const q = advise(s, computeRates(s)).find((a) => a.id === 'queue');
    expect(q?.action?.kind).toBe('expand');
  });
});

describe('content integrity: requests', () => {
  it('ids are unique, numbers sane, security needs are real controls', () => {
    const controls = new Set(PROJECTS.map((p) => p.effects.control).filter(Boolean));
    expect(new Set(REQUESTS.map((r) => r.id)).size).toBe(REQUESTS.length);
    for (const r of REQUESTS) {
      expect(r.boost, r.id).toBeGreaterThan(0);
      expect(r.boost, r.id).toBeLessThan(0.3);
      expect(r.effort, r.id).toBeGreaterThan(0);
      for (const c of r.needs ?? []) expect(controls.has(c), `${r.id}: ${c}`).toBe(true);
    }
  });

  it('every slot the sim knows about is placed in the office', async () => {
    const { buildStartupLayout } = await import('../src/scene/layout');
    const L = buildStartupLayout();
    for (const sl of TIER1_SLOTS) expect(L.slots.some((x) => x.id === sl.id), sl.id).toBe(true);
  });
});

describe('advisor safety (found by the advisor-following bot)', () => {
  it('an empty desk with nobody at it means hire, even when upkeep is heavy', () => {
    const s = calm();
    s.techs = [];
    s.apps = 30;
    s.backlog = 20;
    s.kpi.sla = 0.3;
    const q = advise(s, computeRates(s)).find((a) => a.id === 'queue');
    expect(q?.action?.kind).toBe('hire');
  });

  it("doesn't suggest a hire the budget can't carry", () => {
    const s = calm();
    s.slots.it_desk_3 = 'standard_desk';
    s.budget = 1600;
    s.company.headcount = 20;
    s.backlog = 20;
    s.kpi.sla = 0.3;
    const r = computeRates(s);
    expect(r.incomePerDay - r.expensePerDay - TIER1.techSalaryPerDay).toBeLessThan(0);
    const q = advise(s, r).find((a) => a.id === 'queue');
    expect(q?.action?.kind).not.toBe('hire');
  });

  it('in the red with slack in the team, the way out is one salary fewer', () => {
    const s = calm();
    s.techs.push({ id: 3, name: 'C' }, { id: 4, name: 'D' });
    s.slots.it_desk_3 = 'standard_desk';
    s.company.headcount = 14;
    s.budget = -2000;
    const r = computeRates(s);
    expect(r.expensePerDay).toBeGreaterThan(r.incomePerDay);
    const broke = advise(s, r).find((a) => a.id === 'broke');
    expect(broke?.action?.kind).toBe('letGo');
  });
});

describe('breach fallout (D42): security pays in growth', () => {
  function breached(option: string, card = 'account_takeover') {
    const s = calm();
    s.flags.secAct = true;
    s.card = { id: card, deadline: s.day + 5 };
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'chooseCard', option }, out);
    return { s, out };
  }

  it('a contained account takeover still costs growth, and says so in the hint', () => {
    const { s, out } = breached('contain');
    const same = structuredClone(s);
    same.security.fallout = 0;
    const g0 = computeRates(same).growthPerDay;
    expect(s.security.fallout).toBeCloseTo(0.2, 6);
    expect(out.some((e) => e.type === 'fallout')).toBe(true);
    expect(s.chat.at(-2)?.kind).toBe('request');
    expect(computeRates(s).growthPerDay).toBeCloseTo(g0 * 0.8, 4);
    const opt = CARD.account_takeover.options.find((o) => o.id === 'contain')!;
    expect(optionHint(opt, s)).toMatch(/growth −20%/);
  });

  it('every option that costs trust says so in its hint (no hidden gotchas)', () => {
    for (const c of SECURITY_CARDS) {
      for (const o of c.options) {
        const f = o.effects.fallout ?? 0;
        if (f > 0) expect(optionHint(o), `${c.id}/${o.id}`).toContain(`growth −${Math.round(f * 100)}%`);
        const rf = o.risk?.effects.fallout ?? 0;
        if (rf > 0) expect(optionHint(o), `${c.id}/${o.id} risk`).toContain(`growth −${Math.round(rf * 100)}%`);
      }
    }
  });

  it('fades over about two months, and stacks only up to the cap', () => {
    const { s } = breached('contain');
    const out: SimEvent[] = [];
    for (let i = 0; i < 30 / TIME.dt; i++) step(s, TIME.dt, out);
    expect(s.security.fallout).toBeCloseTo(0.2 * Math.exp(-1), 2);
    for (let i = 0; i < 60 / TIME.dt; i++) step(s, TIME.dt, out);
    expect(s.security.fallout).toBeLessThan(0.01);
    s.security.fallout = 0.5;
    s.card = { id: 'ransomware', deadline: s.day + 5 };
    applyCommand(s, { type: 'chooseCard', option: 'rebuild' }, out);
    expect(s.security.fallout).toBe(TIER1.falloutMax);
  });

  it('the growth breakdown shows customer trust, and still multiplies out', () => {
    const { s } = breached('contain');
    const r = computeRates(s);
    const row = r.growthParts.find((p) => p.label === 'Customer trust');
    expect(row?.value).toBe('×0.80');
    const factor = r.growthParts.slice(1).reduce((a, p) => a * Number(p.value.replace('×', '')), 1);
    expect(TIER1.growthPerDay * factor * s.company.headcount).toBeCloseTo(r.growthPerDay, 2);
  });

  it('the advisor names the breach as the reason growth slowed', () => {
    const { s } = breached('contain');
    const sec = advise(s, computeRates(s)).find((a) => a.id === 'security' || a.id === 'trust');
    expect(sec?.text).toMatch(/wary after the breach: growth −20%/);
  });

  it('"deal ready" waits until the team can spare the time (found by the probe)', () => {
    const s = calm();
    s.flags.secAct = true;
    s.projects.mfa.done = true;
    arrive(s, 'globex');
    let r = computeRates(s);
    expect(r.utilization).toBeLessThan(1);
    expect(advise(s, r).some((a) => a.id === 'deal-ready')).toBe(true);
    r = { ...r, utilization: 1.2 };
    expect(advise(s, r).some((a) => a.id === 'deal-ready')).toBe(false);
  });

  it('MFA is a one-off rollout spike now, not a permanent ticket tax', () => {
    const s = calm();
    const password0 = computeRates(s).mods.tickets.password;
    s.activeProject = 'mfa';
    s.projects.mfa.progress = PROJECTS.find((p) => p.id === 'mfa')!.effort - 0.001;
    const backlog0 = s.backlog;
    step(s, TIME.dt, []);
    expect(s.projects.mfa.done).toBe(true);
    expect(s.backlog).toBeGreaterThan(backlog0 + 10);
    expect(computeRates(s).mods.tickets.password).toBe(password0);
  });

  it('MFA is what prevents it: account takeovers become rare', () => {
    const s = calm();
    s.flags.secAct = true;
    const w0 = computeRates(s).incidentWeights.account_takeover;
    s.projects.mfa.done = true;
    expect(computeRates(s).incidentWeights.account_takeover).toBeCloseTo(w0 * 0.1, 6);
  });
});

describe("the board's security ask (D43): the insurer's list", () => {
  function act() {
    const s = calm();
    s.company.headcount = TIER1.securityActHeadcount + 0.5;
    const out: SimEvent[] = [];
    step(s, TIME.dt, out);
    return { s, out };
  }
  function review(s: GameState) {
    const out: SimEvent[] = [];
    s.day = s.qbr.next - 0.02;
    step(s, TIME.dt, out);
    expect(s.qbr.pending).not.toBeNull();
    const pending = s.qbr.pending!;
    applyCommand(s, { type: 'chooseQbr', choice: 'honest' }, out);
    return { pending, out };
  }

  it('the security act brings the list, with at least 45 days of notice', () => {
    const { s, out } = act();
    expect(s.flags.secAct).toBe(true);
    expect(s.security.ask).toBe(0);
    expect(s.security.askDue - s.day).toBeGreaterThanOrEqual(TIER1.boardAskNoticeDays);
    expect(out.find((e) => e.type === 'boardAsk')).toEqual({ type: 'boardAsk', controls: ['mfa', 'backups'] });
    expect(s.chat.some((m) => m.kind === 'board' && /MFA and tested backups/.test(m.text))).toBe(true);
  });

  it('an act that starts 10 days before a review is checked at the one after (no ambush)', () => {
    const s = calm();
    s.day = s.qbr.next - 10;
    s.company.headcount = TIER1.securityActHeadcount + 0.5;
    step(s, TIME.dt, []);
    expect(s.security.askDue).toBe(s.qbr.next + TIME.daysPerQuarter);
    const line = s.chat.find((m) => m.kind === 'board' && /insurer/.test(m.text));
    expect(line?.text).toMatch(new RegExp(`in ${Math.ceil(s.security.askDue - s.day)} days`));
  });

  it("a review too soon after the ask doesn't score it, and says what's coming", () => {
    const { s } = act();
    s.security.askDue = s.qbr.next + TIME.daysPerQuarter;
    const { pending } = review(s);
    expect(pending.met.controls).toBeUndefined();
    expect(pending.asked).toBeUndefined();
  });

  it('met: +6 like any target, and next year the list is longer', () => {
    const { s } = act();
    s.projects.mfa.done = true;
    s.projects.backups.done = true;
    s.security.askDue = s.qbr.next;
    const { pending, out } = review(s);
    expect(pending.met.controls).toBe(true);
    expect(pending.askedDone).toBe(2);
    expect(s.security.ask).toBe(1);
    expect(out.find((e) => e.type === 'boardAsk')).toEqual({ type: 'boardAsk', controls: ['mfa', 'backups', 'patching'] });
    expect(s.chat.at(-1)?.text).toMatch(/adds patch management/);
  });

  it('missed: −7, the board names the gap, and the same list comes back', () => {
    const { s } = act();
    s.projects.mfa.done = true;
    s.security.askDue = s.qbr.next;
    const { pending } = review(s);
    expect(pending.met.controls).toBe(false);
    expect(pending.askedDone).toBe(1);
    expect(s.qbr.history.at(-1)?.comment).toMatch(/blanks next to tested backups/);
    expect(s.security.ask).toBe(0);
    expect(s.security.askDue).toBeGreaterThan(s.day);
    expect(s.chat.at(-1)?.text).toMatch(/Same list/);
  });

  it('the confidence swing between meeting and missing it is 13 points', () => {
    const run = (done: boolean) => {
      const { s } = act();
      s.projects.mfa.done = done;
      s.projects.backups.done = done;
      s.security.askDue = s.qbr.next;
      s.confidence = 50;
      review(s);
      return s.confidence;
    };
    expect(run(true) - run(false)).toBe(13);
  });

  it('the advisor warns 40 days out and points at the missing control', () => {
    const { s } = act();
    s.projects.mfa.done = true;
    s.security.askDue = s.day + 60;
    expect(advise(s, computeRates(s)).some((a) => a.id === 'board-ask')).toBe(false);
    s.security.askDue = s.day + 30;
    const a = advise(s, computeRates(s)).find((x) => x.id === 'board-ask');
    expect(a?.text).toMatch(/tested backups still missing/);
    expect(a?.action).toEqual(expect.objectContaining({ kind: 'project', id: 'backups' }));
  });

  it('an old save already in the security act gets the list, due in two reviews', () => {
    const s = calm();
    s.flags.secAct = true;
    const old = JSON.parse(serialize(s));
    old.v = 4;
    delete old.state.security.ask;
    delete old.state.security.askDue;
    const back = deserialize(JSON.stringify(old)).state;
    expect(back.security.ask).toBe(0);
    expect(back.security.askDue).toBe(s.qbr.next + TIME.daysPerQuarter);
  });
});
