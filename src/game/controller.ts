import { TIME } from '../content/company';
import { catchUp, type OfflineReport } from '../sim/offline';
import { computeRates, type Rates } from '../sim/rates';
import { deserialize, SAVE_KEY, serialize } from '../sim/save';
import { newGame, type GameState, type Mode } from '../sim/state';
import { applyCommand, step, type Command, type SimEvent } from '../sim/step';

export type EventListener = (events: SimEvent[]) => void;

/**
 * Runtime wrapper around the pure sim: fixed-step clock, commands, autosave,
 * offline catch-up. The UI and the 3D view only ever read `state` and send commands.
 */
export class Game {
  state: GameState;
  rates: Rates;
  offlineReport: OfflineReport | null = null;
  isNew = false;
  private acc = 0;
  private listeners: EventListener[] = [];
  private saveTimer = 0;
  private pending: SimEvent[] = [];

  constructor(private storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null) {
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
      return deserialize(raw);
    } catch (e) {
      // Keep the broken save for bug reports instead of silently overwriting it.
      this.storage?.setItem(`${SAVE_KEY}.corrupt`, raw);
      console.error('Save could not be loaded; starting fresh.', e);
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
    this.state = newGame(undefined, mode);
    this.rates = computeRates(this.state);
    this.offlineReport = null;
    this.save();
  }

  replaceState(s: GameState): void {
    this.state = s;
    this.rates = computeRates(s);
    this.save();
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
