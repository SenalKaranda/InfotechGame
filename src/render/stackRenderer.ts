import type { Atlas } from '../voxel/bake';
import { Camera } from './camera';
import { compileProgram, createTarget, createTexture, deleteTarget, uniforms, type RenderTarget } from './gl';
import { BLIT_FS, BLIT_VS, SHADOW_FS, SHADOW_VS, STACK_FS, STACK_VS } from './shaders';

export interface DrawItem {
  model: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  palRow?: number;
  pickId?: number;
  /** Draw only layers below this (wall cutaway). */
  maxLayer?: number;
  /** 1 = hover highlight, 2 = selected pulse. */
  flags?: number;
}

/** A shadow caster: a yawed box. (x, y) is the footprint centre; z0..z1 its height span. */
export interface ShadowItem {
  x: number;
  y: number;
  yaw: number;
  /** Half extents of the footprint, voxels. */
  hw: number;
  hd: number;
  z0: number;
  z1: number;
}

export interface RenderOptions {
  ambient: [number, number, number];
  background: [number, number, number];
  outline: boolean;
  time: number;
  /** Floor plate the shadows are clipped to: min x, min y, max x, max y (voxels). */
  bounds: [number, number, number, number];
}

export interface RenderStats {
  instances: number;
  slicesDrawn: number;
  subSlices: number;
  targetW: number;
  targetH: number;
  scale: number;
  drawCalls: number;
  shadows: number;
}

/**
 * Horizontal direction the key light comes FROM: the east windows, a little south. From the
 * default camera (south-south-east) both visible faces of everything are lit, one more than
 * the other, and shadows fall to the left, in view.
 */
const KEY_DIR: [number, number] = [0.94, -0.34];
/** Floor shadow length per voxel of caster height. */
const SHADOW_SLOPE = 0.5;
const SHADOW_FLOATS = 7;
const FLOATS = 16;
const STRIDE = FLOATS * 4;
const BUCKETS = [1, 2, 4, 8, 12, 16, 24, 32, 48, 64];
const MAX_SUB = 8;
const MAX_VERTS = 6 * BUCKETS[BUCKETS.length - 1] * MAX_SUB;

export class StackRenderer {
  readonly gl: WebGL2RenderingContext;
  readonly camera = new Camera();
  readonly stats: RenderStats = { instances: 0, slicesDrawn: 0, subSlices: 1, targetW: 0, targetH: 0, scale: 1, drawCalls: 0, shadows: 0 };

  private stackProg: WebGLProgram;
  private shadowProg: WebGLProgram;
  private blitProg: WebGLProgram;
  private su: Record<string, WebGLUniformLocation | null>;
  private shu: Record<string, WebGLUniformLocation | null>;
  private bu: Record<string, WebGLUniformLocation | null>;
  private atlasTex: WebGLTexture;
  private paletteTex: WebGLTexture;
  private stackVao: WebGLVertexArrayObject;
  private shadowVao: WebGLVertexArrayObject;
  private blitVao: WebGLVertexArrayObject;
  private instBuf: WebGLBuffer;
  private shadowBuf: WebGLBuffer;
  private vidBuf: WebGLBuffer;
  private inst = new Float32Array(FLOATS * 1024);
  private shadowData = new Float32Array(SHADOW_FLOATS * 512);
  private bucketRanges: { layers: number; start: number; count: number }[] = [];
  private target: RenderTarget | null = null;
  private pickTarget: RenderTarget | null = null;
  private scale = 1;
  private readonly pickPixel = new Uint8Array(4);

  constructor(
    readonly canvas: HTMLCanvasElement,
    private atlas: Atlas,
    palette: { data: Uint8Array; width: number; height: number },
  ) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;

    this.stackProg = compileProgram(gl, STACK_VS, STACK_FS);
    this.shadowProg = compileProgram(gl, SHADOW_VS, SHADOW_FS);
    this.blitProg = compileProgram(gl, BLIT_VS, BLIT_FS);
    this.su = uniforms(gl, this.stackProg, ['u_viewProj', 'u_sub', 'u_atlas', 'u_palette', 'u_pickMode', 'u_ambient', 'u_camToward', 'u_keyDir', 'u_time']);
    this.shu = uniforms(gl, this.shadowProg, ['u_viewProj', 'u_shift', 'u_bounds']);
    this.bu = uniforms(gl, this.blitProg, ['u_color', 'u_depth', 'u_scale', 'u_outline', 'u_edge', 'u_offset', 'u_bgOrigin', 'u_bgDx', 'u_bgDy', 'u_bgCentre', 'u_bgDot', 'u_ambient']);

    this.atlasTex = createTexture(gl, atlas.width, atlas.height, atlas.data);
    this.paletteTex = createTexture(gl, palette.width, palette.height, palette.data);

    // Per-vertex index buffer (divisor 0), shared by stack + shadow programs.
    this.vidBuf = gl.createBuffer()!;
    const vids = new Float32Array(MAX_VERTS);
    for (let i = 0; i < MAX_VERTS; i++) vids[i] = i;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vidBuf);
    gl.bufferData(gl.ARRAY_BUFFER, vids, gl.STATIC_DRAW);

    this.instBuf = gl.createBuffer()!;
    this.stackVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.stackVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vidBuf);
    gl.enableVertexAttribArray(9);
    gl.vertexAttribPointer(9, 1, gl.FLOAT, false, 4, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    for (let loc = 0; loc <= 8; loc++) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribDivisor(loc, 1);
    }
    this.pointInstances(0);

    this.shadowBuf = gl.createBuffer()!;
    this.shadowVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.shadowVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vidBuf);
    gl.enableVertexAttribArray(9);
    gl.vertexAttribPointer(9, 1, gl.FLOAT, false, 4, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, SHADOW_FLOATS * 4, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, SHADOW_FLOATS * 4, 16);
    gl.vertexAttribDivisor(1, 1);

    this.blitVao = gl.createVertexArray()!;
    gl.bindVertexArray(null);
  }

  /** Point the instance attributes at a given instance offset (no base-instance in WebGL2). */
  private pointInstances(firstInstance: number): void {
    const gl = this.gl;
    const base = firstInstance * STRIDE;
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, base + 0);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, STRIDE, base + 12);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, STRIDE, base + 16);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, STRIDE, base + 28);
    gl.vertexAttribPointer(4, 2, gl.FLOAT, false, STRIDE, base + 40);
    gl.vertexAttribPointer(5, 1, gl.FLOAT, false, STRIDE, base + 48);
    gl.vertexAttribPointer(6, 1, gl.FLOAT, false, STRIDE, base + 52);
    gl.vertexAttribPointer(7, 1, gl.FLOAT, false, STRIDE, base + 56);
    gl.vertexAttribPointer(8, 1, gl.FLOAT, false, STRIDE, base + 60);
  }

  /** Size the canvas to its CSS box and (re)create the low-res target (TECH §3.3). */
  resize(cssW: number, cssH: number, dpr: number, pixelScale: number): void {
    const cw = Math.max(1, Math.round(cssW * dpr));
    const ch = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.scale = Math.max(1, Math.round(pixelScale * dpr));
    const tw = Math.ceil(cw / this.scale);
    const th = Math.ceil(ch / this.scale);
    if (!this.target || this.target.width !== tw || this.target.height !== th) {
      if (this.target) deleteTarget(this.gl, this.target);
      if (this.pickTarget) deleteTarget(this.gl, this.pickTarget);
      this.target = createTarget(this.gl, tw, th);
      this.pickTarget = createTarget(this.gl, tw, th);
    }
    this.stats.targetW = tw;
    this.stats.targetH = th;
    this.stats.scale = this.scale;
  }

  /** Convert CSS-pixel mouse coords to render-target pixels. */
  cssToTarget(cssX: number, cssY: number): [number, number] {
    const dpr = this.canvas.width / Math.max(1, this.canvas.clientWidth);
    return [(cssX * dpr) / this.scale, (cssY * dpr) / this.scale];
  }

  private buildInstances(items: DrawItem[]): void {
    const models = this.atlas.models;
    if (this.inst.length < items.length * FLOATS) this.inst = new Float32Array(Math.ceil(items.length * 1.5) * FLOATS);
    const buckets: DrawItem[][] = BUCKETS.map(() => []);
    for (const it of items) {
      const m = models.get(it.model);
      if (!m) throw new Error(`unknown model "${it.model}"`);
      const layers = Math.min(m.h, it.maxLayer ?? m.h);
      if (layers <= 0) continue;
      let b = 0;
      while (BUCKETS[b] < layers) b++;
      buckets[b].push(it);
    }
    const f = this.inst;
    let n = 0;
    this.bucketRanges = [];
    let slices = 0;
    buckets.forEach((list, bi) => {
      if (!list.length) return;
      this.bucketRanges.push({ layers: BUCKETS[bi], start: n, count: list.length });
      for (const it of list) {
        const m = models.get(it.model)!;
        const o = n * FLOATS;
        f[o] = it.x;
        f[o + 1] = it.y;
        f[o + 2] = it.z;
        f[o + 3] = it.yaw;
        f[o + 4] = m.w;
        f[o + 5] = m.d;
        f[o + 6] = m.h;
        f[o + 7] = m.u0;
        f[o + 8] = m.v0;
        f[o + 9] = m.cols;
        f[o + 10] = m.pivot[0];
        f[o + 11] = m.pivot[1];
        f[o + 12] = it.palRow ?? 0;
        f[o + 13] = it.pickId ?? 0;
        f[o + 14] = it.maxLayer ?? 999;
        f[o + 15] = it.flags ?? 0;
        slices += Math.min(m.h, it.maxLayer ?? m.h);
        n++;
      }
    });
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, f.subarray(0, n * FLOATS), gl.DYNAMIC_DRAW);
    this.stats.instances = n;
    this.stats.slicesDrawn = slices;
  }

  private drawStacks(sub: number): void {
    const gl = this.gl;
    gl.bindVertexArray(this.stackVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    let calls = 0;
    for (const r of this.bucketRanges) {
      this.pointInstances(r.start);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6 * r.layers * sub, r.count);
      calls++;
    }
    this.stats.drawCalls = calls;
  }

  private setStackUniforms(pick: boolean, sub: number, opts: RenderOptions): void {
    const gl = this.gl;
    const cam = this.camera;
    gl.useProgram(this.stackProg);
    gl.uniformMatrix4fv(this.su.u_viewProj, false, cam.viewProj);
    gl.uniform1i(this.su.u_sub, sub);
    gl.uniform1i(this.su.u_pickMode, pick ? 1 : 0);
    gl.uniform3fv(this.su.u_ambient, opts.ambient);
    const [fx, fy] = cam.forward();
    gl.uniform2f(this.su.u_camToward, -fx, -fy);
    gl.uniform2f(this.su.u_keyDir, KEY_DIR[0], KEY_DIR[1]);
    gl.uniform1f(this.su.u_time, opts.time);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.su.u_atlas, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.paletteTex);
    gl.uniform1i(this.su.u_palette, 1);
  }

  private subSlices(): number {
    return Math.min(MAX_SUB, Math.max(1, Math.ceil(this.camera.layerStepPx() - 0.05)));
  }

  render(items: DrawItem[], shadows: ShadowItem[], opts: RenderOptions): void {
    const gl = this.gl;
    const t = this.target;
    if (!t) return;
    this.camera.update(t.width, t.height);
    this.buildInstances(items);
    const sub = this.subSlices();
    this.stats.subSlices = sub;

    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.viewport(0, 0, t.width, t.height);
    gl.clearColor(opts.background[0], opts.background[1], opts.background[2], 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    this.setStackUniforms(false, sub, opts);
    this.drawStacks(sub);

    if (shadows.length) {
      const n = shadows.length;
      if (this.shadowData.length < n * SHADOW_FLOATS) this.shadowData = new Float32Array(n * 2 * SHADOW_FLOATS);
      const sd = this.shadowData;
      for (let i = 0; i < n; i++) {
        const sh = shadows[i];
        const o = i * SHADOW_FLOATS;
        sd[o] = sh.x;
        sd[o + 1] = sh.y;
        sd[o + 2] = sh.hw;
        sd[o + 3] = sh.hd;
        sd[o + 4] = sh.yaw;
        sd[o + 5] = sh.z0;
        sd[o + 6] = sh.z1;
      }
      gl.useProgram(this.shadowProg);
      gl.uniformMatrix4fv(this.shu.u_viewProj, false, this.camera.viewProj);
      gl.uniform2f(this.shu.u_shift, -KEY_DIR[0] * SHADOW_SLOPE, -KEY_DIR[1] * SHADOW_SLOPE);
      gl.uniform4fv(this.shu.u_bounds, opts.bounds);
      gl.bindVertexArray(this.shadowVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowBuf);
      gl.bufferData(gl.ARRAY_BUFFER, sd.subarray(0, n * SHADOW_FLOATS), gl.DYNAMIC_DRAW);
      // A mask in alpha, not a blend: overlapping shadows can't darken twice (see SHADOW_VS).
      gl.colorMask(false, false, false, true);
      gl.depthMask(false);
      gl.depthFunc(gl.LEQUAL);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
    }
    this.stats.shadows = shadows.length;

    // Upscale to the canvas with hard pixels.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.blitProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.color);
    gl.uniform1i(this.bu.u_color, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, t.depth);
    gl.uniform1i(this.bu.u_depth, 1);
    gl.uniform1f(this.bu.u_scale, this.scale);
    gl.uniform1i(this.bu.u_outline, opts.outline ? 1 : 0);
    // Depth is linear in an ortho projection: edge threshold ≈ 5 voxels.
    gl.uniform1f(this.bu.u_edge, 5 / 6000);
    gl.uniform2i(this.bu.u_offset, 0, 0);
    // The backdrop is drawn in world space, on the ground under the floor slab.
    const g = this.camera.groundMap(-14, t.width, t.height);
    gl.uniform2f(this.bu.u_bgOrigin, g.origin[0], g.origin[1]);
    gl.uniform2f(this.bu.u_bgDx, g.dx[0], g.dx[1]);
    gl.uniform2f(this.bu.u_bgDy, g.dy[0], g.dy[1]);
    gl.uniform2f(this.bu.u_bgCentre, (opts.bounds[0] + opts.bounds[2]) / 2, (opts.bounds[1] + opts.bounds[3]) / 2);
    gl.uniform1f(this.bu.u_bgDot, Math.max(0.5, 0.62 / this.camera.zoom));
    gl.uniform3fv(this.bu.u_ambient, opts.ambient);
    gl.bindVertexArray(this.blitVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  /**
   * GPU picking (TECH §3.4): redraw the last frame's instances with IDs as colours
   * and read the pixel under the cursor. Returns 0 for nothing.
   */
  pick(cssX: number, cssY: number, opts: RenderOptions): number {
    const gl = this.gl;
    const pt = this.pickTarget;
    if (!pt || !this.bucketRanges.length) return 0;
    const [tx, ty] = this.cssToTarget(cssX, cssY);
    const px = Math.floor(tx);
    const py = pt.height - 1 - Math.floor(ty);
    if (px < 0 || py < 0 || px >= pt.width || py >= pt.height) return 0;
    const sub = this.subSlices();
    gl.bindFramebuffer(gl.FRAMEBUFFER, pt.fbo);
    gl.viewport(0, 0, pt.width, pt.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(px, py, 1, 1);
    this.setStackUniforms(true, sub, opts);
    this.drawStacks(sub);
    gl.disable(gl.SCISSOR_TEST);
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pickPixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const p = this.pickPixel;
    return p[0] | (p[1] << 8) | (p[2] << 16);
  }
}
