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
| D35 | Mid-game pressure, part 1: **growth breeds complexity** (director, second playtest: "stopped being interesting at ~10–15 min") | Every new employee brings ~0.6 new apps. Upkeep (patching, accounts, licences, integrations) = (apps − 5)² ÷ 80 × (1 + tech debt), in tickets-per-day, and comes out of team time after project work, capped at 60%. Skipped upkeep becomes tech debt (saturating at 100%). Remote contractors (+4/day, $400/day, 30 days, max 2) bridge capacity without desks | Quadratic upkeep is a model, not a sourced figure. App count is anchored to Okta Businesses at Work 2025 (~71 apps on average below 2,000 employees; from Okta Japan's release). Upkeep levers: patch management −30%, SSO −20%, SaaS consolidation (apps −25%, growth −30%). |
| D36 | Mid-game pressure, part 2: **use it or lose it**, pulled forward from M5 into tier 1 (director) | At each quarter end Finance sweeps any IT budget above max($6k, 20 days of budgeted income). Finance warns 10 days ahead; the advisor names the overage. Quarterly, not yearly, because a tier-1 run is only ~4 quarters | Authentic: expiring budgets cause year-end spending spikes (Liebman & Mahoney, AER 2017: last-week spending 4.9× the weekly average; the one agency allowed to roll over IT funds showed no spike). |
| D37 | Mid-game pressure, part 3: **security second act**, pulled forward from M3 (director) | From 30 employees the company is a target. Four incident cards (account takeover, ransomware, vendor breach, unpatched exploit) arrive by hazard, weighted per card by your controls (MFA, backups, patching, SSO, phishing training). **Posture = how much your controls cut the incident rate** (0 = none). The board counts "major" incidents (an outage of a day or more, or a confidence hit) | Sources in each card: Verizon DBIR 2025 (ransomware in 88% of SMB breaches; third-party involvement 30%), Microsoft Research 2023 (MFA: 99.2% fewer compromises), Sophos State of Ransomware 2025 (~half restore from backups, ~half pay). Unavailable card options are now refused, not silently swapped for the default. |
| D38 | KPI legibility + "what next" (director: confused by SLA/CSAT and by what to do next) | KPI chips show the board goal and a heading arrow (where the smoothed number is drifting). The old ▲■▼ status glyphs were removed: they read as trends. Click a chip for a breakdown built from the sim's own numbers (CSAT parts, SLA ← wait ← in/out). A **goals checklist** (11 latching goals, small confidence reward) gives direction; a **bottleneck advisor** bar names the biggest problem now with a button to the fix. Until the first hire the advisor repeats the current goal, so there's one voice, not two | Advisor and goals are pure functions of state, so they're unit-tested and never disagree with the sim. |
| D39 | Growth stops being a timer: **department requests** (director, third playtest: the sag is "nothing left to buy, waiting for growth") | From 15 employees, departments ask IT for things: a CRM for Sales, build servers for Engineering, an HR system, an enterprise pilot. One arrives every 14–24 days, at most 3 open. Delivering one raises **business enablement** for good: growth × (1 + Σ boosts), and revenue per head × (1 + ½ Σ boosts). It also adds apps (more upkeep). Requests run in their own lane (25% of the team's time while active, one at a time), so they never block an automation project. Ignored for 45 days they lapse: the department buys its own tool (shadow apps, board −3). Declining costs shadow apps and board −1. Enterprise deals (Globex pilot, SOC 2 for a big customer) need security controls first: that is where the security act pays out in growth | Authenticity: most IT budget goes to "run", not "change" (McKinsey 2026 archetypes: 63–87% run; the classic 80:20 rule via ITPro). Business units buying their own tech is common and rising (Gartner, via CSO Online and TechTarget: 41% of employees in 2022, forecast 75% by 2027). The "security questionnaire blocks the deal" mechanic is a model; the deal-loss percentages I found were vendor-only and unverified, so none are quoted in game. Cost is IT's implementation share only: the department pays the licences. |
| D40 | Capacity ceiling: **expand the IT area** | Once the 3 IT desks are filled, $7,500 opens an annex in the corner by the server closet: 3 more desk slots (you still buy the desks). It's drawn in the world (IT floor + partitions) and only exists once bought | Before this, desks capped the team at 3 + 2 contractors, so growth past ~80 people was unwinnable. |
| D41 | Legibility, round 3 | Click the headcount: growth is broken into its factors (base rate × IT service × board × enablement × room to grow), the product equals the sim's number, with an ETA to Series A. Automatic slow-frame notice: if the office draws at a median below 40 fps for 12 s, a one-off toast suggests a bigger pixel size | The director has not checked F3 in three playtests; the notice makes the perf check passive. |

## Open questions (to resolve during development)

- **Q1:** Title. Shortlist to revisit once the tone is proven in play.
- **Q2:** Do named leads carry over between companies? (Proposed: one lead can follow you via the "Contacts" career perk.)
- **Q3:** Day/night cycle: atmosphere is worth it, but does the empty night office read clearly? Prototype in M2.
- **Q4:** Exact offline rate within 10–25%. Set by the balance bot (see ROADMAP M4).
- **Q5:** Card frequency. After the security act a player sees roughly one decision card every ~1.6 min (regular cards + incidents). Is that too many for an idle-leaning game? Playtest.
- **Q6:** Past ~110 employees, upkeep outruns every tier-1 tool and the department collapses. Tier 1 should either cap growth or hand over to tier 2 (M3/M5) before then. *Session 3: requests make growth faster, so a sensible player now reaches ~110 by ~24 min (was ~30). This is more urgent now.*
- **Q7:** Security still doesn't make Series A faster (18.5 min ignoring it vs 19.3 doing everything, 20 seeds). It halves outage days and keeps the board ~17 points happier, and it unlocks Globex/SOC 2, but Globex usually lands around Series A itself. Is "insurance plus deal access" enough, or should controls be required earlier (e.g. the board's Q3 target)?
