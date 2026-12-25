# Infotech (codename)

An idle-leaning management game about running the IT department of a company that
keeps growing whether you're ready or not. Satirical in tone, accurate in mechanics.
Rendered with **sprite stacking** (voxel models sliced into layers) in a custom WebGL2
renderer, with a free-rotating camera and a chunky pixel look.

**Status:** pre-alpha. The plan (M0), renderer spike (M1) and core gameplay slice (M2)
are in. See [`docs/ROADMAP.md`](docs/ROADMAP.md) for what's next and what's known to be weak.

## Run it

Needs Node 20+ and a desktop browser with WebGL2 (current Chrome, Edge or Firefox),
at 1280 px wide or more.

```bash
npm install
```

```bash
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

## Controls

| Input | Action |
|---|---|
| Left-drag, or Q / E | Rotate the camera |
| Right-drag, Shift+drag, or WASD / arrows | Pan |
| Mouse wheel, or + / − | Zoom |
| Click a `!` bubble over someone | Fix their ticket yourself (costs 1 focus) |
| Click a dashed slot or a prop | Inspect it / buy furniture and hardware |
| Click a KPI in the top bar (SLA, CSAT…) | See what it's made of and where it's heading |
| The bar under the KPIs | Your biggest problem right now; its button takes you to the fix |
| Click the headcount (top left) | Why the company is growing or shrinking, factor by factor |
| Requests panel (right) | Departments ask IT for things. Start one to grow faster for good, or decline it |
| Space | Pause / resume |
| 1 / 2 / 3 | Game speed |
| F3 | Performance overlay |
| Esc | Close the inspector / settings |

Settings (gear icon, top right): pixel size 1×–4×, outlines, sound volume, save export/import.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck + production build into `dist/` (static files, relative paths) |
| `npm run preview` | Serve the production build |
| `npm test` | Unit tests: sim determinism, queue math, commands, cards, QBR, offline, saves, voxel baker |
| `npm run balance` | Headless pacing probe over 40 game-minutes: idle, active, active-minus-one-system, and a bot that only follows the advice bar, plus 20-seed stats. `TRACE=<run name> npm run balance` prints that run's top advice; `SEEDS=40` for tighter paired comparisons; `SIDE=<seed>` prints one seed with and without security, side by side |
| `npm run e2e` | Browser checks against a running dev server: UI smoke test, then a routing check that nobody walks through the IT partition; needs Playwright |

## Layout

```
docs/        Plan: DECISIONS (the interview), GDD (design), TECH (architecture), ROADMAP
src/voxel/   Palette, voxel builder, all models (authored in code), atlas baker
src/render/  WebGL2 sprite-stack renderer, camera, shaders
src/scene/   Office layout, puppets, the scene that "samples" the sim into people and bubbles
src/sim/     Pure, deterministic game simulation (no DOM): state, rates, step, offline, saves
src/content/ Numbers and writing: company tier, items, projects, crisis cards, chat lines
src/game/    Fixed-step clock, commands, autosave
src/ui/      Preact HUD, panels and modals
src/audio/   Procedural sound effects (Web Audio, no asset files)
tests/       Vitest unit tests
scripts/     Balance probe
e2e/         Playwright smoke test and screenshot scripts
```

The sim never touches the DOM or the renderer. The 3D view is a picture of the
aggregate state, not a simulation of individuals (see `docs/TECH.md` §2).
