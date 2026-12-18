# Infotech: Roadmap

Milestones are ordered by risk. Each one has **exit criteria**. A milestone isn't done
until the director (you) has played it and the criteria hold. Estimates are in focused
Claude sessions, not calendar time, and assume prompt playtest feedback.

| M | Name | Scope | Exit criteria | Est. |
|---|------|-------|---------------|------|
| **M0** | Plan | Interview, GDD, TECH, ROADMAP, decision log | Director signs off on docs | ✅ this session |
| **M1** | Renderer spike | Voxel DSL + baker, instanced stacking renderer, ortho camera with free yaw/zoom/pan, pixel-size slider, depth-correct sorting, lighting, wall cutaway, GPU picking, perf overlay, office test scene | Office scene renders correctly at all yaws; stacks have no gaps at any zoom; picking is exact; 60 fps at 1080p on the director's machine | this session |
| **M2** | Core slice | Startup tier, one floor: ticket queue sim, personal fixes, hiring into desk slots, budget from growth, 3–4 automation projects, a few crisis cards, QBR, chat feed, save/load, SFX, puppets with ticket bubbles | A 20–30 min loop that's playable start to finish; director answers "is this fun?" with specifics | this session |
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
