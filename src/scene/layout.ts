import { ROW } from '../voxel/palette';
import { VOX_PER_M, hash3 } from '../voxel/model';
import { TIER1 } from '../content/company';
import type { SlotType } from '../content/items';

export type { SlotType };

/**
 * The tier-1 office ("Pivotly", GDD §6): a 22 × 15 m single floor.
 * Authored in metres, converted to voxels. y = 0 is the south wall.
 */
const M = VOX_PER_M;
const PI = Math.PI;
/** How far the floor slab sticks out past the outer walls, in voxels. */
export const SLAB_RIM = 8;

export interface PropDef {
  model: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  palRow: number;
  name: string;
  /** Props that belong to a slot are only drawn when that slot is filled. */
  slot?: string;
  /** With `slot`: drawn only when the slot holds one of these items (a folding table is not a desk). */
  items?: string[];
  /** Index into `seats`: this is the screen that seat works at. Dark when nobody sits there. */
  seat?: number;
  /** Drawn only when this flag is set (e.g. 'annex'), or only while it isn't. */
  when?: string;
  unless?: string;
  /** Arrives with the company: drawn once more than this many employee desks are installed… */
  fromSeat?: number;
  /** …or makes way for them: drawn only until then. */
  untilSeat?: number;
}

export interface SeatDef {
  x: number;
  y: number;
  yaw: number;
  kind: 'employee' | 'it' | 'player';
  slot?: string;
  /** The spot behind the chair: people get to and from the seat along the row behind it, not through their neighbours. */
  back?: Waypoint;
}

export interface WallDef {
  model: string;
  x: number;
  y: number;
  yaw: number;
  /** Outward normal of the room this wall bounds. Walls facing the camera cut away. */
  normal: [number, number];
}


export interface SlotDef {
  id: string;
  type: SlotType;
  x: number;
  y: number;
  yaw: number;
  label: string;
  /** Hidden until this flag is set (the IT area expansion, D40). */
  requires?: string;
}

export interface Waypoint {
  x: number;
  y: number;
}

export interface Layout {
  widthM: number;
  depthM: number;
  floors: PropDef[];
  walls: WallDef[];
  posts: PropDef[];
  props: PropDef[];
  seats: SeatDef[];
  slots: SlotDef[];
  waypoints: Record<string, Waypoint>;
  /** Employee desks arrive a block at a time: the desk count after each block. */
  deskBlocks: number[];
}

function prop(model: string, xm: number, ym: number, yaw = 0, zv = 0, name = model, extra: Partial<PropDef> = {}): PropDef {
  return { model, x: xm * M, y: ym * M, z: zv, yaw, palRow: ROW.BASE, name, ...extra };
}

/**
 * A desk with chair, monitor, keyboard and PC. `facing` = direction the sitter looks:
 * 'north' (+y) or 'south' (−y). (xm, ym) is the desk centre. `seatIndex` is where the caller
 * will put the returned seat in `seats`. A desk in a slot follows what was bought for it:
 * folding table, standard desk, or the desk with two monitors.
 */
function deskSet(xm: number, ym: number, facing: 'north' | 'south', kind: SeatDef['kind'], name: string, seatIndex: number, slot?: string, lite = false) {
  const dir = facing === 'north' ? 1 : -1;
  const deskYaw = facing === 'north' ? 0 : PI;
  const sitterYaw = facing === 'north' ? PI : 0;
  const extra = slot ? { slot } : {};
  const only = (...items: string[]) => (slot ? { slot, items } : {});
  const screen = { seat: seatIndex };
  const props: PropDef[] = [
    prop('desk', xm, ym, deskYaw, 0, name, only('standard_desk', 'dual_monitor_desk')),
    prop('monitor', xm, ym + dir * 0.18, deskYaw, 12, 'Monitor', { ...only('folding_table', 'standard_desk'), ...screen }),
    prop('keyboard', xm, ym - dir * 0.16, deskYaw, 12, 'Keyboard and mouse', extra),
    ...(lite ? [] : [prop('tower_pc', xm + dir * 0.55, ym + dir * 0.05, deskYaw, 0, 'Desktop PC', extra)]),
    prop('chair', xm, ym - dir * 0.78, sitterYaw, 0, 'Office chair', extra),
  ];
  if (slot) {
    props.push(prop('folding_table', xm, ym, deskYaw, 0, name, only('folding_table')));
    // Two screens, angled in toward the sitter.
    props.push(prop('monitor', xm - dir * 0.3, ym + dir * 0.16, deskYaw + 0.22, 12, 'Monitor', { ...only('dual_monitor_desk'), ...screen }));
    props.push(prop('monitor', xm + dir * 0.3, ym + dir * 0.16, deskYaw - 0.22, 12, 'Second monitor', { ...only('dual_monitor_desk'), ...screen }));
  }
  const seat: SeatDef = { x: xm * M, y: (ym - dir * 0.78) * M, yaw: sitterYaw, kind, ...extra };
  if (kind === 'employee') seat.back = { x: seat.x, y: (ym - dir * 1.38) * M };
  return { props, seat };
}

/** What ends up on a desk when nobody is looking: two things per desk, picked by desk number. */
function deskClutter(xm: number, ym: number, facing: 'north' | 'south', n: number): PropDef[] {
  const dir = facing === 'north' ? 1 : -1;
  const yaw = facing === 'north' ? 0 : PI;
  const kit: PropDef[] = [
    prop('desk_papers', xm - dir * 0.5, ym - dir * 0.1, yaw + 0.2, 12, 'Paperwork'),
    prop('desk_phone', xm + dir * 0.55, ym + dir * 0.2, yaw, 12, 'Desk phone'),
    prop('desk_tray', xm - dir * 0.53, ym + dir * 0.08, yaw, 12, 'In-tray'),
    prop('mug', xm + dir * 0.5, ym - dir * 0.2, yaw + n, 12, 'Mug'),
  ];
  const a = Math.floor(hash3(n, 3, 1) * 4);
  const b = (a + 1 + Math.floor(hash3(n, 5, 2) * 3)) % 4;
  // Papers and the in-tray share the left of the desk.
  return a + b === 2 && a !== b && (a === 0 || b === 0) ? [kit[a]] : [kit[a], kit[b]];
}

function wallRun(walls: WallDef[], axis: 'x' | 'y', fixed: number, from: number, to: number, normal: [number, number], special: Record<number, string> = {}) {
  for (let i = from; i < to; i++) {
    const model = special[i] ?? 'wall';
    // A wall model's front (−y) is the side with the pictures on: turn it away from `normal`.
    if (axis === 'x') walls.push({ model, x: (i + 0.5) * M, y: fixed * M, yaw: normal[1] > 0 ? 0 : PI, normal });
    else walls.push({ model, x: fixed * M, y: (i + 0.5) * M, yaw: normal[0] > 0 ? -PI / 2 : PI / 2, normal });
  }
}

/**
 * The IT department's area (metres): its own floor, a partition on the open-plan side,
 * open to the corridor. Characters inside leave through the lanes in `itExitPath`.
 */
export const IT_ZONE = { x0: 15, x1: 22, y0: 0, y1: 7 };
/** The IT annex (D40): the corner between the corridor and the server closet, once bought. */
export const ANNEX_ZONE = { x0: 15, x1: 22, y0: 7, y1: 11 };
/** Gap between the two rows of IT desks, used as the walkway out of the back row. */
export const IT_LANE_X = 18.4;

/**
 * How many employees the office shows (R13). One person per employee until the floor is full of
 * proper clusters; after that the picture is a sample, like the ticket bubbles: the last desks
 * (a bench along the south wall, then the breakout corner) fill as the company heads for
 * Series A, where this office is bursting.
 */
export const EMPLOYEE_SEATS = 44;
const ONE_TO_ONE = 34;

export function visibleEmployees(headcount: number): number {
  const h = Math.floor(headcount);
  if (h <= ONE_TO_ONE) return Math.max(0, h);
  const full = TIER1.milestoneHeadcount;
  return Math.min(EMPLOYEE_SEATS, ONE_TO_ONE + Math.round(((h - ONE_TO_ONE) * (EMPLOYEE_SEATS - ONE_TO_ONE)) / (full - ONE_TO_ONE)));
}

/** Desks installed for a company that has been this big: whole blocks, bought just before they're needed. */
export function desksFor(layout: Layout, peakHeadcount: number): number {
  const need = visibleEmployees(peakHeadcount);
  return layout.deskBlocks.find((n) => n >= need) ?? EMPLOYEE_SEATS;
}

export function buildStartupLayout(): Layout {
  const W = 22;
  const D = 15;
  const floors: PropDef[] = [];
  const isCloset = (x: number, y: number) => x >= 18 && y >= 11;
  const isKitchen = (x: number, y: number) => x < 5 && y >= 11;
  for (let y = 0; y < D; y++)
    for (let x = 0; x < W; x++) {
      const isIT = x >= IT_ZONE.x0 && y < IT_ZONE.y1;
      const isAnnex = x >= ANNEX_ZONE.x0 && y >= ANNEX_ZONE.y0 && y < ANNEX_ZONE.y1;
      // Carpet tiles come from two dye lots and nobody laid them all the same way round.
      const n = hash3(x, y, 3);
      const lot = { palRow: n > 0.55 ? ROW.CARPET_ALT : ROW.BASE };
      const turn = (Math.floor(hash3(x, y, 9) * 4) * PI) / 2;
      const tile = (model: string, yaw: number, extra: Partial<PropDef> = {}) => floors.push(prop(model, x + 0.5, y + 0.5, yaw, -1, 'Floor', { ...lot, ...extra }));
      // The painted stripe runs along the IT area's open (north) edge, and moves out with the annex.
      const annexEdge = y === ANNEX_ZONE.y1 - 1 && x < 18;
      if (isCloset(x, y)) floors.push(prop(x === 19 && y === 13 ? 'floor_raised_vent' : 'floor_raised', x + 0.5, y + 0.5, 0, -1, 'Floor'));
      else if (isKitchen(x, y)) floors.push(prop('floor_lino', x + 0.5, y + 0.5, 0, -1, 'Floor'));
      else if (isAnnex) {
        tile('floor_carpet', turn, { unless: 'annex' });
        tile(annexEdge ? 'floor_it_edge' : 'floor_it', annexEdge ? PI : turn, { when: 'annex' });
      } else if (isIT && y === IT_ZONE.y1 - 1) {
        tile('floor_it_edge', PI, { unless: 'annex' });
        tile('floor_it', turn, { when: 'annex' });
      } else tile(isIT ? 'floor_it' : 'floor_carpet', turn);
    }

  // The slab's rim: front edge (model −y) faces out on every side.
  const slabZ = -12;
  floors.push(prop('slab_x', W / 2, -SLAB_RIM / 2 / M, 0, slabZ, 'Slab'));
  floors.push(prop('slab_x', W / 2, D + SLAB_RIM / 2 / M, PI, slabZ, 'Slab'));
  floors.push(prop('slab_y', W + SLAB_RIM / 2 / M, D / 2, PI / 2, slabZ, 'Slab'));
  floors.push(prop('slab_y', -SLAB_RIM / 2 / M, D / 2, -PI / 2, slabZ, 'Slab'));

  // ── walls ──
  const walls: WallDef[] = [];
  const win = (idx: number[]) => Object.fromEntries(idx.map((i) => [i, 'wall_window']));
  wallRun(walls, 'x', 0, 0, W, [0, -1], { 10: 'wall_door', 5: 'wall_poster', 13: 'wall_clock' });
  wallRun(walls, 'x', D, 0, W, [0, 1], { ...win([2, 3, 6, 7, 10, 11, 14, 15]), 5: 'wall_clock', 8: 'wall_poster', 12: 'wall_poster', 16: 'wall_board', 17: 'wall_poster' });
  wallRun(walls, 'y', 0, 0, D, [-1, 0], { ...win([6, 7]), 8: 'wall_board' });
  wallRun(walls, 'y', W, 0, D, [1, 0], { ...win([2, 3, 6, 7]), 9: 'wall_board' });
  // Server closet (x 18..22, y 11..15): normals point OUT of the closet.
  wallRun(walls, 'x', 11, 18, W, [0, -1], { 19: 'wall_doorway' });
  wallRun(walls, 'y', 18, 11, D, [-1, 0]);
  const posts = [
    [0, 0], [W, 0], [0, D], [W, D], [18, 11], [18, D], [W, 11],
  ].map(([x, y]) => prop('wall_post', x, y, 0, 0, 'Wall'));

  const props: PropDef[] = [];
  const seats: SeatDef[] = [];

  // ── open-plan: 4 clusters of 4 desks (16 seats; the startup starts with 12) ──
  // Aisles run north–south at x = 1.9, 8.25 and 14.5 m (see AISLES_X in scene.ts); keep them clear.
  const clusters: [number, number][] = [[5.5, 4.6], [11, 4.6], [5.5, 9.4], [11, 9.4]];
  let n = 0;
  for (const [cx, cy] of clusters) {
    for (const dx of [-0.75, 0.75]) {
      for (const facing of ['north', 'south'] as const) {
        const ym = facing === 'north' ? cy - 0.45 : cy + 0.45;
        const set = deskSet(cx + dx, ym, facing, 'employee', `Desk ${++n}`, seats.length);
        props.push(...set.props, ...deskClutter(cx + dx, ym, facing, n));
        seats.push(set.seat);
      }
      props.push(prop('cubicle_wall', cx + dx, cy, 0, 0, 'Cubicle partition'));
    }
  }
  // A little personal clutter.
  props.push(prop('paper_s', 10.0, 10.0, 0.2, 12, 'Printouts nobody will read'));
  // ── growth (R13): desks that arrive as the company hires, a block at a time ──
  // Bench desks: no tower PC (laptops by now), one thing on the desk, all of it bought in bulk.
  const deskBlocks = [seats.length];
  const block = (desks: [number, number, 'north' | 'south'][], extra: PropDef[] = []) => {
    const fromSeat = deskBlocks[deskBlocks.length - 1];
    for (const [x, ym, facing] of desks) {
      const set = deskSet(x, ym, facing, 'employee', `Desk ${++n}`, seats.length, undefined, true);
      for (const p of [...set.props, ...deskClutter(x, ym, facing, n).slice(0, 1)]) props.push({ ...p, fromSeat });
      seats.push(set.seat);
    }
    for (const p of extra) props.push({ ...p, fromSeat });
    deskBlocks.push(deskBlocks[deskBlocks.length - 1] + desks.length);
  };
  const facingPair = (x: number, cy: number): [number, number, 'north' | 'south'][] => [[x, cy - 0.45, 'north'], [x, cy + 0.45, 'south']];
  const divider = (x: number, cy: number) => prop('cubicle_wall', x, cy, 0, 0, 'Cubicle partition');
  // 17–24: each cluster gets a third pair on its outer side.
  for (const [cx, cy] of clusters) {
    const x = cx < 8 ? cx - 2.25 : cx + 2.25;
    block(facingPair(x, cy), [divider(x, cy)]);
  }
  // 25–34: a third row of clusters along the north wall.
  block([...facingPair(5.7, 12.9), ...facingPair(7.2, 12.9)], [divider(5.7, 12.9), divider(7.2, 12.9)]);
  block([10.25, 11.75, 13.25].flatMap((x) => facingPair(x, 12.9)), [10.25, 11.75, 13.25].map((x) => divider(x, 12.9)));
  // 35–40: a bench along the south wall, either side of the front door. People sit with their backs to the room.
  block([4.0, 5.5, 7.0, 8.5, 12.5, 14.0].map((x) => [x, 0.55, 'south']));
  // 41–44: the breakout corner becomes desks.
  block([...facingPair(15.7, 12.9), ...facingPair(17.2, 12.9)], [divider(15.7, 12.9), divider(17.2, 12.9)]);
  const SOUTH_BENCH = deskBlocks[deskBlocks.length - 3];
  const BREAKOUT = deskBlocks[deskBlocks.length - 2];


  // ── IT department (SE): your desk + IT desk slots, behind a partition ──
  // Partition on the open-plan side (x = 15 m), stopping short of the corridor.
  for (const y of [0.75, 2.25, 3.75, 5.25, 5.65]) props.push(prop('it_partition', IT_ZONE.x0, y, PI / 2, 0, 'Partition: IT department'));
  props.push(prop('sign_it', 15.5, 6.6, 0, 0, 'IT department sign'));
  props.push(prop('decal_it', 17.9, 6.4, 0, 0, 'Floor marking: IT'));
  // The wallboard stands at the open end of the IT area and faces south: at the default camera,
  // so the service level's colour shows without rotating.
  props.push(prop('dashboard', 20.8, 6.45, 0, 0, 'IT wallboard: the queue, live'));
  const player = deskSet(19.6, 2.2, 'south', 'player', 'Your desk', seats.length);
  props.push(...player.props);
  props.push(prop('monitor', 19.05, 2.38, PI + 0.25, 12, 'Second monitor'));
  props.push(prop('server_tower', 20.45, 2.6, PI, 0, '"The Server" (under your desk)'));
  props.push(prop('box_stack', 21.3, 0.8, 0.1, 0, 'Laptops awaiting imaging'));
  props.push(prop('desk_fan', 20.4, 2.1, PI - 0.4, 12, 'Desk fan'));
  props.push(prop('filing_cabinet', 21.55, 4.4, -PI / 2, 0, 'Filing cabinet (warranty cards, 2009–2014)'));
  props.push(prop('whiteboard', 21.6, 2.75, -PI / 2, 0, 'Whiteboard: the network diagram'));
  seats.push(player.seat);

  const slots: SlotDef[] = [];
  // Front row (y 4.9) walks straight out to the corridor; the back row uses the lane at IT_LANE_X.
  const itDesks: [number, number][] = [[17.2, 2.2], [17.2, 4.9], [19.6, 4.9]];
  itDesks.forEach(([x, y], i) => {
    const id = `it_desk_${i + 1}`;
    slots.push({ id, type: 'it_desk', x: x * M, y: (y - 0.5) * M, yaw: 0, label: `IT desk ${i + 1}` });
    const set = deskSet(x, y, 'south', 'it', `IT desk ${i + 1}`, seats.length, id);
    props.push(...set.props);
    seats.push(set.seat);
  });

  // ── IT annex (D40): three more desks facing north, a lane to the closet door at x 19.5 ──
  const annexDesks: [number, number][] = [[16.0, 9.6], [17.5, 9.6], [21.0, 9.6]];
  annexDesks.forEach(([x, y], i) => {
    const id = `it_desk_${i + 4}`;
    slots.push({ id, type: 'it_desk', x: x * M, y: (y + 0.5) * M, yaw: 0, label: `IT desk ${i + 4} (annex)`, requires: 'annex' });
    const set = deskSet(x, y, 'north', 'it', `IT desk ${i + 4}`, seats.length, id);
    props.push(...set.props);
    seats.push(set.seat);
  });
  for (const y of [8.25, 9.75]) props.push(prop('it_partition', ANNEX_ZONE.x0, y, PI / 2, 0, 'Partition: IT annex', { when: 'annex' }));

  // ── server closet (NE) ──
  for (const [i, x] of [20.6, 19.6].entries()) {
    const slot = `rack_${i + 1}`;
    props.push(prop('rack', x, 14.3, 0, 0, `Rack ${i + 1}`, { slot, items: ['proper_rack'] }));
    props.push(prop('rack_half', x, 14.3, 0, 0, `Rack ${i + 1} (half height)`, { slot, items: ['small_rack'] }));
  }
  slots.push({ id: 'rack_1', type: 'rack', x: 20.6 * M, y: 14.3 * M, yaw: 0, label: 'Rack slot 1' });
  slots.push({ id: 'rack_2', type: 'rack', x: 19.6 * M, y: 14.3 * M, yaw: 0, label: 'Rack slot 2' });
  props.push(prop('desk_fan', 21.4, 12.2, PI * 0.8, 0, 'Desk fan ("cooling")'));
  props.push(prop('box_stack', 18.8, 12.0, 0.5, 0, 'Spare parts (unlabelled)'));

  // ── kitchen (NW) ──
  props.push(prop('counter', 2.2, 14.55, 0, 0, 'Kitchen counter'));
  props.push(prop('coffee_machine', 1.3, 14.6, 0, 14, 'Coffee machine', { slot: 'utility_kitchen', items: ['drip_coffee'] }));
  props.push(prop('espresso_machine', 1.3, 14.55, 0, 14, 'Bean-to-cup espresso machine', { slot: 'utility_kitchen', items: ['bean_to_cup'] }));
  slots.push({ id: 'utility_kitchen', type: 'utility', x: 1.3 * M, y: 14.0 * M, yaw: 0, label: 'Kitchen utility slot' });
  props.push(prop('mug', 2.4, 14.4, 0, 14, 'Mug (not yours)'));
  props.push(prop('fridge', 4.55, 14.45, 0, 0, 'Fridge (passive-aggressive notes inside)'));
  props.push(prop('water_cooler', 0.5, 12.2, PI / 2, 0, 'Water cooler'));
  props.push(prop('trash_bin', 3.0, 13.6, 0, 0, 'Bin'));

  // ── printer corner (SW) ──
  props.push(prop('low_cabinet', 1.4, 1.2, 0, 0, 'Printer cabinet'));
  props.push(prop('printer', 1.4, 1.2, 0, 8, 'The Printer'));
  props.push(prop('ooo_sign', 1.4, 0.88, 0, 11, 'OUT OF ORDER sign'));
  props.push(prop('paper_m', 2.6, 0.9, 0.3, 0, 'Misprints'));
  props.push(prop('trash_bin', 2.6, 1.6, 0, 0, 'Bin'));

  // ── the corners nobody budgeted for ──
  // Breakout corner under the notice board, north wall.
  // It lasts until the company needs the floor for desks.
  props.push(prop('rug', 16.3, 13.75, 0, 0, 'Rug (the "collaboration zone")', { untilSeat: BREAKOUT }));
  props.push(prop('sofa', 16.3, 14.5, 0, 1, 'Sofa: seen three funding rounds', { untilSeat: BREAKOUT }));
  props.push(prop('coffee_table', 16.3, 13.45, 0, 1, 'Coffee table', { untilSeat: BREAKOUT }));
  // By the front door.
  props.push(prop('doormat', 10.5, 0.75, 0, 0, 'Doormat'));
  props.push(prop('coat_rack', 9.65, 0.4, 0.3, 0, 'Coat rack'));
  props.push(prop('plant', 11.4, 0.5, 2.1, 0, 'Office plant'));
  props.push(prop('box_stack', 7.4, 0.7, -0.2, 0, 'Deliveries (for someone who left in June)', { untilSeat: SOUTH_BENCH }));
  // Binders, against the walls you see from the default camera, so their spines face it.
  props.push(prop('bookshelf', 0.4, 2.95, PI / 2, 0, 'Binders: policies, audits, the 2016 DR plan'));
  props.push(prop('bookshelf', 0.4, 10.1, PI / 2, 0, 'Binders: more of them'));

  // ── greenery and filing ──
  props.push(prop('plant', 15.4, 0.7, 0, 0, 'Office plant'));
  props.push(prop('plant', 0.6, 6.1, 1, 0, 'Office plant'));
  props.push(prop('plant', 15.4, 14.4, 2, 0, 'Office plant (plastic)', { untilSeat: BREAKOUT }));
  props.push({ ...prop('plant', 4.65, 11.4, 0.5, 0, 'Office plant (nobody waters it)'), palRow: ROW.PLANT_DEAD });
  props.push(prop('filing_cabinet', 0.45, 4.6, PI / 2, 0, 'Filing cabinet'));
  props.push(prop('filing_cabinet', 0.45, 5.2, PI / 2, 0, 'Filing cabinet'));

  const waypoints: Record<string, Waypoint> = {
    coffee: { x: 1.4 * M, y: 13.6 * M },
    water: { x: 1.2 * M, y: 12.2 * M },
    fridge: { x: 4.5 * M, y: 13.5 * M },
    printer: { x: 1.4 * M, y: 2.2 * M },
    aisle_w: { x: 1.9 * M, y: 7.0 * M },
    aisle_mid: { x: 8.25 * M, y: 7.0 * M },
    aisle_e: { x: 14.5 * M, y: 7.0 * M },
    it_corner: { x: IT_LANE_X * M, y: 3.6 * M },
    closet: { x: 19.5 * M, y: 12.6 * M },
    entrance: { x: 10.5 * M, y: 1.0 * M },
  };

  return { widthM: W, depthM: D, floors, walls, posts, props, seats, slots, waypoints, deskBlocks };
}
