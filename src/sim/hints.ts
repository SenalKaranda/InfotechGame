import { TIER1 } from '../content/company';
import type { CardOption, Effects } from '../content/events';
import { PROJECT } from '../content/projects';
import { computeMods } from './rates';
import type { GameState } from './state';

/**
 * The numbers under a card option, generated from its effects (R15). Hand-written hints drifted
 * (several left out a cost), which breaks "no hidden gotchas". With a state, outage lengths and the
 * ticket storm an outage brings are worked out for the company as it is now.
 */
const sign = (x: number) => (x < 0 ? '\u2212' : '+');
const abs = Math.abs;
const days = (d: number) => `${Number(d.toFixed(1))}-day`;

function parts(e: Effects, s?: GameState): string[] {
  const p: string[] = [];
  if (e.budget) p.push(`${sign(e.budget)}$${abs(e.budget).toLocaleString('en-US')}`);
  // An outage also brings a storm of tickets: count them with the option's own.
  let tickets = e.backlog ?? 0;
  if (e.outage) {
    if (s) {
      p.push(`${days(e.outage * computeMods(s).outageLength * (1 + s.techDebt))} outage`);
      tickets += Math.round(s.company.headcount * TIER1.outageTicketStorm);
    } else p.push(`${days(e.outage)} outage, plus a ticket storm`);
  }
  if (tickets) p.push(`${sign(tickets)}${abs(tickets)} ticket${abs(tickets) === 1 ? '' : 's'}`);
  if (e.csat) p.push(`CSAT ${sign(e.csat)}${abs(e.csat)}`);
  if (e.confidence) p.push(`board ${sign(e.confidence)}${abs(e.confidence)}`);
  if (e.integrity) p.push(`integrity ${sign(e.integrity)}${abs(e.integrity)}`);
  if (e.fallout) p.push(`growth \u2212${Math.round(e.fallout * 100)}% for a while`);
  if (e.techDebt) p.push(`tech debt ${sign(e.techDebt)}${abs(e.techDebt).toFixed(2)}`);
  if (e.apps) p.push(`${abs(e.apps)} ${e.apps > 0 ? 'more' : 'fewer'} app${abs(e.apps) === 1 ? '' : 's'}`);
  if (e.burnout) p.push(`team burnout ${sign(e.burnout)}${abs(e.burnout)}`);
  return p;
}

function outcome(label: string | undefined, p: string[]): string {
  if (!p.length) return label ?? 'nothing';
  return label ? `${label} (${p.join(', ')})` : p.join(', ');
}

export function optionHint(o: CardOption, s?: GameState): string {
  const out: string[] = [];
  if (o.requires?.project) out.push(`Needs: ${PROJECT[o.requires.project]?.name ?? o.requires.project}`);
  if (!o.risk) {
    const p = parts(o.effects, s);
    out.push(...p);
    if (!p.length && !o.note) out.push('No effect');
  } else {
    // What both outcomes share goes first; then each outcome's own effects.
    const ok = o.effects as Record<string, unknown>;
    const bad = o.risk.effects as Record<string, unknown>;
    const both: Record<string, unknown> = {};
    const okOnly: Record<string, unknown> = {};
    const badOnly: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(ok), ...Object.keys(bad)])) {
      if (ok[k] === bad[k]) both[k] = ok[k];
      else {
        if (ok[k] !== undefined) okOnly[k] = ok[k];
        if (bad[k] !== undefined) badOnly[k] = bad[k];
      }
    }
    out.push(...parts(both as Effects, s));
    const pBad = Math.round(o.risk.p * 100);
    out.push(`${100 - pBad}%: ${outcome(o.okLabel, parts(okOnly as Effects, s))}`);
    out.push(`${pBad}%: ${outcome(o.risk.label, parts(badOnly as Effects, s))}`);
  }
  if (o.note) out.push(o.note);
  return out.join(' \u00b7 ');
}
