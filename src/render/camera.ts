/**
 * Orthographic camera with free yaw and fixed elevation (D18, TECH §3.2).
 * World units are voxels. `zoom` = render-target pixels per voxel.
 */
export type Mat4 = Float32Array;

export class Camera {
  targetX = 0;
  targetY = 0;
  yaw = 0.6;
  /** Angle above the horizon. Higher = more top-down. */
  elevation = (50 * Math.PI) / 180;
  zoom = 1;

  readonly view: Mat4 = new Float32Array(16);
  readonly proj: Mat4 = new Float32Array(16);
  readonly viewProj: Mat4 = new Float32Array(16);
  /** Sub-pixel shift applied by the pixel-grid snap, in voxels along screen right / up. */
  private snap: [number, number] = [0, 0];

  /** Horizontal unit vector the camera looks along. */
  forward(): [number, number] {
    return [Math.sin(this.yaw), Math.cos(this.yaw)];
  }

  /** Horizontal unit vector to screen-right. */
  right(): [number, number] {
    return [Math.cos(this.yaw), -Math.sin(this.yaw)];
  }

  /** Screen pixels a single voxel layer occupies vertically. */
  layerStepPx(): number {
    return Math.cos(this.elevation) * this.zoom;
  }

  update(widthPx: number, heightPx: number): void {
    const ce = Math.cos(this.elevation);
    const se = Math.sin(this.elevation);
    const [fx, fy] = this.forward();
    const [rx, ry] = this.right();
    // Camera basis: right, up, back (view space looks down −Z).
    const r = [rx, ry, 0];
    const u = [fx * se, fy * se, ce];
    const b = [-fx * ce, -fy * ce, se];
    const t = [this.targetX, this.targetY, 0];
    const dot = (a: number[], c: number[]) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    const v = this.view;
    v.set([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, t), -dot(u, t), -dot(b, t), 0]);
    v[15] = 1;
    // Push the eye back so the scene sits between near and far.
    v[14] -= 3000;

    // Snap the world grid to target pixels so panning doesn't crawl (TECH §3.3).
    const sx = v[12] * this.zoom + widthPx / 2;
    const sy = v[13] * this.zoom + heightPx / 2;
    this.snap = [(Math.round(sx) - sx) / this.zoom, (Math.round(sy) - sy) / this.zoom];
    v[12] += this.snap[0];
    v[13] += this.snap[1];

    const hw = widthPx / (2 * this.zoom);
    const hh = heightPx / (2 * this.zoom);
    const near = 1;
    const far = 6000;
    const p = this.proj;
    p.fill(0);
    p[0] = 1 / hw;
    p[5] = 1 / hh;
    p[10] = -2 / (far - near);
    p[14] = -(far + near) / (far - near);
    p[15] = 1;
    mul(this.viewProj, p, v);
  }

  /**
   * Where target pixels land on the horizontal plane at height z: the world xy under pixel
   * (0, 0) (bottom-left) and the world step per pixel right and per pixel up. Orthographic,
   * so it is affine. Call after update().
   */
  groundMap(z: number, widthPx: number, heightPx: number): { origin: [number, number]; dx: [number, number]; dy: [number, number] } {
    const [fx, fy] = this.forward();
    const [rx, ry] = this.right();
    const se = Math.sin(this.elevation);
    const ce = Math.cos(this.elevation);
    const k = 1 / this.zoom;
    const dx: [number, number] = [rx * k, ry * k];
    const dy: [number, number] = [(fx * k) / se, (fy * k) / se];
    // Screen centre looks at the target (at z = 0), minus the snap, slid along the view ray to z.
    const a = -widthPx / 2 - this.snap[0] * this.zoom;
    const b = -heightPx / 2 - this.snap[1] * this.zoom;
    const slide = (-z * ce) / se;
    return {
      origin: [this.targetX + dx[0] * a + dy[0] * b + fx * slide, this.targetY + dx[1] * a + dy[1] * b + fy * slide],
      dx,
      dy,
    };
  }

  /** Convert a screen-space drag (render-target px) into a world-space pan. */
  pan(dxPx: number, dyPx: number): void {
    const [rx, ry] = this.right();
    const [fx, fy] = this.forward();
    const ground = Math.sin(this.elevation);
    this.targetX -= (rx * dxPx) / this.zoom;
    this.targetY -= (ry * dxPx) / this.zoom;
    this.targetX += (fx * dyPx) / (this.zoom * ground);
    this.targetY += (fy * dyPx) / (this.zoom * ground);
  }

  /** Project a world point to render-target pixel coords (origin top-left). */
  project(x: number, y: number, z: number, widthPx: number, heightPx: number): [number, number, number] {
    const m = this.viewProj;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
    return [((cx + 1) / 2) * widthPx, ((1 - cy) / 2) * heightPx, cz];
  }
}

function mul(out: Mat4, a: Mat4, b: Mat4): void {
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
}
