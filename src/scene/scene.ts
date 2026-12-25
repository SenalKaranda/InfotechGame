import type { DrawItem, ShadowItem } from '../render/stackRenderer';
import { CHARACTER_ROWS, IT_ROWS, ROW } from '../voxel/palette';
import { VOX_PER_M } from '../voxel/model';
import { HEAD_MODELS, IT_HEADS, modelDims, WALL_H, WALL_T } from '../voxel/models';
import { ANNEX_ZONE, IT_LANE_X, IT_ZONE, SLAB_RIM, type Layout, type PropDef, type SeatDef, type Waypoint } from './layout';
import { puppetHeadTop, puppetParts, type Pose } from './puppet';

/**
 * Turns the layout plus a few visual targets (headcount, IT staff, open-ticket sample,
 * filled slots) into draw items. The sim never sees any of this (TECH §2): the scene is
 * a *sampled* picture of the aggregate state (D9).
 */
const M = VOX_PER_M;
const WALK_SPEED = 1.35 * M; // voxels per second
const AISLES_X = [1.9 * M, 8.25 * M, 14.5 * M];
const CORRIDOR_Y = 7.0 * M;
const CUT_HEIGHT = 4;

/**
 * Shadow casters that are tighter than their model's bounding box: [width, depth, height] of
 * the box that casts, centred on the footprint. `null` casts nothing. Anything not listed
 * casts its whole bounding box.
 */
const SHADOW_BOX: Record<string, [number, number, number] | null> = {
  chair: [6, 6, 13],
  plant: [5, 5, 13],
  whiteboard: [24, 2, 26],
  sign_it: [3, 1, 24],
  dashboard: [26, 2, 32],
  desk_fan: null,
  slot_marker: null,
};

export type PickKind = 'prop' | 'person' | 'slot';

export type PersonRole = 'employee' | 'it' | 'player';

export interface PickInfo {
  kind: PickKind;
  name: string;
  /** For people: who they are to you. */
  role?: PersonRole;
  /** Slot id for slot props / markers; character id for people. */
  ref?: string;
}

type Role = 'employee' | 'it' | 'player';

interface Character {
  id: string;
  name: string;
  role: Role;
  palRow: number;
  head: string;
  longSleeves: boolean;
  seat: SeatDef | null;
  x: number;
  y: number;
  yaw: number;
  phase: number;
  pose: Pose;
  path: Waypoint[];
  /** Seconds left in the current pause / task. */
  wait: number;
  mode: 'seated' | 'walking' | 'errand' | 'fixing' | 'returning';
  ticket: boolean;
  /** For IT staff: the employee they're helping. */
  helping: Character | null;
  pickId: number;
  present: boolean;
}

export interface SceneTargets {
  employees: number;
  itStaff: number;
  bubbles: number;
  filledSlots: Set<string>;
  /** What each slot holds (item id), so a folding table doesn't look like a desk. Read-only view of the sim. */
  slotItems?: Record<string, string | null>;
  /** Unlocked areas (e.g. 'annex'): conditional floors, props and slot markers. */
  flags?: Set<string>;
  /** 0..1 how frantic things are; makes people move faster. */
  stress: number;
  /** Names of hired techs, in hiring order, so the 3D view and the roster agree. */
  itNames?: string[];
  /** Employee desks installed so far (they arrive in blocks as the company grows). */
  desks?: number;
}

const FIRST = ['Alex', 'Sam', 'Priya', 'Jordan', 'Mei', 'Tom', 'Ade', 'Lena', 'Raj', 'Chris', 'Noor', 'Dev', 'Ola', 'Kim', 'Luis', 'Hana', 'Ben', 'Zoe', 'Omar', 'Ines', 'Kai', 'Ruth', 'Theo', 'Yuki'];
const LAST = 'ABCDEFGHJKLMNOPRSTVWZ';

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Yaw that turns a model's front (local −y) toward direction (dx, dy). */
export function faceYaw(dx: number, dy: number): number {
  return Math.atan2(dx, -dy);
}

function nearestAisle(x: number): number {
  let best = AISLES_X[0];
  for (const a of AISLES_X) if (Math.abs(a - x) < Math.abs(best - x)) best = a;
  return best;
}

function inIT(x: number, y: number): boolean {
  if (x > ANNEX_ZONE.x0 * M && y > (ANNEX_ZONE.y0 + 0.6) * M && y < ANNEX_ZONE.y1 * M) return true;
  return x > IT_ZONE.x0 * M && y < (IT_ZONE.y1 - 0.6) * M;
}

/** From a spot inside the IT area out to the corridor, never through the partition. */
function itExitPath(x: number, y: number): Waypoint[] {
  // Back-row seats go round the front-row desks via the lane between them.
  if (y < 4 * M) return [{ x: IT_LANE_X * M, y }, { x: IT_LANE_X * M, y: CORRIDOR_Y }];
  return [{ x, y: CORRIDOR_Y }];
}

/** Manhattan route via the vertical aisles and the central corridor. */
function route(fx: number, fy: number, to: Waypoint): Waypoint[] {
  const pts: Waypoint[] = [];
  let cx = fx;
  let cy = fy;
  if (inIT(fx, fy)) {
    pts.push(...itExitPath(fx, fy));
    cx = pts[pts.length - 1].x;
    cy = CORRIDOR_Y;
  }
  // Into the IT area: the exit path, reversed (its first point is on the corridor).
  const entry = inIT(to.x, to.y) ? itExitPath(to.x, to.y).reverse() : null;
  const destX = entry ? entry[0].x : to.x;
  const onCorridor = cy === CORRIDOR_Y;
  const a2 = entry ? null : nearestAisle(destX);
  if (!onCorridor) {
    const a1 = nearestAisle(cx);
    pts.push({ x: a1, y: cy });
    if (entry || a1 !== a2) pts.push({ x: a1, y: CORRIDOR_Y });
  }
  if (entry) {
    pts.push(...entry);
  } else {
    if (onCorridor || pts[pts.length - 1]?.y === CORRIDOR_Y) pts.push({ x: a2!, y: CORRIDOR_Y });
    pts.push({ x: a2!, y: to.y });
    // Closet is reached through its door on the y = 11 m wall.
    if (to.x > 18 * M && to.y > 11 * M) pts.push({ x: 19.5 * M, y: 10.3 * M }, { x: 19.5 * M, y: 11.8 * M });
  }
  pts.push({ x: to.x, y: to.y });
  return pts;
}

export interface SceneVisuals {
  outage: boolean;
  ledRow: number;
  plantsDead: boolean;
  /** Paper pile on your desk, sized by the backlog. */
  paperModel: string | null;
  /** Palette row of the IT wallboard: how the service level is doing. */
  dashRow: number;
}

export class Scene {
  /** The floor plate: the building footprint plus the slab's rim. Shadows are clipped to it. */
  readonly bounds: [number, number, number, number];
  hoverId = 0;
  selectedId = 0;
  visual: SceneVisuals = { outage: false, ledRow: ROW.LED_OK, plantsDead: false, paperModel: null, dashRow: ROW.BASE };
  /** Who works at each seat (index into layout.seats), for screens that go dark when nobody does. */
  private seatOwner = new Map<number, Character>();
  readonly pickInfo = new Map<number, PickInfo>();
  private characters: Character[] = [];
  private wallHeights: number[];
  private rng = rand(1234);
  private nextPick = 1;
  private propPick = new Map<PropDef, number>();
  private slotMarkerPick = new Map<string, number>();
  private targets: SceneTargets = { employees: 12, itStaff: 0, bubbles: 0, filledSlots: new Set(), stress: 0 };
  /** Reduced motion: nothing moves unless it is going somewhere. */
  private calm = false;

  constructor(readonly layout: Layout) {
    this.wallHeights = layout.walls.map(() => WALL_H);
    this.bounds = [-SLAB_RIM, -SLAB_RIM, layout.widthM * M + SLAB_RIM, layout.depthM * M + SLAB_RIM];
    for (const p of layout.props) {
      const id = this.nextPick++;
      this.propPick.set(p, id);
      this.pickInfo.set(id, { kind: p.slot ? 'slot' : 'prop', name: p.name, ref: p.slot });
    }
    for (const s of layout.slots) {
      const id = this.nextPick++;
      this.slotMarkerPick.set(s.id, id);
      this.pickInfo.set(id, { kind: 'slot', name: `${s.label} (empty)`, ref: s.id });
    }
    const empSeats = layout.seats.filter((s) => s.kind === 'employee');
    empSeats.forEach((seat, i) => this.addCharacter('employee', seat, CHARACTER_ROWS[i % CHARACTER_ROWS.length], i));
    const playerSeat = layout.seats.find((s) => s.kind === 'player')!;
    this.addCharacter('player', playerSeat, ROW.PLAYER, 99, 'You');
    layout.seats.filter((s) => s.kind === 'it').forEach((seat, i) => this.addCharacter('it', seat, IT_ROWS[i % IT_ROWS.length], 200 + i));
  }

  private addCharacter(role: Role, seat: SeatDef, palRow: number, n: number, name?: string): void {
    const id = `${role}_${n}`;
    const pickId = this.nextPick++;
    const nm = name ?? `${FIRST[(n * 7 + 3) % FIRST.length]} ${LAST[(n * 5 + 1) % LAST.length]}.`;
    this.pickInfo.set(pickId, { kind: 'person', name: nm, role, ref: id });
    // A headset has to fit over the hair, so IT picks from the flatter styles.
    const heads = role === 'employee' ? HEAD_MODELS.length : IT_HEADS;
    const head = role === 'player' ? 'head_short' : HEAD_MODELS[(n * 7 + (role === 'it' ? 2 : 0)) % heads];
    this.characters.push({
      id, name: nm, role, palRow, head, longSleeves: role === 'player' || n % 3 === 1, seat,
      x: seat.x, y: seat.y, yaw: seat.yaw, phase: this.rng() * 10,
      pose: 'type', path: [], wait: 2 + this.rng() * 20, mode: 'seated',
      ticket: false, helping: null, pickId, present: role === 'player',
    });
    this.seatOwner.set(this.layout.seats.indexOf(seat), this.characters[this.characters.length - 1]);
  }

  setTargets(t: SceneTargets): void {
    this.targets = t;
  }

  /** Number of visible ticket bubbles right now. */
  bubbleCount(): number {
    return this.characters.filter((c) => c.present && c.ticket).length;
  }

  /** Pop the ticket bubble over a character (personal fix by clicking). */
  popTicket(ref: string): boolean {
    const c = this.characters.find((x) => x.id === ref);
    if (!c || !c.ticket) return false;
    c.ticket = false;
    return true;
  }

  hasTicket(ref: string): boolean {
    return !!this.characters.find((x) => x.id === ref)?.ticket;
  }

  /** World position of a character's head, for floating text. */
  headPosition(ref: string): [number, number, number] | null {
    const c = this.characters.find((x) => x.id === ref);
    return c ? [c.x, c.y, puppetHeadTop(c.pose)] : null;
  }

  update(dt: number, cameraForward: [number, number], calm = false): void {
    this.calm = calm;
    this.syncPresence();
    this.syncBubbles();
    const speedMul = 1 + this.targets.stress * 0.6;
    for (const c of this.characters) {
      if (!c.present) continue;
      c.phase += dt * (c.mode === 'seated' || c.mode === 'fixing' ? 3 : 9 * speedMul);
      this.think(c, dt, speedMul);
    }
    this.updateWalls(dt, cameraForward);
  }

  private syncPresence(): void {
    const emps = this.characters.filter((c) => c.role === 'employee');
    emps.forEach((c, i) => {
      const want = i < this.targets.employees;
      if (want && !c.present) {
        c.present = true;
        c.mode = 'seated';
        c.x = c.seat!.x;
        c.y = c.seat!.y;
      } else if (!want && c.present) {
        c.present = false;
        c.ticket = false;
      }
    });
    const its = this.characters.filter((c) => c.role === 'it');
    const filled = this.targets.filledSlots;
    const eligible = its.filter((c) => c.seat?.slot && filled.has(c.seat.slot));
    const wantedList = eligible.slice(0, this.targets.itStaff);
    const wanted = new Set(wantedList);
    // Show the sim's tech names, not invented ones.
    wantedList.forEach((c, i) => {
      const nm = this.targets.itNames?.[i];
      if (nm && c.name !== nm) {
        c.name = nm;
        this.pickInfo.set(c.pickId, { kind: 'person', name: nm, role: 'it', ref: c.id });
      }
    });
    for (const c of its) {
      const want = wanted.has(c);
      if (want && !c.present) {
        c.present = true;
        c.mode = 'seated';
        c.x = c.seat!.x;
        c.y = c.seat!.y;
        c.yaw = c.seat!.yaw;
        c.path = [];
      } else if (!want && c.present) {
        c.present = false;
        c.helping = null;
      }
    }
  }

  private syncBubbles(): void {
    const seated = this.characters.filter((c) => c.role === 'employee' && c.present);
    let have = seated.filter((c) => c.ticket).length;
    const want = Math.min(this.targets.bubbles, seated.length);
    let guard = 0;
    while (have < want && guard++ < 50) {
      const pick = seated[Math.floor(this.rng() * seated.length)];
      if (!pick.ticket) {
        pick.ticket = true;
        have++;
      }
    }
    guard = 0;
    while (have > want && guard++ < 50) {
      const withT = seated.filter((c) => c.ticket && !this.characters.some((h) => h.helping === c));
      if (!withT.length) break;
      withT[Math.floor(this.rng() * withT.length)].ticket = false;
      have--;
    }
  }

  private startWalk(c: Character, to: Waypoint & { back?: Waypoint }, mode: Character['mode']): void {
    // Out of a seat: step back from the desk first, then along the row behind the chairs.
    // Into one: the same, the other way round.
    const out = c.mode === 'seated' && c.seat?.back ? c.seat.back : null;
    const from = out ?? c;
    c.path = [...(out ? [out] : []), ...route(from.x, from.y, to.back ?? to), ...(to.back ? [{ x: to.x, y: to.y }] : [])];
    c.mode = mode;
    c.pose = 'walk';
  }

  private think(c: Character, dt: number, speedMul: number): void {
    if (c.mode === 'walking' || c.mode === 'returning' || (c.mode === 'errand' && c.path.length)) {
      this.walk(c, dt, speedMul);
      return;
    }
    c.wait -= dt;
    if (c.role === 'player') {
      c.pose = 'type';
      return;
    }
    if (c.mode === 'seated') {
      c.pose = 'type';
      if (c.wait > 0) return;
      if (c.role === 'employee') {
        if (!c.ticket && this.rng() < 0.35) {
          const dests = ['coffee', 'water', 'fridge', 'printer'];
          const wp = this.layout.waypoints[dests[Math.floor(this.rng() * dests.length)]];
          c.wait = 2 + this.rng() * 4;
          this.startWalk(c, wp, 'errand');
        } else c.wait = 6 + this.rng() * 18;
      } else if (c.role === 'it') {
        const claimed = new Set(this.characters.map((h) => h.helping));
        const open = this.characters.filter((e) => e.present && e.ticket && e.mode === 'seated' && !claimed.has(e));
        if (open.length) {
          const target = open[Math.floor(this.rng() * open.length)];
          c.helping = target;
          // Stand behind their chair, a little to one side, looking over their shoulder.
          const side = target.seat!.yaw === 0 ? 1 : -1;
          const behind = target.seat!.back ?? target.seat!;
          this.startWalk(c, { x: target.seat!.x + side * 7, y: behind.y }, 'walking');
        }
        c.wait = 0.5 + this.rng();
      }
      return;
    }
    if (c.mode === 'errand') {
      // Arrived at the errand spot: loiter, then go back.
      c.pose = 'stand';
      if (c.wait <= 0) this.startWalk(c, c.seat!, 'returning');
      return;
    }
    if (c.mode === 'fixing') {
      c.pose = 'help';
      if (c.helping) c.yaw = faceYaw(c.helping.x - c.x, c.helping.y - c.y);
      if (c.wait <= 0) {
        if (c.helping) c.helping.ticket = false;
        c.helping = null;
        this.startWalk(c, c.seat!, 'returning');
      }
    }
  }

  private walk(c: Character, dt: number, speedMul: number): void {
    let step = WALK_SPEED * speedMul * dt;
    while (step > 0 && c.path.length) {
      const wp = c.path[0];
      const dx = wp.x - c.x;
      const dy = wp.y - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.01) c.yaw = faceYaw(dx, dy);
      if (dist <= step) {
        c.x = wp.x;
        c.y = wp.y;
        step -= dist;
        c.path.shift();
      } else {
        c.x += (dx / dist) * step;
        c.y += (dy / dist) * step;
        step = 0;
      }
    }
    if (c.path.length) return;
    // Arrived.
    if (c.mode === 'returning') {
      c.mode = 'seated';
      c.yaw = c.seat!.yaw;
      c.pose = 'type';
      c.wait = c.role === 'it' ? 0.5 : 8 + this.rng() * 20;
    } else if (c.mode === 'walking' && c.role === 'it') {
      if (!c.helping || !c.helping.ticket || !c.helping.present) {
        c.helping = null;
        this.startWalk(c, c.seat!, 'returning');
      } else {
        c.mode = 'fixing';
        c.wait = 2.5 + this.rng() * 3 / (1 + this.targets.stress);
      }
    } else if (c.mode === 'errand') {
      c.pose = 'stand';
    }
  }

  private rowFor(p: PropDef, time: number): number {
    const v = this.visual;
    // A cheap per-prop clock: each one changes at its own moments.
    const tick = (period: number) => (this.calm ? 1 : Math.floor(time / period + ((p.x * 7 + p.y * 13) % 17) / 17));
    switch (p.model) {
      case 'monitor': {
        if (v.outage) return ROW.SCREEN_BSOD;
        const owner = p.seat === undefined ? undefined : this.seatOwner.get(p.seat);
        if (!owner?.present) return ROW.SCREEN_OFF;
        // Someone is typing here: the lines of text change now and then.
        return owner.mode === 'seated' && !owner.ticket && tick(0.7) % 3 === 0 ? ROW.SCREEN_ALT : p.palRow;
      }
      case 'rack':
      case 'rack_half':
      case 'server_tower':
      case 'tower_pc':
        // Activity lights: the B lights blink off for a beat. ledRow + 3 is the same state, dimmed.
        return p.model !== 'tower_pc' && tick(0.35) % 4 === 0 ? v.ledRow + 3 : v.ledRow;
      case 'dashboard':
        return v.dashRow;
      case 'plant':
        return v.plantsDead ? ROW.PLANT_DEAD : p.palRow;
      default:
        return p.palRow;
    }
  }

  /** A floor-standing prop's shadow: its bounding box (or the tighter SHADOW_BOX), centred on the footprint. */
  private castProp(p: PropDef, shadows: ShadowItem[]): void {
    const box = SHADOW_BOX[p.model];
    if (box === null) return;
    const m = modelDims(p.model);
    if (m.h < 2) return;
    // The pivot isn't always the footprint centre: move to the centre before rotating.
    const ox = m.w / 2 - m.pivot[0];
    const oy = m.d / 2 - m.pivot[1];
    const c = Math.cos(p.yaw);
    const s = Math.sin(p.yaw);
    const [w, d, h] = box ?? [m.w, m.d, m.h];
    shadows.push({ x: p.x + ox * c - oy * s, y: p.y + ox * s + oy * c, yaw: p.yaw, hw: w / 2, hd: d / 2, z0: 0, z1: h });
  }

  private updateWalls(dt: number, f: [number, number]): void {
    this.layout.walls.forEach((w, i) => {
      const facing = w.normal[0] * f[0] + w.normal[1] * f[1];
      const target = facing < -0.2 ? CUT_HEIGHT : WALL_H;
      const h = this.wallHeights[i];
      const rate = this.calm ? WALL_H : 140 * dt;
      this.wallHeights[i] = h < target ? Math.min(target, h + rate) : Math.max(target, h - rate);
    });
  }

  /** Emit draw items and shadows for the frame. */
  collect(time: number, items: DrawItem[], shadows: ShadowItem[], cameraForward: [number, number] = [0, 1]): void {
    const L = this.layout;
    const flagsFor = (id: number) => (id === this.selectedId ? 2 : id === this.hoverId ? 1 : 0);
    const flags = this.targets.flags ?? new Set<string>();
    const held = this.targets.slotItems;
    const desks = this.targets.desks ?? 16;
    const shown = (p: PropDef) =>
      (!p.when || flags.has(p.when)) && (!p.unless || !flags.has(p.unless)) && (!p.items || !p.slot || !held || p.items.includes(held[p.slot] ?? '')) &&
      (p.fromSeat === undefined || desks > p.fromSeat) && (p.untilSeat === undefined || desks <= p.untilSeat);
    for (const f of L.floors) if (shown(f)) items.push({ model: f.model, x: f.x, y: f.y, z: f.z, yaw: f.yaw, palRow: f.palRow });
    L.walls.forEach((w, i) => {
      items.push({ model: w.model, x: w.x, y: w.y, z: 0, yaw: w.yaw, maxLayer: Math.ceil(this.wallHeights[i]) });
      // A cut-away wall still casts its whole shadow: the wall is there, you're looking through it.
      // Windows and doorways let the light in: only what's around the opening casts.
      const box = (lx: number, hw: number, z0: number, z1: number) =>
        shadows.push({ x: w.x + lx * Math.cos(w.yaw), y: w.y + lx * Math.sin(w.yaw), yaw: w.yaw, hw, hd: WALL_T / 2, z0, z1 });
      if (w.model === 'wall_window') {
        box(0, M / 2, 0, 14);
        box(0, M / 2, 33, WALL_H);
      } else if (w.model === 'wall_door') {
        box(-7, 1, 0, 33);
        box(7, 1, 0, 33);
        box(0, M / 2, 33, WALL_H);
      } else box(0, M / 2, 0, WALL_H);
    });
    for (const p of L.posts) {
      // A post is cut if any wall touching it is cut.
      let h = WALL_H;
      L.walls.forEach((w, i) => {
        if (Math.abs(w.x - p.x) <= M / 2 + 1 && Math.abs(w.y - p.y) <= M / 2 + 1) h = Math.min(h, this.wallHeights[i]);
      });
      items.push({ model: p.model, x: p.x, y: p.y, z: 0, yaw: 0, maxLayer: Math.ceil(h) });
      shadows.push({ x: p.x, y: p.y, yaw: 0, hw: WALL_T / 2, hd: WALL_T / 2, z0: 0, z1: WALL_H });
    }
    const filled = this.targets.filledSlots;
    for (const p of L.props) {
      if ((p.slot && !filled.has(p.slot)) || !shown(p)) continue;
      const id = this.propPick.get(p)!;
      // A desk fan sweeps from side to side.
      const yaw = p.model === 'desk_fan' && !this.calm ? p.yaw + Math.sin(time * 0.9 + p.x) * 0.6 : p.yaw;
      items.push({ model: p.model, x: p.x, y: p.y, z: p.z, yaw, palRow: this.rowFor(p, time), pickId: id, flags: flagsFor(id) });
      if (p.z <= 0) this.castProp(p, shadows);
    }
    if (this.visual.paperModel) items.push({ model: this.visual.paperModel, x: 20.2 * M, y: 2.1 * M, z: 12, yaw: 0.25, palRow: ROW.BASE });
    for (const s of L.slots) {
      if (filled.has(s.id) || (s.requires && !flags.has(s.requires))) continue;
      const id = this.slotMarkerPick.get(s.id)!;
      items.push({ model: 'slot_marker', x: s.x, y: s.y, z: 0, yaw: s.yaw, palRow: ROW.BASE, pickId: id, flags: flagsFor(id) || 0 });
    }
    for (const c of this.characters) {
      if (!c.present) continue;
      puppetParts(
        {
          x: c.x, y: c.y, yaw: c.yaw, pose: c.pose, phase: c.phase, palRow: c.palRow, pickId: c.pickId, flags: flagsFor(c.pickId),
          head: c.head, longSleeves: c.longSleeves, wave: c.ticket && c.mode === 'seated' && !this.characters.some((h) => h.helping === c && h.mode === 'fixing'),
          headset: c.role !== 'employee', tie: c.role === 'player', calm: this.calm,
        },
        items,
      );
      const seated = c.pose === 'sit' || c.pose === 'type';
      shadows.push({ x: c.x, y: c.y, yaw: c.yaw, hw: 4, hd: seated ? 3 : 2.5, z0: 0, z1: puppetHeadTop(c.pose) - 1 });
      if (c.ticket) {
        const urgent = this.targets.stress > 0.6;
        items.push({
          model: 'ticket_bubble',
          x: c.x,
          y: c.y,
          z: puppetHeadTop(c.pose) + 3 + (this.calm ? 0 : Math.sin(time * 3 + c.phase) * 1.2),
          // Billboard toward the camera with a little wobble, so the "!" is always readable.
          yaw: faceYaw(-cameraForward[0], -cameraForward[1]) + (this.calm ? 0 : Math.sin(time * 2.2 + c.phase) * 0.35),
          palRow: urgent ? ROW.BASE : ROW.BUBBLE_AMBER,
          pickId: c.pickId,
        });
      }
    }
  }
}
