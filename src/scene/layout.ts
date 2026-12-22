import { ROW } from '../voxel/palette';
import { VOX_PER_M } from '../voxel/model';
import type { SlotType } from '../content/items';

export type { SlotType };

/**
 * The tier-1 office ("Pivotly", GDD §6): a 22 × 15 m single floor.
 * Authored in metres, converted to voxels. y = 0 is the south wall.
 */
const M = VOX_PER_M;
const PI = Math.PI;

export interface PropDef {
  model: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  palRow: number;
  name: string;
  shadow?: [rx: number, ry: number, alpha: number];
  /** Props that belong to a slot are only drawn when that slot is filled. */
  slot?: string;
  /** Drawn only when this flag is set (e.g. 'annex'), or only while it isn't. */
  when?: string;
  unless?: string;
}

export interface SeatDef {
  x: number;
  y: number;
  yaw: number;
  kind: 'employee' | 'it' | 'player';
  slot?: string;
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
}

function prop(model: string, xm: number, ym: number, yaw = 0, zv = 0, name = model, extra: Partial<PropDef> = {}): PropDef {
  return { model, x: xm * M, y: ym * M, z: zv, yaw, palRow: ROW.BASE, name, ...extra };
}

/**
 * A desk with chair, monitor, keyboard and PC. `facing` = direction the sitter looks:
 * 'north' (+y) or 'south' (−y). (xm, ym) is the desk centre.
 */
function deskSet(xm: number, ym: number, facing: 'north' | 'south', kind: SeatDef['kind'], name: string, slot?: string) {
  const dir = facing === 'north' ? 1 : -1;
  const deskYaw = facing === 'north' ? 0 : PI;
  const sitterYaw = facing === 'north' ? PI : 0;
  const extra = slot ? { slot } : {};
  const props: PropDef[] = [
    prop('desk', xm, ym, deskYaw, 0, name, { shadow: [13, 7, 0.32], ...extra }),
    prop('monitor', xm, ym + dir * 0.18, deskYaw, 12, 'Monitor', extra),
    prop('keyboard', xm, ym - dir * 0.16, deskYaw, 12, 'Keyboard', extra),
    prop('tower_pc', xm + 0.6, ym + dir * 0.05, deskYaw, 0, 'Desktop PC', extra),
    prop('chair', xm, ym - dir * 0.78, sitterYaw, 0, 'Office chair', { shadow: [4.5, 4.5, 0.3], ...extra }),
  ];
  const seat: SeatDef = { x: xm * M, y: (ym - dir * 0.78) * M, yaw: sitterYaw, kind, ...extra };
  return { props, seat };
}

function wallRun(walls: WallDef[], axis: 'x' | 'y', fixed: number, from: number, to: number, normal: [number, number], special: Record<number, string> = {}) {
  for (let i = from; i < to; i++) {
    const model = special[i] ?? 'wall';
    if (axis === 'x') walls.push({ model, x: (i + 0.5) * M, y: fixed * M, yaw: 0, normal });
    else walls.push({ model, x: fixed * M, y: (i + 0.5) * M, yaw: PI / 2, normal });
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
      const model = isCloset(x, y) ? 'floor_raised' : isKitchen(x, y) ? 'floor_lino' : isIT ? 'floor_it' : 'floor_carpet';
      if (isAnnex) {
        floors.push(prop('floor_carpet', x + 0.5, y + 0.5, 0, -1, 'Floor', { unless: 'annex' }));
        floors.push(prop('floor_it', x + 0.5, y + 0.5, 0, -1, 'Floor', { when: 'annex' }));
      } else floors.push(prop(model, x + 0.5, y + 0.5, 0, -1, 'Floor'));
    }

  // ── walls ──
  const walls: WallDef[] = [];
  const win = (idx: number[]) => Object.fromEntries(idx.map((i) => [i, 'wall_window']));
  wallRun(walls, 'x', 0, 0, W, [0, -1], { 10: 'wall_door' });
  wallRun(walls, 'x', D, 0, W, [0, 1], win([2, 3, 6, 7, 10, 11, 14, 15]));
  wallRun(walls, 'y', 0, 0, D, [-1, 0], win([6, 7]));
  wallRun(walls, 'y', W, 0, D, [1, 0], win([2, 3, 6, 7]));
  // Server closet (x 18..22, y 11..15): normals point OUT of the closet.
  wallRun(walls, 'x', 11, 18, W, [0, -1], { 19: 'wall_door' });
  wallRun(walls, 'y', 18, 11, D, [-1, 0]);
  const posts = [
    [0, 0], [W, 0], [0, D], [W, D], [18, 11], [18, D], [W, 11],
  ].map(([x, y]) => prop('wall_post', x, y, 0, 0, 'Wall'));

  const props: PropDef[] = [];
  const seats: SeatDef[] = [];

  // ── open-plan: 4 clusters of 4 desks (16 seats; the startup starts with 12) ──
  const clusters: [number, number][] = [[5.5, 4.6], [11, 4.6], [5.5, 9.4], [11, 9.4]];
  let n = 0;
  for (const [cx, cy] of clusters) {
    for (const dx of [-0.75, 0.75]) {
      for (const facing of ['north', 'south'] as const) {
        const ym = facing === 'north' ? cy - 0.45 : cy + 0.45;
        const set = deskSet(cx + dx, ym, facing, 'employee', `Desk ${++n}`);
        props.push(...set.props);
        seats.push(set.seat);
      }
      props.push(prop('cubicle_wall', cx + dx, cy, 0, 0, 'Cubicle partition'));
    }
  }
  // A little personal clutter.
  props.push(prop('mug', 4.4, 4.05, 0, 12, 'Mug: "World\'s Okayest Employee"'));
  props.push(prop('mug', 11.9, 9.9, 0.4, 12, 'Mug'));
  props.push(prop('paper_s', 10.0, 10.0, 0.2, 12, 'Printouts nobody will read'));

  // ── IT department (SE): your desk + IT desk slots, behind a partition ──
  // Partition on the open-plan side (x = 15 m), stopping short of the corridor.
  for (const y of [0.75, 2.25, 3.75, 5.25, 5.65]) props.push(prop('cubicle_wall', IT_ZONE.x0, y, PI / 2, 0, 'Partition: IT department'));
  props.push(prop('sign_it', 15.5, 6.55, 0, 0, 'IT department sign', { shadow: [5, 2, 0.25] }));
  const player = deskSet(19.6, 2.2, 'south', 'player', 'Your desk');
  props.push(...player.props);
  props.push(prop('monitor', 19.05, 2.38, PI + 0.25, 12, 'Second monitor'));
  props.push(prop('server_tower', 20.45, 2.6, PI, 0, '"The Server" (under your desk)', { shadow: [4, 6, 0.3] }));
  props.push(prop('box_stack', 21.3, 0.8, 0.1, 0, 'Laptops awaiting imaging', { shadow: [6, 5, 0.3] }));
  props.push(prop('desk_fan', 20.4, 2.1, PI - 0.4, 12, 'Desk fan'));
  props.push(prop('filing_cabinet', 21.55, 4.2, -PI / 2, 0, 'Filing cabinet (warranty cards, 2009–2014)', { shadow: [6, 5, 0.3] }));
  props.push(prop('whiteboard', 21.6, 6.9, -PI / 2, 0, 'Whiteboard: the network diagram', { shadow: [12, 3, 0.25] }));
  seats.push(player.seat);

  const slots: SlotDef[] = [];
  // Front row (y 4.9) walks straight out to the corridor; the back row uses the lane at IT_LANE_X.
  const itDesks: [number, number][] = [[17.2, 2.2], [17.2, 4.9], [19.6, 4.9]];
  itDesks.forEach(([x, y], i) => {
    const id = `it_desk_${i + 1}`;
    slots.push({ id, type: 'it_desk', x: x * M, y: (y - 0.5) * M, yaw: 0, label: `IT desk ${i + 1}` });
    const set = deskSet(x, y, 'south', 'it', `IT desk ${i + 1}`, id);
    props.push(...set.props);
    seats.push(set.seat);
  });

  // ── IT annex (D40): three more desks facing north, a lane to the closet door at x 19.5 ──
  const annexDesks: [number, number][] = [[16.0, 9.6], [17.5, 9.6], [21.0, 9.6]];
  annexDesks.forEach(([x, y], i) => {
    const id = `it_desk_${i + 4}`;
    slots.push({ id, type: 'it_desk', x: x * M, y: (y + 0.5) * M, yaw: 0, label: `IT desk ${i + 4} (annex)`, requires: 'annex' });
    const set = deskSet(x, y, 'north', 'it', `IT desk ${i + 4}`, id);
    props.push(...set.props);
    seats.push(set.seat);
  });
  for (const y of [8.25, 9.75]) props.push(prop('cubicle_wall', ANNEX_ZONE.x0, y, PI / 2, 0, 'Partition: IT annex', { when: 'annex' }));

  // ── server closet (NE) ──
  props.push(prop('rack', 20.6, 14.3, 0, 0, 'Rack 1', { shadow: [7, 8, 0.35], slot: 'rack_1' }));
  props.push(prop('rack', 19.6, 14.3, 0, 0, 'Rack 2', { shadow: [7, 8, 0.35], slot: 'rack_2' }));
  slots.push({ id: 'rack_1', type: 'rack', x: 20.6 * M, y: 14.3 * M, yaw: 0, label: 'Rack slot 1' });
  slots.push({ id: 'rack_2', type: 'rack', x: 19.6 * M, y: 14.3 * M, yaw: 0, label: 'Rack slot 2' });
  props.push(prop('desk_fan', 21.4, 12.2, PI * 0.8, 0, 'Desk fan ("cooling")'));
  props.push(prop('box_stack', 18.8, 12.0, 0.5, 0, 'Spare parts (unlabelled)', { shadow: [6, 5, 0.3] }));

  // ── kitchen (NW) ──
  props.push(prop('counter', 2.2, 14.55, 0, 0, 'Kitchen counter', { shadow: [17, 6, 0.3] }));
  props.push(prop('coffee_machine', 1.3, 14.6, 0, 14, 'Coffee machine', { slot: 'utility_kitchen' }));
  slots.push({ id: 'utility_kitchen', type: 'utility', x: 1.3 * M, y: 14.0 * M, yaw: 0, label: 'Kitchen utility slot' });
  props.push(prop('mug', 2.4, 14.4, 0, 14, 'Mug (not yours)'));
  props.push(prop('fridge', 4.55, 14.45, 0, 0, 'Fridge (passive-aggressive notes inside)', { shadow: [7, 7, 0.35] }));
  props.push(prop('water_cooler', 0.5, 12.2, PI / 2, 0, 'Water cooler', { shadow: [4, 4, 0.3] }));
  props.push(prop('trash_bin', 3.0, 13.6, 0, 0, 'Bin'));

  // ── printer corner (SW) ──
  props.push(prop('low_cabinet', 1.4, 1.2, 0, 0, 'Printer cabinet', { shadow: [8, 6, 0.3] }));
  props.push(prop('printer', 1.4, 1.2, 0, 8, 'The Printer'));
  props.push(prop('ooo_sign', 1.4, 0.88, 0, 11, 'OUT OF ORDER sign'));
  props.push(prop('paper_m', 2.6, 0.9, 0.3, 0, 'Misprints'));
  props.push(prop('trash_bin', 2.6, 1.6, 0, 0, 'Bin'));

  // ── greenery and filing ──
  props.push(prop('plant', 15.4, 0.7, 0, 0, 'Office plant', { shadow: [4, 4, 0.3] }));
  props.push(prop('plant', 0.6, 9.0, 1, 0, 'Office plant', { shadow: [4, 4, 0.3] }));
  props.push(prop('plant', 16.8, 14.4, 2, 0, 'Office plant (plastic)', { shadow: [4, 4, 0.3] }));
  props.push({ ...prop('plant', 8.3, 14.4, 0.5, 0, 'Office plant (nobody waters it)', { shadow: [4, 4, 0.3] }), palRow: ROW.PLANT_DEAD });
  props.push(prop('filing_cabinet', 0.45, 4.6, PI / 2, 0, 'Filing cabinet', { shadow: [6, 5, 0.3] }));
  props.push(prop('filing_cabinet', 0.45, 5.2, PI / 2, 0, 'Filing cabinet', { shadow: [6, 5, 0.3] }));

  const waypoints: Record<string, Waypoint> = {
    coffee: { x: 1.4 * M, y: 13.6 * M },
    water: { x: 1.2 * M, y: 12.2 * M },
    fridge: { x: 4.5 * M, y: 13.5 * M },
    printer: { x: 1.4 * M, y: 2.2 * M },
    aisle_w: { x: 3.0 * M, y: 7.0 * M },
    aisle_mid: { x: 8.25 * M, y: 7.0 * M },
    aisle_e: { x: 14.2 * M, y: 7.0 * M },
    it_corner: { x: IT_LANE_X * M, y: 3.6 * M },
    closet: { x: 19.5 * M, y: 12.6 * M },
    entrance: { x: 10.5 * M, y: 1.0 * M },
  };

  return { widthM: W, depthM: D, floors, walls, posts, props, seats, slots, waypoints };
}
