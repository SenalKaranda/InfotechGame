import { TIER1, TIER1_SLOTS, TIME } from '../content/company';
import { PROJECTS } from '../content/projects';
import { computeRates } from './rates';
import { newGame, SAVE_VERSION, type GameState, type Mode } from './state';
import { step } from './step';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);

/** Fill in anything a save is missing from a fresh game (R18), so new content never crashes an old save. Never overwrites. */
function fillMissing(tpl: Obj, val: Obj): void {
  for (const k of Object.keys(tpl)) {
    if (val[k] === undefined) val[k] = structuredClone(tpl[k]);
    else if (isObj(tpl[k]) && isObj(val[k])) fillMissing(tpl[k] as Obj, val[k] as Obj);
  }
}

/** Shape check against a fresh game (R2): every known field must have the right type. Returns the first bad path. */
function shapeError(tpl: unknown, val: unknown, path: string, depth: number): string | null {
  if (tpl === null) return null; // nullable fields (the open card, a pending review) hold null or an object
  if (val === null && typeof tpl === 'string') return null; // e.g. an emptied slot
  if (Array.isArray(tpl)) return Array.isArray(val) ? null : path;
  if (typeof tpl !== typeof val || val === null || (typeof val === 'number' && !Number.isFinite(val))) return path;
  if (isObj(tpl) && depth > 0) {
    for (const k of Object.keys(tpl)) {
      const e = shapeError(tpl[k], (val as Obj)[k], `${path}.${k}`, depth - 1);
      if (e) return e;
    }
  }
  return null;
}

/** Versioned saves with ordered migrations (TECH §6). */
export const SAVE_KEY = 'infotech.save';

interface SaveFile {
  v: number;
  savedAt: number;
  state: GameState;
}

/** migrations[n] upgrades a version-n state to version n+1. */
const migrations: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {
  // v2: complexity, use-it-or-lose-it, security, contractors (D35–D37), and new projects.
  1: (st) => {
    const headcount = (st.company as { headcount: number }).headcount;
    const projects = st.projects as Record<string, { progress: number; done: boolean }>;
    for (const p of PROJECTS) projects[p.id] ??= { progress: 0, done: false };
    return {
      ...st,
      contractors: [],
      nextContractorId: 1,
      apps: TIER1.appsStart + TIER1.appsPerHire * Math.max(0, headcount - TIER1.startHeadcount),
      security: { incidents: 0, majorThisQuarter: 0 },
      fiscal: { warnedFor: -1, sweptTotal: 0 },
    };
  },
  // v3: department requests (D39) and the IT area expansion (D40).
  2: (st) => {
    const slots = st.slots as Record<string, string | null>;
    for (const sl of TIER1_SLOTS) if (!(sl.id in slots)) slots[sl.id] = sl.initial;
    return { ...st, requests: { open: [], active: null, nextUid: 1, nextAt: (st.day as number) + 5, delivered: [], refused: [] } };
  },
  // v4: breach fallout (D42).
  3: (st) => ({ ...st, security: { ...(st.security as object), fallout: 0 } }),
  // v5: the board's security ask (D43). A save already in the security act gets a fresh ask, due in two reviews.
  4: (st) => {
    const secAct = !!(st.flags as Record<string, boolean>).secAct;
    const next = (st.qbr as { next: number }).next;
    return { ...st, security: { ...(st.security as object), ask: secAct ? 0 : -1, askDue: secAct ? next + TIME.daysPerQuarter : 0 } };
  },
};

export function serialize(s: GameState, now = Date.now()): string {
  s.lastSavedAt = now;
  const file: SaveFile = { v: SAVE_VERSION, savedAt: now, state: s };
  return JSON.stringify(file);
}

export function deserialize(json: string): { state: GameState; savedAt: number } {
  const file = JSON.parse(json) as SaveFile;
  if (!file || typeof file !== 'object' || typeof file.v !== 'number' || !file.state) throw new Error('Not an Infotech save.');
  let st = file.state as unknown as Record<string, unknown>;
  for (let v = file.v; v < SAVE_VERSION; v++) {
    const m = migrations[v];
    if (!m) throw new Error(`No migration from save version ${v}.`);
    st = m(st);
  }
  if (file.v > SAVE_VERSION) throw new Error('This save is from a newer version of the game.');
  // R2: check the save before anything uses it. A save that fails here never replaces a good one.
  const core = st as Obj;
  if (typeof core.day !== 'number' || !isObj(core.company) || !isObj(core.flags) || typeof core.budget !== 'number') throw new Error('Not an Infotech save.');
  const tpl = newGame(1, (core.mode as Mode) ?? 'standard') as unknown as Obj;
  fillMissing(tpl, core);
  const bad = shapeError(tpl, core, 'state', 3);
  if (bad) throw new Error(`This save is damaged (${bad}).`);
  const state = st as unknown as GameState;
  state.v = SAVE_VERSION;
  try {
    computeRates(state);
    step(structuredClone(state), TIME.dt, []);
  } catch (e) {
    throw new Error(`This save is damaged (${(e as Error).message}).`);
  }
  return { state, savedAt: file.savedAt };
}

export function exportString(s: GameState): string {
  const bytes = new TextEncoder().encode(serialize(s));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

export function importString(b64: string): GameState {
  const bin = atob(b64.trim());
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return deserialize(new TextDecoder().decode(bytes)).state;
}
