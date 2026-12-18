# Decision Log

The vision interview from 2026-12-18 settled these decisions. Each one lists the
pushback raised at the time, so we can see why it was made before revisiting it.

| # | Topic | Decision | Notes / pushback raised |
|---|-------|----------|--------------------------|
| D1 | Player fantasy | **In-house IT for one company** | Budget comes from the board, not sales. IT is a cost center that has to prove its value. |
| D2 | Genre balance | **Hybrid, idle-leaning** | Idle and tycoon pull against each other. Building stays modest so the idle lean holds. |
| D3 | Tone | **Satirical comedy** | Writing-heavy. Jokes wear thin over long sessions, so there must be a lot of them and they must rotate. |
| D4 | Audience | **Layered: casual surface, deep cuts** | — |
| D5 | Layer that wins conflicts | **Authenticity leads** | Mechanics model real IT concepts (SLA, MTTR, patching, backup tiers, change mgmt). Tooltips and UI make them readable. |
| D6 | Economy | **Company growth → budget** | Good IT makes employees more productive. The company grows, the board raises the IT budget, and headcount (and ticket demand) grows with it. |
| D7 | Building | **Slots within rooms** | Rooms are pre-laid-out with typed slots. No free grid builder. |
| D8 | Staff | **Named leads + generic staff** | One named lead (traits, burnout) per team, plus a generic headcount. |
| D9 | Tickets | **Aggregate sim, sampled visuals** | The sim is rate math. The office animates a representative sample. |
| D10 | Failure | **Three modes**: Standard (soft pressure), Challenge (fired = forced prestige), Hardcore (game over) | Triples balance and QA effort. See D21 for rollout. |
| D11 | Crises | **Auto-resolve + optional input** | A decision card appears if you're present. Otherwise preparedness decides the outcome. |
| D12 | Automation | **Central progression arc** | Manual work → scripts → self-service → monitoring → IaC → AI agents. The idle genre's automation becomes the theme. |
| D13 | Eras | **Modern day, fixed** | Satire of current culture (SaaS sprawl, AI hype, chat-app reply-all storms). |
| D14 | Prestige | **New job, bigger company** | Startup → scale-up → enterprise → megacorp. Career capital persists. |
| D15 | Length | **Finite, ~8–15h active play** | — |
| D16 | Hardcore offline | **No offline progress in Hardcore** | Removes "my save died while I slept". |
| D17 | Offline progress | **Weak** (10–25% rate, capped) | A convenience, not a strategy. Keeps the 8–15h target honest. |
| D18 | Renderer | **Sprite stacking, free yaw rotation, fixed pitch, zoom** | Stacking can't tilt far (gaps between slices). It is fill-rate heavy, but fine with WebGL instancing. |
| D19 | Art source | **Voxel models authored in code/data** | Renderer-agnostic: the same data can feed stacking, meshing, or baked sprites. Programmer-art ceiling. |
| D20 | Characters | **Stacked rigid-part puppets** | Parts can only translate and rotate around the vertical axis. No limb pitch/roll, so walks are bob-and-slide. |
| D21 | Pixel look | **Integer pixel-size slider (1×–4×), default chunky (3×)**, *default changed to 2× by D33* | World renders to an offscreen target. UI stays native. Chunky mode shimmers when rotating (accepted). |
| D22 | Mood | **Drab corporate, satirized** | Beige, grey, fluorescent. Colour is earned by good IT (LEDs, dashboards, plants that live). |
| D23 | Platform | **Web first, desktop wrapper later** | Desktop browser only for v1 (≥1280px). Phones get a notice. |
| D24 | Stack | **TypeScript + Vite + custom WebGL2** | DOM overlay for UI (Preact, chosen by Claude: smallest practical declarative UI). |
| D25 | Business | **Free + optional tip/supporter** | No gameplay monetization. |
| D26 | Roles | **User = director + playtester; Claude = all code and art** | — |
| D27 | Mode rollout | **Standard first**, Challenge/Hardcore later | Save format and data model carry `mode` from day 1. |
| D28 | Endings | **4 endings**: Automated Away, Burnout, Whistleblower/Scapegoat, CIO/Founder | Each one comes from measured career stats, never a menu. |
| D29 | Audio | **Procedural SFX now, music later** | WebAudio synth. No licensing exposure. |
| D30 | Plan format | **Repo markdown only** | `docs/`. |
| D31 | Title | **TBD** | Codename in code and docs: **"Infotech"**. |
| D32 | First session delivers | **Plan → renderer spike → core slice** | — |
| D33 | Default pixel size (amends D21) | **2×** (director, first playtest) | At 2× and zoom 1 the whole startup office fits between the side panels from ~1440 px wide. Trade-off: people are ~12 px tall at default zoom, so detail needs zooming in. Slider still 1×–4×. |
| D34 | IT vs users must be told apart at a glance | **One IT colour (cyan) in the world and the UI; an IT area with its own floor, partition and sign; IT wears headsets** (director, first playtest) | Cyan is identity only, never status (status stays green/amber/red). Employees never wear cyan. The 3D view uses the sim's tech names. Future IT rooms (helpdesk, NOC, SOC) follow the same floor + sign rule. You (the IT manager) wear a white shirt and cyan tie with the headset, so employees have no near-white shirts. |

## Open questions (to resolve during development)

- **Q1:** Title. Shortlist to revisit once the tone is proven in play.
- **Q2:** Do named leads carry over between companies? (Proposed: one lead can follow you via the "Contacts" career perk.)
- **Q3:** Day/night cycle: atmosphere is worth it, but does the empty night office read clearly? Prototype in M2.
- **Q4:** Exact offline rate within 10–25%. Set by the balance bot (see ROADMAP M4).
