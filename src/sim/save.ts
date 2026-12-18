import { SAVE_VERSION, type GameState } from './state';

/** Versioned saves with ordered migrations (TECH §6). */
export const SAVE_KEY = 'infotech.save';

interface SaveFile {
  v: number;
  savedAt: number;
  state: GameState;
}

/** migrations[n] upgrades a version-n state to version n+1. */
const migrations: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {};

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
  const state = st as unknown as GameState;
  state.v = SAVE_VERSION;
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
