import { WorldView } from './world/view';
import './styles.css';

const canvas = document.getElementById('world') as HTMLCanvasElement;
const view = new WorldView(canvas);
view.scene.setTargets({
  employees: 12,
  itStaff: 1,
  bubbles: 4,
  filledSlots: new Set(['it_desk_1', 'rack_1', 'utility_kitchen']),
  stress: 0.2,
});

const perf = document.createElement('div');
perf.className = 'perf';
document.getElementById('ui')!.appendChild(perf);

let last = performance.now();
function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  view.frame(dt);
  const p = view.perf;
  perf.textContent = `${p.fps.toFixed(0)} fps  ${p.frameMs.toFixed(1)} ms cpu\n${p.instances} objects  ${p.slices} slices  sub ${p.sub}  calls ${p.drawCalls}\ntarget ${p.target}  bake ${p.bakeMs.toFixed(0)} ms`;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
(window as unknown as { __view: WorldView }).__view = view;
