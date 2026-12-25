import { TIME } from '../content/company';
import { CARD } from '../content/events';
import type { GameState } from './state';
import { step, type SimEvent } from './step';

export interface OfflineReport {
  awaySeconds: number;
  simulatedDays: number;
  ticketsCreated: number;
  ticketsResolved: number;
  headcountBefore: number;
  headcountAfter: number;
  budgetBefore: number;
  budgetAfter: number;
  outages: number;
  cards: { title: string; result: string }[];
  qbrs: number;
  quits: string[];
}

/**
 * Weak offline progress (D17, GDD §12): time away is simulated at reduced
 * efficiency, capped, with cards and QBRs auto-resolved by their defaults.
 * Hardcore has no offline progress at all (D16).
 */
export function catchUp(s: GameState, awaySeconds: number): OfflineReport | null {
  if (s.mode === 'hardcore' || awaySeconds < 60) return null;
  const capped = Math.min(awaySeconds, TIME.offlineCapHours * 3600);
  // R1: a night away must not run the company into the ground. Cap game days, not just hours.
  const days = Math.min(TIME.offlineMaxDays, (capped * TIME.offlineEfficiency) / TIME.secondsPerDay);
  const rep: OfflineReport = {
    awaySeconds, simulatedDays: days, ticketsCreated: 0, ticketsResolved: 0,
    headcountBefore: s.company.headcount, headcountAfter: 0, budgetBefore: s.budget, budgetAfter: 0,
    outages: 0, cards: [], qbrs: 0, quits: [],
  };
  const created0 = s.createdTotal;
  const resolved0 = s.resolvedTotal;
  const COARSE = 0.5;
  let left = days;
  const events: SimEvent[] = [];
  while (left > 1e-9) {
    const dt = Math.min(COARSE, left);
    events.length = 0;
    step(s, dt, events, { offline: true, noNewCards: rep.cards.length >= TIME.offlineMaxCards });
    for (const e of events) {
      if (e.type === 'outageStart') rep.outages++;
      else if (e.type === 'cardResolved') rep.cards.push({ title: CARD[e.id].title, result: e.result });
      else if (e.type === 'qbrResolved') rep.qbrs++;
      else if (e.type === 'quit') rep.quits.push(e.name);
    }
    left -= dt;
  }
  // Nobody can hire or fix anything while you're away, so the company can shrink, but only so far.
  s.company.headcount = Math.max(s.company.headcount, rep.headcountBefore * 0.9);
  rep.ticketsCreated = s.createdTotal - created0;
  rep.ticketsResolved = s.resolvedTotal - resolved0;
  rep.headcountAfter = s.company.headcount;
  rep.budgetAfter = s.budget;
  return rep;
}
