import type { DrawItem, ShadowItem } from '../render/stackRenderer';

/**
 * Rigid-part puppets (D20). Parts can only translate and yaw, never pitch or roll,
 * so a walk is a bob-and-slide: legs slide fore/aft, arms counter-swing, torso bobs.
 * Local frame: x right, y back; a character FACES local −y. Units are voxels.
 */
export type Pose = 'stand' | 'walk' | 'sit' | 'type';

export interface PuppetState {
  x: number;
  y: number;
  yaw: number;
  pose: Pose;
  phase: number;
  palRow: number;
  pickId: number;
  flags: number;
}

function place(out: DrawItem[], p: PuppetState, model: string, lx: number, ly: number, z: number): void {
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  out.push({
    model,
    x: p.x + lx * c - ly * s,
    y: p.y + lx * s + ly * c,
    z,
    yaw: p.yaw,
    palRow: p.palRow,
    pickId: p.pickId,
    flags: p.flags,
  });
}

/** Head-top height above the floor, for placing bubbles. */
export function puppetHeadTop(pose: Pose): number {
  return pose === 'sit' || pose === 'type' ? 26 : 29;
}

export function puppetParts(p: PuppetState, out: DrawItem[], shadows: ShadowItem[]): void {
  const s = Math.sin(p.phase);
  if (p.pose === 'sit' || p.pose === 'type') {
    const typing = p.pose === 'type';
    const tl = typing ? Math.max(0, Math.sin(p.phase * 2.3)) * 0.8 : 0;
    const tr = typing ? Math.max(0, Math.sin(p.phase * 2.3 + 2)) * 0.8 : 0;
    place(out, p, 'legs_seated', 0, 0, 1);
    place(out, p, 'torso', 0, 0.5, 9);
    place(out, p, 'arm', -5, -2.5, 10 + tl);
    place(out, p, 'arm', 5, -2.5, 10 + tr);
    place(out, p, 'head', 0, 0.5, 19 + (typing ? Math.sin(p.phase * 0.7) * 0.3 : 0));
    return;
  }
  const walking = p.pose === 'walk';
  const swing = walking ? s * 1.6 : 0;
  const bob = walking ? Math.abs(s) * 0.7 : 0;
  place(out, p, 'leg', -2, -swing, walking ? Math.max(0, s) * 0.9 : 0);
  place(out, p, 'leg', 2, swing, walking ? Math.max(0, -s) * 0.9 : 0);
  place(out, p, 'torso', 0, 0, 12 + bob);
  place(out, p, 'arm', -5, swing, 12.5 + bob);
  place(out, p, 'arm', 5, -swing, 12.5 + bob);
  place(out, p, 'head', 0, 0, 22 + bob);
  shadows.push({ x: p.x, y: p.y, rx: 6, ry: 6, alpha: 0.35 });
}
