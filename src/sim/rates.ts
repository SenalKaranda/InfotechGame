import { TIER1 } from '../content/company';
import { SECURITY_CARDS } from '../content/events';
import { ITEM } from '../content/items';
import { PROJECTS, type SecurityControl } from '../content/projects';
import { REQUEST } from '../content/requests';
import type { TicketCategory } from '../content/chat';
import type { GameState } from './state';

/** Everything finished projects (and a few card choices) change, folded together. */
export interface Mods {
  tickets: Record<TicketCategory, number>;
  upkeep: number;
  throughput: number;
  outageLength: number;
  appGrowth: number;
  controls: Record<SecurityControl, boolean>;
}

export function computeMods(s: GameState): Mods {
  const m: Mods = {
    tickets: { password: 1, howto: 1, hardware: 1, network: 1, printer: 1, other: 1, onboarding: 1 },
    upkeep: 1,
    throughput: 1,
    outageLength: 1,
    appGrowth: 1,
    controls: { mfa: false, patching: false, backups: false, sso: false, training: !!s.flags.phish_training },
  };
  for (const p of PROJECTS) {
    if (!s.projects[p.id]?.done) continue;
    const e = p.effects;
    if (e.tickets) for (const [k, v] of Object.entries(e.tickets)) m.tickets[k as TicketCategory] *= v;
    if (e.upkeep) m.upkeep *= e.upkeep;
    if (e.throughput) m.throughput *= e.throughput;
    if (e.outageLength) m.outageLength *= e.outageLength;
    if (e.appGrowth) m.appGrowth *= e.appGrowth;
    if (e.control) m.controls[e.control] = true;
  }
  for (const id of s.requests.delivered) {
    const t = REQUEST[id]?.tickets;
    if (t) for (const [k, v] of Object.entries(t)) m.tickets[k as TicketCategory] *= v;
  }
  return m;
}

/** Growth multiplier from delivered department requests (D39): 0.3 = growth +30%. */
/** Days until breach fallout fades below 2% (D42). */
export function falloutDaysLeft(fallout: number): number {
  return fallout <= 0.02 ? 0 : Math.ceil(TIER1.falloutDecayDays * Math.log(fallout / 0.02));
}

export function enablementOf(s: GameState): number {
  return s.requests.delivered.reduce((a, id) => a + (REQUEST[id]?.boost ?? 0), 0);
}

/**
 * Derived rates: a pure function of state, used by the sim step AND the UI (so
 * the numbers the player sees are exactly the numbers the sim uses).
 */
export interface Rates {
  mods: Mods;
  categoryInflow: Record<Exclude<TicketCategory, 'onboarding'>, number>;
  onboardingPerDay: number;
  /** Tickets per day (people's problems), including onboarding. */
  inflowPerDay: number;
  playerCapacity: number;
  /** 0..1 share of your time left after meetings. */
  meetings: number;
  techCapacity: number;
  contractorCapacity: number;
  /** Everyone's work capacity in ticket-equivalents per day. */
  staffCapacity: number;
  /** Capacity spent on the active project. */
  projectCapacity: number;
  /** Upkeep the systems need (D35), in ticket-equivalents per day. */
  upkeepDemand: number;
  upkeepDone: number;
  /** Upkeep skipped because tickets came first: turns into tech debt and unpatched systems. */
  upkeepDeferred: number;
  /** Upkeep as a share of the team's non-project time. */
  upkeepShare: number;
  /** Ticket capacity after project work and upkeep are taken out. */
  capacityPerDay: number;
  projectActive: boolean;
  projectStaffDaysPerDay: number;
  /** Capacity spent on the department request in progress (its own lane, D39). */
  requestCapacity: number;
  requestActive: boolean;
  requestStaffDaysPerDay: number;
  /** Load: (tickets + upkeep) ÷ non-project capacity. */
  utilization: number;
  waitDays: number;
  /** The SLA the smoothed KPI is heading towards. */
  slaInstant: number;
  /** The CSAT the smoothed KPI is heading towards, and what it is made of. */
  csatTarget: number;
  csatParts: { label: string; value: number }[];
  deskCount: number;
  freeDesks: number;
  infraUsers: number;
  infraUtil: number;
  blocked: number;
  productivity: number;
  revenuePerDay: number;
  incomePerDay: number;
  salaryPerDay: number;
  contractorCostPerDay: number;
  opexPerDay: number;
  expensePerDay: number;
  health: number;
  growthPerDay: number;
  /** Why growth is what it is (positive growth only), for the headcount breakdown. */
  growthParts: { label: string; value: string; note?: string }[];
  /** Breach fallout right now (D42), 0–0.6. */
  fallout: number;
  /** Growth multiplier from delivered requests (D39). */
  enablement: number;
  hazardPerDay: number;
  burnoutPenalty: number;
  burnoutRecovery: number;
  itemsCsat: number;
  /** Use it or lose it (D36): budget above this is swept at quarter end. */
  carryoverCap: number;
  overCap: number;
  daysToQuarterEnd: number;
  /** Security (D37). */
  securityActive: boolean;
  incidentPerDay: number;
  /** 0–100: how much the controls cut the incident rate, versus none at all. */
  posture: number;
  incidentWeights: Record<string, number>;
}

export function computeRates(s: GameState): Rates {
  const T = TIER1;
  const H = s.company.headcount;
  const mods = computeMods(s);

  // ── demand (GDD §5.2) ──
  const debt = 1 + s.techDebt;
  const perUser = T.ticketsPerUserDay * debt;
  const categoryInflow = {} as Rates['categoryInflow'];
  let inflow = 0;
  for (const [cat, share] of Object.entries(T.ticketMix)) {
    const v = H * perUser * share * mods.tickets[cat as TicketCategory];
    categoryInflow[cat as keyof Rates['categoryInflow']] = v;
    inflow += v;
  }

  // ── slots ──
  let infraUsers = T.baseInfraUsers;
  let opex = 0;
  let burnoutRecovery = 0;
  let itemsCsat = 0;
  const desks: number[] = [];
  for (const itemId of Object.values(s.slots)) {
    if (!itemId) continue;
    const it = ITEM[itemId];
    opex += it.opexPerDay;
    if (it.infraUsers) infraUsers += it.infraUsers;
    if (it.deskEfficiency) desks.push(it.deskEfficiency);
    if (it.burnoutRecovery) burnoutRecovery = Math.max(burnoutRecovery, it.burnoutRecovery);
    if (it.csat) itemsCsat += it.csat;
  }
  if (!burnoutRecovery) burnoutRecovery = 0.6;
  desks.sort((a, b) => b - a);

  // ── capacity: project first, then upkeep, then tickets ──
  const burnoutPenalty = 1 - 0.4 * Math.min(1, Math.max(0, (s.burnout - 50) / 50));
  const meetings = Math.max(T.playerMeetingFloor, 1 - (H - T.startHeadcount) / T.playerMeetingSpan);
  const playerCapacity = T.playerTicketsPerDay * meetings * mods.throughput * burnoutPenalty;
  let techCapacity = 0;
  s.techs.forEach((_t, i) => (techCapacity += T.techTicketsPerDay * (desks[i] ?? 0.85) * mods.throughput * burnoutPenalty));
  const contractorCapacity = s.contractors.length * T.contractorTicketsPerDay;
  const staffCapacity = playerCapacity + techCapacity + contractorCapacity;
  const projectActive = !!s.activeProject;
  // Contractors work the queue; projects are done by your own people.
  const projectCapacity = projectActive ? (playerCapacity + techCapacity) * T.projectShare : 0;
  const projectStaffDaysPerDay = projectActive ? (1 + s.techs.length) * T.projectShare : 0;
  const requestActive = s.requests.active !== null;
  const requestCapacity = requestActive ? (playerCapacity + techCapacity) * T.requestShare : 0;
  const requestStaffDaysPerDay = requestActive ? (1 + s.techs.length) * T.requestShare : 0;
  const nonProject = Math.max(0.01, staffCapacity - projectCapacity - requestCapacity);

  const extraApps = Math.max(0, s.apps - T.upkeepFreeApps);
  const upkeepDemand = ((extraApps * extraApps) / T.upkeepScale) * debt * mods.upkeep;
  const upkeepDone = Math.min(upkeepDemand, nonProject * T.upkeepMaxShare);
  const upkeepDeferred = upkeepDemand - upkeepDone;
  const capacityPerDay = Math.max(0.01, nonProject - upkeepDone);

  // ── growth signal: hires need onboarding (computed from the same growth model) ──
  const outage = s.outage.remaining > 0;
  const blocked = Math.min(0.6, (s.backlog * 0.25) / Math.max(1, H));
  const moraleFactor = 0.92 + (0.16 * s.kpi.csat) / 100;
  const productivity = Math.min(1.1, Math.max(0.2, (1 - blocked) * (outage ? 0.35 : 1) * moraleFactor));
  const service = Math.min(T.maxHealth, Math.max(-0.5, (productivity - 0.75) / 0.2));
  const confFactor = 0.7 + (0.6 * s.confidence) / 100;
  const health = service > 0 ? service * confFactor : service;
  const enablement = enablementOf(s);
  const room = Math.max(0, 1 - H / T.capHeadcount);
  // Breach fallout (D42): customers who heard about a breach buy less, for a while.
  const fallout = s.security.fallout ?? 0;
  const trust = 1 - fallout;
  const growthPerDay = health >= 0 ? T.growthPerDay * health * (1 + enablement) * trust * H * room : T.growthPerDay * health * H;
  const growthParts = [
    { label: 'Base rate', value: `${(T.growthPerDay * 100).toFixed(2)}%/day`, note: 'per employee' },
    {
      label: 'IT service (productivity)',
      value: `×${service.toFixed(2)}`,
      note: service >= T.maxHealth - 0.001 ? 'maxed out' : service <= 0 ? 'shrinking: fix the queue' : `max ×${T.maxHealth}`,
    },
    { label: 'Board confidence', value: `×${confFactor.toFixed(2)}`, note: `at ${Math.round(s.confidence)}` },
    { label: 'Business enablement', value: `×${(1 + enablement).toFixed(2)}`, note: `${s.requests.delivered.length} request${s.requests.delivered.length === 1 ? '' : 's'} delivered` },
    ...(s.flags.secAct || fallout > 0
      ? [{ label: 'Customer trust', value: `×${trust.toFixed(2)}`, note: fallout > 0.005 ? `after a breach · fading (${falloutDaysLeft(fallout)} days)` : 'no recent breach' }]
      : []),
    { label: 'Room to grow', value: `×${room.toFixed(2)}`, note: `of ${T.capHeadcount}` },
  ];
  const onboardingPerDay = Math.max(0, growthPerDay) * T.onboardingTicketsPerHire * mods.tickets.onboarding;
  inflow += onboardingPerDay;

  const utilization = (inflow + upkeepDemand) / nonProject;
  const waitDays = s.backlog / capacityPerDay;
  const slaInstant = 1 / (1 + Math.pow(waitDays / T.slaTargetDays, 2));

  // ── CSAT target (GDD §5.2): users are never 100% happy; ~85 is a great department ──
  const upTerm = Math.min(1, Math.max(-1, (s.kpi.uptime - 0.95) / 0.05));
  const csatParts = [
    { label: 'Baseline', value: 15 },
    { label: 'Service level (SLA)', value: 60 * s.kpi.sla },
    { label: 'Uptime', value: 10 * upTerm },
    { label: 'Tech debt friction', value: -25 * s.techDebt },
    { label: 'Office perks', value: itemsCsat },
    { label: 'Recent events (fading)', value: s.kpi.csatBonus },
  ];
  const csatTarget = Math.min(100, Math.max(0, csatParts.reduce((a, p) => a + p.value, 0)));

  // ── infrastructure (GDD §5.3) ──
  const infraUtil = H / infraUsers;
  const over = infraUtil <= 0.8 ? 1 : Math.min(60, 1 + 10 * Math.pow((infraUtil - 0.8) / 0.2, 2));
  const hazardPerDay = outage ? 0 : T.outageHazardPerDay * debt * over;

  // ── money (GDD §5.7) ──
  // Enabled teams sell more: delivered requests lift revenue per head too (D39), and with it IT's budget.
  const revenuePerHead = T.revenuePerEmployeeDay * (1 + T.requestRevenueShare * enablement);
  const revenuePerDay = H * revenuePerHead * productivity;
  const incomePerDay = revenuePerDay * T.itShare * s.confidenceMult;
  const salaryPerDay = s.techs.length * T.techSalaryPerDay;
  const contractorCostPerDay = s.contractors.length * T.contractorPerDay;
  const expensePerDay = salaryPerDay + contractorCostPerDay + opex;
  // The cap uses the budgeted income (no productivity swings), so an outage on the last day doesn't shrink it.
  const budgetedIncome = H * revenuePerHead * T.itShare * s.confidenceMult;
  const carryoverCap = Math.max(T.carryoverFloor, T.carryoverDays * budgetedIncome);
  const overCap = Math.max(0, s.budget - carryoverCap);
  const daysToQuarterEnd = Math.max(0, s.qbr.next - s.day);

  // ── security (GDD §5.4, D37): posture = how much your controls cut the incident rate ──
  const securityActive = !!s.flags.secAct;
  const deferredShare = upkeepDemand > 0 ? upkeepDeferred / upkeepDemand : 0;
  const incidentWeights: Record<string, number> = {};
  let wNow = 0;
  let wBare = 0;
  for (const c of SECURITY_CARDS) {
    const sec = c.security!;
    if ((c.minHeadcount ?? 0) > H) continue;
    let w = sec.weight * (sec.perApp ? s.apps / 30 : 1);
    wBare += w;
    for (const [ctl, cut] of Object.entries(sec.cut)) if (mods.controls[ctl as SecurityControl]) w *= cut!;
    if (sec.patchLag) w *= 1 + 2 * deferredShare;
    incidentWeights[c.id] = w;
    wNow += w;
  }
  const posture = wBare > 0 ? Math.min(100, Math.max(0, 100 * (1 - wNow / wBare))) : 0;
  const incidentPerDay = securityActive ? T.incidentBase * (H / 40) * wNow * debt : 0;

  return {
    mods, categoryInflow, onboardingPerDay, inflowPerDay: inflow, playerCapacity, meetings, techCapacity,
    contractorCapacity, staffCapacity, projectCapacity, upkeepDemand, upkeepDone, upkeepDeferred,
    upkeepShare: upkeepDemand / nonProject, capacityPerDay, projectActive, projectStaffDaysPerDay, requestCapacity, requestActive,
    requestStaffDaysPerDay, utilization,
    waitDays, slaInstant, csatTarget, csatParts, deskCount: desks.length, freeDesks: desks.length - s.techs.length,
    infraUsers, infraUtil, blocked, productivity, revenuePerDay, incomePerDay, salaryPerDay, contractorCostPerDay,
    opexPerDay: opex, expensePerDay, health, growthPerDay, growthParts,
    fallout, enablement, hazardPerDay, burnoutPenalty, burnoutRecovery, itemsCsat,
    carryoverCap, overCap, daysToQuarterEnd, securityActive, incidentPerDay, posture, incidentWeights,
  };
}
