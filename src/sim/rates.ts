import { TIER1 } from '../content/company';
import { SECURITY_CARDS } from '../content/events';
import { ITEM } from '../content/items';
import { PROJECTS, type SecurityControl } from '../content/projects';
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
  return m;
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
  const nonProject = Math.max(0.01, staffCapacity - projectCapacity);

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
  let health = Math.min(T.maxHealth, Math.max(-0.5, (productivity - 0.75) / 0.2));
  if (health > 0) health *= 0.7 + (0.6 * s.confidence) / 100;
  const growthPerDay =
    health >= 0 ? T.growthPerDay * health * H * Math.max(0, 1 - H / T.capHeadcount) : T.growthPerDay * health * H;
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
  const revenuePerDay = H * T.revenuePerEmployeeDay * productivity;
  const incomePerDay = revenuePerDay * T.itShare * s.confidenceMult;
  const salaryPerDay = s.techs.length * T.techSalaryPerDay;
  const contractorCostPerDay = s.contractors.length * T.contractorPerDay;
  const expensePerDay = salaryPerDay + contractorCostPerDay + opex;
  // The cap uses the budgeted income (no productivity swings), so an outage on the last day doesn't shrink it.
  const budgetedIncome = H * T.revenuePerEmployeeDay * T.itShare * s.confidenceMult;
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
    upkeepShare: upkeepDemand / nonProject, capacityPerDay, projectActive, projectStaffDaysPerDay, utilization,
    waitDays, slaInstant, csatTarget, csatParts, deskCount: desks.length, freeDesks: desks.length - s.techs.length,
    infraUsers, infraUtil, blocked, productivity, revenuePerDay, incomePerDay, salaryPerDay, contractorCostPerDay,
    opexPerDay: opex, expensePerDay, health, growthPerDay, hazardPerDay, burnoutPenalty, burnoutRecovery, itemsCsat,
    carryoverCap, overCap, daysToQuarterEnd, securityActive, incidentPerDay, posture, incidentWeights,
  };
}
