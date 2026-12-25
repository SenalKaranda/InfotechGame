# Infotech: Technical Design

## 1. Stack (D23, D24)

| Concern | Choice | Why |
|---------|--------|-----|
| Language | TypeScript (strict) | One language for sim, renderer, UI, tests and tools |
| Build/dev | Vite | Fast HMR, static output (itch.io / GitHub Pages / Tauri later) |
| Renderer | Custom **WebGL2**, instanced | Stacking is tens of thousands of tiny quads. Instancing plus a depth buffer handles it in a single draw call |
| UI | **Preact** (+ hooks) as a DOM overlay | Management UI is form- and table-heavy. ~4 KB, and the UI stays at native resolution whatever the pixel size |
| Audio | WebAudio, synthesized | No assets, no licensing (D29) |
| Tests | Vitest (sim, voxel, save); Playwright (smoke, screenshots) | Sim is pure and deterministic, so it's cheap to test |
| Persistence | `localStorage` + export/import string | No backend needed (D25) |

No game engine and no physics. The runtime has one dependency, `preact`.

## 2. Module layout

```
src/
  main.ts              boot: canvas, renderer, sim loop, UI mount
  core/                rng, math, event bus, fixed-step clock
  sim/                 PURE: no DOM, no WebGL. State, systems, offline, save
    state.ts           GameState types + factory
    step.ts            fixed-step orchestrator (system order)
    systems/*.ts       growth, tickets, staff, budget, projects, events, qbr, kpi
    offline.ts         coarse-step catch-up at reduced efficiency
    save.ts            versioned serialize/deserialize + migrations
  content/             DATA: companies, rooms, slot items, projects, events, chat lines
  voxel/               model DSL, palette, slicer/baker -> atlas
  render/              WebGL2: gl utils, atlas texture, stack renderer, camera, picking, blit
  scene/               maps sim state -> render instances; puppets, ticket bubbles, walls
  ui/                  Preact components
  audio/               sfx synth
tests/                 vitest specs
e2e/                   playwright smoke + screenshot
scripts/               balance bot (M4), tools
```

**Hard rule:** `sim/` and `content/` never import from `render/`, `scene/`, `ui/` or
`audio/`. The sim must run in Node for tests, offline catch-up and the balance bot.

## 3. Sprite-stacking renderer

### 3.1 Model → slices → atlas

- Models are written in TypeScript with a small voxel DSL (`box`, `set`, `line`,
  palette indices). They are **baked at startup**: each model is W×D×H voxels, and
  layer *k* becomes a W×D slice image. Baking all models takes milliseconds, and no
  build-time asset step is needed.
- **One RGBA8 atlas** (shelf-packed) stores per texel:
  - `R` = palette index (0–255)
  - `G` = exposure bits: bit0 = top face exposed (voxel above empty), bits1–4 = side
    faces exposed (+x, −x, +y, −y)
  - `B` = ambient occlusion (count of filled neighbours, normalized)
  - `A` = 255 if solid, 0 if empty (alpha-tested)
- **Palette texture:** 256 colours × N rows. Each instance picks a **palette row**, so
  recolouring (shirts, hair, skin, healthy vs dead plants, LED states) costs nothing.

### 3.2 Drawing

Every slice is a **horizontal textured quad in real 3D** at height *z*, rendered with
an **orthographic camera**. The camera has free yaw φ and a fixed elevation (~45°).
That's all sprite stacking is, expressed in 3D. As a result:

- **Depth sorting is free.** The depth buffer plus `discard` on empty texels sorts
  every pixel correctly across objects. No painter's-algorithm bugs and no sort.
- **Gaps between slices:** a layer's on-screen step is `cos(elevation) × voxelPx`.
  When that exceeds 1 target pixel (zoomed in), each layer is drawn as
  `n = ceil(step)` sub-slices so the stack stays solid. Instances scale with zoom.
  At default settings (2×, zoom 1) n = 1.
- **Per-instance data:** world position, yaw, atlas rect of the model, layer index
  and sub-slice offset, palette row, pick ID, flags. **One instanced draw call** covers
  the scene.
- **Lighting** (fragment shader): one key light, low and from the east (the window wall),
  plus flat fill. Top faces are brightest, with baked AO and a one-texel bevel on the
  edges that face towards or away from the light. Side texels are shaded by
  `dot(face normal, key direction)` (normals rotate with instance yaw), so the two
  visible sides of every box differ. The first four layers of each stack darken towards
  the floor (contact occlusion). Light areas are tinted slightly warm and shade slightly
  cool. Emissive palette entries (LEDs, lit screens) skip all of it. Day/night ambient
  is a uniform.
- **Shadows:** hard projected shadows, no shadow map. Each caster is a yawed box
  (centre, half extents, z range); the vertex shader sweeps it along the light onto the
  floor (6 quads per caster, one instanced call, drawn before nothing else touches
  alpha). The pass writes only a **mask** into the colour target's alpha, depth-tested
  against the scene, so overlapping shadows never double-darken; the blit shader
  multiplies masked pixels by a cool shadow tint. Walls cast around their windows and
  doorways, which is what puts the pools of window light on the floor. Shadows are box
  approximations (a plant casts a block) and fall on the floor only, not on other
  objects.
- **Floor slab and backdrop:** the floor plate has a 12-layer edge (four strip
  instances), so the office reads as an object. Behind it, where depth is still clear,
  the blit shader draws a world-anchored dot grid (`Camera.groundMap` gives the
  pixel → ground affine map), so panning and rotating have a reference.

### 3.3 Pixel look (D21)

- The world renders into an **offscreen FBO at `ceil(canvas / pixelScale)`**, then is
  blitted with `NEAREST` filtering at an **integer** factor. Non-integer upscales add
  aliasing, so only integers are allowed.
- **UI is DOM**, unaffected by pixel scale.
- The camera's translation is snapped to the target-pixel grid to reduce crawl while
  panning. Rotation shimmer in chunky mode is accepted (D21) and documented as a known
  look.

### 3.4 Picking

An **ID pass** re-uses the same instanced draw into an RGBA8 FBO (instance pick ID
encoded in RGB). `readPixels` reads one pixel under the cursor, throttled to mouse
moves. This is exact for stacked geometry at any yaw, which plain screen→ground
projection is not.

### 3.5 Wall cutaway

Each wall segment knows its outward normal. A wall whose normal faces the camera
(dot with the camera's horizontal forward < 0) is shown only up to a stub height, and
the height animates smoothly while rotating. This is done CPU-side by limiting which
layers get instanced.

### 3.6 Performance budget

- Target: **60 fps at 1080p, default pixel scale, ~400 objects** on integrated GPUs.
- Expected instance counts: about 400 objects × ~20 layers × 1–2 sub-slices ≈ 8–16k
  quads. That's comfortable for instanced WebGL2. Fill rate is small at chunky scale
  (a 640×360 target).
- **Caveat:** CI and dev containers only have software GL (SwiftShader), so real GPU
  numbers have to come from the director's machine. A built-in perf overlay (`F3`)
  reports fps, instance count and frame time.
- **Static/dynamic split:** static props live in a persistent instance buffer that is
  rebuilt only when slots change or the camera's cutaway set changes. People, bubbles
  and LEDs live in a small per-frame buffer.

## 4. Simulation

- **State:** one plain serializable `GameState` object (JSON-safe; no classes, maps or
  functions). The RNG state lives inside it, so a save plus the inputs reproduces
  a run exactly.
- **Fixed timestep:** `DT = 0.05` game days per tick. At 1× (1 day = 6 s) that's ~3.3
  ticks/s. The loop accumulates real time × speed and runs whole ticks. Rendering
  interpolates visuals but never mutates the sim.
- **System order per tick:**
  `growth → demand → capacity → queues → infra → security → projects → staff → economy → events → kpi`
- **Offline catch-up:** the same `step()` runs at a coarse DT (0.5 day) with the
  `offlineEfficiency` multiplier, capped at 12 h. Rate-based, clamped formulas keep it
  stable at coarse steps. Events auto-resolve and append to the digest.
- **Commands:** UI → sim goes only through typed commands (`hire`, `buyItem`,
  `startProject`, `chooseCardOption`, `personalFix`, `setSpeed` …) applied at tick
  boundaries. This keeps the sim testable and makes replays/bots possible.
- **Numbers:** a finite game. Values stay below ~1e12, so plain JS numbers suffice.
  Formatting: `$1.2M`, `$3.4B`.

## 5. Content as data

Typed TS tables in `src/content/`: `companies`, `rooms`, `slotItems`, `teams`,
`traits`, `projects`, `events`, `chat`. A Vitest spec validates referential integrity
(every referenced id exists, every card has a default option, no orphan slot types),
so content mistakes fail tests rather than show up in play.

## 6. Save system

- `localStorage["infotech.save"]` holds `{ v: <schemaVersion>, savedAt, state }`.
- Autosave every 15 s plus on `visibilitychange`/`pagehide`.
- **Migrations:** an ordered list of `(fromVersion) => state` functions. Tests load
  fixture saves from each past version.
- Export/import as a base64 string (Settings) for backups and bug reports.
- `mode` is part of the state from v1 (D27).

## 7. Testing & tooling

- **Unit (Vitest):** queue math, growth, budget, project completion, event resolution,
  determinism (same seed + commands → same state hash), save round-trip, content
  integrity, voxel slicing and exposure bits.
- **E2E (Playwright):** boot, no console errors, canvas renders non-blank, rotate,
  click-select, a hire changes UI. Screenshots are saved for visual review (not pixel
  asserted; software GL differs from GPUs).
- **Balance bot (M4):** headless sim with a heuristic policy. It reports time-to-
  milestone per tier and must keep the total within the 8–15 h band (D15). Runs in CI.
- **Dev overlay (`F3`):** fps, instances, sim tick time, live state inspector.
  `?debug` URL flag enables cheats (money, skip time).

## 8. Deployment

- **M2+:** GitHub Actions builds and deploys to GitHub Pages on pushes to the main
  branch (once the director creates it).
- **Release (M10):** itch.io HTML5 build. Optional Tauri desktop wrapper for Steam if
  warranted (D23).

## 9. Known technical risks

| Risk | Mitigation |
|------|-----------|
| Real-GPU performance unknown (SwiftShader only here) | Perf overlay; director tests on real hardware at each milestone |
| Rotation shimmer in chunky mode bothers players | Pixel-size slider; snapped translation; possibly a "snap rotation" option |
| Puppet animation limits (no pitch/roll) look stiff | Lean into a toy-like bob; exaggerate with squash via sub-slice scale |
| Aggregate sim feels disconnected from visuals | Bubble sampling proportional to backlog; visible paper piles; outage set-pieces |
| Coarse offline steps diverge from online | Test: offline(12 h) ≈ online(12 h × eff) within tolerance |
