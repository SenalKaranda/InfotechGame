import { TIME } from '../content/company';
import { catchUp, type OfflineReport } from '../sim/offline';
import { computeRates, type Rates } from '../sim/rates';
import { deserialize, SAVE_KEY, serialize } from '../sim/save';
import { newGame, type GameState, type Mode } from '../sim/state';
import { applyCommand, step, type Command, type SimEvent } from '../sim/step';
import { store } from './storage';

export type EventListener = (events: SimEvent[]) => void;
export type LoadProblem = { kind: 'backup' | 'fresh'; message: string };
const BAK = `${SAVE_KEY}.bak`;

/**
 * Runtime wrapper around the pure sim: fixed-step clock, commands, autosave,
 * offline catch-up. The UI and the 3D view only ever read `state` and send commands.
 */
export class Game {
  state: GameState;
  rates: Rates;
  offlineReport: OfflineReport | null = null;
  /** Set when the save couldn't be loaded and a backup or a fresh game was used instead (R2). */
  loadProblem: LoadProblem | null = null;
  isNew = false;
  private acc = 0;
  private listeners: EventListener[] = [];
  private offlineListeners: ((r: OfflineReport) => void)[] = [];
  /** Full-screen screens that stop the clock while open (R5). */
  private holds = new Set<string>();
  private saveTimer = 0;
  private pending: SimEvent[] = [];

  constructor(private storage: Storage | null = store) {
    const loaded = this.load();
    if (loaded) {
      this.state = loaded.state;
      // No catch-up for a save that never got past the welcome screen.
      if (this.state.flags.welcomed) {
        const away = (Date.now() - loaded.savedAt) / 1000;
        this.offlineReport = catchUp(this.state, away);
      }
    } else {
      this.state = newGame();
      this.isNew = true;
    }
    this.rates = computeRates(this.state);
  }

  private load(): { state: GameState; savedAt: number } | null {
    const raw = this.storage?.getItem(SAVE_KEY);
    if (!raw) return null;
    try {
      const ok = deserialize(raw);
      this.storage?.setItem(BAK, raw); // it loaded, so it's the last good save
      return ok;
    } catch (e) {
      // Keep the broken save for bug reports instead of silently overwriting it, then try the backup.
      this.storage?.setItem(`${SAVE_KEY}.corrupt`, raw);
      console.error('Save could not be loaded.', e);
      const bak = this.storage?.getItem(BAK);
      if (bak) {
        try {
          const ok = deserialize(bak);
          this.loadProblem = { kind: 'backup', message: (e as Error).message };
          return ok;
        } catch {
          /* fall through to a fresh game */
        }
      }
      this.loadProblem = { kind: 'fresh', message: (e as Error).message };
      return null;
    }
  }

  save(): void {
    try {
      this.storage?.setItem(SAVE_KEY, serialize(this.state));
    } catch (e) {
      console.error('Save failed', e);
    }
  }

  reset(mode: Mode = 'standard'): void {
    // The run being replaced becomes the backup (the save a damaged load falls back to).
    this.save();
    const prev = this.storage?.getItem(SAVE_KEY);
    if (prev) this.storage?.setItem(BAK, prev);
    this.state = newGame(undefined, mode);
    this.rates = computeRates(this.state);
    this.offlineReport = null;
    this.save();
  }

  /** Swap in an imported game. Everything that can fail happens before the current game is touched (R2). */
  replaceState(s: GameState): void {
    const rates = computeRates(s);
    const prev = this.storage?.getItem(SAVE_KEY);
    if (prev) this.storage?.setItem(BAK, prev);
    this.state = s;
    this.rates = rates;
    this.save();
  }

  /** Stop the clock while a full-screen screen is open (R5). */
  hold(id: string, on: boolean): void {
    if (on) this.holds.add(id);
    else this.holds.delete(id);
  }

  get held(): boolean {
    return this.holds.size > 0;
  }

  onOffline(fn: (r: OfflineReport) => void): void {
    this.offlineListeners.push(fn);
  }

  /**
   * The tab was hidden for a while (R4a). Browsers stop animation frames in hidden tabs,
   * so run the time through the same capped catch-up as being away.
   */
  resume(awaySeconds: number): OfflineReport | null {
    const s = this.state;
    if (!s.flags.welcomed || s.speed === 0 || this.held) return null;
    const rep = catchUp(s, awaySeconds);
    if (!rep) return null;
    this.acc = 0;
    this.rates = computeRates(s);
    this.save();
    for (const f of this.offlineListeners) f(rep);
    return rep;
  }

  onEvents(fn: EventListener): void {
    this.listeners.push(fn);
  }

  command(c: Command): void {
    const out: SimEvent[] = [];
    applyCommand(this.state, c, out);
    this.rates = computeRates(this.state);
    this.emit(out);
  }

  private emit(events: SimEvent[]): void {
    if (!events.length) return;
    for (const l of this.listeners) l(events);
  }

  /** Advance by real seconds. */
  tick(realDt: number): void {
    const s = this.state;
    if (this.held) return;
    this.acc += (realDt * s.speed) / TIME.secondsPerDay;
    let steps = 0;
    this.pending.length = 0;
    while (this.acc >= TIME.dt && steps < 200) {
      step(s, TIME.dt, this.pending);
      this.acc -= TIME.dt;
      steps++;
    }
    if (steps >= 200) this.acc = 0; // tab was asleep: don't spiral
    if (steps) {
      this.rates = computeRates(s);
      this.emit([...this.pending]);
    }
    this.saveTimer += realDt;
    if (this.saveTimer > 15) {
      this.saveTimer = 0;
      this.save();
    }
  }
}
