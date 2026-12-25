import type { SlotType } from './items';
import type { SecurityControl } from './projects';

/**
 * Tier parameters (GDD §5, §6). Every number here is (tune): first guesses that the
 * balance bot (ROADMAP M4) will replace. Time unit: game days (1 day = 6 s at 1×).
 */
export const TIME = {
  secondsPerDay: 6,
  daysPerQuarter: 90,
  /** Fixed sim step in game days (TECH §4). */
  dt: 0.05,
  offlineEfficiency: 0.2,
  offlineCapHours: 12,
  /** Time away never simulates more than this many game days (R1): at most one board review, never a collapse. */
  offlineMaxDays: 30,
  /** At most this many decisions get their default answer while you're away (R1). */
  offlineMaxCards: 3,
};

export const TIER1 = {
  name: 'Pivotly',
  tagline: 'A startup on its 4th pivot (currently: AI for pet food)',
  startHeadcount: 12,
  /** Slice milestone ("Series A"). The full tier-1 target (150) arrives in M3. */
  milestoneHeadcount: 60,
  capHeadcount: 195,
  growthPerDay: 0.0065,
  maxHealth: 1.25,
  revenuePerEmployeeDay: 400,
  /** Commonly quoted rule of thumb is 3–5% of revenue (GDD §5.7; unverified). */
  itShare: 0.04,
  startBudget: 5000,
  startConfidence: 55,
  startTechDebt: 0.1,
  /** Users "The Server" under your desk can carry. */
  baseInfraUsers: 30,

  /** Chaotic startup: 1.5 tickets/user/month (benchmarks: 0.17–1.38; GDD §5.2). */
  ticketsPerUserDay: 1.5 / 30,
  /** ≈1 tech-day per new hire when nothing is automated (laptop, accounts, access). */
  onboardingTicketsPerHire: 5,
  ticketMix: { password: 0.3, howto: 0.25, hardware: 0.15, network: 0.1, printer: 0.05, other: 0.15 },

  /** You, the IT manager: passive tickets/day (you also do everything else). */
  playerTicketsPerDay: 2,
  /** Your ticket time shrinks as the company grows: meetings scale with headcount. */
  playerMeetingFloor: 0.35,
  playerMeetingSpan: 100,
  techTicketsPerDay: 5,
  /** Fully-loaded cost (~$80k/yr). */
  techSalaryPerDay: 220,
  hireFee: 1500,
  focusMax: 6,
  focusRegenPerDay: 1,

  slaTargetDays: 1,
  projectShare: 0.35,

  outageHazardPerDay: 0.006,
  /** No random outages in the first minute at 1×: a new player can't have done anything about one yet. */
  outageGraceDays: 10,
  outageDays: 0.5,
  outageTicketStorm: 0.3,

  qbrTargets: { sla: 0.8, uptime: 0.98, csat: 60 },

  // ── growth breeds complexity (D35) ──
  /** Apps and systems the company runs at the start (email, chat, CRM, payroll…). */
  appsStart: 7,
  /** New apps per new employee. Okta's Businesses at Work 2025: ~71 apps on average below 2,000 employees. */
  appsPerHire: 0.6,
  /**
   * Upkeep ("keeping the lights on": patching, accounts, licences, integrations) in
   * ticket-equivalents per day = (apps − upkeepFreeApps)² ÷ upkeepScale × (1 + tech debt).
   * Quadratic because every new system has to work with the others; the first few (email,
   * chat, files) are SaaS that mostly run themselves. A model, not a sourced figure.
   */
  upkeepFreeApps: 5,
  upkeepScale: 80,
  /** Urgent beats important: at most this share of non-project time goes to upkeep. The rest is skipped. */
  upkeepMaxShare: 0.6,
  /** Tech debt per day for each ticket-equivalent of upkeep skipped. */
  deferredDebtPerDay: 0.002,

  // ── contractors (an expensive, flexible bridge) ──
  contractorPerDay: 400,
  contractorTicketsPerDay: 4,
  contractorDays: 30,
  contractorMax: 2,

  // ── use it or lose it (D36) ──
  /** At quarter end Finance sweeps any IT budget above max(floor, N days of income). */
  carryoverFloor: 6000,
  carryoverDays: 20,
  sweepWarnDays: 10,

  // ── security, the second act (D37) ──
  securityActHeadcount: 30,
  /** Incidents/day per unit of exposure and threat weight, before controls. */
  incidentBase: 0.012,
  /**
   * Board security ask (D43): the cyber insurer's renewal questionnaire, relayed by the board.
   * Scored at a review given at least `boardAskNoticeDays` of notice; it gets longer each time you meet it.
   */
  boardAsks: [
    ['mfa', 'backups'],
    ['mfa', 'backups', 'patching'],
    ['mfa', 'backups', 'patching', 'sso'],
  ] as SecurityControl[][],
  boardAskNoticeDays: 45,
  /** Breach fallout (D42): growth × (1 − fallout); fallout decays with this time constant (days) up to this cap. */
  falloutDecayDays: 30,
  falloutMax: 0.6,

  // ── department requests (D39): IT as the growth engine ──
  requestStartHeadcount: 16,
  /** Days between new requests: min + random × spread. */
  requestEveryDays: 14,
  requestEverySpread: 10,
  requestMaxOpen: 3,
  /** Share of your own team's time a request in progress takes (its own lane, next to projects). */
  requestShare: 0.25,
  /** Delivered requests also lift revenue per employee by this share of their growth boost. */
  requestRevenueShare: 0.5,
  /** Days a request waits before the department gives up and buys its own (shadow IT). */
  requestLapseDays: 45,
  /** Costs are quoted at 30 employees and scale with headcount from there. */
  requestCostHeadcount: 30,
  requestDeliverConfidence: 2,
  requestDeclineConfidence: -1,
  requestLapseConfidence: -3,

  // ── IT area expansion (D40) ──
  annexCost: 7500,
};

export interface SlotSpec {
  id: string;
  type: SlotType;
  label: string;
  initial: string | null;
  /** Locked until this flag is set (e.g. the IT area expansion). */
  requires?: string;
}

/** Slots the tier-1 office offers. The scene layout must place every one of these. */
export const TIER1_SLOTS: SlotSpec[] = [
  { id: 'it_desk_1', type: 'it_desk', label: 'IT desk 1', initial: null },
  { id: 'it_desk_2', type: 'it_desk', label: 'IT desk 2', initial: null },
  { id: 'it_desk_3', type: 'it_desk', label: 'IT desk 3', initial: null },
  { id: 'it_desk_4', type: 'it_desk', label: 'IT desk 4 (annex)', initial: null, requires: 'annex' },
  { id: 'it_desk_5', type: 'it_desk', label: 'IT desk 5 (annex)', initial: null, requires: 'annex' },
  { id: 'it_desk_6', type: 'it_desk', label: 'IT desk 6 (annex)', initial: null, requires: 'annex' },
  { id: 'rack_1', type: 'rack', label: 'Server closet: rack slot 1', initial: null },
  { id: 'rack_2', type: 'rack', label: 'Server closet: rack slot 2', initial: null },
  { id: 'utility_kitchen', type: 'utility', label: 'Kitchen: coffee', initial: 'drip_coffee' },
];
