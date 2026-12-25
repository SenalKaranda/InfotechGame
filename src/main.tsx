import { render } from 'preact';
import { Sfx } from './audio/sfx';
import { TIER1_SLOTS } from './content/company';
import { Game } from './game/controller';
import { storedNumber } from './game/storage';
import { App } from './ui/App';
import { desksFor, visibleEmployees } from './scene/layout';
import { ROW } from './voxel/palette';
import { initReduceMotion } from './world/motion';
import { WorldView } from './world/view';
import './styles.css';

/**
 * Entry point: one fixed-step sim (Game), one 3D view (WorldView), one Preact UI.
 * The view is a *picture* of the sim (D9): every frame we derive scene targets from state.
 */

const canvas = document.getElementById('world') as HTMLCanvasElement;
let view: WorldView;
try {
  view = new WorldView(canvas);
} catch (e) {
  document.getElementById('ui')!.innerHTML =
    '<div class="fatal"><h2>WebGL2 is not available</h2><p>Infotech renders its office with WebGL2. Try a current Chrome, Edge or Firefox with hardware acceleration on.</p></div>';
  throw e;
}
view.settings.pixelScale = Math.round(storedNumber('infotech.pixelScale', 2, 1, 4));
initReduceMotion(view);

const game = new Game();
const sfx = new Sfx();
sfx.volume = storedNumber('infotech.volume', 0.5, 0, 1);

render(<App game={game} view={view} sfx={sfx} />, document.getElementById('ui')!);

const ALL_SLOTS = TIER1_SLOTS.map((s) => s.id);
const AMBIENT_NORMAL: [number, number, number] = [1, 1, 0.97];
const AMBIENT_OUTAGE: [number, number, number] = [0.78, 0.74, 0.8];

/** Visible bubbles: 1:1 for small queues, then sqrt so a 200-ticket backlog doesn't drown the office. */
function bubblesFor(backlog: number): number {
  const b = Math.max(0, backlog);
  return b <= 6 ? Math.round(b) : Math.min(24, Math.round(6 + Math.sqrt(b - 6) * 1.8));
}

function syncView(): void {
  const s = game.state;
  const r = game.rates;
  const filled = new Set(ALL_SLOTS.filter((id) => s.slots[id]));
  view.scene.setTargets({
    employees: visibleEmployees(s.company.headcount),
    desks: desksFor(view.scene.layout, Math.max(s.company.headcount, s.company.peakHeadcount)),
    itStaff: s.techs.length,
    bubbles: bubblesFor(s.backlog),
    filledSlots: filled,
    slotItems: s.slots,
    flags: new Set(s.flags.annex ? ['annex'] : []),
    stress: Math.max(0, Math.min(1, (r.utilization - 0.6) / 0.6)),
    itNames: s.techs.map((t) => t.name),
  });
  const outage = s.outage.remaining > 0;
  const v = view.scene.visual;
  v.outage = outage;
  v.ledRow = outage ? ROW.LED_DOWN : r.infraUtil > 0.9 ? ROW.LED_WARN : ROW.LED_OK;
  v.plantsDead = s.kpi.csat < 45;
  // The IT wallboard: off until there's a team to watch it, then the service level against the board's goal.
  const slaGap = s.kpi.sla - s.qbr.targets.sla;
  v.dashRow = !s.techs.length ? ROW.DASH_OFF : outage || slaGap < -0.1 ? ROW.DASH_BAD : slaGap < 0 ? ROW.DASH_WARN : ROW.BASE;
  v.paperModel = s.backlog > 25 ? 'paper_l' : s.backlog > 12 ? 'paper_m' : s.backlog > 5 ? 'paper_s' : null;
  view.ambient = outage ? AMBIENT_OUTAGE : AMBIENT_NORMAL;
}

let last = performance.now();
let loopFailed = false;
function loop(now: number): void {
  // Ask for the next frame first, so one bad frame can't stop the game for good.
  requestAnimationFrame(loop);
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  try {
    // Hold the clock until the player has clicked "Start".
    if (game.state.flags.welcomed) game.tick(dt);
    syncView();
    view.frame(Math.min(dt, 0.1));
  } catch (e) {
    if (!loopFailed) console.error('Frame failed', e);
    loopFailed = true;
  }
}
requestAnimationFrame(loop);

window.addEventListener('beforeunload', () => game.save());
// A hidden tab gets no frames, so catch up when it comes back (R4a).
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    game.save();
    hiddenAt = Date.now();
  } else if (hiddenAt) {
    game.resume((Date.now() - hiddenAt) / 1000);
    hiddenAt = 0;
    last = performance.now();
  }
});

// Debug handles for the e2e scripts and for playtesters poking at the console.
Object.assign(window as unknown as Record<string, unknown>, { __view: view, __game: game });
