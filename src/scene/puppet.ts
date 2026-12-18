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
  /** IT staff and the player wear a headset: their silhouette, not just their shirt, says IT. */
  headset?: boolean;
  /** The player (IT manager) also wears a tie. */
  tie?: boolean;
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
    // Seated at a desk: lean in one voxel, forearms flat on the desk (z 13 = just above the
    // keyboard), hands at its near edge. Only the hands move when typing; moving whole arms
    // read as pistons.
    const lean = typing ? -0.5 : 0.5;
    const tap = (o: number) => (typing ? Math.max(0, Math.sin(p.phase * 2.6 + o)) : 0);
    place(out, p, 'legs_seated', 0, 0, 1);
    place(out, p, 'torso', 0, lean, 9);
    // Torso front face is 2.5 voxels ahead of its centre; the tie hangs just in front of it.
    if (p.tie) place(out, p, 'tie', 0, lean - 3, 11);
    for (const [sx, o] of [[-5, 0], [5, 2.1]] as const) {
      place(out, p, 'arm_seated', sx, lean, 13);
      place(out, p, 'hand', sx, lean - 6.5, 13 + tap(o) * 0.9);
    }
    const hz = 19 + (typing ? Math.sin(p.phase * 0.7) * 0.3 : 0);
    place(out, p, 'head', 0, lean, hz);
    if (p.headset) place(out, p, 'headset', 0, lean, hz);
    return;
  }
  const walking = p.pose === 'walk';
  const swing = walking ? s * 1.6 : 0;
  const bob = walking ? Math.abs(s) * 0.7 : 0;
  place(out, p, 'leg', -2, -swing, walking ? Math.max(0, s) * 0.9 : 0);
  place(out, p, 'leg', 2, swing, walking ? Math.max(0, -s) * 0.9 : 0);
  place(out, p, 'torso', 0, 0, 12 + bob);
  if (p.tie) place(out, p, 'tie', 0, -3, 14 + bob);
  place(out, p, 'arm', -5, swing, 12.5 + bob);
  place(out, p, 'arm', 5, -swing, 12.5 + bob);
  place(out, p, 'head', 0, 0, 22 + bob);
  if (p.headset) place(out, p, 'headset', 0, 0, 22 + bob);
  shadows.push({ x: p.x, y: p.y, rx: 6, ry: 6, alpha: 0.35 });
}
