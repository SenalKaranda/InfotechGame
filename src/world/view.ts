import { bakeAtlas } from '../voxel/bake';
import { allModels } from '../voxel/models';
import { buildPaletteData } from '../voxel/palette';
import { StackRenderer, type DrawItem, type RenderOptions, type ShadowItem } from '../render/stackRenderer';
import { buildStartupLayout } from '../scene/layout';
import { Scene, type PickInfo } from '../scene/scene';

export interface ViewSettings {
  pixelScale: number;
  outline: boolean;
  reduceMotion: boolean;
}

export interface PerfSample {
  fps: number;
  frameMs: number;
  instances: number;
  slices: number;
  sub: number;
  target: string;
  bakeMs: number;
  drawCalls: number;
}

/**
 * The 3D office view: renderer + scene + camera controls + picking.
 * Knows nothing about game rules; the game drives it via scene targets.
 */
export class WorldView {
  readonly renderer: StackRenderer;
  readonly scene: Scene;
  settings: ViewSettings = { pixelScale: 2, outline: true, reduceMotion: false };
  onPick: ((id: number, info: PickInfo | undefined) => void) | null = null;
  onHover: ((info: PickInfo | undefined) => void) | null = null;
  ambient: [number, number, number] = [1, 1, 0.97];
  perf: PerfSample = { fps: 0, frameMs: 0, instances: 0, slices: 0, sub: 1, target: '', bakeMs: 0, drawCalls: 0 };

  private items: DrawItem[] = [];
  private shadows: ShadowItem[] = [];
  private time = 0;
  private keys = new Set<string>();
  private mouse = { x: 0, y: 0, moved: false, inside: false };
  private drag: { button: number; x: number; y: number; startX: number; startY: number; dragging: boolean } | null = null;
  private yawVel = 0;
  private zoomGoal = 1;
  /** Smooth camera move toward a world point (voxels), cancelled by any manual pan. */
  private focus: { x: number; y: number } | null = null;
  private fpsAcc = { frames: 0, time: 0 };
  /** Camera state at the last hover pick: if the camera moves under a still mouse, re-pick. */
  private lastPickCam = '';
  private lastPickTime = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const t0 = performance.now();
    const atlas = bakeAtlas(allModels());
    this.perf.bakeMs = performance.now() - t0;
    this.renderer = new StackRenderer(canvas, atlas, buildPaletteData());
    this.scene = new Scene(buildStartupLayout());
    const cam = this.renderer.camera;
    // Centre the whole office at zoom 1 (one voxel per game pixel). At the default 2x pixels it
    // fits between the side panels from ~1440 px wide; at 1280 px the IT corner stays in view.
    cam.targetX = 11 * 16;
    cam.targetY = 7.5 * 16;
    cam.zoom = 1;
    cam.yaw = -0.4;
    this.bindInput();
  }

  private bindInput(): void {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.drag = { button: e.button, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, dragging: false };
    });
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, moved: true, inside: true };
      const d = this.drag;
      if (!d) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.dragging && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 4) d.dragging = true;
      if (!d.dragging) return;
      const cam = this.renderer.camera;
      if (d.button === 0 && !e.shiftKey) {
        cam.yaw += dx * 0.008;
        this.yawVel = (dx * 0.008) / 0.016;
      } else {
        const [tx, ty] = this.renderer.cssToTarget(dx, dy);
        cam.pan(tx, ty);
        this.focus = null;
      }
      d.x = e.clientX;
      d.y = e.clientY;
    });
    c.addEventListener('pointerup', (e) => {
      const d = this.drag;
      this.drag = null;
      if (d && !d.dragging && d.button === 0) {
        const r = c.getBoundingClientRect();
        const id = this.renderer.pick(e.clientX - r.left, e.clientY - r.top, this.renderOptions());
        this.scene.selectedId = id;
        this.onPick?.(id, this.scene.pickInfo.get(id));
      }
    });
    c.addEventListener('pointerleave', () => {
      this.mouse.inside = false;
      this.scene.hoverId = 0;
      this.onHover?.(undefined);
    });
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomGoal = Math.min(6, Math.max(0.75, this.zoomGoal * Math.exp(-e.deltaY * 0.0015)));
      },
      { passive: false },
    );
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private renderOptions(): RenderOptions {
    return { ambient: this.ambient, background: [0.16, 0.17, 0.19], outline: this.settings.outline, time: this.time, bounds: this.scene.bounds };
  }

  /** Rotate the camera by an angle (radians), e.g. from UI buttons. */
  nudgeYaw(rad: number): void {
    if (this.settings.reduceMotion) this.renderer.camera.yaw += rad;
    else this.yawVel += rad * 6;
  }

  /** Glide the camera to a world point (in metres). */
  focusOn(xm: number, ym: number): void {
    this.focus = { x: xm * 16, y: ym * 16 };
  }

  zoomBy(f: number): void {
    this.zoomGoal = Math.min(6, Math.max(0.75, this.zoomGoal * f));
  }

  frame(dt: number): void {
    this.time += dt;
    const cam = this.renderer.camera;
    const k = this.keys;
    const rot = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    if (rot) this.yawVel = rot * 1.6;
    const calm = this.settings.reduceMotion;
    // Reduced motion: no coasting after a drag, no glides, no zoom easing. The camera goes
    // where it is told and stops.
    if (calm && !rot) this.yawVel = 0;
    if (!this.drag) {
      cam.yaw += this.yawVel * dt;
      this.yawVel *= Math.pow(0.02, dt);
      if (Math.abs(this.yawVel) < 0.01) this.yawVel = 0;
    }
    const px = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const py = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (px || py) {
      cam.pan(-px * 220 * dt * cam.zoom, -py * 220 * dt * cam.zoom);
      this.focus = null;
    }
    if (this.focus) {
      const f = calm ? 1 : Math.min(1, dt * 6);
      cam.targetX += (this.focus.x - cam.targetX) * f;
      cam.targetY += (this.focus.y - cam.targetY) * f;
      if (Math.hypot(this.focus.x - cam.targetX, this.focus.y - cam.targetY) < 0.5) this.focus = null;
    }
    if (k.has('=') || k.has('+')) this.zoomBy(1 + dt * 1.5);
    if (k.has('-')) this.zoomBy(1 - dt * 1.5);
    cam.zoom += (this.zoomGoal - cam.zoom) * (calm ? 1 : Math.min(1, dt * 12));
    // Keep the camera over the building.
    cam.targetX = Math.min(23 * 16, Math.max(-1 * 16, cam.targetX));
    cam.targetY = Math.min(16 * 16, Math.max(-1 * 16, cam.targetY));

    const r = this.canvas.getBoundingClientRect();
    this.renderer.resize(r.width, r.height, window.devicePixelRatio || 1, this.settings.pixelScale);
    this.scene.update(dt, cam.forward(), calm);

    this.items.length = 0;
    this.shadows.length = 0;
    this.scene.collect(this.time, this.items, this.shadows, cam.forward());
    const t0 = performance.now();
    const opts = this.renderOptions();
    this.renderer.render(this.items, this.shadows, opts);

    // A camera move (WASD, "Show me", zoom) changes what's under a still cursor: re-pick,
    // throttled, so the hover label never names someone who has scrolled away.
    const camKey = `${Math.round(cam.targetX)},${Math.round(cam.targetY)},${cam.yaw.toFixed(3)},${cam.zoom.toFixed(3)}`;
    if (camKey !== this.lastPickCam && this.time - this.lastPickTime > 0.1) this.mouse.moved = true;
    if (this.mouse.moved && this.mouse.inside && !this.drag) {
      this.mouse.moved = false;
      this.lastPickCam = camKey;
      this.lastPickTime = this.time;
      const id = this.renderer.pick(this.mouse.x, this.mouse.y, opts);
      if (id !== this.scene.hoverId) {
        this.scene.hoverId = id;
        this.onHover?.(this.scene.pickInfo.get(id));
      }
    }
    const s = this.renderer.stats;
    this.fpsAcc.frames++;
    this.fpsAcc.time += dt;
    if (this.fpsAcc.time >= 0.5) {
      this.perf.fps = this.fpsAcc.frames / this.fpsAcc.time;
      this.fpsAcc = { frames: 0, time: 0 };
    }
    this.perf.frameMs = performance.now() - t0;
    this.perf.instances = s.instances;
    this.perf.slices = s.slicesDrawn * s.subSlices;
    this.perf.sub = s.subSlices;
    this.perf.drawCalls = s.drawCalls;
    this.perf.target = `${s.targetW}×${s.targetH} @${s.scale}×`;
  }
}
