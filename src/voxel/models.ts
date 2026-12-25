import { P } from './palette';
import { VoxelBuilder, hash3, type VoxelModel } from './model';

/**
 * The model library: programmer voxel art, drab-corporate edition (D19, D22).
 * Convention: a model's FRONT faces −y (row y = 0). 16 voxels = 1 m.
 *
 * At the default view (2× pixels, zoom 1, D33) one voxel is one game pixel, so single
 * voxels read. What you see of anything is mostly its top and two sides: put the detail there.
 */

// ── structure ──────────────────────────────────────────────────────────────

export const WALL_H = 40;
export const WALL_T = 2;

function carpet(base: number, dark: number, fleck: number, seed: number): VoxelBuilder {
  return new VoxelBuilder(16, 16, 1).each(0, 0, 0, 16, 16, 1, (i, j) => {
    if (i === 0 || j === 0) return dark; // the seam between carpet tiles
    const n = hash3(i, j, seed);
    return n > 0.95 ? fleck : n < 0.07 ? dark : base;
  });
}

function floorCarpet(): VoxelModel {
  return carpet(P.CARPET, P.CARPET_B, P.CARPET_FLECK, 7).build('floor_carpet');
}

function floorIT(): VoxelModel {
  return carpet(P.FLOOR_IT, P.FLOOR_IT_B, P.FLOOR_IT_FLECK, 11).build('floor_it');
}

/** IT floor with a painted stripe along its front (−y) edge: the zone's boundary where it has no partition. */
function floorITEdge(): VoxelModel {
  return carpet(P.FLOOR_IT, P.FLOOR_IT_B, P.FLOOR_IT_FLECK, 11).box(0, 1, 0, 16, 2, 1, P.IT_PAINT).build('floor_it_edge');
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

/** Raised-floor tile with a perforated vent quarter: cold air for the racks. */
function floorRaisedVent(): VoxelModel {
  return new VoxelBuilder(16, 16, 1)
    .each(0, 0, 0, 16, 16, 1, (i, j) => {
      if (i % 8 === 0 || j % 8 === 0) return P.RAISED_SEAM;
      return i > 8 && j < 8 && i % 2 === 0 && j % 2 === 0 ? P.METAL_DARK : P.RAISED;
    })
    .build('floor_raised_vent');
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

/** Plain wall: skirting, a slightly darker lower half under a rail, trim on top. Front (−y) is the room side. */
function wallBase(b: VoxelBuilder): VoxelBuilder {
  b.box(0, 0, 0, 16, WALL_T, WALL_H, P.WALL);
  b.box(0, 0, 2, 16, WALL_T, 11, P.WALL_LOW);
  b.box(0, 0, 13, 16, WALL_T, 1, P.WALL_TRIM);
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
  b.each(2, 0, 14, 12, WALL_T, 19, (i, _j, k) => {
    if (k >= 27) return k % 2 ? P.BLIND : P.GLASS; // venetian blinds, stuck a third of the way down
    return i - k === -14 || i - k === -13 || i - k === -8 ? P.GLASS_HI : P.GLASS; // one long glint, one short
  });
  b.box(7, 0, 14, 2, WALL_T, 19, P.WINDOW_FRAME); // mullion
  b.box(1, 0, 13, 14, WALL_T, 1, P.PUTTY_DARK); // sill
  return b.build('wall_window');
}

/** The front entrance: glass double doors with push bars and kick plates. Nobody uses it during office hours. */
function wallDoor(): VoxelModel {
  const b = wallBase(new VoxelBuilder(16, WALL_T, WALL_H));
  b.box(1, 0, 0, 14, WALL_T, 34, P.DOOR_FRAME);
  b.each(2, 0, 0, 12, WALL_T, 33, (i, _j, k) => (k < 2 ? P.METAL_DARK : i - k === -12 || i - k === -13 ? P.GLASS_HI : P.GLASS));
  b.box(7, 0, 0, 2, WALL_T, 33, P.DOOR_FRAME);
  b.box(4, 0, 15, 3, WALL_T, 1, P.CHROME).box(9, 0, 15, 3, WALL_T, 1, P.CHROME);
  return b.build('wall_door');
}

/** An open doorway (the server closet): people walk through it. */
function wallDoorway(): VoxelModel {
  const b = wallBase(new VoxelBuilder(16, WALL_T, WALL_H));
  b.box(1, 0, 0, 14, WALL_T, 34, P.DOOR_FRAME);
  b.box(2, 0, 0, 12, WALL_T, 33, 0);
  return b.build('wall_doorway');
}

/** Wall clock. It is 4:55. It is always 4:55. */
function wallClock(): VoxelModel {
  const b = wallBase(new VoxelBuilder(16, WALL_T, WALL_H));
  b.each(5, 0, 24, 6, 1, 6, (i, _j, k) => {
    const x = i - 5, z = k - 24;
    const corner = (x === 0 || x === 5) && (z === 0 || z === 5);
    if (corner) return P.WALL;
    if (x === 0 || x === 5 || z === 0 || z === 5) return P.BLACK;
    return P.WHITE;
  });
  b.set(7, 0, 27, P.BLACK).set(7, 0, 28, P.BLACK).set(8, 0, 26, P.BLACK).set(9, 0, 26, P.SIGN_RED);
  return b.build('wall_clock');
}

/** A motivational poster: a mountain, a sun, one word nobody has read since it went up. */
function wallPoster(): VoxelModel {
  const b = wallBase(new VoxelBuilder(16, WALL_T, WALL_H));
  b.box(3, 0, 16, 10, 1, 15, P.BLACK);
  b.box(4, 0, 17, 8, 1, 13, P.POSTER_BG);
  b.box(4, 0, 20, 8, 1, 1, P.POSTER_A); // the ground
  b.box(5, 0, 21, 6, 1, 1, P.POSTER_A).box(6, 0, 22, 4, 1, 1, P.POSTER_A).box(7, 0, 23, 2, 1, 2, P.POSTER_A); // the mountain
  b.box(9, 0, 27, 2, 1, 2, P.POSTER_B);
  b.box(5, 0, 18, 6, 1, 1, P.POSTER_A);
  return b.build('wall_poster');
}

/** Cork notice board: fire drill rota, a lost mug, a 2019 pizza menu. */
function wallBoard(): VoxelModel {
  const b = wallBase(new VoxelBuilder(16, WALL_T, WALL_H));
  b.box(1, 0, 16, 14, 1, 14, P.WOOD);
  b.box(2, 0, 17, 12, 1, 12, P.CORK);
  b.box(3, 0, 23, 3, 1, 4, P.PAPER).box(7, 0, 24, 2, 1, 2, P.STICKY).box(10, 0, 21, 3, 1, 5, P.PAPER_B);
  b.box(4, 0, 18, 2, 1, 2, P.STICKY).box(7, 0, 19, 2, 1, 3, P.PAPER).set(11, 0, 25, P.SIGN_RED).set(4, 0, 26, P.BIN_BLUE);
  return b.build('wall_board');
}

function wallPost(): VoxelModel {
  const b = new VoxelBuilder(WALL_T, WALL_T, WALL_H).box(0, 0, 0, WALL_T, WALL_T, WALL_H, P.WALL);
  b.box(0, 0, 2, WALL_T, WALL_T, 11, P.WALL_LOW).box(0, 0, 13, WALL_T, WALL_T, 1, P.WALL_TRIM);
  b.box(0, 0, WALL_H - 1, WALL_T, WALL_T, 1, P.WALL_TRIM);
  b.box(0, 0, 0, WALL_T, WALL_T, 2, P.SKIRTING);
  return b.build('wall_post');
}

// ── furniture ──────────────────────────────────────────────────────────────

/** Standard desk: panel ends, a drawer pedestal on the left, a modesty panel at the back. The sitter is at −y. */
function desk(): VoxelModel {
  const b = new VoxelBuilder(24, 12, 12);
  b.box(0, 1, 0, 1, 10, 10, P.DESK_EDGE).box(23, 1, 0, 1, 10, 10, P.DESK_EDGE); // panel ends
  b.box(1, 10, 3, 22, 1, 7, P.DESK_EDGE); // modesty panel
  b.box(2, 2, 1, 5, 8, 9, P.PUTTY); // pedestal
  b.box(2, 2, 4, 5, 1, 1, P.PUTTY_DARK).box(2, 2, 7, 5, 1, 1, P.PUTTY_DARK);
  b.set(4, 2, 2, P.METAL_DARK).set(4, 2, 5, P.METAL_DARK).set(4, 2, 8, P.METAL_DARK);
  b.box(0, 0, 10, 24, 12, 1, P.DESK_EDGE);
  b.each(0, 0, 11, 24, 12, 1, (i, j) => (hash3(i, j, 21) > 0.9 ? P.DESK_TOP_B : P.DESK_TOP));
  b.set(19, 9, 11, P.DESK_LEG); // cable grommet
  return b.build('desk');
}

/** Folding table: the cheapest IT desk. A plastic top on two tube frames, and nothing else. */
function foldingTable(): VoxelModel {
  const b = new VoxelBuilder(24, 12, 12);
  for (const x of [2, 21]) {
    b.box(x, 1, 0, 1, 1, 11, P.METAL).box(x, 10, 0, 1, 1, 11, P.METAL);
    b.box(x, 1, 1, 1, 10, 1, P.METAL).box(x, 1, 9, 1, 10, 1, P.METAL_DARK);
  }
  b.box(3, 5, 6, 18, 1, 1, P.METAL_DARK); // the brace that pinches fingers
  b.each(0, 0, 11, 24, 12, 1, (i, j) => (i === 0 || j === 0 || i === 23 || j === 11 ? P.TABLE_PLASTIC_B : i === 11 || i === 12 ? P.TABLE_PLASTIC_B : P.TABLE_PLASTIC));
  return b.build('folding_table');
}

function chair(): VoxelModel {
  const b = new VoxelBuilder(8, 8, 15);
  b.box(0, 3, 0, 8, 2, 1, P.CHAIR_BASE).box(3, 0, 0, 2, 8, 1, P.CHAIR_BASE); // star base
  b.box(3, 3, 1, 2, 2, 5, P.METAL_DARK); // gas lift
  b.box(1, 1, 6, 6, 6, 1, P.CHAIR).box(1, 1, 7, 6, 6, 1, P.CHAIR_PAD); // seat + cushion
  b.box(1, 6, 8, 6, 2, 7, P.CHAIR); // backrest at +y (the seat faces −y)
  b.box(2, 6, 9, 4, 1, 5, P.CHAIR_PAD);
  b.set(1, 6, 14, 0).set(6, 6, 14, 0).set(1, 7, 14, 0).set(6, 7, 14, 0);
  b.box(0, 2, 8, 1, 1, 2, P.CHAIR_BASE).box(7, 2, 8, 1, 1, 2, P.CHAIR_BASE); // armrest posts
  b.box(0, 2, 10, 1, 4, 1, P.CHAIR).box(7, 2, 10, 1, 4, 1, P.CHAIR);
  return b.build('chair');
}

/** Flat panel on a stand. Screen on the front (−y); a vent, an asset tag and a cable at the back. */
function monitor(): VoxelModel {
  const b = new VoxelBuilder(10, 4, 10);
  b.box(3, 1, 0, 4, 3, 1, P.MONITOR);
  b.box(4, 2, 1, 2, 1, 3, P.MONITOR);
  b.box(0, 1, 3, 10, 2, 7, P.MONITOR);
  // Lines of "text" in two tones: the SCREEN_ALT row swaps them, so a worked-at screen flickers.
  b.each(1, 1, 4, 8, 1, 5, (i, _j, k) => {
    if (k === 8) return i <= 5 ? P.SCREEN_HI : P.SCREEN;
    if (k === 7) return i >= 2 && i <= 7 ? P.SCREEN_T2 : P.SCREEN;
    if (k === 6) return i <= 4 ? P.SCREEN_HI : P.SCREEN;
    if (k === 5) return i >= 2 && i <= 6 ? P.SCREEN_T2 : P.SCREEN;
    return P.SCREEN;
  });
  b.box(3, 2, 6, 4, 1, 2, P.METAL_DARK).set(1, 2, 4, P.WHITE).set(8, 2, 4, P.LED_A);
  return b.build('monitor', [5, 2]);
}

function towerPC(): VoxelModel {
  const b = new VoxelBuilder(4, 9, 9).box(0, 0, 0, 4, 9, 9, P.PUTTY);
  b.box(0, 0, 6, 4, 1, 2, P.PUTTY_DARK);
  b.box(0, 0, 0, 4, 9, 1, P.PUTTY_DARK);
  b.set(1, 0, 4, P.METAL_DARK).set(2, 0, 2, P.LED_A);
  b.box(1, 8, 2, 2, 1, 5, P.METAL_DARK); // PSU and ports at the back
  return b.build('tower_pc');
}

/** Keyboard and, to its right, a mouse. The pivot stays on the keyboard so desks keep their layout. */
function keyboard(): VoxelModel {
  const b = new VoxelBuilder(13, 3, 1);
  b.each(0, 0, 0, 9, 3, 1, (i, j) => (j === 1 && i % 2 === 1 ? P.PUTTY_DARK : j === 0 && i > 1 && i < 7 ? P.PUTTY : P.KEYBOARD));
  b.box(11, 0, 0, 2, 3, 1, P.MUG).set(11, 2, 0, P.PUTTY_DARK).set(12, 2, 0, P.PUTTY_DARK);
  return b.build('keyboard', [4.5, 1.5]);
}

function mug(): VoxelModel {
  return new VoxelBuilder(3, 2, 3).box(0, 0, 0, 2, 2, 3, P.MUG).box(0, 0, 2, 2, 2, 1, P.COFFEE).set(2, 0, 1, P.MUG).build('mug', [1, 1]);
}

/** In-tray with paperwork. */
function deskTray(): VoxelModel {
  const b = new VoxelBuilder(6, 8, 3);
  b.shell(0, 0, 0, 6, 8, 2, P.METAL_DARK).box(1, 1, 0, 4, 6, 2, P.PAPER).box(1, 2, 2, 4, 5, 1, P.PAPER_B);
  return b.build('desk_tray');
}

/** Desk phone. It still has the previous occupant's voicemail. */
function deskPhone(): VoxelModel {
  const b = new VoxelBuilder(5, 5, 2).box(0, 0, 0, 5, 5, 1, P.CHAIR);
  b.box(0, 0, 1, 2, 5, 1, P.CHAIR_BASE).box(3, 1, 1, 2, 2, 1, P.PUTTY_DARK).set(3, 3, 1, P.LED_A);
  return b.build('desk_phone');
}

/** Loose papers and a sticky note or three. */
function deskPapers(): VoxelModel {
  const b = new VoxelBuilder(8, 6, 1);
  b.box(0, 1, 0, 4, 5, 1, P.PAPER).box(3, 0, 0, 4, 4, 1, P.PAPER_B).box(6, 4, 0, 2, 2, 1, P.STICKY).set(1, 0, 0, P.BIN_BLUE);
  return b.build('desk_papers');
}

function plant(): VoxelModel {
  const b = new VoxelBuilder(9, 9, 19);
  b.box(3, 3, 0, 3, 3, 2, P.POT).box(2, 2, 2, 5, 5, 4, P.POT).box(3, 3, 5, 3, 3, 1, P.SOIL);
  b.box(4, 4, 6, 1, 1, 5, P.PLANT_B);
  b.each(0, 0, 7, 9, 9, 12, (i, j, k) => {
    const dx = i - 4, dy = j - 4, dz = (k - 13) * 0.85;
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (r > 4.6) return b.get(i, j, k);
    const n = hash3(i, j, k);
    if (n < 0.22 && r > 2) return b.get(i, j, k);
    return n > 0.7 ? P.PLANT_HI : n > 0.36 ? P.PLANT : P.PLANT_B;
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
  b.box(8, 1, 7, 3, 1, 1, P.BLACK);
  b.set(10, 1, 7, P.ALERT).set(8, 1, 7, P.SCREEN_T2);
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

/**
 * Server rack, `units` high. Front (−y): a UPS at the bottom, servers with status lights, a
 * switch with patch cables, a blank panel. Cable bundles down the back, a fan grille on top.
 */
function rack(id: string, units: number): VoxelModel {
  const h = 2 + units * 3;
  const b = new VoxelBuilder(10, 12, h).box(0, 0, 0, 10, 12, h, P.RACK);
  b.box(0, 0, 0, 1, 1, h, P.RACK_FRONT).box(9, 0, 0, 1, 1, h, P.RACK_FRONT); // front posts
  for (let u = 0; u < units; u++) {
    const z0 = 2 + u * 3;
    if (u === 0) {
      // UPS
      b.box(1, 0, z0, 8, 1, 2, P.METAL_DARK).box(2, 0, z0, 2, 1, 2, P.SCREEN_T2).set(7, 0, z0 + 1, P.LED_A);
    } else if (u === 4 || (units < 6 && u === 2)) {
      // switch: link lights over a row of patch cables
      b.box(1, 0, z0, 8, 1, 2, P.RACK_FRONT);
      for (let x = 1; x < 9; x++) b.set(x, 0, z0 + 1, x % 2 ? P.LED_B : P.BLACK).set(x, 0, z0, x % 3 === 0 ? P.CABLE_Y : x % 3 === 1 ? P.CABLE : P.RACK_FRONT);
    } else if (u === units - 2) {
      b.box(1, 0, z0, 8, 1, 2, P.RACK_FRONT); // blank panel
    } else {
      b.box(1, 0, z0, 8, 1, 2, P.METAL_DARK);
      b.set(7, 0, z0 + 1, P.LED_A).set(8, 0, z0 + 1, u % 2 ? P.LED_B : P.LED_A);
      b.box(2, 0, z0, 3, 1, 1, P.RACK_FRONT).set(1, 0, z0 + 1, P.RACK_FRONT);
    }
  }
  for (let z = 4; z < h - 2; z += 6) b.box(0, 2, z, 1, 8, 1, P.RACK_FRONT).box(9, 2, z, 1, 8, 1, P.RACK_FRONT); // side vents
  b.box(1, 1, h - 1, 8, 10, 1, P.RACK_FRONT);
  b.shell(3, 3, h - 1, 4, 4, 1, P.METAL_DARK); // fan grille
  b.box(2, 11, 4, 2, 1, h - 8, P.CABLE).box(6, 11, 4, 1, 1, h - 8, P.CABLE_Y);
  return b.build(id);
}

function serverTower(): VoxelModel {
  const b = new VoxelBuilder(5, 10, 11).box(0, 0, 0, 5, 10, 11, P.METAL_DARK);
  b.box(1, 0, 6, 3, 1, 4, P.RACK_FRONT);
  b.box(1, 0, 4, 3, 1, 1, P.BLACK);
  b.set(1, 0, 2, P.LED_A).set(3, 0, 2, P.LED_B);
  b.box(0, 0, 10, 5, 10, 1, P.RACK_FRONT).set(2, 4, 10, P.STICKY).set(3, 4, 10, P.STICKY); // "DO NOT TURN OFF"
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
  b.each(0, 0, 13, 32, 10, 1, (i, j) => (hash3(i, j, 31) > 0.85 ? P.DESK_TOP : P.DESK_TOP_B));
  for (let x = 0; x < 32; x += 8) b.box(x, 0, 1, 1, 1, 11, P.DESK_EDGE);
  for (let x = 3; x < 32; x += 8) b.box(x, 0, 10, 2, 1, 1, P.CHROME);
  b.box(0, 0, 0, 32, 1, 1, P.SKIRTING);
  b.box(21, 2, 13, 8, 6, 1, P.METAL).box(22, 3, 13, 6, 4, 1, P.METAL_DARK).set(25, 8, 13, P.CHROME); // sink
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

/** Bean-to-cup machine: the chrome one. The best thing IT ever bought. */
function espressoMachine(): VoxelModel {
  const b = new VoxelBuilder(9, 7, 11).box(0, 1, 0, 9, 6, 10, P.CHROME);
  b.box(0, 1, 9, 9, 6, 1, P.METAL_DARK).box(1, 2, 10, 4, 4, 1, P.COFFEE).box(6, 2, 10, 2, 4, 1, P.MUG); // bean hopper, cups on top
  b.box(1, 0, 0, 7, 1, 1, P.METAL_DARK); // drip tray
  b.box(1, 1, 1, 7, 1, 5, P.BLACK); // the recess
  b.box(3, 0, 5, 3, 1, 1, P.METAL_DARK).box(4, 0, 1, 2, 1, 2, P.MUG);
  b.box(1, 1, 7, 4, 1, 2, P.SCREEN_T2).set(7, 1, 8, P.LED_A).set(7, 1, 7, P.ALERT_AMBER);
  return b.build('espresso_machine');
}

function fridge(): VoxelModel {
  const b = new VoxelBuilder(12, 12, 30).box(0, 0, 0, 12, 12, 30, P.FRIDGE);
  b.box(0, 0, 20, 12, 1, 1, P.PUTTY_DARK);
  b.box(10, 0, 8, 1, 1, 10, P.METAL).box(10, 0, 22, 1, 1, 5, P.METAL);
  b.box(2, 0, 24, 2, 1, 2, P.STICKY).box(5, 0, 12, 2, 1, 2, P.STICKY).box(3, 0, 15, 3, 1, 3, P.PAPER);
  b.box(0, 0, 0, 12, 12, 1, P.PUTTY_DARK);
  return b.build('fridge');
}

function waterCooler(): VoxelModel {
  const b = new VoxelBuilder(6, 6, 21).box(0, 0, 0, 6, 6, 12, P.PUTTY);
  b.box(0, 0, 0, 6, 6, 1, P.PUTTY_DARK);
  b.box(2, 0, 7, 2, 1, 1, P.METAL).set(1, 0, 9, P.BIN_BLUE).set(4, 0, 9, P.SIGN_RED);
  b.each(1, 1, 12, 4, 4, 8, (i, j) => ((i === 1 || i === 4) && (j === 1 || j === 4) ? 0 : P.WATER));
  b.box(2, 2, 20, 2, 2, 1, P.BIN_BLUE);
  return b.build('water_cooler');
}

function cubicleWall(): VoxelModel {
  const b = new VoxelBuilder(24, 2, 18);
  b.each(0, 0, 0, 24, 2, 18, (i, j, k) => (hash3(i, j * 3 + 1, k) > 0.8 ? P.CUBICLE_B : P.CUBICLE));
  b.box(0, 0, 17, 24, 2, 1, P.CUBICLE_FRAME);
  b.box(0, 0, 0, 1, 2, 18, P.CUBICLE_FRAME).box(23, 0, 0, 1, 2, 18, P.CUBICLE_FRAME);
  b.box(0, 0, 0, 24, 2, 1, P.METAL_DARK);
  // Things pinned to both faces.
  b.box(4, 0, 11, 3, 1, 4, P.PAPER).box(8, 0, 13, 2, 1, 2, P.STICKY);
  b.box(15, 1, 12, 3, 1, 3, P.PAPER_B).box(19, 1, 11, 2, 1, 2, P.STICKY);
  return b.build('cubicle_wall');
}

/** The IT department's own partition (D34): solid slate below, glass above, a cyan rail on top. */
function itPartition(): VoxelModel {
  const b = new VoxelBuilder(24, 2, 18);
  b.box(0, 0, 0, 24, 2, 10, P.IT_PANEL);
  b.box(0, 0, 0, 24, 2, 1, P.METAL_DARK);
  b.each(0, 0, 10, 24, 2, 7, (i, _j, k) => ((i + k) % 8 < 2 ? P.GLASS_HI : P.GLASS));
  b.box(0, 0, 9, 24, 2, 1, P.CUBICLE_FRAME);
  b.box(0, 0, 0, 1, 2, 18, P.CUBICLE_FRAME).box(23, 0, 0, 1, 2, 18, P.CUBICLE_FRAME);
  b.box(0, 0, 17, 24, 2, 1, P.IT_CYAN);
  return b.build('it_partition');
}

function filingCabinet(): VoxelModel {
  const b = new VoxelBuilder(8, 10, 21).box(0, 0, 0, 8, 10, 21, P.METAL);
  for (let z = 5; z < 21; z += 5) b.box(0, 0, z, 8, 1, 1, P.METAL_DARK);
  for (let z = 2; z < 21; z += 5) b.box(3, 0, z + 1, 2, 1, 1, P.METAL_DARK).set(1, 0, z + 1, P.PAPER);
  b.box(0, 0, 0, 8, 10, 1, P.METAL_DARK);
  return b.build('filing_cabinet');
}

function whiteboard(): VoxelModel {
  const b = new VoxelBuilder(24, 5, 26);
  b.box(1, 2, 0, 1, 2, 10, P.METAL).box(22, 2, 0, 1, 2, 10, P.METAL);
  b.box(0, 0, 0, 3, 5, 1, P.METAL_DARK).box(21, 0, 0, 3, 5, 1, P.METAL_DARK); // feet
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
  b.set(6, 1, 10, P.MARKER_RED).set(9, 1, 10, P.MARKER_BLUE).set(12, 1, 10, P.BLACK);
  return b.build('whiteboard');
}

/**
 * The IT wallboard: a big screen on a rolling stand. A band and bars in the status colour
 * (remapped per palette row by the scene), a trend line. Dashboard glow is colour that IT earns
 * (D22), so the band is thick enough to read as a colour from across the office.
 */
function dashboard(): VoxelModel {
  const b = new VoxelBuilder(26, 6, 32);
  b.box(4, 0, 0, 18, 1, 1, P.METAL_DARK).box(4, 5, 0, 18, 1, 1, P.METAL_DARK);
  b.box(7, 0, 0, 2, 6, 1, P.METAL_DARK).box(17, 0, 0, 2, 6, 1, P.METAL_DARK);
  b.box(7, 3, 1, 2, 1, 14, P.METAL).box(17, 3, 1, 2, 1, 14, P.METAL);
  b.box(0, 2, 14, 26, 2, 18, P.MONITOR);
  b.box(6, 4, 17, 14, 1, 8, P.METAL_DARK); // the bracket on the back
  b.box(1, 2, 15, 24, 1, 16, P.DASH_BG);
  // Status band across the top: the one thing you can read at any zoom.
  b.box(1, 2, 27, 24, 1, 3, P.DASH_A);
  const bars = [4, 6, 5, 8, 7];
  bars.forEach((hgt, n) => b.box(2 + n * 3, 2, 16, 2, 1, hgt, P.DASH_A));
  for (let x = 0; x < 7; x++) b.set(17 + x, 2, 17 + Math.floor(x * 1.1), P.DASH_B);
  b.box(17, 2, 16, 7, 1, 1, P.DASH_B);
  b.set(24, 3, 14, P.LED_A);
  return b.build('dashboard', [13, 3]);
}

function boxStack(): VoxelModel {
  const b = new VoxelBuilder(10, 8, 9);
  b.box(0, 0, 0, 10, 8, 4, P.CARDBOARD).box(0, 3, 3, 10, 2, 1, P.TAPE);
  b.box(1, 1, 4, 8, 6, 4, P.CARDBOARD_B).box(1, 3, 7, 8, 2, 1, P.TAPE);
  b.box(3, 2, 8, 4, 4, 1, P.CARDBOARD);
  b.box(2, 0, 1, 3, 1, 2, P.PAPER); // shipping label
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
  return new VoxelBuilder(4, 4, 5).shell(0, 0, 0, 4, 4, 5, P.BIN_BLUE).box(1, 1, 0, 2, 2, 3, P.BIN_BLUE).box(1, 1, 3, 2, 2, 1, P.PAPER).build('trash_bin');
}

function outOfOrderSign(): VoxelModel {
  return new VoxelBuilder(7, 1, 4).box(0, 0, 0, 7, 1, 4, P.SIGN_RED).box(1, 0, 1, 5, 1, 2, P.WHITE).box(2, 0, 2, 3, 1, 1, P.SIGN_RED).build('ooo_sign');
}

// ── dressing: the corners nobody budgeted for ──────────────────────────────

/** A sofa that has seen three funding rounds. */
function sofa(): VoxelModel {
  const b = new VoxelBuilder(28, 11, 12);
  b.box(1, 1, 0, 26, 9, 2, P.SOFA_DARK);
  b.box(0, 0, 2, 28, 9, 4, P.SOFA);
  b.box(3, 0, 6, 22, 8, 1, P.SOFA_B).box(13, 0, 6, 2, 8, 1, P.SOFA); // two cushions
  b.box(0, 8, 2, 28, 3, 10, P.SOFA).box(3, 8, 7, 22, 1, 4, P.SOFA_B);
  b.box(0, 0, 2, 3, 11, 7, P.SOFA).box(25, 0, 2, 3, 11, 7, P.SOFA);
  return b.build('sofa');
}

function coffeeTable(): VoxelModel {
  const b = new VoxelBuilder(14, 8, 7);
  for (const [x, y] of [[0, 0], [13, 0], [0, 7], [13, 7]]) b.box(x, y, 0, 1, 1, 5, P.WOOD_DARK);
  b.box(0, 0, 5, 14, 8, 1, P.WOOD);
  b.box(2, 2, 6, 4, 3, 1, P.PAPER).box(8, 3, 6, 3, 4, 1, P.BINDER_A).set(12, 1, 6, P.MUG);
  return b.build('coffee_table');
}

function rug(): VoxelModel {
  return new VoxelBuilder(40, 26, 1)
    .each(0, 0, 0, 40, 26, 1, (i, j) => {
      const e = Math.min(i, j, 39 - i, 25 - j);
      if (e === 1 || e === 2) return P.RUG_B;
      return e > 4 && (i + j) % 6 === 0 ? P.RUG_B : P.RUG;
    })
    .build('rug');
}

/** Shelves of binders: policies, audits, the 2016 disaster recovery plan. */
function bookshelf(): VoxelModel {
  const b = new VoxelBuilder(24, 6, 23);
  b.box(0, 0, 0, 24, 6, 23, P.WOOD_DARK);
  b.box(1, 0, 1, 22, 5, 21, 0);
  for (const z of [0, 7, 14, 22]) b.box(0, 0, z, 24, 6, 1, P.WOOD);
  const tones = [P.BINDER_A, P.BINDER_B, P.BINDER_C, P.PAPER_B, P.BINDER_B, P.BINDER_A];
  for (const z of [1, 8, 15])
    for (let x = 1; x < 23; x++) {
      const n = hash3(x, z, 9);
      if (n < 0.16) continue; // a gap where someone borrowed one in 2018
      b.box(x, 1, z, 1, 4, 4 + Math.floor(n * 2.2), tones[Math.floor(n * 97) % tones.length]);
    }
  return b.build('bookshelf');
}

function coatRack(): VoxelModel {
  const b = new VoxelBuilder(7, 7, 28);
  b.box(1, 3, 0, 5, 1, 1, P.METAL_DARK).box(3, 1, 0, 1, 5, 1, P.METAL_DARK);
  b.box(3, 3, 1, 1, 1, 26, P.METAL_DARK);
  b.box(1, 3, 25, 5, 1, 1, P.METAL_DARK).box(3, 1, 25, 1, 5, 1, P.METAL_DARK);
  b.box(4, 2, 12, 2, 3, 13, P.BINDER_B).box(4, 2, 22, 2, 3, 3, P.MARKER_BLUE); // a coat
  b.box(0, 3, 15, 2, 1, 10, P.SIGN_RED); // a scarf, since March
  return b.build('coat_rack');
}

function doormat(): VoxelModel {
  return new VoxelBuilder(16, 9, 1)
    .each(0, 0, 0, 16, 9, 1, (i, j) => (i === 0 || j === 0 || i === 15 || j === 8 ? P.MAT : j % 2 ? P.MAT_B : P.MAT))
    .build('doormat');
}

// ── world UI ───────────────────────────────────────────────────────────────

/**
 * Ticket bubble: a rimmed speech bubble with a "!" punched through it, readable from both
 * sides. Everything is two voxels wide or tall: at the default zoom a vertical voxel is
 * about 0.6 of a pixel, and one-voxel details drop out.
 */
function ticketBubble(): VoxelModel {
  const b = new VoxelBuilder(10, 3, 14);
  b.each(0, 0, 4, 10, 3, 10, (i, _j, k) => {
    const cx = i === 0 || i === 9, cz = k === 4 || k === 13;
    if (cx && cz) return 0;
    return cx || cz ? P.ALERT_DARK : P.ALERT;
  });
  b.box(2, 0, 2, 3, 3, 2, P.ALERT).box(2, 0, 0, 2, 3, 2, P.ALERT_DARK).box(1, 0, 2, 1, 3, 2, P.ALERT_DARK).box(5, 0, 3, 1, 3, 1, P.ALERT_DARK);
  b.box(4, 0, 8, 2, 3, 4, P.BUBBLE_MARK).box(4, 0, 5, 2, 3, 2, P.BUBBLE_MARK);
  return b.build('ticket_bubble', [5, 1.5]);
}

/** Empty slot: corner brackets and a plus. "Something goes here." Solid, so the whole footprint is clickable. */
function slotMarker(): VoxelModel {
  return new VoxelBuilder(16, 16, 1)
    .each(0, 0, 0, 16, 16, 1, (i, j) => {
      const e = Math.min(i, j, 15 - i, 15 - j);
      const nearCorner = (i < 5 || i > 10) && (j < 5 || j > 10);
      if (e === 0) return nearCorner ? P.WHITE : (i + j) % 4 < 2 ? P.SLOT_HATCH : P.SLOT_FILL;
      const plus = (i >= 7 && i <= 8 && j >= 4 && j <= 11) || (j >= 7 && j <= 8 && i >= 4 && i <= 11);
      if (plus) return P.WHITE;
      return (i - j + 32) % 4 === 0 ? P.SLOT_HATCH : P.SLOT_FILL;
    })
    .build('slot_marker');
}

/** "IT" painted on the floor by the IT area's entrance. Reads from above at any zoom; only the paint is solid. */
function decalIT(): VoxelModel {
  const b = new VoxelBuilder(26, 14, 1);
  // I
  b.box(0, 0, 0, 10, 3, 1, P.IT_PAINT).box(0, 11, 0, 10, 3, 1, P.IT_PAINT).box(3, 0, 0, 4, 14, 1, P.IT_PAINT);
  // T
  b.box(14, 11, 0, 12, 3, 1, P.IT_PAINT).box(18, 0, 0, 4, 14, 1, P.IT_PAINT);
  return b.build('decal_it');
}

/** Freestanding "IT" sign, lettered on both faces (the back is mirrored so it reads right). */
function signIT(): VoxelModel {
  const W = 21;
  const b = new VoxelBuilder(W, 3, 34);
  b.box(6, 0, 0, 9, 3, 1, P.METAL_DARK); // foot
  b.box(9, 1, 1, 3, 1, 20, P.METAL_DARK); // post
  b.box(0, 0, 21, W, 3, 13, P.IT_CYAN); // board
  b.shell(0, 0, 21, W, 3, 1, P.IT_CYAN_DARK).shell(0, 0, 33, W, 3, 1, P.IT_CYAN_DARK);
  const glyphs = [
    '######  ########',
    '######  ########',
    '  ##       ##   ',
    '  ##       ##   ',
    '  ##       ##   ',
    '  ##       ##   ',
    '  ##       ##   ',
    '######     ##   ',
    '######     ##   ',
  ];
  glyphs.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch !== '#') return;
      const x = 3 + c;
      const z = 31 - r;
      b.set(x, 0, z, P.WHITE).set(W - 1 - x, 2, z, P.WHITE);
    }),
  );
  return b.build('sign_it');
}

// ── people (rigid-part puppets, D20) ───────────────────────────────────────

export type Hair = 'short' | 'long' | 'bun' | 'bald' | 'afro' | 'pony' | 'beard';

/**
 * A head: a 6×6×6 skin block centred in an 8×8 footprint, so hair can stand proud of it.
 * From the default camera a head is mostly its top, so the hairstyle IS the person: seven
 * silhouettes, with and without glasses, times the palette rows.
 */
function head(id: string, hair: Hair, glasses = false): VoxelModel {
  const b = new VoxelBuilder(8, 8, 8).box(1, 1, 0, 6, 6, 6, P.SKIN);
  b.box(3, 1, 1, 2, 1, 1, P.SKIN_SHADE);
  b.set(2, 1, 3, P.EYES).set(5, 1, 3, P.EYES);
  if (glasses) b.set(1, 1, 3, P.EYES).set(6, 1, 3, P.EYES).set(0, 2, 3, P.EYES).set(7, 2, 3, P.EYES);
  const H = P.HAIR;
  const cap = () => b.box(1, 1, 5, 6, 6, 2, H);
  const sides = (z: number, hgt: number) => b.box(1, 2, z, 1, 4, hgt, H).box(6, 2, z, 1, 4, hgt, H);
  switch (hair) {
    case 'short':
    case 'beard':
    case 'bun':
    case 'pony':
      cap();
      b.box(1, 5, 2, 6, 2, 4, H);
      sides(3, 2);
      if (hair === 'beard') b.box(1, 1, 0, 6, 1, 2, H).box(1, 2, 0, 1, 2, 2, H).box(6, 2, 0, 1, 2, 2, H).box(3, 1, 1, 2, 1, 1, P.SKIN_SHADE);
      if (hair === 'bun') b.box(3, 6, 6, 2, 2, 2, H);
      if (hair === 'pony') b.box(3, 7, 1, 2, 1, 5, H).box(3, 6, 5, 2, 2, 1, H);
      break;
    case 'long':
      cap();
      b.box(1, 5, 0, 6, 3, 6, H);
      b.box(0, 3, 0, 1, 4, 6, H).box(7, 3, 0, 1, 4, 6, H);
      sides(2, 3);
      break;
    case 'bald':
      b.box(1, 5, 2, 6, 2, 2, H);
      b.box(1, 3, 2, 1, 3, 2, H).box(6, 3, 2, 1, 3, 2, H);
      break;
    case 'afro':
      b.each(0, 1, 4, 8, 7, 4, (i, j, k) => {
        const cx = i === 0 || i === 7, cy = j === 1 || j === 7;
        if (cx && cy) return b.get(i, j, k);
        if (k === 7 && (cx || cy)) return b.get(i, j, k);
        return H;
      });
      b.box(1, 6, 2, 6, 1, 2, H);
      break;
  }
  return b.build(id);
}

function torso(): VoxelModel {
  const b = new VoxelBuilder(8, 5, 10).box(0, 0, 0, 8, 5, 10, P.SHIRT);
  b.box(0, 0, 0, 8, 5, 1, P.PANTS);
  b.box(0, 0, 9, 1, 5, 1, 0).box(7, 0, 9, 1, 5, 1, 0); // sloped shoulders
  b.box(2, 0, 9, 4, 3, 1, P.SHIRT_SHADE).box(3, 1, 9, 2, 2, 1, P.SKIN); // collar and neck
  b.box(2, 0, 5, 1, 1, 4, P.LANYARD).box(5, 0, 5, 1, 1, 4, P.LANYARD);
  b.box(3, 0, 3, 2, 1, 3, P.WHITE).box(3, 0, 5, 2, 1, 1, P.LANYARD);
  b.box(0, 4, 1, 8, 1, 1, P.SHIRT_SHADE); // shirt tail at the back
  return b.build('torso');
}

/** Hanging arm. Short sleeves show forearm; long sleeves show a hand. */
function arm(id: string, long: boolean): VoxelModel {
  const b = new VoxelBuilder(2, 3, 9).box(0, 0, 0, 2, 3, 9, P.SKIN);
  const cuff = long ? 1 : 5;
  b.box(0, 0, cuff, 2, 3, 9 - cuff, P.SHIRT).box(0, 0, cuff, 2, 3, 1, P.SHIRT_SHADE);
  return b.build(id);
}

/** A raised arm, hand on top: "I have a ticket". Stands on the shoulder. */
function armUp(id: string, long: boolean): VoxelModel {
  const b = new VoxelBuilder(2, 3, 9).box(0, 0, 0, 2, 3, 9, P.SKIN);
  const cuff = long ? 7 : 3;
  b.box(0, 0, 0, 2, 3, cuff, P.SHIRT).box(0, 0, cuff, 2, 3, 1, P.SHIRT_SHADE);
  return b.build(id);
}

/**
 * Seated arm, bent at the elbow (rigid parts can't pitch, so the bend is modelled in).
 * Faces −y: the upper arm hangs at the back (y 6..9), the forearm runs forward along the
 * desk (z 0..2). The hand is a separate part so it can tap while the arm stays put.
 * Pivot = the upper arm's centre, so it can be placed at the shoulder.
 */
function armSeated(id: string, long: boolean): VoxelModel {
  const b = new VoxelBuilder(2, 9, 6);
  b.box(0, 2, 0, 2, 7, 2, long ? P.SHIRT : P.SKIN); // forearm
  b.box(0, 6, 2, 2, 3, 2, long ? P.SHIRT : P.SKIN); // upper arm below the sleeve
  b.box(0, 6, 4, 2, 3, 2, P.SHIRT).box(0, 6, 4, 2, 3, 1, P.SHIRT_SHADE); // sleeve
  if (long) b.box(0, 2, 0, 2, 1, 2, P.SHIRT_SHADE);
  return b.build(id, [1, 7.5]);
}

function hand(): VoxelModel {
  return new VoxelBuilder(2, 2, 2).box(0, 0, 0, 2, 2, 2, P.SKIN).box(0, 1, 0, 2, 1, 1, P.SKIN_SHADE).build('hand');
}

/** Worn by IT staff and the player: band over the head, ear cups, mic boom on the left. */
function headset(): VoxelModel {
  const b = new VoxelBuilder(8, 6, 8);
  b.box(0, 2, 7, 8, 2, 1, P.HEADSET); // band over the top of the head (hair tops out at z 6)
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

/** Head models, in the order characters pick from them. IT staff use the first `IT_HEADS` (a headset fits those). */
export const HEAD_MODELS = ['head_short', 'head_long', 'head_beard', 'head_short_g', 'head_pony', 'head_bald', 'head_long_g', 'head_bald_g', 'head_bun', 'head_afro'];
export const IT_HEADS = 8;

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
    floorCarpet(), floorIT(), floorITEdge(), floorLino(), floorRaised(), floorRaisedVent(),
    wall(), wallWindow(), wallDoor(), wallDoorway(), wallClock(), wallPoster(), wallBoard(), wallPost(),
    desk(), foldingTable(), chair(), monitor(), towerPC(), keyboard(), mug(), deskTray(), deskPhone(), deskPapers(),
    plant(), printer(), lowCabinet(),
    rack('rack', 10), rack('rack_half', 5), serverTower(), deskFan(), counter(), coffeeMachine(), espressoMachine(), fridge(), waterCooler(),
    cubicleWall(), itPartition(), filingCabinet(), whiteboard(), dashboard(), boxStack(),
    paperPile(3, 'paper_s'), paperPile(6, 'paper_m'), paperPile(11, 'paper_l'),
    trashBin(), outOfOrderSign(), sofa(), coffeeTable(), rug(), bookshelf(), coatRack(), doormat(),
    ticketBubble(), slotMarker(), decalIT(), signIT(),
    head('head_short', 'short'), head('head_long', 'long'), head('head_beard', 'beard'), head('head_short_g', 'short', true),
    head('head_pony', 'pony'), head('head_bald', 'bald'), head('head_long_g', 'long', true), head('head_bald_g', 'bald', true),
    head('head_bun', 'bun'), head('head_afro', 'afro'),
    headset(), tie(), torso(),
    arm('arm', false), arm('arm_l', true), armUp('arm_up', false), armUp('arm_up_l', true),
    armSeated('arm_seated', false), armSeated('arm_seated_l', true), hand(), leg(), legsSeated(),
  ];
}
