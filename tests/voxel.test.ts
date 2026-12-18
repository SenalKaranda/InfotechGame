import { describe, expect, it } from 'vitest';
import { bakeAtlas, EXPOSE_NX, EXPOSE_NY, EXPOSE_PX, EXPOSE_PY, EXPOSE_TOP, PAD } from '../src/voxel/bake';
import { VoxelBuilder } from '../src/voxel/model';
import { allModels } from '../src/voxel/models';

describe('voxel baking', () => {
  it('computes exposure bits for a 2×1×2 block', () => {
    const m = new VoxelBuilder(2, 1, 2).box(0, 0, 0, 2, 1, 2, 5).build('t');
    const a = bakeAtlas([m], 64);
    const b = a.models.get('t')!;
    const texel = (layer: number, i: number) => {
      const u = b.u0 + (layer % b.cols) * (b.w + PAD) + i;
      const v = b.v0 + Math.floor(layer / b.cols) * (b.d + PAD);
      return a.data.slice((v * a.width + u) * 4, (v * a.width + u) * 4 + 4);
    };
    const bottomLeft = texel(0, 0);
    expect(bottomLeft[0]).toBe(5);
    expect(bottomLeft[1] & EXPOSE_TOP).toBe(0);
    expect(bottomLeft[1] & EXPOSE_NX).toBeTruthy();
    expect(bottomLeft[1] & EXPOSE_PX).toBe(0);
    expect(bottomLeft[1] & (EXPOSE_PY | EXPOSE_NY)).toBe(EXPOSE_PY | EXPOSE_NY);
    expect(texel(1, 1)[1] & EXPOSE_TOP).toBeTruthy();
    expect(bottomLeft[3]).toBe(255);
  });
  it('packs the whole model library without overlaps', () => {
    const atlas = bakeAtlas(allModels());
    const rects = [...atlas.models.values()].map((m) => {
      const rows = Math.ceil(m.h / m.cols);
      return { id: m.id, x0: m.u0, y0: m.v0, x1: m.u0 + m.cols * (m.w + PAD), y1: m.v0 + rows * (m.d + PAD) };
    });
    for (const r of rects) {
      expect(r.x1).toBeLessThanOrEqual(atlas.width);
      expect(r.y1).toBeLessThanOrEqual(atlas.height);
    }
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], b = rects[j];
        const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
        expect(overlap, `${a.id} vs ${b.id}`).toBe(false);
      }
  });
  it('every model fits the renderer\'s 64-layer bucket limit', () => {
    for (const m of allModels()) expect(m.h, m.id).toBeLessThanOrEqual(64);
  });
});
