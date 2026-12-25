import { TIER1, TIER1_SLOTS, TIME } from '../content/company';
import { PROJECTS, type SecurityControl } from '../content/projects';

/** The whole game is one JSON-safe object (TECH §4): no classes, maps or functions. */
export const SAVE_VERSION = 5;

export type Mode = 'standard' | 'challenge' | 'hardcore';

export interface Tech {
  id: number;
  name: string;
}

/** Remote contractor: capacity without a desk, at a premium, for a fixed term. */
export interface Contractor {
  id: number;
  name: string;
  until: number;
}

/** A department request waiting on IT (D39). One at a time runs in its own lane (`requests.active`). */
export interface OpenRequest {
  uid: number;
  id: string;
  /** Price quoted when it arrived (scales with headcount). */
  cost: number;
  arrived: number;
  /** The department gives up on this day unless the work has started. */
  expires: number;
  progress: number;
}

export interface ChatMsg {
  day: number;
  from: string;
  text: string;
  kind: 'ticket' | 'ceo' | 'it' | 'system' | 'outage' | 'board' | 'request';
}

export interface ActiveCard {
  id: string;
  deadline: number;
}

export interface QbrResult {
  day: number;
  quarter: number;
  sla: number;
  uptime: number;
  csat: number;
  budget: number;
  /** `security` only exists once the security act has started (D37); `controls` once the board's ask is due (D43). */
  met: { sla: boolean; uptime: boolean; csat: boolean; budget: boolean; security?: boolean; controls?: boolean };
  /** The insurer's list the board checked at this review (D43), and how many were in place. */
  asked?: SecurityControl[];
  askedDone?: number;
  /** Major security incidents this quarter. */
  incidents?: number;
  /** Unspent budget Finance took back at quarter end (D36). */
  swept?: number;
  targets: { sla: number; uptime: number; csat: number };
  choice?: 'honest' | 'spin';
  comment?: string;
  confidenceAfter?: number;
}

export interface ProjectState {
  progress: number;
  done: boolean;
}

export interface GameState {
  v: number;
  mode: Mode;
  seed: number;
  rng: number;
  day: number;
  speed: number;
  company: { name: string; headcount: number; peakHeadcount: number };
  budget: number;
  confidence: number;
  confidenceMult: number;
  backlog: number;
  createdTotal: number;
  resolvedTotal: number;
  /** Fractional accumulators so visuals/chat fire once per whole ticket. */
  acc: { created: number; resolved: number };
  kpi: { sla: number; csat: number; csatBonus: number; uptime: number };
  techs: Tech[];
  nextTechId: number;
  contractors: Contractor[];
  nextContractorId: number;
  /** Apps and systems the company runs (D35). */
  apps: number;
  /**
   * fallout (D42): 0–0.6, growth × (1 − fallout) while customers remember a breach.
   * ask (D43): index into TIER1.boardAsks, −1 before the security act; askDue: the review day that checks it.
   */
  security: { incidents: number; majorThisQuarter: number; fallout: number; ask: number; askDue: number };
  fiscal: { warnedFor: number; sweptTotal: number };
  /** Department requests (D39): delivered ones make the company grow faster. */
  requests: { open: OpenRequest[]; active: number | null; nextUid: number; nextAt: number; delivered: string[]; refused: string[] };
  burnout: number;
  focus: number;
  slots: Record<string, string | null>;
  projects: Record<string, ProjectState>;
  activeProject: string | null;
  automation: number;
  techDebt: number;
  integrity: number;
  outage: { remaining: number; count: number };
  card: ActiveCard | null;
  cardCooldowns: Record<string, number>;
  cardLog: { day: number; id: string; option: string; result: string; auto: boolean }[];
  qbr: { next: number; pending: (QbrResult & { deadline: number }) | null; targets: { sla: number; uptime: number; csat: number }; history: QbrResult[] };
  chat: ChatMsg[];
  /** Last-used line index per pool, to avoid immediate repeats (GDD §16). */
  lineMemory: Record<string, number>;
  flags: Record<string, boolean>;
  lastSavedAt: number;
}

export function newGame(seed = (Date.now() % 2147483647) | 0, mode: Mode = 'standard'): GameState {
  const slots: Record<string, string | null> = {};
  for (const s of TIER1_SLOTS) slots[s.id] = s.initial;
  const projects: Record<string, ProjectState> = {};
  for (const p of PROJECTS) projects[p.id] = { progress: 0, done: false };
  return {
    v: SAVE_VERSION,
    mode,
    seed,
    rng: seed >>> 0,
    day: 0,
    speed: 1,
    company: { name: TIER1.name, headcount: TIER1.startHeadcount, peakHeadcount: TIER1.startHeadcount },
    budget: TIER1.startBudget,
    confidence: TIER1.startConfidence,
    confidenceMult: 0.7 + (0.6 * TIER1.startConfidence) / 100,
    backlog: 1,
    createdTotal: 0,
    resolvedTotal: 0,
    acc: { created: 0, resolved: 0 },
    kpi: { sla: 0.9, csat: 55, csatBonus: 0, uptime: 0.995 },
    techs: [],
    nextTechId: 1,
    contractors: [],
    nextContractorId: 1,
    apps: TIER1.appsStart,
    security: { incidents: 0, majorThisQuarter: 0, fallout: 0, ask: -1, askDue: 0 },
    fiscal: { warnedFor: -1, sweptTotal: 0 },
    requests: { open: [], active: null, nextUid: 1, nextAt: 0, delivered: [], refused: [] },
    burnout: 10,
    focus: TIER1.focusMax,
    slots,
    projects,
    activeProject: null,
    automation: 0,
    techDebt: TIER1.startTechDebt,
    integrity: 0,
    outage: { remaining: 0, count: 0 },
    card: null,
    cardCooldowns: {},
    cardLog: [],
    qbr: { next: TIME.daysPerQuarter, pending: null, targets: { ...TIER1.qbrTargets }, history: [] },
    chat: [],
    lineMemory: {},
    flags: {},
    lastSavedAt: 0,
  };
}

/** The request your team is working on, if any. */
export function activeRequest(s: GameState): OpenRequest | null {
  const uid = s.requests.active;
  return uid === null ? null : (s.requests.open.find((r) => r.uid === uid) ?? null);
}

/** Deterministic PRNG (mulberry32) whose state lives inside GameState. */
export function random(s: GameState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function pickLine(s: GameState, key: string, pool: string[]): string {
  if (pool.length === 1) return pool[0];
  const last = s.lineMemory[key] ?? -1;
  let i = Math.floor(random(s) * pool.length);
  if (i === last) i = (i + 1 + Math.floor(random(s) * (pool.length - 1))) % pool.length;
  s.lineMemory[key] = i;
  return pool[i];
}

export function calendar(day: number): { year: number; quarter: number; dayOfQuarter: number } {
  const q = Math.floor(day / TIME.daysPerQuarter);
  return { year: Math.floor(q / 4) + 1, quarter: (q % 4) + 1, dayOfQuarter: Math.floor(day % TIME.daysPerQuarter) + 1 };
}
