import { TIER1, TIER1_SLOTS } from '../content/company';
import { ITEM, SLOT_ITEMS } from '../content/items';
import { PROJECT, PROJECTS, type Project } from '../content/projects';
import { REQUEST } from '../content/requests';
import { openGoals } from './goals';
import type { Rates } from './rates';
import type { GameState, OpenRequest } from './state';
import { askNames, canBuy, canContract, canExpand, canHire, canStartProject, canStartRequest, controlName, missingControls } from './step';

/**
 * The bottleneck advisor (D38): names your biggest problem right now and one fix.
 * A pure function of state + rates, so it can be tested and never disagrees with the sim.
 */
export type AdviceAction =
  | { kind: 'slot'; slot: string; label: string }
  | { kind: 'project'; id: string; label: string }
  | { kind: 'hire'; label: string }
  | { kind: 'contract'; label: string }
  | { kind: 'request'; uid: number; label: string }
  | { kind: 'expand'; label: string }
  | { kind: 'letGo'; label: string }
  | { kind: 'fix'; label: string };

export interface Advice {
  id: string;
  tone: 'bad' | 'warn' | 'info' | 'ok';
  text: string;
  action?: AdviceAction;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const usd = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`;
const days = (d: number) => (d < 1 ? `${Math.max(1, Math.round(d * 8))} work-hours` : `${Math.ceil(d)} days`);

/** The next project of a kind you could start (or save up for), in list order. */
function nextProject(s: GameState, kinds: Project['kind'][], ids?: string[]): Project | undefined {
  const list = ids ? ids.map((id) => PROJECT[id]) : PROJECTS.filter((p) => kinds.includes(p.kind));
  return list.find((p) => p && !s.projects[p.id].done && s.activeProject !== p.id && (!p.requires || s.projects[p.requires].done));
}

function projectAction(p: Project): AdviceAction {
  return { kind: 'project', id: p.id, label: `${p.name} →` };
}

/** An empty or upgradable slot of a type, with the cheapest item that would help. */
function slotUpgrade(s: GameState, type: 'it_desk' | 'rack'): { slot: string; item: string } | undefined {
  const slots = TIER1_SLOTS.filter((x) => x.type === type && (!x.requires || s.flags[x.requires]));
  for (const spec of slots) {
    const current = s.slots[spec.id];
    const better = SLOT_ITEMS.filter((i) => i.slotType === type && (!current || i.cost > ITEM[current].cost)).sort((a, b) => a.cost - b.cost);
    if (!current && better.length) return { slot: spec.id, item: better[0].id };
  }
  for (const spec of slots) {
    const current = s.slots[spec.id];
    const better = SLOT_ITEMS.filter((i) => i.slotType === type && current && i.cost > ITEM[current].cost).sort((a, b) => a.cost - b.cost);
    if (better.length) return { slot: spec.id, item: better[0].id };
  }
  return undefined;
}

function requestAction(q: OpenRequest): AdviceAction {
  return { kind: 'request', uid: q.uid, label: `${REQUEST[q.id].name} →` };
}

/** The startable request worth the most growth per dollar. */
function bestRequest(s: GameState): OpenRequest | undefined {
  return s.requests.open
    .filter((q) => !canStartRequest(s, q.uid))
    .sort((a, b) => REQUEST[b.id].boost / b.cost - REQUEST[a.id].boost / a.cost)[0];
}

/**
 * Can the budget carry another recurring cost? Yes if income still covers it, or if the
 * bank balance covers the shortfall for two months (so a novice who follows the advice
 * doesn't walk into the red).
 */
export function affordable(s: GameState, r: Rates, perDay: number): boolean {
  const netAfter = r.incomePerDay - r.expensePerDay - perDay;
  return netAfter >= 0 || s.budget + netAfter * 60 > 0;
}

/** The single best way to add ticket capacity right now. */
function capacityFix(s: GameState, r: Rates): { why: string; action?: AdviceAction } {
  const canPayTech = affordable(s, r, TIER1.techSalaryPerDay);
  // An empty desk beats everything: a project needs people to run it.
  if (r.freeDesks > 0 && !canHire(s) && canPayTech) return { why: 'You have an empty desk: fill it.', action: { kind: 'hire', label: `Hire a tech · ${usd(TIER1.hireFee)}` } };
  if (r.upkeepShare > 0.35) {
    const p = nextProject(s, ['upkeep'], ['patching', 'consolidate', 'scripts', 'sso']);
    if (p && !s.activeProject) return { why: `Upkeep eats ${pct(r.upkeepShare)} of your team's time. ${p.name} cuts it.`, action: projectAction(p) };
  }
  const desk = slotUpgrade(s, 'it_desk');
  if (desk && !s.slots[desk.slot] && canPayTech) return { why: 'Every desk is taken: add another one in the IT area.', action: { kind: 'slot', slot: desk.slot, label: 'Show me the free desk spot →' } };
  if (!canExpand(s) && canPayTech && s.budget >= TIER1.annexCost + TIER1.hireFee + 900) {
    return { why: 'The IT area is full. Expand it for three more desks.', action: { kind: 'expand', label: `Expand the IT area · ${usd(TIER1.annexCost)} →` } };
  }
  const p = nextProject(s, ['tickets', 'upkeep']);
  if (p && !s.activeProject) return { why: `Automate: ${p.name} (${p.desc.split('.')[0].toLowerCase()}).`, action: projectAction(p) };
  if (!canPayTech && !s.activeProject) return { why: 'Salaries already eat the budget: automate before you hire.', action: undefined };
  if (!canContract(s) && affordable(s, r, TIER1.contractorPerDay)) return { why: 'Desks are full. A contractor adds capacity with no desk, at a price.', action: { kind: 'contract', label: `Bring in a contractor · ${usd(TIER1.contractorPerDay)}/day` } };
  if (desk) return { why: 'Better desks make your techs faster.', action: { kind: 'slot', slot: desk.slot, label: 'Upgrade a desk →' } };
  return { why: 'Fix tickets by hand while you wait for help.', action: s.focus >= 1 ? { kind: 'fix', label: 'Fix a ticket' } : undefined };
}

export function advise(s: GameState, r: Rates): Advice[] {
  const out: Advice[] = [];
  const t = s.qbr.targets;

  if (s.outage.remaining > 0) {
    const kb = PROJECT.kb;
    out.push({
      id: 'outage', tone: 'bad',
      text: `Outage: nobody can work for ~${days(s.outage.remaining)}. It ends on its own.${s.projects.kb.done ? '' : ' Runbooks make the next one shorter.'}`,
      action: s.projects.kb.done || s.activeProject === 'kb' ? undefined : projectAction(kb),
    });
  }

  if (s.budget < 0) {
    const burning = r.expensePerDay > r.incomePerDay;
    const spare = s.techs.length > 0 && r.utilization < 0.75 && !s.contractors.length;
    out.push({
      id: 'broke', tone: 'bad',
      text: `You're ${usd(-s.budget)} in the red and the board is losing confidence daily. Costs ${usd(r.expensePerDay)}/day vs income ${usd(r.incomePerDay)}/day.${
        !burning ? ' Income covers costs now: it will climb back.' : s.contractors.length ? ' Contractor fees end with their contracts.' : spare ? ' The team has slack: one salary fewer would stop the bleeding.' : ' Spend nothing until it recovers.'
      }`,
      action: burning && spare ? { kind: 'letGo', label: 'Let someone go…' } : undefined,
    });
  }

  if (r.infraUtil >= 0.9) {
    const rack = slotUpgrade(s, 'rack');
    out.push({
      id: 'infra', tone: 'bad',
      text: `Servers at ${pct(r.infraUtil)} of capacity: outages are getting likely. Add rack hardware.`,
      action: rack ? { kind: 'slot', slot: rack.slot, label: 'Show me the server closet →' } : undefined,
    });
  }

  // The payoff of the security work: an enterprise deal whose questionnaire now passes (D37 × D39).
  // Ranked above the queue, but only while the team can spare the time: a request takes a quarter
  // of it, and starting one with the queue on fire tips it into a collapse. Deals stay open for months.
  const ready = s.requests.active === null && r.utilization < 1
    ? s.requests.open.find((q) => REQUEST[q.id].needs?.length && !canStartRequest(s, q.uid))
    : undefined;
  if (ready) {
    const tpl = REQUEST[ready.id];
    out.push({
      id: 'deal-ready', tone: 'warn',
      text: `Your security work paid off: ${tpl.name} passes their questionnaire. Growth +${pct(tpl.boost)} for good, ${tpl.effort} staff-days.`,
      action: requestAction(ready),
    });
  }

  const growing = r.inflowPerDay > r.capacityPerDay;
  if ((growing && s.backlog > 3) || (s.kpi.sla < t.sla && s.backlog > 4)) {
    const fix = capacityFix(s, r);
    out.push({
      id: 'queue', tone: s.kpi.sla < t.sla - 0.15 ? 'bad' : 'warn',
      text: growing
        ? `The queue is growing: ${r.inflowPerDay.toFixed(1)} tickets in vs ${r.capacityPerDay.toFixed(1)} out per day. ${fix.why}`
        : `${Math.round(s.backlog)} tickets waiting, SLA below target. ${fix.why}`,
      action: fix.action,
    });
  }

  if (r.upkeepDeferred > 0.3) {
    const p = nextProject(s, ['upkeep'], ['patching', 'consolidate', 'sso', 'scripts']);
    out.push({
      id: 'deferred', tone: 'warn',
      text: `Your team is skipping ${r.upkeepDeferred.toFixed(1)}/day of maintenance to keep up with tickets. Skipped patches become tech debt and open doors.${p ? ` ${p.name} cuts upkeep.` : ''}`,
      action: p ? projectAction(p) : undefined,
    });
  }

  if (r.infraUtil >= 0.8 && r.infraUtil < 0.9) {
    const rack = slotUpgrade(s, 'rack');
    out.push({
      id: 'infra-soon', tone: 'warn',
      text: `Servers at ${pct(r.infraUtil)}: above 80%, outage risk climbs steeply. Plan a rack upgrade.`,
      action: rack ? { kind: 'slot', slot: rack.slot, label: 'Show me the server closet →' } : undefined,
    });
  }

  if (s.burnout >= 60 && s.techs.length) {
    out.push({
      id: 'burnout', tone: s.burnout >= 80 ? 'bad' : 'warn',
      text: `Team burnout ${Math.round(s.burnout)}: above 80, people quit. Load is ${pct(r.utilization)}; it recovers below 70%.`,
      action: capacityFix(s, r).action,
    });
  }

  // Department requests (D39): the one about to lapse, or the deal that's blocked on security.
  const waiting = s.requests.open.filter((q) => s.requests.active !== q.uid).sort((a, b) => a.expires - b.expires);
  const urgent = waiting.find((q) => q.expires - s.day <= 12);
  const blocked = waiting.find((q) => missingControls(s, q).length > 0);
  if (urgent) {
    const tpl = REQUEST[urgent.id];
    const missing = missingControls(s, urgent);
    const fixFirst = missing.length ? PROJECTS.find((p) => p.effects.control === missing[0] && !s.projects[p.id].done) : undefined;
    out.push({
      id: 'request', tone: 'warn',
      text: `${tpl.dept}'s "${tpl.name}" lapses in ${days(urgent.expires - s.day)}. ${missing.length ? `It needs ${missing.map(controlName).join(' and ')} first.` : `Start it, or they'll buy their own (+${tpl.shadowApps} apps, no growth).`}`,
      action: fixFirst ? projectAction(fixFirst) : requestAction(urgent),
    });
  } else if (blocked && s.requests.active === null) {
    const tpl = REQUEST[blocked.id];
    const missing = missingControls(s, blocked);
    const fixFirst = PROJECTS.find((p) => p.effects.control === missing[0] && !s.projects[p.id].done);
    out.push({
      id: 'deal', tone: 'info',
      text: `${tpl.name}: growth +${pct(tpl.boost)}, but their security questionnaire needs ${missing.map(controlName).join(' and ')}.`,
      action: fixFirst ? projectAction(fixFirst) : undefined,
    });
  }

  // Breach fallout (D42): say why growth slowed, and what stops the next one.
  const hurt = r.fallout >= 0.05 ? `Customers are wary after the breach: growth −${pct(r.fallout)}, fading. ` : '';
  // The board's ask (D43): a dated target, so it outranks the general security nudge.
  const ask = s.security.ask >= 0 ? TIER1.boardAsks[s.security.ask] : [];
  const askMissing = ask.filter((c) => !r.mods.controls[c]);
  const askDays = s.security.askDue - s.day;
  if (askMissing.length && askDays <= 40) {
    const p = PROJECTS.find((x) => x.effects.control === askMissing[0] && !s.projects[x.id].done);
    out.push({
      id: 'board-ask', tone: askDays <= 10 ? 'bad' : 'warn',
      text: `${hurt}The board checks the insurer's list at the review in ${days(askDays)}: ${askNames(askMissing)} still missing (missed: board −7).`,
      action: p ? projectAction(p) : undefined,
    });
  } else if (r.securityActive && r.posture < 45) {
    const missing = nextProject(s, ['security'], ['mfa', 'backups', 'patching']);
    const perQuarter = r.incidentPerDay * 90;
    out.push({
      id: 'security', tone: 'warn',
      text: `${hurt}Security: expect ~${perQuarter.toFixed(1)} incidents a quarter at this posture (${Math.round(r.posture)}/100).${missing ? ` Start with ${missing.name}.` : ''}`,
      action: missing ? projectAction(missing) : undefined,
    });
  } else if (r.fallout >= 0.1) {
    out.push({ id: 'trust', tone: 'info', text: `${hurt}It fades on its own; your controls make the next one less likely.` });
  }

  if (r.overCap > 0 && r.daysToQuarterEnd <= 20 && !s.qbr.pending) {
    const q = bestRequest(s);
    const p = !s.activeProject ? PROJECTS.find((x) => !canStartProject(s, x.id)) : undefined;
    const desk = slotUpgrade(s, 'it_desk');
    out.push({
      id: 'sweep', tone: 'warn',
      text: `Use it or lose it: ${usd(r.overCap)} over the carryover limit. Finance takes it back in ${days(r.daysToQuarterEnd)}.${q ? ' A department request turns it into growth.' : ''}`,
      action: q ? requestAction(q) : p ? projectAction(p) : !canExpand(s) ? { kind: 'expand', label: 'Expand the IT area →' } : desk && !canBuy(s, desk.slot, desk.item) ? { kind: 'slot', slot: desk.slot, label: 'Upgrade a desk →' } : !canContract(s) ? { kind: 'contract', label: 'Bring in a contractor' } : undefined,
    });
  }

  if (r.utilization > 0.85 && !out.some((a) => a.id === 'queue')) {
    const fix = capacityFix(s, r);
    out.push({ id: 'load', tone: 'warn', text: `Load at ${pct(r.utilization)}: above 85%, waits grow fast. ${fix.why}`, action: fix.action });
  }

  // Until the first hire, the goals are the tutorial: one voice, not two.
  if (s.flags.g_hire && r.utilization < 0.75) {
    const q = bestRequest(s);
    const p = !s.activeProject ? PROJECTS.find((x) => !canStartProject(s, x.id)) : undefined;
    if (q) {
      const tpl = REQUEST[q.id];
      out.push({ id: 'slack', tone: 'info', text: `Your team has slack. ${tpl.dept} asked for "${tpl.name}": growth +${pct(tpl.boost)}.`, action: requestAction(q) });
    } else if (p) out.push({ id: 'slack', tone: 'info', text: `Your team has slack. Put it into a project: ${p.name}.`, action: projectAction(p) });
  }

  const next = openGoals(s, 1)[0];
  out.push({ id: 'ok', tone: 'ok', text: next ? `All quiet. Next goal: ${next.text}.` : 'All quiet. Enjoy it; it won\'t last.', action: next ? goalAction(s, next.id) : undefined });
  return out;
}

/** A button for the goals that have an obvious first step. */
function goalAction(s: GameState, id: string): AdviceAction | undefined {
  if (id === 'desk') {
    const slot = TIER1_SLOTS.find((x) => x.type === 'it_desk' && !s.slots[x.id]);
    return slot ? { kind: 'slot', slot: slot.id, label: 'Show me →' } : undefined;
  }
  if (id === 'hire') return canHire(s) ? undefined : { kind: 'hire', label: `Hire a tech · ${usd(TIER1.hireFee)}` };
  if (id === 'request') {
    const q = bestRequest(s);
    return q ? requestAction(q) : undefined;
  }
  const project = id === 'mfa' || id === 'backups' ? PROJECT[id] : id === 'project' ? PROJECTS.find((x) => !canStartProject(s, x.id)) : undefined;
  return project && !s.projects[project.id].done && s.activeProject !== project.id ? projectAction(project) : undefined;
}
