# Infotech: Roadmap

Milestones are ordered by risk. Each one has **exit criteria**. A milestone isn't done
until the director (you) has played it and the criteria hold. Estimates are in focused
Claude sessions, not calendar time, and assume prompt playtest feedback.

| M | Name | Scope | Exit criteria | Est. |
|---|------|-------|---------------|------|
| **M0** | Plan | Interview, GDD, TECH, ROADMAP, decision log | Director signs off on docs | ✅ this session |
| **M1** | Renderer spike | Voxel DSL + baker, instanced stacking renderer, ortho camera with free yaw/zoom/pan, pixel-size slider, depth-correct sorting, lighting, wall cutaway, GPU picking, perf overlay, office test scene | Office scene renders correctly at all yaws; stacks have no gaps at any zoom; picking is exact; 60 fps at 1080p on the director's machine | ✅ built; **60 fps unverified** (see below) |
| **M2** | Core slice | Startup tier, one floor: ticket queue sim, personal fixes, hiring into desk slots, budget from growth, 3–4 automation projects, a few crisis cards, QBR, chat feed, save/load, SFX, puppets with ticket bubbles | A 20–30 min loop that's playable start to finish; director answers "is this fun?" with specifics | ✅ built; **awaiting playtest** |
| **M3** | Startup tier complete | Infra/uptime + server closet slots, security basics, tech debt, named leads + traits, burnout/attrition, ~20 crisis cards, leaving-the-company flow, career capital screen, offline progress + "While you were out", tutorial via CEO chat | Tier 1 takes 1.5–2 h; a first-time player understands every KPI without the docs | 2–3 |
| **M4** | Balance tooling | Headless balance bot, CI job, tuning dashboard (`?debug`), determinism tests | Bot reproduces tier-1 timing within ±15%; regressions fail CI | 1 |
| **M5** | Tier 2: Scale-up | Helpdesk room, server room with heat, network closet, Desktop/Infra/Network teams, monitoring/MDM/portal projects, "use it or lose it" budgeting, ~15 new cards | Tier 2 hits 2–3 h by bot; the new systems are explained by play, not text walls | 3 |
| **M6** | Tier 3: Enterprise | Data center, NOC, SOC, audits/compliance, change advisory board satire, multi-floor building and camera floor switching, identity/IaC/auto-remediation projects | Tier 3 hits 2.5–4 h; perf holds with the largest scene | 3–4 |
| **M7** | Tier 4: Megacorp + endings | Cloud migration (racks empty out, cloud bill appears), AI projects, Project Nightingale chain, ending evaluation, 4 endings + fallback epilogue, credits | Each ending is reachable by a bot policy designed for it; total career 8–15 h | 3–4 |
| **M8** | Polish | Music, juice (screen shake, particles), accessibility pass, settings, title + logo, tutorial tuning, save robustness, perf on low-end | External playtest by ≥3 people with no help from us | 2–3 |
| **M9** | Challenge & Hardcore | Fired→forced-move flow, Hardcore game over, no-offline in Hardcore, mode select | Both modes completable by bot; Hardcore death is fair (always telegraphed) | 1–2 |
| **M10** | Release | itch.io page, GitHub Pages, supporter/tip link, optional Tauri desktop build | Public build live | 1 |

## What this session delivers (D32)

1. **M0:** these docs.
2. **M1:** renderer spike.
3. **M2:** core slice, in a minimal but honest form. Anything cut is listed in the
   session report, not hidden.

## Session 1 results (measured, not hoped)

**Delivered:** M0 docs; M1 renderer; M2 slice with everything in its scope row, plus
a few M3 items pulled forward because the loop needed them: infra capacity and
outages, server-closet rack slots, tech debt, burnout and attrition, offline progress
with "While you were out", and the CEO-chat tutorial.

**Verified here:** 25 unit tests; an e2e smoke test (18 checks: fresh start, GPU-picking
a slot in the 3D view, buying, hiring, the clock, pause, a crisis card, a QBR, settings,
save and reload, booting with storage blocked, no console errors) passes against both the dev server and the
production build; production bundle is 46 KB gzipped JS.

**Not verified:** real-GPU performance. The only browser here is software-rendered
(SwiftShader): 41–46 fps at 3× and ~10 fps at 1× zoomed in, which says little about a
real GPU. The 60 fps exit criterion needs the director's machine (press F3).

**Known weaknesses, from the balance probe (`npm run balance`):**

1. **The back half of the slice has no decisions.** A sensible policy reaches Series A
   (60 employees) at ~21 min, but from ~12 min on utilization sits at 0.2–0.5, the
   queue is empty and money piles up ($48k at Series A, $330k by minute 39). Nothing to
   spend it on, nothing threatening. Candidate fix: pull M5's "use it or lose it"
   budgeting forward (unspent budget is clawed back at year end, which is also how real
   IT budgets behave), and add more sinks (desk/rack tiers, more projects).
2. **Staff pressure is too low.** Burnout never triggers for a competent player. Over-hiring
   costs too little relative to income.
3. **The early game is tight in a way that may read as punishing:** hiring your first tech
   at 12 employees takes the daily net from +$195 to −$13 until growth catches up.
4. **Idle (never touching anything) stalls at 12–22 employees** with CSAT in the teens.
   That's the intended soft pressure for Standard mode, but whether it feels fair is a
   playtest question.
5. **Camera vs chunky pixels:** at the default 3× pixel size the office (~1,275 px wide at
   zoom 1) cannot fit between the side panels on a 1280–1440 px screen. The default
   camera frames the IT corner instead, and "Show me" links pan to slots. If that feels
   cramped, the options are a 2× default below 1600 px, collapsible panels, or a smaller
   startup office.

## Biggest risks (ranked)

1. **Fun.** Aggregate queue math can feel like a spreadsheet. The M2 playtest is the
   real gate. If the loop isn't fun with placeholder content, more content won't save
   it.
2. **Writing volume.** The satire needs ~500 lines of good writing, and bad jokes are
   worse than none. Plan for the director to review and cut.
3. **Length honesty.** Finite 8–15 h plus idle play needs the balance bot. Without
   it, tuning by feel will miss by 2× in one direction or the other.
4. **Programmer-art ceiling (D19/D26).** Voxel art is forgiving, but characters are the
   weakest part. Budget an art pass in M8.
5. **Real GPU performance unmeasured.** It can only be checked on the director's
   hardware.
6. **Authenticity errors** that alienate the deep layer. Every mechanic cites a real
   concept, and the director flags anything that feels wrong.
