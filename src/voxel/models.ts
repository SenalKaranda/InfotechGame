import { P } from './palette';
import { VoxelBuilder, hash3, type VoxelModel } from './model';

/**
 * The model library: programmer voxel art, drab-corporate edition (D19, D22).
 * Convention: a model's FRONT faces −y (row y = 0). 16 voxels = 1 m.
 */

// ── structure ──────────────────────────────────────────────────────────────

export const WALL_H = 40;
export const WALL_T = 2;

function floorCarpet(): VoxelModel {
  return new VoxelBuilder(16, 16, 1)
    .each(0, 0, 0, 16, 16, 1, (i, j) => {
      if (i === 0 || j === 0) return P.CARPET_B;
      const n = hash3(i, j, 7);
      return n > 0.93 ? P.CARPET_FLECK : n < 0.12 ? P.CARPET_B : P.CARPET;
    })
    .build('floor_carpet');
}

function floorIT(): VoxelModel {
  return new VoxelBuilder(16, 16, 1)
    .each(0, 0, 0, 16, 16, 1, (i, j) => {
      if (i === 0 || j === 0) return P.FLOOR_IT_B;
      const n = hash3(i, j, 11);
      return n > 0.94 ? P.FLOOR_IT_FLECK : n < 0.1 ? P.FLOOR_IT_B : P.FLOOR_IT;
    })
    .build('floor_it');
}

function floorLino(): VoxelModel {
  return new VoxelBuilder(16, 16, 1)
    .each(0, 0, 0, 16, 16, 1, (i, j) => ((Math.floor(i / 8) + Math.floor(j / 8)) % 2 ? P.LINO : P.LINO_B))
    .build('floor_lino');
}

function floorRaised(): VoxelModel {
  return new VoxelBuilder(16, 16, 1)
    .each(0, 0, 0, 16, 16, 1, (i, j) => (i % 8 === 0 || j % 8 === 0 ? P.RAISED_SEAM : P.RAISED))
    .build('floor_raised');
}

function wallBase(b: VoxelBuilder): VoxelBuilder {
  b.box(0, 0, 0, 16, WALL_T, WALL_H, P.WALL);
  b.box(0, 0, 0, 16, WALL_T, 2, P.SKIRTING);
  b.box(0, 0, WALL_H - 1, 16, WALL_T, 1, P.WALL_TRIM);
  return b;
}

function wall(): VoxelModel {
  return wallBase(new VoxelBuilder(16, WALL_T, WALL_H)).build('wall');
}

function wallWindow(): VoxelModel {
  const b = wallBase(new VoxelBuilder(16, WALL_T, WALL_H));
  b.box(1, 0, 13, 14, WALL_T, 21, P.WINDOW_FRAME);
  b.each(2, 0, 14, 12, WALL_T, 19, (i, _j, k) => ((i + k) % 9 === 0 || (i + k) % 9 === 1 ? P.GLASS_HI : P.GLASS));
  b.box(1, 0, 23, 14, WALL_T, 1, P.WINDOW_FRAME); // transom bar
  return b.build('wall_window');
}

function wallDoor(): VoxelModel {
  const b = wallBase(new VoxelBuilder(16, WALL_T, WALL_H));
  b.box(1, 0, 0, 14, WALL_T, 34, P.DOOR_FRAME);
  b.box(2, 0, 0, 12, WALL_T, 33, 0);
  return b.build('wall_door');
}

function wallPost(): VoxelModel {
  const b = new VoxelBuilder(WALL_T, WALL_T, WALL_H).box(0, 0, 0, WALL_T, WALL_T, WALL_H, P.WALL);
  b.box(0, 0, WALL_H - 1, WALL_T, WALL_T, 1, P.WALL_TRIM);
  b.box(0, 0, 0, WALL_T, WALL_T, 2, P.SKIRTING);
  return b.build('wall_post');
}

/**
 * One edge of the floor slab: a strip of concrete `len` long that sticks out past the outer
 * walls, so the building reads as a model on a table instead of floating in the dark.
 * One instance per side of the building, so its 12 layers cost 48 slices in all.
 */
export const SLAB_H = 12;
function slabEdge(id: string, len: number, rim: number): VoxelModel {
  const b = new VoxelBuilder(len, rim, SLAB_H);
  b.box(0, 0, 0, len, rim, SLAB_H, P.SLAB_SIDE);
  b.box(0, 0, 0, len, rim, 3, P.SLAB_DARK);
  b.each(0, 0, SLAB_H - 1, len, rim, 1, (i, j) => (j === 0 || i === 0 || i === len - 1 ? P.SLAB_LIP : hash3(i, j, 5) > 0.9 ? P.SLAB_SIDE : P.SLAB));
  b.box(0, 0, SLAB_H - 3, len, rim, 1, P.SLAB_DARK); // a shadow line under the lip
  return b.build(id);
}

// ── furniture ──────────────────────────────────────────────────────────────

function desk(): VoxelModel {
  const b = new VoxelBuilder(24, 12, 12);
  b.box(0, 0, 11, 24, 12, 1, P.DESK_TOP);
  b.box(0, 0, 11, 24, 1, 1, P.DESK_EDGE);
  for (const [x, y] of [[1, 1], [22, 1], [1, 10], [22, 10]]) b.box(x, y, 0, 1, 1, 11, P.DESK_LEG);
  b.box(1, 10, 4, 22, 1, 7, P.DESK_EDGE); // modesty panel
  return b.build('desk');
}

function chair(): VoxelModel {
  const b = new VoxelBuilder(8, 8, 14);
  b.box(0, 3, 0, 8, 2, 1, P.CHAIR_BASE).box(3, 0, 0, 2, 8, 1, P.CHAIR_BASE);
  b.box(3, 3, 1, 2, 2, 5, P.METAL_DARK);
  b.box(1, 1, 6, 6, 6, 2, P.CHAIR);
  b.box(1, 6, 8, 6, 2, 6, P.CHAIR); // backrest at +y (front of seat faces −y)
  return b.build('chair');
}

function monitor(): VoxelModel {
  const b = new VoxelBuilder(10, 4, 10);
  b.box(3, 1, 0, 4, 3, 1, P.MONITOR);
  b.box(4, 2, 1, 2, 1, 3, P.MONITOR);
  b.box(0, 1, 3, 10, 2, 7, P.MONITOR);
  b.each(1, 1, 4, 8, 1, 5, (i, _j, k) => (k === 8 || (i === 2 && k > 5) ? P.SCREEN_HI : P.SCREEN));
  return b.build('monitor', [5, 2]);
}

function towerPC(): VoxelModel {
  const b = new VoxelBuilder(4, 9, 9).box(0, 0, 0, 4, 9, 9, P.PUTTY);
  b.box(0, 0, 6, 4, 1, 2, P.PUTTY_DARK);
  b.set(1, 0, 2, P.LED_A);
  return b.build('tower_pc');
}

function keyboard(): VoxelModel {
  return new VoxelBuilder(9, 3, 1)
    .each(0, 0, 0, 9, 3, 1, (i, j) => ((i + j) % 2 ? P.KEYBOARD : P.PUTTY_DARK))
    .build('keyboard');
}

function mug(): VoxelModel {
  return new VoxelBuilder(2, 2, 3).box(0, 0, 0, 2, 2, 3, P.MUG).box(0, 0, 2, 2, 2, 1, P.COFFEE).build('mug');
}

function plant(): VoxelModel {
  const b = new VoxelBuilder(7, 7, 17);
  b.box(1, 1, 0, 5, 5, 5, P.POT).box(2, 2, 4, 3, 3, 1, P.SOIL);
  b.box(3, 3, 5, 1, 1, 4, P.PLANT_B);
  b.each(0, 0, 6, 7, 7, 11, (i, j, k) => {
    const dx = i - 3, dy = j - 3, dz = (k - 11) * 0.9;
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (r > 3.9) return 0;
    const n = hash3(i, j, k);
    if (n < 0.28) return 0;
    return n > 0.62 ? P.PLANT : P.PLANT_B;
  });
  return b.build('plant');
}

function printer(): VoxelModel {
  const b = new VoxelBuilder(12, 10, 9);
  b.box(0, 0, 0, 12, 10, 7, P.PUTTY);
  b.box(0, 0, 0, 12, 10, 1, P.PUTTY_DARK);
  b.box(1, 2, 7, 10, 6, 1, P.PUTTY_DARK);
  b.box(2, 3, 8, 8, 4, 1, P.PAPER);
  b.box(2, 0, 4, 8, 1, 1, P.PAPER);
  b.box(9, 1, 7, 2, 1, 1, P.BLACK);
  b.set(10, 1, 7, P.ALERT);
  b.box(1, 0, 1, 10, 1, 2, P.PUTTY_DARK); // paper drawer
  return b.build('printer');
}

function lowCabinet(): VoxelModel {
  const b = new VoxelBuilder(14, 10, 8).box(0, 0, 0, 14, 10, 8, P.METAL);
  b.box(0, 0, 3, 14, 1, 1, P.METAL_DARK);
  b.box(5, 0, 5, 4, 1, 1, P.METAL_DARK);
  b.box(5, 0, 1, 4, 1, 1, P.METAL_DARK);
  return b.build('low_cabinet');
}

function rack(): VoxelModel {
  const b = new VoxelBuilder(10, 12, 32).box(0, 0, 0, 10, 12, 32, P.RACK);
  for (let u = 0; u < 9; u++) {
    const z0 = 2 + u * 3;
    if (u === 3 || u === 7) {
      b.box(1, 0, z0, 8, 1, 2, P.RACK_FRONT);
      continue;
    }
    b.box(1, 0, z0, 8, 1, 2, P.METAL_DARK);
    b.set(6, 0, z0 + 1, P.LED_A).set(7, 0, z0 + 1, u % 2 ? P.LED_B : P.LED_A);
    b.set(2, 0, z0, P.RACK_FRONT).set(3, 0, z0, P.RACK_FRONT);
  }
  b.box(1, 1, 31, 8, 10, 1, P.RACK_FRONT);
  b.box(2, 11, 4, 2, 1, 24, P.CABLE).box(6, 11, 4, 1, 1, 24, P.CABLE_Y);
  return b.build('rack');
}

function serverTower(): VoxelModel {
  const b = new VoxelBuilder(5, 10, 11).box(0, 0, 0, 5, 10, 11, P.METAL_DARK);
  b.box(1, 0, 7, 3, 1, 3, P.RACK_FRONT);
  b.set(1, 0, 2, P.LED_A).set(3, 0, 2, P.LED_B);
  return b.build('server_tower');
}

function deskFan(): VoxelModel {
  const b = new VoxelBuilder(7, 3, 9);
  b.box(1, 0, 0, 5, 3, 1, P.PUTTY);
  b.box(3, 1, 1, 1, 1, 3, P.PUTTY);
  b.each(0, 0, 3, 7, 2, 6, (i, j, k) => {
    const dx = i - 3, dz = k - 6;
    const r2 = dx * dx + dz * dz;
    if (r2 > 10) return 0;
    if (j === 0) return r2 > 6 || (i + k) % 2 === 0 ? P.METAL : 0;
    return r2 < 2 ? P.PUTTY_DARK : 0;
  });
  return b.build('desk_fan');
}

function counter(): VoxelModel {
  const b = new VoxelBuilder(32, 10, 14).box(0, 0, 0, 32, 10, 13, P.PUTTY_DARK);
  b.box(0, 0, 13, 32, 10, 1, P.DESK_TOP);
  for (let x = 0; x < 32; x += 8) b.box(x, 0, 1, 1, 1, 11, P.DESK_EDGE);
  for (let x = 3; x < 32; x += 8) b.box(x, 0, 10, 2, 1, 1, P.METAL);
  b.box(0, 0, 0, 32, 1, 1, P.SKIRTING);
  return b.build('counter');
}

function coffeeMachine(): VoxelModel {
  const b = new VoxelBuilder(6, 6, 9).box(0, 1, 0, 6, 5, 9, P.BLACK);
  b.box(0, 0, 0, 6, 1, 1, P.METAL);
  b.box(1, 0, 1, 4, 2, 4, 0);
  b.box(2, 0, 1, 2, 2, 3, P.GLASS).box(2, 0, 1, 2, 2, 1, P.COFFEE);
  b.set(4, 1, 7, P.LED_A);
  return b.build('coffee_machine');
}

function fridge(): VoxelModel {
  const b = new VoxelBuilder(12, 12, 30).box(0, 0, 0, 12, 12, 30, P.FRIDGE);
  b.box(0, 0, 20, 12, 1, 1, P.PUTTY_DARK);
  b.box(10, 0, 8, 1, 1, 10, P.METAL).box(10, 0, 22, 1, 1, 5, P.METAL);
  b.box(2, 0, 24, 2, 1, 2, P.STICKY).box(5, 0, 12, 2, 1, 2, P.STICKY);
  return b.build('fridge');
}

function waterCooler(): VoxelModel {
  const b = new VoxelBuilder(6, 6, 21).box(0, 0, 0, 6, 6, 12, P.PUTTY);
  b.box(2, 0, 7, 2, 1, 1, P.METAL);
  b.each(1, 1, 12, 4, 4, 8, (i, j) => ((i === 1 || i === 4) && (j === 1 || j === 4) ? 0 : P.WATER));
  b.box(2, 2, 20, 2, 2, 1, P.BIN_BLUE);
  return b.build('water_cooler');
}

function cubicleWall(): VoxelModel {
  const b = new VoxelBuilder(24, 2, 18).box(0, 0, 0, 24, 2, 18, P.CUBICLE);
  b.box(0, 0, 17, 24, 2, 1, P.CUBICLE_FRAME);
  b.box(0, 0, 0, 1, 2, 18, P.CUBICLE_FRAME).box(23, 0, 0, 1, 2, 18, P.CUBICLE_FRAME);
  return b.build('cubicle_wall');
}

function filingCabinet(): VoxelModel {
  const b = new VoxelBuilder(8, 10, 21).box(0, 0, 0, 8, 10, 21, P.METAL);
  for (let z = 5; z < 21; z += 5) b.box(0, 0, z, 8, 1, 1, P.METAL_DARK);
  for (let z = 2; z < 21; z += 5) b.box(3, 0, z + 1, 2, 1, 1, P.METAL_DARK);
  return b.build('filing_cabinet');
}

function whiteboard(): VoxelModel {
  const b = new VoxelBuilder(24, 5, 26);
  b.box(1, 2, 0, 1, 2, 10, P.METAL).box(22, 2, 0, 1, 2, 10, P.METAL);
  b.box(0, 2, 9, 24, 2, 17, P.METAL);
  b.box(1, 2, 10, 22, 1, 15, P.WHITEBOARD);
  // A "diagram" of the network. It is a cloud with a question mark.
  b.each(3, 2, 15, 9, 1, 7, (i, _j, k) => {
    const dx = (i - 7) / 4.2, dz = (k - 18) / 2.8;
    const r = dx * dx + dz * dz;
    return r > 0.75 && r < 1.25 ? P.MARKER_BLUE : P.WHITEBOARD;
  });
  b.box(15, 2, 19, 5, 1, 1, P.MARKER_RED).box(19, 2, 16, 1, 1, 3, P.MARKER_RED).box(16, 2, 16, 3, 1, 1, P.MARKER_RED);
  b.box(17, 2, 13, 1, 1, 2, P.MARKER_RED);
  b.box(4, 0, 9, 16, 2, 1, P.METAL); // marker tray
  return b.build('whiteboard');
}

function boxStack(): VoxelModel {
  const b = new VoxelBuilder(10, 8, 9);
  b.box(0, 0, 0, 10, 8, 4, P.CARDBOARD).box(0, 3, 3, 10, 2, 1, P.TAPE);
  b.box(1, 1, 4, 8, 6, 4, P.CARDBOARD_B).box(1, 3, 7, 8, 2, 1, P.TAPE);
  b.box(3, 2, 8, 4, 4, 1, P.CARDBOARD);
  return b.build('box_stack');
}

function paperPile(h: number, id: string): VoxelModel {
  return new VoxelBuilder(8, 10, h)
    .each(0, 0, 0, 8, 10, h, (i, j, k) => {
      const shift = Math.floor(hash3(0, 0, k) * 3) - 1;
      const ii = i - shift;
      if (ii < 0 || ii > 7 || (j === 9 && hash3(i, k, 3) > 0.5)) return 0;
      return k % 2 ? P.PAPER : P.PAPER_B;
    })
    .build(id);
}

function trashBin(): VoxelModel {
  return new VoxelBuilder(4, 4, 5).shell(0, 0, 0, 4, 4, 5, P.BIN_BLUE).box(1, 1, 0, 2, 2, 1, P.BIN_BLUE).build('trash_bin');
}

function outOfOrderSign(): VoxelModel {
  return new VoxelBuilder(7, 1, 4).box(0, 0, 0, 7, 1, 4, P.SIGN_RED).box(1, 0, 1, 5, 1, 2, P.WHITE).box(2, 0, 2, 3, 1, 1, P.SIGN_RED).build('ooo_sign');
}

function ticketBubble(): VoxelModel {
  // A chunky alert-coloured speech bubble with a white "!" punched through it.
  const b = new VoxelBuilder(7, 3, 12);
  b.box(0, 0, 3, 7, 3, 9, P.ALERT);
  b.box(0, 0, 3, 1, 3, 1, 0).box(6, 0, 3, 1, 3, 1, 0).box(0, 0, 11, 1, 3, 1, 0).box(6, 0, 11, 1, 3, 1, 0);
  b.box(1, 0, 1, 2, 3, 2, P.ALERT).box(1, 0, 0, 1, 3, 1, P.ALERT);
  b.box(3, 0, 7, 1, 3, 4, P.WHITE).box(3, 0, 4, 1, 3, 2, P.WHITE);
  b.box(2, 0, 8, 1, 3, 3, P.WHITE);
  return b.build('ticket_bubble', [3.5, 1.5]);
}

function slotMarker(): VoxelModel {
  return new VoxelBuilder(16, 16, 1)
    .each(0, 0, 0, 16, 16, 1, (i, j) => {
      // Solid footprint (so the whole slot is clickable in the pick pass) with a faint
      // diagonal hatch and a dashed white edge: "something goes here".
      const edge = i === 0 || j === 0 || i === 15 || j === 15;
      const dash = (i + j) % 4 < 2;
      if (edge) return dash ? P.WHITE : P.SLOT_FILL;
      return (i - j + 32) % 5 === 0 ? P.SLOT_HATCH : P.SLOT_FILL;
    })
    .build('slot_marker');
}

// ── people (rigid-part puppets, D20) ───────────────────────────────────────

function head(): VoxelModel {
  const b = new VoxelBuilder(6, 6, 7).box(0, 0, 0, 6, 6, 6, P.SKIN);
  b.box(0, 0, 5, 6, 6, 2, P.HAIR).box(0, 4, 2, 6, 2, 4, P.HAIR);
  b.box(0, 1, 3, 1, 4, 2, P.HAIR).box(5, 1, 3, 1, 4, 2, P.HAIR);
  b.set(1, 0, 3, P.EYES).set(4, 0, 3, P.EYES);
  b.box(2, 0, 1, 2, 1, 1, P.SKIN_SHADE);
  return b.build('head');
}

function torso(): VoxelModel {
  const b = new VoxelBuilder(8, 5, 10).box(0, 0, 0, 8, 5, 10, P.SHIRT);
  b.box(0, 0, 0, 8, 5, 1, P.PANTS);
  b.box(2, 0, 9, 4, 3, 1, P.SHIRT_SHADE).box(3, 1, 9, 2, 2, 1, P.SKIN);
  b.box(2, 0, 5, 1, 1, 4, P.LANYARD).box(5, 0, 5, 1, 1, 4, P.LANYARD);
  b.box(3, 0, 3, 2, 1, 3, P.WHITE).box(3, 0, 5, 2, 1, 1, P.LANYARD);
  return b.build('torso');
}

function arm(): VoxelModel {
  return new VoxelBuilder(2, 3, 9).box(0, 0, 0, 2, 3, 9, P.SKIN).box(0, 0, 5, 2, 3, 4, P.SHIRT).box(0, 0, 5, 2, 3, 1, P.SHIRT_SHADE).build('arm');
}

/**
 * Seated arm, bent at the elbow (rigid parts can't pitch, so the bend is modelled in).
 * Faces −y: the upper arm hangs at the back (y 6..9), the forearm runs forward along the
 * desk (z 0..2). The hand is a separate part so it can tap while the arm stays put.
 * Pivot = the upper arm's centre, so it can be placed at the shoulder.
 */
function armSeated(): VoxelModel {
  const b = new VoxelBuilder(2, 9, 6);
  b.box(0, 2, 0, 2, 7, 2, P.SKIN); // forearm
  b.box(0, 6, 2, 2, 3, 2, P.SKIN); // upper arm below the sleeve
  b.box(0, 6, 4, 2, 3, 2, P.SHIRT).box(0, 6, 4, 2, 3, 1, P.SHIRT_SHADE); // sleeve
  return b.build('arm_seated', [1, 7.5]);
}

function hand(): VoxelModel {
  return new VoxelBuilder(2, 2, 2).box(0, 0, 0, 2, 2, 2, P.SKIN).box(0, 1, 0, 2, 1, 1, P.SKIN_SHADE).build('hand');
}

/** Worn by IT staff and the player: band over the head, ear cups, mic boom on the left. */
function headset(): VoxelModel {
  const b = new VoxelBuilder(8, 6, 8);
  b.box(0, 2, 7, 8, 2, 1, P.HEADSET); // band over the top of the head (head is 6x6x7)
  b.box(0, 2, 4, 1, 2, 3, P.HEADSET).box(7, 2, 4, 1, 2, 3, P.HEADSET);
  b.box(0, 2, 2, 1, 2, 2, P.IT_CYAN).box(7, 2, 2, 1, 2, 2, P.IT_CYAN); // ear cups
  b.box(0, 0, 2, 1, 2, 1, P.HEADSET).set(1, 0, 2, P.IT_CYAN); // mic boom toward the mouth
  return b.build('headset');
}

/** The IT manager's tie, worn on the front of the torso. 2 wide, knot on top. */
function tie(): VoxelModel {
  const b = new VoxelBuilder(2, 1, 7).box(0, 0, 0, 2, 1, 6, P.IT_CYAN).box(0, 0, 6, 2, 1, 1, P.IT_CYAN_DARK);
  b.set(0, 0, 2, P.IT_CYAN_DARK).set(1, 0, 4, P.IT_CYAN_DARK); // a little stripe
  return b.build('tie');
}

/** Freestanding "IT" sign, lettered on both faces (the back is mirrored so it reads right). */
function signIT(): VoxelModel {
  const W = 15;
  const b = new VoxelBuilder(W, 3, 30);
  b.box(4, 0, 0, 7, 3, 1, P.METAL_DARK); // foot
  b.box(6, 1, 1, 3, 1, 20, P.METAL_DARK); // post
  b.box(0, 0, 21, W, 3, 9, P.IT_CYAN); // board
  const glyphs = ['### #####', ' #    #  ', ' #    #  ', ' #    #  ', '###   #  '];
  glyphs.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch !== '#') return;
      const x = 3 + c;
      const z = 27 - r;
      b.set(x, 0, z, P.WHITE).set(W - 1 - x, 2, z, P.WHITE);
    }),
  );
  return b.build('sign_it');
}

function leg(): VoxelModel {
  const b = new VoxelBuilder(3, 4, 12);
  b.box(0, 0, 0, 3, 4, 2, P.SHOES);
  b.box(0, 1, 2, 3, 3, 10, P.PANTS);
  return b.build('leg', [1.5, 2.5]);
}

function legsSeated(): VoxelModel {
  const b = new VoxelBuilder(8, 10, 8);
  for (const x of [0, 5]) {
    b.box(x, 1, 5, 3, 9, 3, P.PANTS); // thighs, forward toward −y
    b.box(x, 1, 1, 3, 3, 4, P.PANTS); // shins
    b.box(x, 0, 0, 3, 4, 1, P.SHOES);
  }
  b.box(0, 6, 5, 8, 4, 3, P.PANTS); // hips
  return b.build('legs_seated', [4, 7]);
}

let cache: VoxelModel[] | null = null;

/** The whole library, built once. */
export function allModels(): VoxelModel[] {
  return (cache ??= buildAll());
}

/** Footprint, height and pivot of a model, for things that need its size without the atlas (shadows). */
export function modelDims(id: string): { w: number; d: number; h: number; pivot: [number, number] } {
  const m = allModels().find((x) => x.id === id);
  if (!m) throw new Error(`unknown model "${id}"`);
  return m;
}

function buildAll(): VoxelModel[] {
  return [
    slabEdge('slab_x', 22 * 16 + 16, 8), slabEdge('slab_y', 15 * 16, 8),
    floorCarpet(), floorIT(), floorLino(), floorRaised(), wall(), wallWindow(), wallDoor(), wallPost(),
    desk(), chair(), monitor(), towerPC(), keyboard(), mug(), plant(), printer(), lowCabinet(),
    rack(), serverTower(), deskFan(), counter(), coffeeMachine(), fridge(), waterCooler(),
    cubicleWall(), filingCabinet(), whiteboard(), boxStack(),
    paperPile(3, 'paper_s'), paperPile(6, 'paper_m'), paperPile(11, 'paper_l'),
    trashBin(), outOfOrderSign(), ticketBubble(), slotMarker(),
    head(), headset(), tie(), torso(), arm(), armSeated(), hand(), leg(), legsSeated(), signIT(),
  ];
}
