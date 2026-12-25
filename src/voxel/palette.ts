/**
 * Global palette. Voxels store a palette index (1..255, 0 = empty).
 * Lighting is applied in the shader, so these are unlit base colours.
 *
 * Palette ROWS are recoloured variants of the base row. An instance picks a row,
 * so shirts, hair, plant health and LED states are recoloured at no extra cost.
 */

const entries: [name: string, hex: string][] = [
  // ── structure ──
  ['CARPET', '#646d79'],
  ['CARPET_B', '#5b6470'],
  ['CARPET_FLECK', '#747e8a'],
  ['SLOT_FILL', '#6a7684'],
  // The IT department's own floor: teal-grey, so the zone reads at a glance.
  ['FLOOR_IT', '#3f6669'],
  ['FLOOR_IT_B', '#395d60'],
  ['FLOOR_IT_FLECK', '#4d7a7d'],
  // IT identity colour (shirts, headsets, sign). Nothing else in the office is this cyan.
  ['IT_CYAN', '#27a9b8'],
  ['IT_CYAN_DARK', '#1c7f8b'],
  // Floor paint in the IT area: the zone's edge stripe and the big "IT" by its entrance.
  ['IT_PAINT', '#63c6d1'],
  // The IT partition's lower panel.
  ['IT_PANEL', '#4b5c64'],
  ['HEADSET', '#2a2d33'],
  ['SLOT_HATCH', '#7b8796'],
  // The concrete slab the office stands on.
  ['SLAB', '#7f8388'],
  ['SLAB_LIP', '#9a9da0'],
  ['SLAB_SIDE', '#63676d'],
  ['SLAB_DARK', '#45494f'],
  ['LINO', '#cdc5ae'],
  ['LINO_B', '#b9b19b'],
  ['RAISED', '#9aa0a6'],
  ['RAISED_SEAM', '#7d838a'],
  ['WALL', '#dbd3bf'],
  ['WALL_LOW', '#cbc2ab'],
  ['BLIND', '#ece7d8'],
  ['CORK', '#b48a5c'],
  ['POSTER_BG', '#3d4a63'],
  ['POSTER_A', '#d9d3c1'],
  ['POSTER_B', '#c47e52'],
  ['MAT', '#3d4046'],
  ['MAT_B', '#565a62'],
  ['WALL_TRIM', '#b3a98f'],
  ['SKIRTING', '#6e675a'],
  ['DOOR_FRAME', '#b8ae98'],
  ['GLASS', '#9fbfd1'],
  ['GLASS_HI', '#c7dde8'],
  ['WINDOW_FRAME', '#e6e2d6'],
  // ── furniture ──
  ['DESK_TOP', '#cdbe9f'],
  ['DESK_TOP_B', '#c2b393'],
  ['TABLE_PLASTIC', '#d6d4cc'],
  ['TABLE_PLASTIC_B', '#bdbbb3'],
  ['WOOD', '#8f6f4e'],
  ['WOOD_DARK', '#6d5139'],
  ['SOFA', '#7b6e68'],
  ['SOFA_B', '#92847b'],
  ['SOFA_DARK', '#5f5550'],
  ['RUG', '#74655a'],
  ['RUG_B', '#93816f'],
  ['BINDER_A', '#7d4c45'],
  ['BINDER_B', '#44607f'],
  ['BINDER_C', '#566f50'],
  ['CHROME', '#b9bec4'],
  ['DESK_EDGE', '#9e9078'],
  ['DESK_LEG', '#5a5a5e'],
  ['CUBICLE', '#8d9196'],
  ['CUBICLE_B', '#868a90'],
  ['CUBICLE_FRAME', '#b5b5b0'],
  ['CHAIR', '#30333a'],
  ['CHAIR_PAD', '#4a4f5a'],
  ['CHAIR_BASE', '#1f2023'],
  ['PUTTY', '#d6cfb8'],
  ['PUTTY_DARK', '#b0a890'],
  ['MONITOR', '#27292c'],
  ['SCREEN', '#3b6fa6'],
  ['SCREEN_HI', '#9cc8ee'],
  ['SCREEN_T2', '#5b90c4'],
  // The IT wallboard: background, bars (status colour, remapped per row), trend line.
  ['DASH_BG', '#15222e'],
  ['DASH_A', '#49e36b'],
  ['DASH_B', '#86b9e3'],
  ['SCREEN_OFF', '#1a1c1e'],
  ['KEYBOARD', '#cfc8b2'],
  ['METAL', '#8c9198'],
  ['METAL_DARK', '#5d6268'],
  ['RACK', '#2a2d31'],
  ['RACK_FRONT', '#3b3f45'],
  ['LED_A', '#49e36b'], // remapped by LED-state rows
  ['LED_B', '#49e36b'],
  ['PLANT', '#4f8a3a'],
  ['PLANT_B', '#3d7130'],
  ['PLANT_HI', '#6aa94c'],
  ['POT', '#9b5b3c'],
  ['SOIL', '#4a3526'],
  ['PAPER', '#f0ece0'],
  ['PAPER_B', '#dcd6c4'],
  ['STICKY', '#f5e36b'],
  ['MUG', '#eae6dc'],
  ['COFFEE', '#4a2f20'],
  ['FRIDGE', '#e8e6df'],
  ['WATER', '#8fc3e6'],
  ['SIGN_RED', '#b5402f'],
  ['BIN_BLUE', '#3e6ea8'],
  ['CARDBOARD', '#b08a5a'],
  ['CARDBOARD_B', '#987447'],
  ['TAPE', '#d7c08a'],
  ['WHITEBOARD', '#f4f4ef'],
  ['MARKER_RED', '#c0392b'],
  ['MARKER_BLUE', '#2e5fa8'],
  ['CABLE', '#3a8bd1'],
  ['CABLE_Y', '#e2c23a'],
  ['BLACK', '#18191b'],
  ['WHITE', '#f7f5ef'],
  // ── bubble / UI-in-world ──
  ['BUBBLE', '#fbfaf4'],
  ['ALERT', '#e2453a'],
  ['ALERT_AMBER', '#f2a93b'],
  ['ALERT_DARK', '#a52c25'],
  ['BUBBLE_MARK', '#fffdf4'],
  // ── characters (remapped per person) ──
  ['SKIN', '#e0b48f'],
  ['SKIN_SHADE', '#c69873'],
  ['HAIR', '#3b2a1e'],
  ['SHIRT', '#8aa3c2'],
  ['SHIRT_SHADE', '#7189a8'],
  ['PANTS', '#3a3f4a'],
  ['SHOES', '#222225'],
  ['LANYARD', '#3c78c8'],
  ['EYES', '#18191b'],
];

export const P: Record<string, number> = {};
entries.forEach(([name], i) => (P[name] = i + 1));

export const PALETTE_SIZE = 256;

/** Colours that glow: unaffected by ambient light (night mode, outages). */
const EMISSIVE = new Set(['SCREEN', 'SCREEN_HI', 'SCREEN_T2', 'DASH_BG', 'DASH_A', 'DASH_B', 'LED_A', 'LED_B', 'ALERT', 'ALERT_AMBER', 'ALERT_DARK', 'BUBBLE_MARK']);

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex: string, f: number): string {
  const [r, g, b] = hexToRgb(hex);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return '#' + [c(r), c(g), c(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export type Remap = Partial<Record<string, string>>;

/** Named palette rows. Row 0 is the base palette. */
export const ROW: Record<string, number> = { BASE: 0 };
const rows: Remap[] = [{}];

function addRow(name: string, remap: Remap): number {
  rows.push(remap);
  ROW[name] = rows.length - 1;
  return ROW[name];
}

// LED states for racks/servers
addRow('LED_OK', { LED_A: '#49e36b', LED_B: '#3fbf5c' });
addRow('LED_WARN', { LED_A: '#f2b233', LED_B: '#49e36b' });
addRow('LED_DOWN', { LED_A: '#ef4b3b', LED_B: '#ef4b3b' });
// Activity blink: the same states with the B lights dimmed. The scene alternates rows.
addRow('LED_OK_BLINK', { LED_A: '#49e36b', LED_B: '#1f6a33' });
addRow('LED_WARN_BLINK', { LED_A: '#f2b233', LED_B: '#1f6a33' });
addRow('LED_DOWN_BLINK', { LED_A: '#ef4b3b', LED_B: '#6e1f18' });
// Plants: healthy (base) vs neglected
addRow('PLANT_DEAD', { PLANT: '#8b7a46', PLANT_B: '#6f6038', PLANT_HI: '#9c8a52' });
// Screens
addRow('SCREEN_BSOD', { SCREEN: '#2347c9', SCREEN_HI: '#e8ecff', SCREEN_T2: '#e8ecff' });
addRow('SCREEN_OFF', { SCREEN: '#1a1c1e', SCREEN_HI: '#1a1c1e', SCREEN_T2: '#1a1c1e' });
// Someone is working: the two "text" tones swap now and then, so screens flicker with activity.
addRow('SCREEN_ALT', { SCREEN_HI: '#5b90c4', SCREEN_T2: '#9cc8ee' });
// The IT wallboard follows the service level. Status colours, so never cyan (D34).
addRow('DASH_WARN', { DASH_A: '#f2b233' });
addRow('DASH_BAD', { DASH_A: '#ef4b3b' });
addRow('DASH_OFF', { DASH_BG: '#1a1c1e', DASH_A: '#24282c', DASH_B: '#24282c' });
// Carpet tiles are laid in two dye lots. Nobody signed that off.
addRow('CARPET_ALT', { CARPET: '#606975', CARPET_B: '#57606c', CARPET_FLECK: '#6f7985', FLOOR_IT: '#3b6164', FLOOR_IT_B: '#36595c', FLOOR_IT_FLECK: '#487477' });
// Ticket bubble urgency
addRow('BUBBLE_AMBER', { ALERT: '#f2a93b', ALERT_DARK: '#b06f17', BUBBLE_MARK: '#4a2d08' });
// Selection-free "ghost" row for empty slots
addRow('GHOST', Object.fromEntries(entries.map(([n]) => [n, '#7c8a99'])));

// Character variants: deterministic combos of skin / hair / shirt / pants
const SKINS = ['#f1c9a5', '#e0b48f', '#c68e63', '#a06a43', '#7a4b2c', '#5b3a24'];
const HAIRS = ['#2a1d14', '#3b2a1e', '#6b4a2b', '#a8793f', '#d9c27a', '#8a8a8a', '#c4532d', '#1a1a1a'];
// No near-white shirts: white is the IT manager's (you). No cyan either: cyan is IT.
// Muted but distinct from each other, from the beige desks and from the carpet.
const SHIRTS = ['#7f97bd', '#b9856e', '#8fa372', '#9882b5', '#b5677a', '#6b7b9c', '#c38457', '#5e7d6a', '#8d8f98', '#a55a52', '#59638a', '#b39a5e'];
const PANTS = ['#3a3f4a', '#2b2e33', '#5a5346', '#3d4f66', '#6a6a6a'];

export const CHARACTER_ROWS: number[] = [];
for (let i = 0; i < 48; i++) {
  const skin = SKINS[(i * 7 + 3) % SKINS.length];
  const shirt = SHIRTS[(i * 5 + 1) % SHIRTS.length];
  CHARACTER_ROWS.push(
    addRow(`CHAR_${i}`, {
      SKIN: skin,
      SKIN_SHADE: shade(skin, 0.85),
      HAIR: HAIRS[(i * 5 + 2) % HAIRS.length],
      SHIRT: shirt,
      SHIRT_SHADE: shade(shirt, 0.82),
      PANTS: PANTS[(i * 11 + 4) % PANTS.length],
    }),
  );
}
// IT wears the department polo (IT cyan) and a headset; employees never wear cyan.
const IT_SHIRT = '#27a9b8';
const IT_SHIRT_SHADE = '#1f8996';
// You: the IT manager. White shirt, cyan tie (a separate part), headset; no lanyard.
const MANAGER_SHIRT = '#eef0ec';
ROW.PLAYER = addRow('PLAYER', {
  SHIRT: MANAGER_SHIRT,
  SHIRT_SHADE: '#c9cdc8',
  LANYARD: MANAGER_SHIRT,
  PANTS: '#2b2e33',
  HAIR: '#2a1d14',
  SKIN: '#c68e63',
  SKIN_SHADE: shade('#c68e63', 0.85),
});
/** Hired IT staff: same polo, different people (not clones). */
export const IT_ROWS: number[] = [];
for (let i = 0; i < 6; i++) {
  const skin = SKINS[(i * 5 + 1) % SKINS.length];
  IT_ROWS.push(
    addRow(`IT_${i}`, {
      SKIN: skin,
      SKIN_SHADE: shade(skin, 0.85),
      HAIR: HAIRS[(i * 3 + 4) % HAIRS.length],
      SHIRT: IT_SHIRT,
      SHIRT_SHADE: IT_SHIRT_SHADE,
      LANYARD: '#e2c23a',
      PANTS: PANTS[(i * 2 + 1) % PANTS.length],
    }),
  );
}
ROW.IT_STAFF = IT_ROWS[0];

/** Build the RGBA8 palette texture data: 256 × rows. */
export function buildPaletteData(): { data: Uint8Array; width: number; height: number } {
  const height = rows.length;
  const data = new Uint8Array(PALETTE_SIZE * height * 4);
  for (let r = 0; r < height; r++) {
    entries.forEach(([name, hex], i) => {
      const [cr, cg, cb] = hexToRgb(rows[r][name] ?? hex);
      const o = (r * PALETTE_SIZE + i + 1) * 4;
      data[o] = cr;
      data[o + 1] = cg;
      data[o + 2] = cb;
      data[o + 3] = EMISSIVE.has(name) ? 250 : 255;
    });
  }
  return { data, width: PALETTE_SIZE, height };
}

export function paletteRowCount(): number {
  return rows.length;
}
