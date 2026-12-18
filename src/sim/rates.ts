import { TIER1 } from '../content/company';
import { ITEM } from '../content/items';
import type { TicketCategory } from '../content/chat';
import type { GameState } from './state';

/**
 * Derived rates: a pure function of state, used by the sim step AND the UI (so
 * the numbers the player sees are exactly the numbers the sim uses).
 */
export interface Rates {
  categoryInflow: Record<Exclude<TicketCategory, 'onboarding'>, number>;
  onboardingPerDay: number;
  inflowPerDay: number;
  playerCapacity: number;
  /** 0..1 share of your time left after meetings. */
  meetings: number;
  techCapacity: number;
  /** Ticket capacity after project work is taken out. */
  capacityPerDay: number;
  projectActive: boolean;
  projectStaffDaysPerDay: number;
  utilization: number;
  waitDays: number;
  slaInstant: number;
  deskCount: number;
  freeDesks: number;
  infraUsers: number;
  infraUtil: number;
  blocked: number;
  productivity: number;
  revenuePerDay: number;
  incomePerDay: number;
  salaryPerDay: number;
  opexPerDay: number;
  expensePerDay: number;
  health: number;
  growthPerDay: number;
  hazardPerDay: number;
  burnoutPenalty: number;
  burnoutRecovery: number;
  itemsCsat: number;
}

export function computeRates(s: GameState): Rates {
  const T = TIER1;
  const H = s.company.headcount;
  const done = (id: string) => s.projects[id]?.done ?? false;

  // ── demand (GDD §5.2) ──
  const mods: Record<string, number> = { password: 1, howto: 1, hardware: 1, network: 1, printer: 1, other: 1 };
  if (done('kb')) mods.howto *= 0.7;
  if (done('sspr')) mods.password *= 0.2;
  if (done('image')) mods.hardware *= 0.75;
  const debt = 1 + s.techDebt;
  const perUser = T.ticketsPerUserDay * debt;
  const categoryInflow = {} as Rates['categoryInflow'];
  let inflow = 0;
  for (const [cat, share] of Object.entries(T.ticketMix)) {
    const v = H * perUser * share * mods[cat];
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

  // ── capacity ──
  const burnoutPenalty = 1 - 0.4 * Math.min(1, Math.max(0, (s.burnout - 50) / 50));
  const scripts = done('scripts') ? 1.2 : 1;
  const meetings = Math.max(T.playerMeetingFloor, 1 - (H - T.startHeadcount) / T.playerMeetingSpan);
  const playerCapacity = T.playerTicketsPerDay * meetings * scripts * burnoutPenalty;
  let techCapacity = 0;
  s.techs.forEach((_t, i) => (techCapacity += T.techTicketsPerDay * (desks[i] ?? 0.85) * scripts * burnoutPenalty));
  const projectActive = !!s.activeProject;
  const share = projectActive ? T.projectShare : 0;
  const capacityPerDay = (playerCapacity + techCapacity) * (1 - share);
  const projectStaffDaysPerDay = projectActive ? (1 + s.techs.length) * T.projectShare : 0;

  // ── growth signal: hires need onboarding (computed from the same growth model) ──
  const outage = s.outage.remaining > 0;
  const blocked = Math.min(0.6, (s.backlog * 0.25) / Math.max(1, H));
  const moraleFactor = 0.92 + (0.16 * s.kpi.csat) / 100;
  const productivity = Math.min(1.1, Math.max(0.2, (1 - blocked) * (outage ? 0.35 : 1) * moraleFactor));
  let health = Math.min(T.maxHealth, Math.max(-0.5, (productivity - 0.75) / 0.2));
  if (health > 0) health *= 0.7 + (0.6 * s.confidence) / 100;
  const growthPerDay =
    health >= 0 ? T.growthPerDay * health * H * Math.max(0, 1 - H / T.capHeadcount) : T.growthPerDay * health * H;
  const onboardMod = done('image') ? 0.6 : 1;
  const onboardingPerDay = Math.max(0, growthPerDay) * T.onboardingTicketsPerHire * onboardMod;
  inflow += onboardingPerDay;

  const utilization = inflow / Math.max(0.01, capacityPerDay);
  const waitDays = s.backlog / Math.max(0.01, capacityPerDay);
  const slaInstant = 1 / (1 + Math.pow(waitDays / T.slaTargetDays, 2));

  // ── infrastructure (GDD §5.3) ──
  const infraUtil = H / infraUsers;
  const over = infraUtil <= 0.8 ? 1 : Math.min(60, 1 + 10 * Math.pow((infraUtil - 0.8) / 0.2, 2));
  const hazardPerDay = outage ? 0 : T.outageHazardPerDay * debt * over;

  // ── money (GDD §5.7) ──
  const revenuePerDay = H * T.revenuePerEmployeeDay * productivity;
  const incomePerDay = revenuePerDay * T.itShare * s.confidenceMult;
  const salaryPerDay = s.techs.length * T.techSalaryPerDay;
  const expensePerDay = salaryPerDay + opex;

  return {
    categoryInflow, onboardingPerDay, inflowPerDay: inflow, playerCapacity, meetings, techCapacity, capacityPerDay,
    projectActive, projectStaffDaysPerDay, utilization, waitDays, slaInstant,
    deskCount: desks.length, freeDesks: desks.length - s.techs.length, infraUsers, infraUtil,
    blocked, productivity, revenuePerDay, incomePerDay, salaryPerDay, opexPerDay: opex, expensePerDay,
    health, growthPerDay, hazardPerDay, burnoutPenalty, burnoutRecovery, itemsCsat,
  };
}
