import type { DrawItem } from '../render/stackRenderer';

/**
 * Rigid-part puppets (D20). Parts can only translate and yaw, never pitch or roll,
 * so a walk is a bob-and-slide: legs slide fore/aft, arms counter-swing, torso bobs.
 * Local frame: x right, y back; a character FACES local −y. Units are voxels.
 *
 * Idle life comes from the same two moves: heads turn (a glance at a neighbour, a look at
 * whoever is helping), a raised arm waves, a helper's hand comes up to point at the screen.
 */
export type Pose = 'stand' | 'walk' | 'sit' | 'type' | 'help';

export interface PuppetState {
  x: number;
  y: number;
  yaw: number;
  pose: Pose;
  phase: number;
  palRow: number;
  pickId: number;
  flags: number;
  /** Head model: the hairstyle is most of what you see of someone from above. */
  head?: string;
  longSleeves?: boolean;
  /** Seated with a hand up: "I have a ticket". */
  wave?: boolean;
  /** IT staff and the player wear a headset: their silhouette, not just their shirt, says IT. */
  headset?: boolean;
  /** The player (IT manager) also wears a tie. */
  tie?: boolean;
  /** Reduced motion: hold each pose still. Walking keeps a small leg swing so it still reads as walking. */
  calm?: boolean;
}

function place(out: DrawItem[], p: PuppetState, model: string, lx: number, ly: number, z: number, turn = 0): void {
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  out.push({
    model,
    x: p.x + lx * c - ly * s,
    y: p.y + lx * s + ly * c,
    z,
    yaw: p.yaw + turn,
    palRow: p.palRow,
    pickId: p.pickId,
    flags: p.flags,
  });
}

/** Head-top height above the floor, for placing bubbles. */
export function puppetHeadTop(pose: Pose): number {
  return pose === 'sit' || pose === 'type' ? 26 : 29;
}

/** Now and then, a look to one side: mostly 0, with a slow ease out and back. */
function glance(phase: number): number {
  const t = phase * 0.13;
  const pulse = Math.max(0, Math.sin(t) - 0.82) / 0.18;
  return pulse * pulse * (3 - 2 * pulse) * 0.75 * (Math.sin(t * 0.31 + 1.3) > 0 ? 1 : -1);
}

export function puppetParts(p: PuppetState, out: DrawItem[]): void {
  const calm = !!p.calm;
  const s = Math.sin(p.phase);
  const headModel = p.head ?? 'head_short';
  const L = p.longSleeves ? '_l' : '';
  if (p.pose === 'sit' || p.pose === 'type') {
    const typing = p.pose === 'type' && !p.wave;
    const live = !calm;
    // Seated at a desk: lean in one voxel, forearms flat on the desk (z 13 = just above the
    // keyboard), hands at its near edge. Only the hands move when typing; moving whole arms
    // read as pistons.
    const lean = typing ? -0.5 : 0.5;
    const tap = (o: number) => (typing && live ? Math.max(0, Math.sin(p.phase * 2.6 + o)) : 0);
    place(out, p, 'legs_seated', 0, 0, 1);
    place(out, p, 'torso', 0, lean, 9);
    // Torso front face is 2.5 voxels ahead of its centre; the tie hangs just in front of it.
    if (p.tie) place(out, p, 'tie', 0, lean - 3, 11);
    for (const [sx, o] of [[-5, 0], [5, 2.1]] as const) {
      if (p.wave && sx > 0) {
        // Right hand up beside the head, waving from the shoulder.
        place(out, p, 'arm_up' + L, sx + (live ? Math.sin(p.phase * 1.9) * 0.9 : 0), lean, 17);
        continue;
      }
      place(out, p, 'arm_seated' + L, sx, lean, 13);
      place(out, p, 'hand', sx, lean - 6.5, 13 + tap(o) * 0.9);
    }
    const hz = 19 + (typing && live ? Math.sin(p.phase * 0.7) * 0.3 : 0);
    // Someone waiting on a ticket looks around for help; everyone else glances up now and then.
    const turn = !live ? 0 : p.wave ? Math.sin(p.phase * 0.55) * 0.6 : glance(p.phase);
    place(out, p, headModel, 0, lean, hz, turn);
    if (p.headset) place(out, p, 'headset', 0, lean, hz, turn);
    return;
  }
  const walking = p.pose === 'walk';
  const helping = p.pose === 'help';
  const swing = walking ? s * (calm ? 1 : 2.1) : 0;
  const bob = calm ? 0 : walking ? Math.abs(s) * 0.8 : helping ? Math.max(0, Math.sin(p.phase * 0.9)) * 0.4 : 0;
  const lift = calm ? 0 : 1.1;
  place(out, p, 'leg', -2, -swing, walking ? Math.max(0, s) * lift : 0);
  place(out, p, 'leg', 2, swing, walking ? Math.max(0, -s) * lift : 0);
  place(out, p, 'torso', 0, 0, 12 + bob);
  if (p.tie) place(out, p, 'tie', 0, -3, 14 + bob);
  place(out, p, 'arm' + L, -5, swing, 12.5 + bob);
  // Helping at someone's desk: the right hand comes up and forward, pointing at their screen.
  if (helping) place(out, p, 'arm' + L, 5, -2.5 + (calm ? 0 : Math.sin(p.phase * 1.3) * 0.8), 15.5 + (calm ? 0 : Math.max(0, Math.sin(p.phase * 1.3)) * 1.5));
  else place(out, p, 'arm' + L, 5, -swing, 12.5 + bob);
  const turn = walking || calm ? 0 : helping ? Math.sin(p.phase * 0.5) * 0.25 : glance(p.phase + 3) * 1.2;
  place(out, p, headModel, 0, 0, 22 + bob, turn);
  if (p.headset) place(out, p, 'headset', 0, 0, 22 + bob, turn);
}
