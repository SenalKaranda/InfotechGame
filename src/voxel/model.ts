/**
 * Voxel models authored in code (D19).
 *
 * Coordinates: x = right, y = back (away from a model's front), z = up.
 * A model's FRONT faces −y. 16 voxels = 1 metre.
 * Voxel (x,y,z) is stored at index x + y*w + z*w*d. Value 0 = empty.
 */
export const VOX_PER_M = 16;

export interface VoxelModel {
  id: string;
  w: number;
  d: number;
  h: number;
  data: Uint8Array;
  /** Rotation pivot in local voxel units (defaults to footprint centre). */
  pivot: [number, number];
}

export class VoxelBuilder {
  readonly data: Uint8Array;

  constructor(
    readonly w: number,
    readonly d: number,
    readonly h: number,
  ) {
    this.data = new Uint8Array(w * d * h);
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.d && z < this.h;
  }

  set(x: number, y: number, z: number, c: number): this {
    if (this.inBounds(x, y, z)) this.data[x + y * this.w + z * this.w * this.d] = c;
    return this;
  }

  get(x: number, y: number, z: number): number {
    return this.inBounds(x, y, z) ? this.data[x + y * this.w + z * this.w * this.d] : 0;
  }

  /** Fill a box by origin + size. c = 0 carves. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number): this {
    for (let k = z; k < z + sz; k++)
      for (let j = y; j < y + sy; j++) for (let i = x; i < x + sx; i++) this.set(i, j, k, c);
    return this;
  }

  /** Hollow box outline on the 4 vertical sides (for frames, rims). */
  shell(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number): this {
    for (let k = z; k < z + sz; k++)
      for (let j = y; j < y + sy; j++)
        for (let i = x; i < x + sx; i++)
          if (i === x || j === y || i === x + sx - 1 || j === y + sy - 1) this.set(i, j, k, c);
    return this;
  }

  /** Recolour every filled voxel within a box that currently has colour `from`. */
  recolor(x: number, y: number, z: number, sx: number, sy: number, sz: number, from: number, to: number): this {
    for (let k = z; k < z + sz; k++)
      for (let j = y; j < y + sy; j++)
        for (let i = x; i < x + sx; i++) if (this.get(i, j, k) === from) this.set(i, j, k, to);
    return this;
  }

  /** Fill each voxel of a box via a function (for noise/patterns). */
  each(x: number, y: number, z: number, sx: number, sy: number, sz: number, fn: (i: number, j: number, k: number) => number): this {
    for (let k = z; k < z + sz; k++)
      for (let j = y; j < y + sy; j++) for (let i = x; i < x + sx; i++) this.set(i, j, k, fn(i, j, k));
    return this;
  }

  build(id: string, pivot?: [number, number]): VoxelModel {
    return { id, w: this.w, d: this.d, h: this.h, data: this.data, pivot: pivot ?? [this.w / 2, this.d / 2] };
  }
}

/** Small deterministic hash for voxel noise patterns. */
export function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
