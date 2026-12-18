import type { VoxelModel } from './model';

/**
 * Bakes voxel models into a single RGBA8 slice atlas (TECH §3.1).
 *
 * Per texel:
 *   R = palette index
 *   G = exposure bits: 1 top, 2 +x, 4 −x, 8 +y, 16 −y
 *   B = ambient occlusion of the top face (filled neighbours above, 0..8 → 0..255)
 *   A = 255 solid / 0 empty
 *
 * A model's slices are laid out as a grid block of `cols` columns. Slice k sits at
 * (u0 + (k % cols) * (w + PAD), v0 + floor(k / cols) * (d + PAD)).
 */
export const PAD = 1;
export const EXPOSE_TOP = 1;
export const EXPOSE_PX = 2;
export const EXPOSE_NX = 4;
export const EXPOSE_PY = 8;
export const EXPOSE_NY = 16;

export interface BakedModel {
  id: string;
  index: number;
  w: number;
  d: number;
  h: number;
  u0: number;
  v0: number;
  cols: number;
  pivot: [number, number];
}

export interface Atlas {
  width: number;
  height: number;
  data: Uint8Array;
  models: Map<string, BakedModel>;
}

export function bakeAtlas(models: VoxelModel[], atlasWidth = 1024): Atlas {
  // Choose a roughly square block per model, then shelf-pack blocks by height.
  const blocks = models.map((m, index) => {
    const sw = m.w + PAD;
    const sh = m.d + PAD;
    let cols = Math.max(1, Math.round(Math.sqrt((m.h * sh) / sw)));
    cols = Math.min(cols, m.h, Math.floor(atlasWidth / sw));
    const rows = Math.ceil(m.h / cols);
    return { m, index, cols, bw: cols * sw, bh: rows * sh, u0: 0, v0: 0 };
  });
  const order = [...blocks].sort((a, b) => b.bh - a.bh);
  let x = 0;
  let y = 0;
  let shelfH = 0;
  for (const b of order) {
    if (b.bw > atlasWidth) throw new Error(`model ${b.m.id} too wide for atlas`);
    if (x + b.bw > atlasWidth) {
      x = 0;
      y += shelfH;
      shelfH = 0;
    }
    b.u0 = x;
    b.v0 = y;
    x += b.bw;
    shelfH = Math.max(shelfH, b.bh);
  }
  const height = y + shelfH;
  const data = new Uint8Array(atlasWidth * height * 4);
  const baked = new Map<string, BakedModel>();

  for (const b of blocks) {
    const { m } = b;
    const at = (i: number, j: number, k: number) =>
      i < 0 || j < 0 || k < 0 || i >= m.w || j >= m.d || k >= m.h ? 0 : m.data[i + j * m.w + k * m.w * m.d];
    for (let k = 0; k < m.h; k++) {
      const su = b.u0 + (k % b.cols) * (m.w + PAD);
      const sv = b.v0 + Math.floor(k / b.cols) * (m.d + PAD);
      for (let j = 0; j < m.d; j++) {
        for (let i = 0; i < m.w; i++) {
          const c = at(i, j, k);
          if (!c) continue;
          let bits = 0;
          if (!at(i, j, k + 1)) bits |= EXPOSE_TOP;
          if (!at(i + 1, j, k)) bits |= EXPOSE_PX;
          if (!at(i - 1, j, k)) bits |= EXPOSE_NX;
          if (!at(i, j + 1, k)) bits |= EXPOSE_PY;
          if (!at(i, j - 1, k)) bits |= EXPOSE_NY;
          let ao = 0;
          if (bits & EXPOSE_TOP) {
            for (let dj = -1; dj <= 1; dj++)
              for (let di = -1; di <= 1; di++) if ((di || dj) && at(i + di, j + dj, k + 1)) ao++;
          }
          const o = ((sv + j) * atlasWidth + (su + i)) * 4;
          data[o] = c;
          data[o + 1] = bits;
          data[o + 2] = Math.round((ao / 8) * 255);
          data[o + 3] = 255;
        }
      }
    }
    baked.set(m.id, { id: m.id, index: b.index, w: m.w, d: m.d, h: m.h, u0: b.u0, v0: b.v0, cols: b.cols, pivot: m.pivot });
  }
  return { width: atlasWidth, height, data, models: baked };
}
