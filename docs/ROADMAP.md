# Infotech: Roadmap

Milestones are ordered by risk. Each one has **exit criteria**. A milestone isn't done
until the director (you) has played it and the criteria hold. Estimates are in focused
Claude sessions, not calendar time, and assume prompt playtest feedback.

| M | Name | Scope | Exit criteria | Est. |
|---|------|-------|---------------|------|
| **M0** | Plan | Interview, GDD, TECH, ROADMAP, decision log | Director signs off on docs | ✅ this session |
| **M1** | Renderer spike | Voxel DSL + baker, instanced stacking renderer, ortho camera with free yaw/zoom/pan, pixel-size slider, depth-correct sorting, lighting, wall cutaway, GPU picking, perf overlay, office test scene | Office scene renders correctly at all yaws; stacks have no gaps at any zoom; picking is exact; 60 fps at 1080p on the director's machine | ✅ built; **60 fps unverified** (see below) |
| **M2** | Core slice | Startup tier, one floor: ticket queue sim, personal fixes, hiring into desk slots, budget from growth, 3–4 automation projects, a few crisis cards, QBR, chat feed, save/load, SFX, puppets with ticket bubbles | A 20–30 min loop that's playable start to finish; director answers "is this fun?" with specifics | ✅ playtested once (mid-game slack, KPI confusion); session 2 fixes **awaiting playtest** |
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
production build; production bundle is 46 KB gzipped JS *(session 1; ~75 KB after the
visual pass, session 4)*.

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
5. **Camera vs panels:** at 3× the office could not fit between the side panels. With the
   2× default (D33) it fits from ~1440 px wide; at 1280 px the left edge sits under the
   left panel. "Show me" links pan to slots either way.

## Session 2: the mid-game (playtest response)

**Director's playtest:** reached Series A by ~20 min; lost interest at ~10–15 min;
confused by KPIs ("why did that number move") and by what to do next. Frame rate not
checked.

**Built:** growth breeds complexity (D35), use it or lose it (D36), the security act
(D37), contractors, five new projects (MFA, backups, patch management, SSO, SaaS
consolidation), KPI chips with goal + heading + click-for-breakdown, a goals checklist
and a bottleneck advisor (D38). Save format v2 with a migration from v1.

**Measured (balance probe, `npm run balance`):**

- A sensible player still reaches Series A at ~20.3 min (was 21.1). The pressure doesn't
  lengthen the slice; it changes what you do in it.
- Money from minute 9 to minute 18 hovers at $1–5k (was $13–28k and climbing): hiring,
  security and upkeep projects now compete for the same dollars.
- You need three techs by ~50 employees (was two all the way to 100+).
- Ignoring security over 20 seeds (30 min each): 6.5 incidents vs 4.1, 1.4 major vs 0.8,
  8.4 outage days vs 5.8, final board confidence 79 vs 93.
- Every unit test (45) and browser check (smoke 27 + routing) passes. The new browser
  checks cover goals, the advisor's buttons and the KPI breakdowns.

**Known weaknesses (honest list):**

1. **Past ~110 employees the department collapses** (upkeep outruns every tier-1 tool,
   load 1.5–4×). That's after Series A, where the slice ends, but a player who keeps
   going will watch it burn. Tier 1 needs a growth cap or a hand-off to tier 2 (Q6).
2. **After Series A, money piles up again** and Finance sweeps it ($35–115k swept over 40
   minutes in the probe). The sweep is doing its job, but there's little left to buy once
   all nine projects are done.
3. **Card density** after the security act is about one decision every ~1.6 min (Q5).
4. **Idle play now collapses harder:** someone who never hires shrinks the company to 8
   with CSAT at 0. It's still Standard's "struggle, can't lose", but it's bleak.
5. The probe's "load" stays at 0.5–0.6 because its hiring rule reacts at 80%. It measures
   the policy as much as the game. Real players under- or over-hire; the playtest is the
   real measure.

## Session 3: growth you can act on (playtest response)

**Director's playtest:** "better, still sags". Only the upkeep squeeze and the goals/advisor
changed decisions; the sweep and security did not. KPIs "partly" clear. The sag was
"nothing left to buy, waiting for growth". F3 not checked (third time).

**Diagnosis (measured before building):** growth was a timer. Every player's Series A
landed at 20.3–20.5 min whatever they did, because growth depended only on IT service
level, which saturates once you're competent. Nothing the player chose made the company
grow faster.

**Built:** department requests (D39), the IT annex (D40), the growth breakdown and the
slow-frame notice (D41). The advisor now explains requests and deals. The probe gained an
**advisor-follower** bot, which does only what the advice bar says. It found three advisor
bugs a novice would hit:

1. With an empty desk and no techs, it suggested an upkeep project before a hire. Nobody
   can run a project without staff.
2. It suggested hires and expansions the budget couldn't carry: the bot sank to −$25k.
3. "You're in the red" had no button.

All three are fixed and covered by unit tests. I re-broke the code to check that the tests
fail. Save format v3, with a migration from v2.

**Measured (20 seeds, 40 min each, `npm run balance`):**

| Policy | Series A (median) | Missed | Outage days | Board | Requests | Globex |
|---|---|---|---|---|---|---|
| Does everything | 19.3 min | 4/20 | 6.5 | 65 | 5.6 | 9/20 |
| Ignores security | 18.5 min | 2/20 | 13.3 | 48 | 6.0 | 0/20 |
| Ignores requests | 21.3 min | 2/20 | 5.1 | 69 | 0 | 0/20 |
| Advisor follower | 21.2 min | 4/20 | 6.9 | 58 | 4.1 | 10/20 |

Choices now move Series A by ~2 min, and outages by 2×. Session 2 was 20.3 min for everyone.

**Known weaknesses (honest list):**

1. **Security doesn't speed growth** (Q7). It's insurance plus deal access; the probe says
   ignoring it is ~0.8 min faster to Series A, at twice the outage days.
2. **The late-game collapse comes sooner** (Q6). Faster growth gets you to ~110 employees
   by ~24 min; past that, upkeep reaches 100–300% of team time.
3. **Burnout pins at 100** in the bot's runs from ~18 min. The bot hires as late as it
   can; a human may not. The playtest will tell.
4. **The advisor follower is ~2 min slower** than the bot that does everything. The bar
   alone gets you there, but not optimally. That's acceptable for a hint system.
5. Clarity is unverified: the director skipped "what was still unclear".

## Session 3b: the security payoff

**Asked:** "fix the security payoff" (Q7). **Diagnosis:** a breach cost money, tickets and
board mood, never growth, so skipping security was cheap. The "ignores security" bot
handled every incident with the best response and lost little. Three more problems turned
up while measuring:

1. MFA carried a permanent +10% password-ticket tax. That was my own unsourced number;
   real rollouts cause a one-off enrollment spike.
2. The advisor's "deal ready" line (session 3) told players to start Globex even with the
   queue on fire. A request takes 25% of the team, so the queue collapsed. Seed 105: load
   184%, CSAT 76 → 6, and the company stalled at ~50 people for two months.
3. Medians over 20 seeds can't see a sub-minute effect. Same-seed differences range from
   −4 to +7 min. The probe now reports paired, same-seed comparisons, takes `SEEDS=40`,
   and `SIDE=<seed>` prints two runs side by side.

**Built:** breach fallout (D42), Globex on MFA only, cheaper MFA and backups, MFA as a
one-off spike, and a capacity gate on "deal ready". Also a follower bot that skips security
advice, so the novice path gets a paired test.

**Measured (40 seeds, paired, `SEEDS=40 npm run balance`):**

| Pairing | Security faster | Slower | Median Δ to Series A |
|---|---|---|---|
| Advice follower vs follower that skips security | 23/37 | 14 | −1.3 min |
| Scripted sensible bot vs same bot skipping security | 15/37 | 21 | +0.4 min |
| (control) sensible bot vs skipping requests | 30/36 | 6 | −1.9 min |

| Outcome (40 seeds) | Follower | Follower, no security |
|---|---|---|
| Board confidence at the end | 76 | 30 |
| Outage days | 4.5 | 11.7 |
| Globex won | 39/40 | 0/40 |
| Growth lost to breaches (minute 10 → Series A) | 2% | 8% |

**Honest read:** security now pays for the player the advisor guides, in time and in
everything else. For a bot that already plays capacity aggressively, it's still a small
time tax that buys a calmer board and half the outages. Vendor breaches are the most common
incident (every app is a door) and MFA and backups don't stop them. Only SSO and fewer apps
do.

## Session 3c: the board's security ask

**Asked:** "board security target", to remove the small time cost security still had for
a near-optimal player. **Built:** D43. The board relays the insurer's list (MFA + tested
backups, growing each year you meet it), gives at least 45 days' notice, and scores it at
the review.

**Measured (40 seeds, paired):**

| | Before D43 | After D43 |
|---|---|---|
| Scripted bot: faster with security | 15/37, median +0.4 min | 14/36, median +0.5 min |
| Follower: faster with security | 23/37, median −1.3 min | 21/37, median −0.3 min |
| Final board, follower with / without security | 76 / 30 | **83 / 25** |
| Final board, scripted bot with / without | 69 / 52 | **74 / 42** |

**Honest read: it didn't do what it was for.** Time-to-Series A didn't move, for a
structural reason. The security act starts around day 110–130, the first review that can
check the list is day 180, and Series A lands around day 190. Board confidence also sits
near its cap of 100 for everyone until then, so meeting the target adds nothing and missing
it costs only ~10 days of slightly slower growth. The stick lands after Series A: a board at
25 means a ~15% smaller budget, and in Challenge mode (not built yet) it's how you get
fired. The follower got a bit slower: the board line keeps pushing tested backups even after
MFA lifts posture past the old nudge's threshold, and before Series A backups is insurance
that rarely pays.

**What would actually remove the tax:** let tier 1 run past Series A (Q6), so security's
payoff (fewer breaches, Globex, SOC 2, a funded board) gets time to land. Shortening the
notice period or starting the act earlier would make the number move, but it would be an
ambush, and the act is tied to the company becoming a target at ~30 people.

## Session 4: outside review, visual pass, fixes

Two outside passes, then one approval run by the director (everything below was approved
in it). A visual pass on its own branch rebuilt the lighting, art and UI (D44). An outside
code review found bugs, stale docs and one problem with how balance was measured.

**Fixed, each with a test:**

- **Offline (R1):** 12 h away gave 1,440 game days (the efficiency was applied as a
  speed-up). Now capped at 30 days and 3 default decisions; nobody quits while away;
  headcount can't fall more than 10%. A hidden tab now catches up (R4a).
- **Saves (R2, R18):** a malformed import replaced the game and broke it. Saves are now
  validated, filled from a new game where fields are missing, dry-run, and backed up; a
  bad save falls back to the last good one and says so.
- **Timers (R5):** at 3× a card gave 15 real seconds, and the clock ran while Settings
  was open. Cards and reviews now give the same real seconds at any speed; Settings, the
  away report and other full-screen windows stop the clock; a card's clock stops while a
  board review is waiting, and the review shows its own countdown.
- **Smaller ones:** a second outage no longer shortens the first (R8); headcount wobble
  no longer adds apps (R9); Escape clears the 3D selection (R10); the frame loop survives
  an error; Globex copy says MFA only (R11); the board's list no longer says "next year"
  (R16).
- **Card hints (R15):** hand-written hints hid real costs (the "short outage" was also 18
  tickets; ignoring gift-card fraud could cost $2,000 and board −4). Hints are now
  generated from the effects.
- **Grace period (D50):** no random outage in a new game's first minute (it hit 3.7% of
  new games in the first 30 seconds).
- **The build ends at Series A (O3a):** stopgap for Q6. Growth stops at 60 employees, and
  the Series A screen offers a new run or to keep playing (nothing collapses).

**Balance, measured again (O2).** The review found the probe's bots never answered the
eight ordinary cards, so they always took the default (approve the Friday deploy, grant
admin rights). That one habit inflated outages and incidents. The new harness plays
profiles that answer cards like that player would, counts misses in paired comparisons,
and asserts bands.

80 seeds, current code:

| Profile | Series A (median) | Missed | Board at end | Outage days | Incidents |
|---|---|---|---|---|---|
| Good player | 17.4 min | 0/80 | 100 | 2.6 | 5.2 |
| Good, skips security | 17.7 min | 0/80 | 90 | 6.1 | 9.3 |
| Good, skips requests | 20.8 min | 0/80 | 95 | 2.7 | 5.4 |
| Average (follows the advice bar) | 17.0 min | 0/80 | 99 | 2.2 | 5.0 |
| Average, skips security | 17.5 min | 0/80 | 81 | 7.4 | 10.7 |
| Careless (never reads a card) | 27.5 min | 26/80 | 43 | 13.6 | 4.9 |
| Good for 10 min, then absent | never | 80/80 | 21 | 12.1 | 8.1 |

Paired, same seeds: security is faster for a good player in 55/80 seeds (slower in 23),
for an average player in 54/80 (23). Requests are faster in 79/80. Good beats careless
in 80/80.

**What that corrects.** Sessions 3b and 3c reported a "small time tax" for security
with the scripted bot. That was the bot's card habit, not the game: run on the session
3c code (3b1519f), the new harness gives 54/80 faster too. Run on the code from before
breach fallout (e5b8c66), it gives 37 faster vs 31 slower for a good player and 28 vs 47
for an average one. So D42 is what made security pay; D43 changed the board number, not
the time.

**Visual follow-ups (D49), on the visual branch, merged:** the wallboard faces the
default camera (F1); the left panel is a summary with drill-downs, and the old "Load"
bar, which mixed tickets and upkeep, is split into ticket load and upkeep done (F3, Op5);
the office fills up past 16 people (R13); reduce motion (R17).

| Scene (SwiftShader, 1440×860 at 2×) | Slices | Draw calls | fps |
|---|---|---|---|
| 16 employees | 5,095 | 9 | 16–17 |
| 30 employees | 6,737 | 9 | 15 |
| 60 employees | 7,802 | 9 | 15 |
| 60 employees, 200-ticket queue | 7,930 | 9 | 15.5 |

About 50% more slices at 60 people than before R13, about 10% slower in software. Real
GPU still unmeasured.

Known weak spots in the visuals: at 1280×720 a very busy left panel scrolls by ~56 px;
34 → 60 employees adds only 10 people on screen; the south bench is seen from behind at
the default camera; the wallboard has its back to two IT desks.

**Still true, and worth saying plainly:**

- The time payoff is small: a median of 0.3–0.5 min on a ~17-minute run. Security mostly
  pays in outages (less than half), incidents (about half) and the board, not the clock.
- Absent players never reach Series A. An idle-leaning game where walking away for good
  stalls the company is a design question for the director (D15 says weak offline on
  purpose; this is about being away *while the tab is open*).
- Careless play misses Series A in a third of seeds. That may be right for Standard mode,
  or too harsh; it needs a playtest, not a bot.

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
