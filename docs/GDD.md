# Infotech: Game Design Document

> Codename "Infotech"; the real title is TBD (see DECISIONS D31). Living document: numbers
> marked *(tune)* are first guesses that the balance bot (ROADMAP M4) will replace.

## 1. Pitch

You run the IT department of a company that badly needs one. Keep the Wi-Fi up, the
tickets moving and the board convinced that IT is not just a line item. Each time you
master a company you move up the ladder, from a 12-person startup to a 100,000-person
megacorp. The long-term goal is to automate the whole job, and the game asks what
happens to you once you have.

It is a finite idle/tycoon hybrid (~8–15 hours of active play), set in a sprite-stacked
voxel office you can rotate freely, written as satire.

## 2. Design pillars

1. **Real IT, played for laughs.** The mechanics model real concepts: queues, SLAs,
   MTTR, patching, backups, change management. The jokes come from how absurd the real
   thing already is. If an IT professional would roll their eyes at a mechanic, we fix
   the mechanic, not the joke.
2. **Automation is the arc.** Every tier moves you from doing the work yourself
   (clicking) toward systems that do it for you. The idle genre's automation loop *is*
   the story.
3. **Success creates its own problems.** Good IT grows the company, and a bigger
   company means more users, more tickets, more threats and higher expectations. There
   is never a steady state, only a better-run treadmill.
4. **The office is the dashboard.** The diorama shows the department's health:
   ticket bubbles over heads, a pile of paper on the helpdesk, blinking rack LEDs, a
   dying office plant. A glance at the room should tell you what the numbers say.
5. **Choices with consequences you can see coming.** Crises, QBR spin and automation
   decisions feed visible career stats that decide your ending. No hidden gotchas.

### Anti-goals

- No free-placement builder (D7). No pathfinding puzzles. No micromanaging each ticket.
- No F2P mechanics, no premium currency, no energy timers (D25).
- No real vendor, product or certification trademarks. Use parody names
  ("Macrohard Exchange", "CertiQ Foundation", "SlackOff" chat, etc.).
- No hard punishment in Standard mode (D10).

## 3. Player role & fantasy

You are **the IT Manager**: the only IT person at the start, the head of a department
by the end. You are represented in the world by your own puppet at your desk. Early in
the game you fix things personally (click to resolve tickets). Later your systems do it.
Your puppet's role changes visibly over time, from hands-on tech to meeting-attender
to someone staring at a dashboard while the AI does the work.

## 4. Loops

| Loop | Length | What the player does |
|------|--------|----------------------|
| Moment | seconds | Personally resolve tickets (early), answer crisis cards, react to outages |
| Session | 5–20 min | Hire, fill room slots, start automation projects, survive a QBR |
| Company (run) | 1.5–4 h | Grow the company to its milestone, decide when to leave for a bigger job |
| Career | 8–15 h | 4 companies, persistent career capital, one ending |

**Core economic loop (D6):**

```
IT quality ──▶ employee productivity ──▶ company revenue & growth
    ▲                                              │
    │                                              ▼
budget spent on staff, gear, automation ◀── board sets IT budget (QBR)
    │
    └── more employees ──▶ more tickets, load and threats (pressure rises)
```

## 5. Simulation model

The simulation is deterministic, uses aggregate rates, and runs on a fixed timestep
(see TECH §4). Time is in **game days**. At 1× speed, **1 game day = 6 real seconds**
*(tune)*, so 1 month ≈ 3 min and 1 quarter ≈ 9 min. Speed options are pause, 1×, 2×
and 3×.

### 5.1 Company

- `H` headcount. `r` revenue per employee per day (per tier, *(tune)*).
- **Productivity** `P = (1 − blocked) × uptimeFactor × moraleFactor`, clamped to [0.2, 1.1].
  - `blocked = min(0.6, backlog × 0.25 / H)`: each open ticket costs about a quarter of
    an employee-day per day *(tune)*.
- **Revenue/day** `R = H × r × P`.
- **Growth/day** `dH = g × service × board × (1 + enablement) × H × (1 − H/cap)`:
  `service` maps productivity to [−0.5, 1.25], `board` = 0.7 + 0.6 × confidence/100,
  `enablement` = Σ boosts of delivered department requests (D39). If IT is bad enough the
  company shrinks ("restructuring"). Click the headcount in game for this breakdown.
- **Department requests** (D39): departments ask IT for business tools. Delivering one
  raises enablement for good (growth, and half as much revenue per head) and adds apps.
  One runs at a time, in its own lane (25% of team time). Ignored ones lapse into shadow
  IT. Enterprise deals need security controls first.
- Each new hire generates **onboarding tickets** (laptop, accounts, access): 5 per hire
  *(tune)*, which the laptop image cuts by 40%.

### 5.2 Tickets (aggregate queue, D9)

**Authenticity anchor:** MetricNet's 2023 benchmark puts the average at ~0.38 tickets
per user per month (range 0.17–0.67). HDI cites 0.54–1.38 depending on industry.
We start chaotic companies at **~1.5/user/month** and let maturity and automation push
that down toward **~0.4**, the real benchmark range. That decline is the arc.

Ticket categories (share of base inflow *(tune)*):

| Category | Share | Handled by | Reduced by |
|----------|-------|-----------|------------|
| Password & access | 30% | Service Desk | Self-service password reset (SSPR), SSO |
| How-to / software | 25% | Service Desk | Knowledge base, self-service portal, training |
| Hardware | 15% | Desktop Support | Standard imaging, MDM, lifecycle replacement |
| Onboarding/offboarding | per hire | Service Desk → Desktop | Identity automation, zero-touch provisioning |
| Network/infra | 10% | Infrastructure | Monitoring, redundancy |
| Printer | 5% | Whoever is nearest | Nothing. The printer is eternal. *(running gag)* |
| Security alerts | by threat level | Security | EDR tuning, SIEM, SOC |

The password share follows the widely cited (vendor-repeated) Gartner figure of 20–50%
of help desk calls. It's a soft anchor; the primary report was not verified.

Per queue, per tick:

```
inflow λ      = H × baseRate × Σ(category share × category modifiers) × (1 + techDebt)
capacity μ    = Σ staff × ticketsPerDay × efficiency × (1 − burnoutPenalty) − projectLoad
resolved      = min(backlog + λ·dt, μ·dt)
backlog      += λ·dt − resolved
wait W        = backlog / μ                     (Little's law, in days)
SLA%          = 1 / (1 + (W / slaTarget)²)       (W = target → 50%) (tune)
utilization ρ = λ / μ
```

**Upkeep (D35):** tickets aren't the only work. The company runs apps and systems
(~0.6 new ones per hire; Okta's 2025 data puts companies under 2,000 people at ~71 apps
on average), and keeping them running costs team time every day:

```
upkeep        = (apps − 5)² / 80 × (1 + techDebt) × projectMods      (tickets-per-day units)
time order    = project work first, then upkeep (≤ 60% of what's left), then tickets
skipped       = upkeep beyond the cap → tech debt (saturating) and unpatched systems (§5.4)
load ρ        = (tickets + upkeep) / time after project work
```

Quadratic because every new system has to work with the others: a model, not a sourced
figure. This is what makes a growing company harder to run, not just bigger, and it is
what the upkeep-cutting projects (patch management, SSO, SaaS consolidation) are for.

**Throughput anchor:** a generic tech resolves **~5 tickets/day** *(tune)* across all
work. At 1.5 tickets/user/month that gives about 1 tech per ~100 users before
automation, the same order as commonly cited service desk ratios (~1:70). The ratio
is only a sanity check; it isn't sourced precisely.

The **player's personal fixes** (clicking your desk, or tickets over heads) resolve
tickets directly. That is a big help early on and irrelevant by mid scale-up, which
is intended.

### 5.3 Infrastructure & uptime

- Services (Email, Files, Wi-Fi, VPN, ERP …) demand compute/network capacity ∝ H.
- Capacity comes from **rack slots** (servers, storage, switches), later from cloud spend.
- Hazard per day: `base × (1 + techDebt) × overloadCurve(util) × heatFactor × (1 − redundancy)`.
- **Grace period (D50):** no random outages in the first 10 game days (a minute at 1×).
  Before the player has bought a desk or hired anyone, there's nothing they could have done
  about one. 3.7% of new games used to get one in the first 30 seconds.
- Outage duration (MTTR) = `base / (infraStaffSkill × runbooks × monitoring × automation)`.
- **Uptime %** is a rolling 30-day figure. Outages hit productivity directly
  (`uptimeFactor`) and are the most visible event in the office: red lights, people
  standing up and staring at their screens.

### 5.4 Security

*Built in tier 1 (D37); EDR, SIEM and SOC arrive with later tiers.*

- The **security act** starts at 30 employees: the company is now a target.
- Each incident card carries a threat weight; each control you have multiplies it
  down (MFA cuts account takeovers to 10%; patching cuts exploits to 15%; SSO halves
  vendor breaches; vendor-breach weight grows with your app count; exploit weight grows
  with skipped upkeep).
- Incident chance/day = `base × (headcount / 40) × Σ weights × (1 + techDebt)`.
- **Posture** (0–100) = how much your controls cut that rate, versus no controls. It's
  an honest number: posture 70 means 70% fewer incidents.
- Incidents are crisis cards (§8). **Tested backups decide the ransomware outcome**
  (a one-day restore vs a ransom or a multi-day rebuild). That is the authentic lesson,
  delivered as a punchline.
- The board counts **major** incidents (a day or more of outage, or a confidence hit) at
  each QBR.
- **Breach fallout** (D42): a breach that reaches customers cuts growth by
  `growth × (1 − fallout)`, fading with a 30-day time constant and capped at 60%. Each
  option shows its cost. Containing an account takeover still costs −20%, because the
  damage is done first. That makes MFA (prevention) the point, not the response.

### 5.5 Tech debt (0–∞, displayed as %)

- **Grows from:** deferred patching, "quick fix" card choices, overloaded infrastructure,
  skipped change management, cheap gear.
- **Shrinks via:** refactor projects, lifecycle replacement, IaC, documentation sprints.
- **Effects:** more tickets, more outages and more security incidents (all multiplied
  by `1 + techDebt`).

### 5.6 Staff, burnout & attrition (D8)

- **Teams:** Service Desk, Desktop Support, Infrastructure, Network, Security,
  Automation/DevOps. Teams unlock by tier.
- **Generic staff:** headcount per team; salary/day per tier *(tune)*; each needs a
  **desk slot**. Seats are the spatial constraint.
- **Named leads:** one per team, drawn from a candidate pool when the team unlocks,
  with 1–2 **traits**:

| Trait | Effect | Satire |
|-------|--------|--------|
| Greybeard | +25% infra throughput, −10% CSAT | Has opinions about your editor |
| Hero | +40% crisis resolution, burnout ×2 | The bus factor, personified |
| Paranoid | +15 posture, change speed −20% | Was right that one time |
| People Person | +15% CSAT, −10% throughput | Every ticket becomes a conversation |
| Script Goblin | +30% automation project speed, +tech debt per project | "It works on my machine" |
| Meeting Enjoyer | Board confidence +5/QBR, throughput −15% | Has a deck for that |

- **Burnout (0–100)** per team rises when utilization ρ > 0.85 (in queueing theory,
  wait times explode near full utilization) and falls below 0.7. High burnout reduces
  efficiency, raises error-driven tech debt, and causes **attrition** (staff quit, so
  you lose capacity and pay rehiring and onboarding costs).
- A Break Room slot item (coffee machine, couch, ping-pong table) speeds recovery.

### 5.7 Budget & the board (D6)

- **Budget income/day** = `R × itShare × confidenceMultiplier`.
  - `itShare` starts at ~4% of revenue *(tune)*. Industry benchmarks (Avasant ISS
    2025/26, Forrester 2025) report IT spend as a percentage of revenue by company
    size, but the figures sit behind paywalls and have not been verified. The 3–5%
    range is a commonly quoted rule of thumb.
- **Expenses/day:** salaries, licenses/opex of installed items, cloud bill (later tiers).
  One-off costs: purchases and projects.
- **Board Confidence (0–100)** is evaluated at each **Quarterly Business Review (QBR)**
  against board targets (SLA, uptime, incidents, budget variance, CSAT). It sets the
  next quarter's `confidenceMultiplier` (0.7×–1.3× *(tune)*).
  - The board ratchets: hit 99.9% uptime and next quarter's target is "100%, obviously".
  - **QBR spin:** before results post, you can present honestly or spin the numbers.
    Spin gives confidence now but costs **Integrity** (§10) and raises the bar for
    later quarters.
  - **"Use it or lose it"** *(tier 1, D36)*: at quarter end Finance sweeps any budget
    above max($6k, 20 days of budgeted income). Wasteful last-minute purchases are
    encouraged by the system and mocked by the writing. Real-world anchor: Liebman &
    Mahoney (AER 2017).
  - **Contractors** convert money into capacity without desks: +4 tickets/day for
    $400/day (~1.8× a tech), 30-day terms, two at a time.

### 5.8 Automation arc (D12)

Automation projects cost budget and **staff-days of effort**. While a project is in
progress, assigned staff are pulled from ticket work (the real trade-off between
project work and keeping the lights on). Completing one grants permanent modifiers and
adds to the **Automation Level (0–100%)**.

| # | Project | Tier | Effect (indicative) |
|---|---------|------|---------------------|
| 1 | Knowledge Base & runbooks | 1 | How-to tickets −30%, outages 20% shorter, tech debt −0.05 |
| 2 | Self-Service Password Reset | 1 | −80% password tickets |
| 3 | Scripting toolkit | 1 | +20% throughput all teams, tech debt +small |
| 4 | Standard laptop image | 1 | Onboarding tickets −40%, hardware tickets −25% |
| 4a | MFA for everyone | 1 | Account takeovers −90%; password tickets +10%; CSAT −2 for a while |
| 4b | Tested backups (3-2-1) | 1 | Ransomware becomes a one-day restore |
| 4c | Patch management | 1 | Upkeep −30%; exploits −85% |
| 4d | Single sign-on | 1 | Upkeep −20%, password tickets −30%, vendor breaches halved |
| 4e | SaaS consolidation | 1 | Apps −25% now, new apps 30% slower; CSAT −3 for a while |
| 5 | Monitoring & alerting | 2 | Outages detected sooner: −40% MTTR, −hazard |
| 6 | MDM & zero-touch provisioning | 2 | Onboarding tickets −80% |
| 7 | Self-service portal & catalog | 2 | −30% how-to/access inflow |
| 8 | Identity lifecycle automation | 3 | Joiner/mover/leaver tickets −90% |
| 9 | Infrastructure as Code | 3 | Tech debt decay ×3, change failure −50% |
| 10 | Auto-remediation | 3 | 40% of infra incidents self-heal |
| 11 | AI ticket triage (chatbot) | 4 | 50% of Service Desk inflow handled; CSAT −5 *(it's a chatbot)* |
| 12 | AIOps platform | 4 | Most incident response automated |
| 13 | **Autonomous IT Agent** | 4 | Runs the department. **Deploying it starts the "Automated Away" ending path.** |

Automation also reduces how many staff you need, so the game asks what to do with the
freed-up people: **redeploy** them (cost, morale+) or **lay them off** (budget+,
Integrity−, morale−). The satire lands on its own: the better you are at the job,
the fewer people it needs.

## 6. Company tiers & prestige (D14)

| Tier | Company *(placeholder names)* | Headcount | Rooms | Target time |
|------|-------------------------------|-----------|-------|-------------|
| 1 | **Pivotly**, a startup on its 4th pivot (currently: "AI for pet food") | 12 → 150 | Open-plan floor, IT corner, server closet, kitchen | 1.5–2 h |
| 2 | **Synergex Solutions**, a scale-up | 150 → 1,200 | + Helpdesk room, server room, network closet, break room | 2–3 h |
| 3 | **Consolidated Amalgamated Holdings**, an enterprise | 1,200 → 12,000 | + Data center, NOC, SOC, audit room, multiple floors | 2.5–4 h |
| 4 | **OmniGlobal Dynamics**, a megacorp | 12,000 → 100,000 | + Campus view, cloud migration (the server room empties) | 2.5–4 h |

*(Company names must be checked for real-company collisions before release.)*

**Leaving a company:** once the company hits its milestone (IPO, acquisition,
reorg), offers from the next tier arrive. You can leave right away or stay to grow your
**Career Capital (CC)**, which has diminishing returns. That is the prestige timing
decision. CC is computed from peak headcount, average SLA/uptime, automation level,
board confidence and incident record.

**Career Capital is spent on (persistent across the whole career):**

- **Certifications** (parody names): permanent stat perks, e.g. *CertiQ Foundation*:
  +10% Service Desk throughput; *Certified Paranoia Professional*: +10 starting posture.
- **Contacts:** one named lead may follow you to the next company (open question Q2).
- **Reputation:** higher starting budget and confidence at the next company.

## 7. Rooms & slots (D7)

Rooms are pre-built per tier. Each room has **typed slots**; you choose what goes in
each one.

| Slot type | Options (examples) | Purpose |
|-----------|--------------------|---------|
| IT desk | Folding table → Standard desk → Dual monitor → Standing desk | Seat for 1 IT staff; desk tier boosts efficiency/morale |
| Rack | Tower server → 1U server → Blade chassis; NAS; Switch; UPS | Compute, storage, network capacity, redundancy |
| Cooling | Desk fan (lol) → Portable AC → CRAC unit | Heat budget for the room; overheating raises hazard |
| Utility | Coffee machine, whiteboard (runbooks+), plant, printer | Burnout recovery, small buffs, gags |
| Security | Badge reader, camera, shredder | Posture, compliance (tier 3+) |

**IT annex** (D40): once the three IT desks are full, $7,500 opens three more IT desk
slots in the corner by the server closet.

**Employee desks** (the "customers") fill automatically as headcount grows. They are
visual only, and they host ticket bubbles.

## 8. Crises & events (D11)

- Each crisis is a **card**: title, satirical body, 2–4 options. Each option has
  requirements (e.g. "Restore from backups" needs tested backups), effects, an Integrity
  delta, and success/fail text rolled against relevant stats.
- **Present:** the card appears, time keeps running, and it auto-resolves after ~45 real
  seconds *(tune)* with the **default option**, at any game speed. Its clock stops while
  a board review is waiting and while Settings or another full-screen window is open.
- **What each option costs** is generated from its effects (R15): money, tickets
  (including an outage's ticket storm, worked out for your company), CSAT, board,
  integrity, growth, tech debt, apps, burnout, and both outcomes of a gamble with their
  odds. A short note adds what the numbers can't say.
- **Away/offline:** the default option resolves immediately, and the outcome depends on
  preparedness. A digest of what happened arrives as a passive-aggressive email thread
  in the **"While you were out"** report.
- Cards have trigger conditions, weights and cooldowns.

Sample cards:

| Card | Options (default *) | Teaches |
|------|---------------------|---------|
| **The CEO wants the Wi-Fi password on the lobby TV** | Guest VLAN project · Comply* · Print it on a mug | Network segmentation |
| **Ransomware: the Finance share is encrypted** | Restore from backups (needs tested) · Pay the ransom (Integrity−) · Isolate & rebuild* · "Unplanned maintenance" cover-up (Integrity−−) | Backup tiers, honesty |
| **Friday 4:55 pm: dev wants to push to prod** | Approve* · Enforce change freeze (CSAT−) · Make it a CAB agenda item for Tuesday | Change management |
| **Reply-all storm (8,000 recipients)** | Lock the DL* · Let it burn (CSAT−−, comedic) · Send a reply-all asking people to stop reply-all-ing | Distribution list hygiene |
| **Shadow IT: Marketing has 14 SaaS subscriptions on a credit card** | Audit & consolidate (effort) · Ignore* (tech debt+, posture−) · Approve retroactively | SaaS sprawl |
| **The printer is jammed** | Fix it* · Replace it · *There is no option to defeat the printer* | Humility |

## 9. Board & QBR

At each quarter end a **QBR modal** shows the KPI scorecard against board targets,
optional spin choices, board comments (the satire carrier), and the new budget
multiplier. Targets ratchet upward. A QBR should never take more than ~20 seconds of
attention.

From the security act (D43), the board also checks **the insurer's list**: the controls
your cyber insurer's renewal questionnaire asks for (MFA and tested backups, then patch
management, then single sign-on). It's scored like any target, but only after at least
45 days' notice. It gets longer each time you meet it and repeats when you miss it. The
Security panel shows what's ticked and how many days are left.

## 10. Career stats & endings (D28)

These stats are tracked across the whole career and **shown in a Career panel**, so the
ending never comes as a surprise:

| Stat | Driven by |
|------|-----------|
| **Integrity** (−100…+100) | Card choices (cover-ups, spin, ransom, layoffs vs redeploy) |
| **Career Burnout** (0–100) | Time-weighted team burnout + your own "overtime" choices |
| **Automation Level** | Completed automation projects; Autonomous Agent deployed? |
| **Excellence** | Average KPI attainment across companies |

**Ending evaluation** happens at the megacorp's final board meeting (or early if a
trigger fires; Standard mode only checks at the final meeting). Rules are checked in
priority order:

1. **Whistleblower / Scapegoat.** Integrity ≥ +60 *and* you uncovered the board's
   "Project Nightingale" (late tier-4 card chain) → **Whistleblower**: you go public,
   things get messy, and it's bittersweet. Integrity ≤ −60 → **Scapegoat**: the
   breach you covered up surfaces, and you're the name in the press release.
2. **Burnout.** Career Burnout ≥ 70 → you quit to raise goats. The department runs
   fine without you, and the game is honest that this is a tragedy.
3. **Automated Away.** The Autonomous IT Agent is deployed → the board thanks you
   for your service. Your desk is cleared by a robot vacuum. The department runs
   perfectly.
4. **CIO / Founder.** Excellence ≥ threshold → offered CIO. The final card lets you
   accept, or leave to found your own IT company.
5. **Fallback: "Middle Management, Forever."** An epilogue variant for runs that
   trigger none of the above, so every career ends somewhere.

## 11. Game modes (D10, D27)

| Mode | Failure | Offline | Ships |
|------|---------|---------|-------|
| **Standard** | Soft only: confidence floors at 10, budget cuts, shrinking company | Weak (D17) | v1 |
| **Challenge** | **Fired** if confidence sits at 0 for 2 straight QBRs, or after a catastrophic incident (e.g. a breach with no backups). You're forced to move to a *same-tier* company with 50% CC | Weak | Post-v1 |
| **Hardcore** | Fired = **run over** (a "Open to work" LinkedIn-parody obituary screen) | **None** (D16) | Post-v1 |

The save format carries `mode` from day 1.

## 12. Offline progress (D17)

- The sim runs at **20% efficiency** *(tune, 10–25%)* for up to **12 real hours** away,
  and never more than **30 game days** (about a month).
- Crises resolve with their default option, at most **3** while you're away.
- Nobody quits while you're away, and headcount can't fall more than 10%: offline is a
  small bonus, never a disaster you weren't there for.
- A browser tab left in the background catches up the same way when you come back.
- On return: **"While you were out"**, a satirical email digest of what happened.
- Hardcore: none (D16).

## 13. UI / UX (desktop browser ≥1280px, D23)

- **Top bar:** budget (+rate, + "over cap" near quarter end), date, speed, KPI chips
  (SLA, uptime, CSAT, board, queue). Each chip shows its board goal and a heading arrow
  (where the smoothed value is drifting); clicking one opens a breakdown of exactly what
  it's made of (D38). Status colour is backed by the goal text, never colour alone.
- **Advisor bar** (under the KPIs): the single biggest problem right now, with a button
  that takes you to the fix (a slot, a project, hire, a contractor).
- **Goals** (right column, when nothing is selected): the next three open goals with
  progress. They latch and pay a little board confidence.
- **Left panel:** you, your team (two-column roster, hire, burnout), then one summary row
  each for Tickets, Upkeep, Servers, Security and Projects. Clicking a row opens its
  detail beside the panel. Tickets shows the ticket load (tickets in ÷ time kept for
  tickets, the number behind SLA); Upkeep shows how much maintenance gets done and what
  is skipped (it becomes tech debt). Fits without scrolling at 1440×860; at 1280×720 a
  very busy panel scrolls.
- **Right panel:** inspector for the selected room, slot or person.
- **Bottom drawer:** projects (automation tree), career panel.
- **Chat feed:** `#it-help` in the parody chat app "SlackOff": the main voice of the
  user base ("hey quick question", "is the internet down or is it just me").
- **Modals:** crisis cards, QBR, job offers, "While you were out".
- **Settings:** pixel size, outlines, **reduce motion** (follows the OS setting until
  changed), sound, export/import, new game.
- **World controls:** drag to rotate (yaw), wheel to zoom, right/middle-drag to pan,
  Q/E rotate, click to select. Walls between the camera and the room cut away
  automatically.
- **Settings:** pixel size 1×–4× (default 2×, D33), SFX volume, reduce motion, UI scale.
- **Onboarding:** the first company's first 10 minutes double as the tutorial. The
  CEO's chat messages are the tutorial prompts ("hey can you also do IT? you're good
  with computers right").

## 14. Art direction (D18–D22)

- **Technique:** sprite stacking. Voxel models are sliced into horizontal layers and
  drawn as stacked quads with free yaw rotation at a fixed ~45° elevation. Rendered at
  low resolution and upscaled with hard pixels.
- **Scale:** 16 voxels = 1 m. A person is ~27 voxels tall, a desk ~24×12×12.
- **Mood:** drab corporate. A palette of beige, putty, cubicle grey, carpet blue-grey,
  and fluorescent white-green light. **Colour is earned:** green LEDs, healthy plants,
  dashboard glow and tidy cable runs appear as IT matures. Neglect shows up as cable
  spaghetti, a dead fern, a sticky-note password on a monitor, a "OUT OF ORDER" sign.
- **Characters:** rigid-part puppets (head, torso, arms, legs as separate stacks).
  Walks are a bob-and-slide (parts can't pitch or roll, D20). Variety comes from
  palette swaps (skin, hair, shirt, lanyard).
- **Lighting:** baked per-voxel face exposure plus fake ambient occlusion. Overhead
  fluorescent key light. Day/night tint (night: empty office, rack LEDs only; open
  question Q3).

## 15. Audio (D29)

Procedural WebAudio SFX: UI clicks, a ticket ping, a resolve chime, an outage klaxon,
the QBR cash register, keyboard clatter ambience, server-room hum by camera proximity,
and a sad printer grind. Music (muzak / elevator jazz satire) comes later.

## 16. Writing guide

- **Voice:** dry, observational, never mean to users as people. The target is systems,
  incentives and corporate absurdity.
- **Deep cuts** (D4/D5) sit in item names, tooltips and chat. A casual player must
  never *need* them to understand a mechanic.
- **Volume estimate for v1:** ~60 crisis cards, ~200 chat lines, ~80 QBR board
  comments, ~150 tooltip/flavor lines, and 5 ending sequences (with variants).
- **No-repeat memory** for all flavor pools. Jokes that repeat stop being jokes.
  *Built so far:* a pool never gives the same line twice in a row.

## 17. Authenticity anchors & sources

| Claim used in design | Source | Confidence |
|----------------------|--------|-----------|
| ~0.38 tickets/user/month average (range 0.17–0.67) | MetricNet 2023 benchmarking roundup (via BrightTALK) | Medium |
| 0.54–1.38 tickets/seat/month by industry | HDI "Metric of the Month: Tickets per User per Month" (2018) | Medium |
| Password resets are 20–50% of help desk calls; ~$70 per reset | Vendor blogs citing Gartner/Forrester (Specops, JumpCloud, Okta). Primary reports not checked | Low–medium |
| IT spend as % of revenue varies by company size | Avasant IT Spending & Staffing Benchmarks 2025/26; Forrester 2025 IT budget benchmarks (figures paywalled, not checked) | Low (number) |
| Queue wait explodes near high utilization | Standard queueing theory (Little's law; M/M/1 behaviour) | High |
| Expiring budgets cause year-end spending spikes (last week 4.9× average); IT rollover removes it | Liebman & Mahoney, "Do Expiring Budgets Lead to Wasteful Year-End Spending?", AER 2017 (NBER w19481) | High |
| ~101 apps per company on average; ~71 below 2,000 employees, ~247 above | Okta Businesses at Work 2025 (size split from Okta Japan's press release) | Medium |
| MFA cuts account compromise risk by 99.2% | Meyer et al., Microsoft Research 2023 (arXiv 2305.00945) | High |
| Ransomware in 44% of breaches overall, 88% of SMB breaches; third-party involvement 30% | Verizon DBIR 2025 (and its SMB snapshot) | Medium–high |
| ~54% of ransomware victims restore from backups; ~49% pay | Sophos, State of Ransomware 2025 | Medium |
| 63–87% of IT budget goes to "run" (by archetype); the classic split is 80:20 run:change | McKinsey, "Recalibrating technology budgets for the AI era" (2026) and its chart; ITPro | Medium |
| Shadow IT: 41% of employees bought or built tech outside IT in 2022; forecast 75% by 2027 | Gartner, via CSO Online and TechTarget (primary Gartner release not checked) | Medium |
| A missing security control loses enterprise deals | Vendor surveys only (figures unverified). Used as a mechanic, no number quoted | Low |
| Successful cyberattacks cut the target's sales growth (−3.2 pp year on year in the working paper) | Kamiya, Kang, Kim, Milidonis & Stulz, *Journal of Financial Economics* 139(3), 2021; NBER w24409 | High (direction), medium (size) |
| "Lost business" is ~31% of breach cost ($1.38M of $4.44M average) | IBM, Cost of a Data Breach Report 2025 | Medium |
| Cyber insurers require MFA (a top reason for denial) and tested backups; renewals get stricter | Indiana Office of Technology cyber-insurance toolkit; Gallagher; CSO Online. Mostly broker/vendor sources | Medium |

Links:
- https://www.brighttalk.com/resource/core/447335/benchmarking-roundup---summary-of-2023-service-and-support-benchmarks-v3_954461.pdf
- https://www.thinkhdi.com/library/supportworld/2018/metric-of-month-tickets-per-user-per-month
- https://specopssoft.com/blog/save-money-self-service-password-resets/
- https://jumpcloud.com/blog/password-reset-cost
- https://avasant.com/research/it-spending-staffing-study/
- https://www.forrester.com/report/2025-it-and-digital-budget-benchmarks-north-america/RES184594
- https://www.nber.org/papers/w19481
- https://www.okta.com/newsroom/articles/businesses-at-work-2025/
- https://www.okta.com/ja-jp/newsroom/press-releases/okta-releases-results-of-businesses-at-work-2025/
- https://arxiv.org/abs/2305.00945
- https://www.verizon.com/business/resources/infographics/2025-dbir-smb-snapshot.pdf
- https://www.sophos.com/en-us/press/press-releases/2025/06/nearly-half-companies-opt-pay-ransom-sophos-report-finds
- https://www.mckinsey.com/capabilities/mckinsey-technology/our-insights/recalibrating-technology-budgets-for-the-ai-era
- https://www.mckinsey.com/featured-insights/week-in-charts/balancing-tech-budgets-in-the-ai-era
- https://www.itpro.com/strategy/21273/it-investment-still-about-keeping-the-lights-on
- https://www.csoonline.com/article/3698277/shadow-it-is-increasing-and-so-are-the-associated-security-risks.html
- https://www.techtarget.com/it-strategy/tip/What-are-the-pros-and-cons-of-shadow-IT
- https://econpapers.repec.org/RePEc:eee:jfinec:v:139:y:2021:i:3:p:719-749
- https://www.nber.org/digest/jun18/economic-and-financial-consequences-corporate-cyberattacks
- https://www.ibm.com/think/insights/data-matters/cost-of-a-data-breach
- https://www.in.gov/cybersecurity/education/cyber-law-and-insurance/cyber-insurance-toolkit/underwriting-security-controls-questions-resources/
- https://www.ajg.com/news-and-insights/top-9-areas-of-focus-for-cyber-insurance-underwriters/
- https://www.csoonline.com/article/3619877/17-cyber-insurance-application-questions-youll-need-to-answer.html
