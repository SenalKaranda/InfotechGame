import { BOARD, CEO, CONTRACT_LINES, CONTRACTOR_NAMES, FALLOUT_LINES, FINANCE, FIX_LINES, HIRE_LINES, OUTAGE_LINES, QUIT_LINES, REQUEST_LINES, TECH_NAMES, TICKET_LINES, type TicketCategory } from '../content/chat';
import { TIER1, TIER1_SLOTS, TIME } from '../content/company';
import { CARDS, CARD, SECURITY_CARDS, type CardOption, type Effects } from '../content/events';
import { ITEM } from '../content/items';
import { PROJECT, PROJECTS } from '../content/projects';
import { REQUEST, REQUESTS } from '../content/requests';
import { GOALS, goalAvailable, goalDone } from './goals';
import { computeMods, computeRates, type Rates } from './rates';
import { activeRequest, pickLine, random, type ChatMsg, type GameState, type OpenRequest, type QbrResult } from './state';

/** Transient events for SFX/visuals/toasts. Never stored in the save. */
export type SimEvent =
  | { type: 'ticket'; category: TicketCategory }
  | { type: 'resolved' }
  | { type: 'personalFix' }
  | { type: 'outageStart' }
  | { type: 'outageEnd' }
  | { type: 'card'; id: string }
  | { type: 'cardResolved'; id: string; auto: boolean; result: string }
  | { type: 'qbr' }
  | { type: 'qbrResolved' }
  | { type: 'hire'; name: string }
  | { type: 'quit'; name: string }
  | { type: 'project'; id: string }
  | { type: 'buy'; item: string }
  | { type: 'milestone' }
  | { type: 'goal'; id: string }
  | { type: 'incident'; id: string }
  | { type: 'swept'; amount: number }
  | { type: 'contractor'; name: string }
  | { type: 'contractEnd'; name: string }
  | { type: 'request'; id: string }
  | { type: 'requestDone'; id: string }
  | { type: 'requestLapsed'; id: string }
  | { type: 'expand' }
  | { type: 'fallout'; amount: number }
  | { type: 'boardAsk'; controls: string[] }
  | { type: 'error'; message: string };

export interface StepOptions {
  /** Offline catch-up: cards and QBRs resolve immediately with defaults (GDD §12). */
  offline?: boolean;
  /** Offline catch-up has used up its default decisions (R1): no new cards. */
  noNewCards?: boolean;
}

const CHAT_MAX = 60;
const CARD_WAIT_DAYS = 7.5; // ~45 s at 1×
const QBR_WAIT_DAYS = 4;
const DEPTS = ['Sales', 'Marketing', 'Engineering', 'Finance', 'HR', 'Design', 'Ops', 'Customer Success'];
const PEOPLE = ['Jordan', 'Sam', 'Priya', 'Alex', 'Mei', 'Tom', 'Ade', 'Lena', 'Raj', 'Chris', 'Noor', 'Dev', 'Ola', 'Kim', 'Luis', 'Hana'];

function chat(s: GameState, from: string, text: string, kind: ChatMsg['kind']): void {
  s.chat.push({ day: s.day, from, text, kind });
  if (s.chat.length > CHAT_MAX) s.chat.splice(0, s.chat.length - CHAT_MAX);
}

function userName(s: GameState): string {
  return `${PEOPLE[Math.floor(random(s) * PEOPLE.length)]} (${DEPTS[Math.floor(random(s) * DEPTS.length)]})`;
}

function pickCategory(s: GameState, r: Rates): TicketCategory {
  const entries: [TicketCategory, number][] = [...(Object.entries(r.categoryInflow) as [TicketCategory, number][]), ['onboarding', r.onboardingPerDay]];
  const total = entries.reduce((a, [, v]) => a + v, 0);
  let x = random(s) * total;
  for (const [c, v] of entries) {
    x -= v;
    if (x <= 0) return c;
  }
  return 'other';
}

export function applyEffects(s: GameState, e: Effects): void {
  if (e.budget) s.budget += e.budget;
  if (e.backlog) s.backlog = Math.max(0, s.backlog + e.backlog);
  if (e.csat) {
    s.kpi.csatBonus += e.csat;
    s.kpi.csat = Math.min(100, Math.max(0, s.kpi.csat + e.csat));
  }
  if (e.techDebt) s.techDebt = Math.max(0, s.techDebt + e.techDebt);
  if (e.integrity) s.integrity = Math.min(100, Math.max(-100, s.integrity + e.integrity));
  if (e.confidence) setConfidence(s, s.confidence + e.confidence);
  if (e.apps) s.apps = Math.max(1, s.apps + e.apps);
  if (e.burnout) s.burnout = Math.min(100, Math.max(0, s.burnout + e.burnout));
  if (e.fallout) s.security.fallout = Math.min(TIER1.falloutMax, s.security.fallout + e.fallout);
  // e.outage and e.fallout's messages are handled by the caller, which owns the event list.
  if (e.flag) s.flags[e.flag] = true;
}

function setConfidence(s: GameState, c: number): void {
  // Standard mode: confidence floors at 10 (GDD §11).
  s.confidence = Math.min(100, Math.max(s.mode === 'standard' ? 10 : 0, c));
}

function startOutage(s: GameState, days: number, out: SimEvent[]): void {
  const length = days * computeMods(s).outageLength * (1 + s.techDebt);
  // Already down (R8): a longer outage extends this one instead of vanishing.
  if (s.outage.remaining > 0) {
    s.outage.remaining = Math.max(s.outage.remaining, length);
    return;
  }
  s.outage.remaining = length;
  s.outage.count++;
  s.backlog += s.company.headcount * TIER1.outageTicketStorm;
  for (let i = 0; i < 2; i++) chat(s, userName(s), pickLine(s, 'outage', OUTAGE_LINES), 'outage');
  out.push({ type: 'outageStart' });
}

// ── commands (TECH §4: the UI only talks to the sim through these) ──

export type Command =
  | { type: 'buyItem'; slot: string; item: string }
  | { type: 'hire' }
  | { type: 'letGo' }
  | { type: 'contract' }
  | { type: 'startProject'; id: string }
  | { type: 'startRequest'; uid: number }
  | { type: 'declineRequest'; uid: number }
  | { type: 'expand' }
  | { type: 'personalFix' }
  | { type: 'chooseCard'; option: string }
  | { type: 'chooseQbr'; choice: 'honest' | 'spin' }
  | { type: 'setSpeed'; speed: number };

export function canBuy(s: GameState, slot: string, item: string): string | null {
  const it = ITEM[item];
  if (!it) return 'Unknown item.';
  const spec = TIER1_SLOTS.find((x) => x.id === slot);
  if (!spec || !(slot in s.slots)) return 'Unknown slot.';
  if (spec.type !== it.slotType) return 'That doesn\'t go in this slot.';
  if (spec.requires && !s.flags[spec.requires]) return 'Expand the IT area first.';
  const current = s.slots[slot];
  if (current === item) return 'Already installed.';
  if (current && ITEM[current].cost >= it.cost) return 'That would be a downgrade.';
  if (s.budget < it.cost) return 'Not enough budget.';
  return null;
}

export function canHire(s: GameState): string | null {
  const r = computeRates(s);
  if (r.freeDesks <= 0) return 'No free desk. Put a desk in an IT desk slot first.';
  if (s.budget < TIER1.hireFee) return `Hiring costs $${TIER1.hireFee.toLocaleString()} up front.`;
  return null;
}

export function canContract(s: GameState): string | null {
  if (s.contractors.length >= TIER1.contractorMax) return `At most ${TIER1.contractorMax} contractors at a time.`;
  // No agency signs you without a week's money in the bank.
  if (s.budget < TIER1.contractorPerDay * 7) return `The agency wants to see a week's fees in the budget ($${(TIER1.contractorPerDay * 7).toLocaleString()}).`;
  return null;
}

export function canStartProject(s: GameState, id: string): string | null {
  const p = PROJECT[id];
  if (!p) return 'Unknown project.';
  if (s.projects[id].done) return 'Already done.';
  if (s.activeProject) return 'Finish the current project first (one at a time).';
  if (p.requires && !s.projects[p.requires].done) return `Needs "${PROJECT[p.requires].name}" first.`;
  if (s.budget < p.cost) return 'Not enough budget.';
  return null;
}

/** Controls a request's customer asks for that you don't have yet. */
export function missingControls(s: GameState, req: OpenRequest): string[] {
  const t = REQUEST[req.id];
  if (!t.needs) return [];
  const controls = computeMods(s).controls;
  return t.needs.filter((c) => !controls[c]);
}

/** Display names for the security controls, from the projects that provide them. */
export function controlName(c: string): string {
  return PROJECTS.find((p) => p.effects.control === c)?.name ?? c;
}

export function canStartRequest(s: GameState, uid: number): string | null {
  const req = s.requests.open.find((x) => x.uid === uid);
  if (!req) return 'That request is gone.';
  if (s.requests.active !== null) return 'Finish the current request first (one at a time).';
  const missing = missingControls(s, req);
  if (missing.length) return `Their security questionnaire asks for: ${missing.map(controlName).join(', ')}.`;
  if (s.budget < req.cost) return 'Not enough budget.';
  return null;
}

export function canExpand(s: GameState): string | null {
  if (s.flags.annex) return 'Already expanded.';
  const base = TIER1_SLOTS.filter((x) => x.type === 'it_desk' && !x.requires);
  if (base.some((x) => !s.slots[x.id])) return 'Fill the IT desks you have first.';
  if (s.budget < TIER1.annexCost) return `Costs $${TIER1.annexCost.toLocaleString('en-US')}.`;
  return null;
}

/** The department gives up: it buys its own tool (shadow IT, D39). */
function refuseRequest(s: GameState, req: OpenRequest, how: 'lapse' | 'decline', out: SimEvent[]): void {
  const t = REQUEST[req.id];
  s.requests.open = s.requests.open.filter((x) => x.uid !== req.uid);
  s.requests.refused.push(req.id);
  s.apps += t.shadowApps;
  setConfidence(s, s.confidence + (how === 'lapse' ? TIER1.requestLapseConfidence : TIER1.requestDeclineConfidence));
  chat(s, t.from, pickLine(s, `req.${how}`, REQUEST_LINES[how]).replace('{name}', t.name), 'request');
  if (how === 'lapse') out.push({ type: 'requestLapsed', id: req.id });
}

function spawnRequest(s: GameState, out: SimEvent[]): void {
  const T = TIER1;
  const R = s.requests;
  const H = s.company.headcount;
  const seen = new Set([...R.delivered, ...R.refused, ...R.open.map((x) => x.id)]);
  const t = REQUESTS.find((x) => !seen.has(x.id) && x.minHeadcount <= H);
  if (!t) {
    R.nextAt = s.day + 5;
    return;
  }
  const cost = Math.round((t.cost * Math.max(1, H / T.requestCostHeadcount)) / 100) * 100;
  R.open.push({ uid: R.nextUid++, id: t.id, cost, arrived: s.day, expires: s.day + (t.lapseDays ?? T.requestLapseDays), progress: 0 });
  R.nextAt = s.day + T.requestEveryDays + random(s) * T.requestEverySpread;
  chat(s, t.from, t.ask, 'request');
  out.push({ type: 'request', id: t.id });
}

export function optionAvailable(s: GameState, o: CardOption): boolean {
  if (o.requires?.project && !s.projects[o.requires.project]?.done) return false;
  if (o.requires?.budget && s.budget < o.requires.budget) return false;
  return true;
}

function resolveCard(s: GameState, optionId: string | null, auto: boolean, out: SimEvent[]): void {
  if (!s.card) return;
  const card = CARD[s.card.id];
  const opt = (optionId && card.options.find((o) => o.id === optionId && optionAvailable(s, o))) || card.options.find((o) => o.isDefault)!;
  let effects = opt.effects;
  let result = opt.result;
  if (opt.risk) {
    let p = opt.risk.p;
    if (card.id === 'gift_cards' && s.flags.phish_training) p *= 0.3;
    if (random(s) < p) {
      effects = opt.risk.effects;
      result = opt.risk.result;
    }
  }
  applyEffects(s, effects);
  if (effects.outage) startOutage(s, effects.outage, out);
  if (effects.fallout) {
    out.push({ type: 'fallout', amount: effects.fallout });
    chat(s, 'Dana (Sales)', pickLine(s, 'fallout', FALLOUT_LINES), 'request');
  }
  // The board counts the incidents that became news: real outages or a confidence hit.
  if (card.security && ((effects.outage ?? 0) >= 1 || (effects.confidence ?? 0) < 0)) s.security.majorThisQuarter++;
  s.cardLog.push({ day: s.day, id: card.id, option: opt.id, result, auto });
  if (s.cardLog.length > 30) s.cardLog.shift();
  s.cardCooldowns[card.id] = s.day + (card.security ? 30 : 75);
  s.card = null;
  chat(s, 'IT', `${card.title}: ${result}`, 'it');
  out.push({ type: 'cardResolved', id: card.id, auto, result });
}

/** Short names for the board's list (D43), as the board would write them. */
const ASK_NAME: Record<string, string> = { mfa: 'MFA', backups: 'tested backups', patching: 'patch management', sso: 'single sign-on', training: 'phishing training' };
export function askNames(list: string[]): string {
  const n = list.map((c) => ASK_NAME[c] ?? c);
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

/**
 * The board relays the insurer's list (D43). It is checked at the first review with at least
 * `boardAskNoticeDays` of notice, so it never lands as a surprise.
 */
function announceAsk(s: GameState, kind: 'ask' | 'askMore' | 'askAgain', out: SimEvent[], extra: { new?: string[]; missing?: string[] } = {}): void {
  const list = TIER1.boardAsks[s.security.ask];
  let due = s.qbr.next;
  while (due - s.day < TIER1.boardAskNoticeDays) due += TIME.daysPerQuarter;
  s.security.askDue = due;
  const text = BOARD[kind]
    .replace('{list}', askNames(list))
    .replace('{new}', askNames(extra.new ?? []))
    .replace('{missing}', askNames(extra.missing ?? []))
    .replace('{days}', String(Math.ceil(due - s.day)));
  chat(s, 'The Board', text, 'board');
  out.push({ type: 'boardAsk', controls: [...list] });
}

function resolveQbr(s: GameState, choice: 'honest' | 'spin', out: SimEvent[]): void {
  const q = s.qbr.pending;
  if (!q) return;
  const metList = Object.values(q.met).filter((m) => m !== undefined);
  let delta = 0;
  for (const m of metList) delta += m ? 6 : choice === 'spin' ? -2 : -7;
  const missed = metList.some((m) => !m);
  const comments: string[] = [];
  if (choice === 'spin') {
    delta += 3;
    s.integrity = Math.max(-100, s.integrity - 4);
    comments.push(pickLine(s, 'board.spin', BOARD.spin));
    // Spin raises the bar: the board now believes your best numbers.
    s.qbr.targets.sla = Math.min(0.95, s.qbr.targets.sla + 0.03);
  } else if (!missed) {
    comments.push(pickLine(s, 'board.all', BOARD.allMet));
  } else {
    s.integrity = Math.min(100, s.integrity + 1);
    if (!q.met.sla) comments.push(BOARD.sla[0]);
    if (!q.met.uptime) comments.push(BOARD.uptime[0]);
    if (!q.met.csat) comments.push(BOARD.csat[0]);
    if (!q.met.budget) comments.push(BOARD.budget[0]);
    if (q.met.security === false) comments.push(BOARD.security[0]);
    if (q.met.controls === false) {
      const ctl = computeMods(s).controls;
      comments.push(BOARD.controls.replace('{missing}', askNames((q.asked ?? []).filter((c) => !ctl[c]))));
    }
    comments.push(BOARD.honestMiss[0]);
  }
  // The ratchet (GDD §9): hit a target and it moves.
  if (q.met.sla) s.qbr.targets.sla = Math.min(0.95, s.qbr.targets.sla + 0.02);
  if (q.met.uptime) s.qbr.targets.uptime = Math.min(0.995, s.qbr.targets.uptime + 0.002);
  if (q.met.csat) s.qbr.targets.csat = Math.min(80, s.qbr.targets.csat + 2);
  setConfidence(s, s.confidence + delta);
  s.confidenceMult = 0.7 + (0.6 * s.confidence) / 100;
  const done: QbrResult = { ...q, choice, comment: comments.join(' '), confidenceAfter: s.confidence };
  delete (done as Partial<typeof q>).deadline;
  s.qbr.history.push(done);
  s.qbr.pending = null;
  s.qbr.next += TIME.daysPerQuarter;
  chat(s, 'The Board', done.comment!, 'board');
  out.push({ type: 'qbrResolved' });
  // The insurer's list (D43): longer next year if you met it, the same again if you didn't.
  if (q.met.controls === true && s.security.ask < TIER1.boardAsks.length - 1) {
    const before = TIER1.boardAsks[s.security.ask];
    s.security.ask++;
    announceAsk(s, 'askMore', out, { new: TIER1.boardAsks[s.security.ask].filter((c) => !before.includes(c)) });
  } else if (q.met.controls === false) {
    const ctl = computeMods(s).controls;
    announceAsk(s, 'askAgain', out, { missing: (q.asked ?? []).filter((c) => !ctl[c]) });
  } else if (q.met.controls === true) {
    s.security.askDue = s.qbr.next;
  }
}

export function applyCommand(s: GameState, c: Command, out: SimEvent[]): void {
  const fail = (message: string | null) => {
    if (message) out.push({ type: 'error', message });
    return !!message;
  };
  switch (c.type) {
    case 'buyItem': {
      if (fail(canBuy(s, c.slot, c.item))) return;
      s.budget -= ITEM[c.item].cost;
      s.slots[c.slot] = c.item;
      out.push({ type: 'buy', item: c.item });
      return;
    }
    case 'hire': {
      if (fail(canHire(s))) return;
      const name = TECH_NAMES[(s.nextTechId - 1) % TECH_NAMES.length];
      s.techs.push({ id: s.nextTechId++, name });
      s.budget -= TIER1.hireFee;
      chat(s, 'HR', pickLine(s, 'hire', HIRE_LINES).replace('{name}', name), 'system');
      out.push({ type: 'hire', name });
      return;
    }
    case 'letGo': {
      const t = s.techs.pop();
      if (!t) return;
      s.integrity = Math.max(-100, s.integrity - 1);
      s.burnout = Math.min(100, s.burnout + 8);
      chat(s, 'HR', `${t.name} was let go. The team noticed.`, 'system');
      return;
    }
    case 'contract': {
      if (fail(canContract(s))) return;
      const name = CONTRACTOR_NAMES[(s.nextContractorId - 1) % CONTRACTOR_NAMES.length];
      s.contractors.push({ id: s.nextContractorId++, name, until: s.day + TIER1.contractorDays });
      chat(s, 'IT', CONTRACT_LINES.start.replace('{name}', name), 'system');
      out.push({ type: 'contractor', name });
      return;
    }
    case 'startProject': {
      if (fail(canStartProject(s, c.id))) return;
      s.budget -= PROJECT[c.id].cost;
      s.activeProject = c.id;
      return;
    }
    case 'startRequest': {
      if (fail(canStartRequest(s, c.uid))) return;
      const req = s.requests.open.find((x) => x.uid === c.uid)!;
      s.budget -= req.cost;
      s.requests.active = req.uid;
      return;
    }
    case 'declineRequest': {
      const req = s.requests.open.find((x) => x.uid === c.uid);
      if (!req) return void fail('That request is gone.');
      if (s.requests.active === req.uid) return void fail('Your team is already working on it.');
      refuseRequest(s, req, 'decline', out);
      return;
    }
    case 'expand': {
      if (fail(canExpand(s))) return;
      s.budget -= TIER1.annexCost;
      s.flags.annex = true;
      chat(s, 'CEO', CEO.annex, 'ceo');
      out.push({ type: 'expand' });
      return;
    }
    case 'personalFix': {
      if (s.focus < 1) return void fail('You\'re out of focus. It regenerates over time.');
      if (s.backlog < 0.5) return void fail('Nothing in the queue. Enjoy it while it lasts.');
      s.focus -= 1;
      s.backlog = Math.max(0, s.backlog - 1);
      s.resolvedTotal++;
      s.kpi.csat = Math.min(100, s.kpi.csat + 0.3);
      out.push({ type: 'personalFix' });
      return;
    }
    case 'chooseCard': {
      // An option you can't take is refused, not silently swapped for the default.
      const opt = s.card && CARD[s.card.id].options.find((o) => o.id === c.option);
      if (!s.card) return;
      if (!opt) return void fail('Unknown option.');
      if (!optionAvailable(s, opt)) return void fail('That option isn\'t available to you.');
      resolveCard(s, c.option, false, out);
      return;
    }
    case 'chooseQbr':
      resolveQbr(s, c.choice, out);
      return;
    case 'setSpeed':
      s.speed = Math.max(0, Math.min(3, Math.round(c.speed)));
      return;
  }
}

// ── the fixed-step simulation (TECH §4) ──

export function step(s: GameState, dt: number, out: SimEvent[], opts: StepOptions = {}): void {
  const T = TIER1;
  const r = computeRates(s);
  const H0 = s.company.headcount;
  const peak0 = s.company.peakHeadcount;

  // growth: new people bring new apps (D35)
  s.company.headcount = Math.max(8, H0 + r.growthPerDay * dt);
  // O3a: this build ends at Series A. The company stops growing there until the next office exists,
  // so "keep playing" can't run it past the content into a collapse.
  if (s.flags.seriesA) s.company.headcount = Math.min(s.company.headcount, Math.max(H0, T.milestoneHeadcount));
  // breach fallout fades as customers forget (D42)
  if (s.security.fallout > 0) {
    s.security.fallout *= Math.exp(-dt / T.falloutDecayDays);
    if (s.security.fallout < 0.005) s.security.fallout = 0;
  }
  // Only people above the company's peak bring apps (R9): rehiring after a shrink doesn't pile on more.
  const newPeople = Math.max(0, s.company.headcount - Math.max(H0, peak0));
  s.company.peakHeadcount = Math.max(peak0, s.company.headcount);
  if (newPeople > 0) s.apps += newPeople * T.appsPerHire * r.mods.appGrowth;

  // tickets in
  const created = r.inflowPerDay * dt;
  s.backlog += created;
  s.createdTotal += created;
  s.acc.created += created;
  while (s.acc.created >= 1) {
    s.acc.created -= 1;
    const category = pickCategory(s, r);
    out.push({ type: 'ticket', category });
    if (!opts.offline && random(s) < 0.3) chat(s, userName(s), pickLine(s, `t.${category}`, TICKET_LINES[category]), 'ticket');
  }

  // tickets out
  const resolved = Math.min(s.backlog, r.capacityPerDay * dt);
  s.backlog -= resolved;
  s.resolvedTotal += resolved;
  s.acc.resolved += resolved;
  while (s.acc.resolved >= 1) {
    s.acc.resolved -= 1;
    out.push({ type: 'resolved' });
    if (!opts.offline && s.techs.length && random(s) < 0.06) chat(s, s.techs[Math.floor(random(s) * s.techs.length)].name, pickLine(s, 'fix', FIX_LINES), 'it');
  }

  // KPIs (exponential smoothing; GDD §5.2)
  s.kpi.sla += (r.slaInstant - s.kpi.sla) * Math.min(1, dt / 4);
  s.kpi.csatBonus *= Math.exp(-dt / 30);
  // The target and its parts live in computeRates, so the UI can show exactly why CSAT moves.
  s.kpi.csat += (r.csatTarget - s.kpi.csat) * Math.min(1, dt / 8);
  s.kpi.uptime += ((s.outage.remaining > 0 ? 0 : 1) - s.kpi.uptime) * Math.min(1, dt / 30);

  // infrastructure
  if (s.outage.remaining > 0) {
    s.outage.remaining -= dt;
    if (s.outage.remaining <= 0) {
      s.outage.remaining = 0;
      chat(s, 'IT', 'Service restored. Nobody says thank you. Everyone says "finally".', 'it');
      out.push({ type: 'outageEnd' });
    }
  } else if (random(s) < r.hazardPerDay * dt && s.day >= T.outageGraceDays) {
    // The roll happens either way, so a seed's other random events don't shift during the grace period.
    startOutage(s, T.outageDays, out);
  }
  if (r.infraUtil > 1) s.techDebt += 0.002 * dt;
  // Skipped upkeep doesn't disappear. It turns into debt (D35), saturating towards 100%
  // so neglect hurts without spiralling forever (Standard mode is soft pressure, D16).
  if (r.upkeepDeferred > 0) s.techDebt += r.upkeepDeferred * T.deferredDebtPerDay * Math.max(0, 1 - s.techDebt) * dt;

  // department requests run in their own lane, next to projects (D39)
  const req = activeRequest(s);
  if (req) {
    const t = REQUEST[req.id];
    req.progress += r.requestStaffDaysPerDay * dt;
    if (req.progress >= t.effort) {
      s.requests.active = null;
      s.requests.open = s.requests.open.filter((x) => x.uid !== req.uid);
      s.requests.delivered.push(req.id);
      s.apps += t.apps;
      setConfidence(s, s.confidence + T.requestDeliverConfidence);
      chat(s, t.from, t.thanks, 'request');
      out.push({ type: 'requestDone', id: req.id });
    }
  } else s.requests.active = null;

  // projects (project work competes with ticket work)
  if (s.activeProject) {
    const p = PROJECT[s.activeProject];
    const st = s.projects[p.id];
    st.progress += r.projectStaffDaysPerDay * dt;
    if (st.progress >= p.effort) {
      st.progress = p.effort;
      st.done = true;
      s.activeProject = null;
      s.automation += p.automation;
      const e = p.effects;
      if (e.techDebtNow) s.techDebt = Math.max(0, s.techDebt + e.techDebtNow);
      if (e.appsNow) s.apps *= e.appsNow;
      if (e.csatNow) applyEffects(s, { csat: e.csatNow });
      if (e.backlogNow) applyEffects(s, { backlog: e.backlogNow });
      chat(s, 'IT', `Project complete: ${p.name}.`, 'it');
      out.push({ type: 'project', id: p.id });
    }
  }

  // burnout & attrition (GDD §5.6)
  if (r.utilization > 0.85) s.burnout += (r.utilization - 0.85) * 60 * dt;
  else if (r.utilization < 0.7) s.burnout -= (0.7 - r.utilization) * 25 * r.burnoutRecovery * dt;
  s.burnout = Math.min(100, Math.max(0, s.burnout));
  if (!opts.offline && s.burnout > 80 && s.techs.length && random(s) < 0.03 * dt) {
    const quitter = s.techs.splice(Math.floor(random(s) * s.techs.length), 1)[0];
    s.burnout -= 10;
    chat(s, 'HR', pickLine(s, 'quit', QUIT_LINES).replace('{name}', quitter.name), 'system');
    out.push({ type: 'quit', name: quitter.name });
  }

  s.focus = Math.min(T.focusMax, s.focus + T.focusRegenPerDay * dt);

  for (const c of s.contractors.filter((x) => s.day >= x.until)) {
    chat(s, 'IT', CONTRACT_LINES.end.replace('{name}', c.name), 'system');
    out.push({ type: 'contractEnd', name: c.name });
  }
  s.contractors = s.contractors.filter((x) => s.day < x.until);

  // department requests (D39): arrive, wait, and lapse into shadow IT
  if (s.flags.t_welcome && s.company.headcount >= T.requestStartHeadcount) {
    for (const q of s.requests.open.filter((x) => s.day >= x.expires && s.requests.active !== x.uid)) refuseRequest(s, q, 'lapse', out);
    if (s.day >= s.requests.nextAt && s.requests.open.length < T.requestMaxOpen) spawnRequest(s, out);
    if (s.requests.nextUid > 1 && !s.flags.t_req) {
      s.flags.t_req = true;
      chat(s, 'CEO', CEO.requests, 'ceo');
    }
  }

  // money
  s.budget += (r.incomePerDay - r.expensePerDay) * dt;
  if (s.budget < 0) setConfidence(s, s.confidence - 0.4 * dt);

  s.day += dt;

  // Decision timers run in real seconds (R5): at 2× or 3× they stretch in game days,
  // and a card waits while the board review is on screen.
  if (!opts.offline) {
    const stretch = 1 - 1 / Math.max(1, s.speed);
    if (s.card) s.card.deadline += s.qbr.pending ? dt : dt * stretch;
    if (s.qbr.pending) s.qbr.pending.deadline += dt * stretch;
  }

  // crisis cards
  if (s.card) {
    if (opts.offline || s.day >= s.card.deadline) resolveCard(s, null, true, out);
  } else if (!opts.noNewCards && r.securityActive && random(s) < r.incidentPerDay * dt) {
    // Security incidents (D37): which one is weighted by your controls.
    const eligible = SECURITY_CARDS.filter((c) => (r.incidentWeights[c.id] ?? 0) > 0 && (s.cardCooldowns[c.id] ?? 0) <= s.day);
    const total = eligible.reduce((a, c) => a + r.incidentWeights[c.id], 0);
    let x = random(s) * total;
    for (const c of eligible) {
      x -= r.incidentWeights[c.id];
      if (x <= 0) {
        s.security.incidents++;
        s.card = { id: c.id, deadline: s.day + CARD_WAIT_DAYS };
        out.push({ type: 'card', id: c.id }, { type: 'incident', id: c.id });
        if (opts.offline) resolveCard(s, null, true, out);
        break;
      }
    }
  } else if (!opts.noNewCards && s.day > 12 && random(s) < dt / 18) {
    const eligible = CARDS.filter(
      (c) => (c.minDay ?? 0) <= s.day && (c.minHeadcount ?? 0) <= s.company.headcount && (s.cardCooldowns[c.id] ?? 0) <= s.day,
    );
    const total = eligible.reduce((a, c) => a + c.weight, 0);
    let x = random(s) * total;
    for (const c of eligible) {
      x -= c.weight;
      if (x <= 0) {
        s.card = { id: c.id, deadline: s.day + CARD_WAIT_DAYS };
        out.push({ type: 'card', id: c.id });
        if (opts.offline) resolveCard(s, null, true, out);
        break;
      }
    }
  }

  // quarterly business review (GDD §9)
  if (!s.qbr.pending && s.day >= s.qbr.next) {
    const t = s.qbr.targets;
    // Use it or lose it (D36): Finance takes back what you didn't spend.
    const swept = r.overCap;
    if (swept > 0) {
      s.budget -= swept;
      s.fiscal.sweptTotal += swept;
      chat(s, 'Finance', FINANCE.swept.replace('{amount}', `$${Math.round(swept).toLocaleString('en-US')}`), 'board');
      out.push({ type: 'swept', amount: swept });
    }
    const met: QbrResult['met'] = { sla: s.kpi.sla >= t.sla, uptime: s.kpi.uptime >= t.uptime, csat: s.kpi.csat >= t.csat, budget: s.budget >= 0 };
    if (s.flags.secAct) met.security = s.security.majorThisQuarter === 0;
    // The board's ask (D43), once it has had its notice period.
    let asked: QbrResult['asked'];
    let askedDone: number | undefined;
    if (s.security.ask >= 0 && s.qbr.next >= s.security.askDue) {
      asked = [...TIER1.boardAsks[s.security.ask]];
      askedDone = asked.filter((c) => r.mods.controls[c]).length;
      met.controls = askedDone === asked.length;
    }
    s.qbr.pending = {
      day: s.day,
      quarter: Math.round(s.qbr.next / TIME.daysPerQuarter),
      sla: s.kpi.sla,
      uptime: s.kpi.uptime,
      csat: s.kpi.csat,
      budget: s.budget,
      met,
      incidents: s.flags.secAct ? s.security.majorThisQuarter : undefined,
      asked,
      askedDone,
      swept: swept > 0 ? swept : undefined,
      targets: { ...t },
      deadline: s.day + QBR_WAIT_DAYS,
    };
    s.security.majorThisQuarter = 0;
    out.push({ type: 'qbr' });
    if (opts.offline) resolveQbr(s, 'honest', out);
  } else if (s.qbr.pending && s.day >= s.qbr.pending.deadline) {
    resolveQbr(s, 'honest', out);
  }

  // Use it or lose it: Finance warns once per quarter.
  if (s.flags.t_welcome && r.daysToQuarterEnd <= T.sweepWarnDays && r.overCap > 0 && s.fiscal.warnedFor !== s.qbr.next && !s.qbr.pending) {
    s.fiscal.warnedFor = s.qbr.next;
    chat(s, 'Finance', FINANCE.warn.replace('{days}', String(Math.ceil(r.daysToQuarterEnd))).replace('{cap}', `$${Math.round(r.carryoverCap).toLocaleString('en-US')}`), 'board');
  }

  // The security act (D37): fame makes you a target.
  if (!s.flags.secAct && s.company.headcount >= T.securityActHeadcount) {
    s.flags.secAct = true;
    chat(s, 'CEO', CEO.securityAct, 'ceo');
    out.push({ type: 'milestone' });
    s.security.ask = 0;
    announceAsk(s, 'ask', out);
  }

  tutorial(s, r);
  goals(s, r, out);

  if (!s.flags.seriesA && s.company.headcount >= T.milestoneHeadcount) {
    s.flags.seriesA = true;
    chat(s, 'CEO', CEO.seriesA, 'ceo');
    out.push({ type: 'milestone' });
  }
}

/** The CEO's chat doubles as the tutorial (GDD §13). */
function tutorial(s: GameState, r: Rates): void {
  const f = s.flags;
  const say = (flag: string, text: string) => {
    if (f[flag]) return;
    f[flag] = true;
    chat(s, 'CEO', text, 'ceo');
  };
  // The welcome comes first, on the first tick; every other nudge waits for it.
  if (s.day > 0) say('t_welcome', CEO.welcome);
  if (!f.t_welcome) return;
  if (s.day > 2) say('t_fix', CEO.howToFix);
  if (!f.t_hire && r.deskCount === 0 && (s.backlog > 4 || s.day > 25)) say('t_hire', CEO.hireHint);
  if (!f.t_hireNow && r.freeDesks > 0 && s.techs.length === 0) say('t_hireNow', CEO.hireNow);
  if (!f.t_proj && s.day > 15 && s.budget >= 1000) say('t_proj', CEO.projectHint);
  if (!f.t_qbr && s.day >= s.qbr.next - 10) say('t_qbr', CEO.qbrSoon);
  if (!f.t_hot && r.infraUtil > 0.85) say('t_hot', CEO.serverHot);
  if (!f.t_complex && r.upkeepShare > 0.3) say('t_complex', CEO.complexity.replace('{share}', `${Math.round(r.upkeepShare * 100)}%`));
}

/** Goals (latching): each pays a little board confidence and gets a word from the CEO. */
function goals(s: GameState, r: Rates, out: SimEvent[]): void {
  if (!s.flags.t_welcome) return;
  for (const g of GOALS) {
    const key = `g_${g.id}`;
    if (s.flags[key] || !goalAvailable(g, s) || !goalDone(g, s, r)) continue;
    s.flags[key] = true;
    if (g.reward) setConfidence(s, s.confidence + g.reward);
    if (g.praise) chat(s, 'CEO', g.praise, 'ceo');
    out.push({ type: 'goal', id: g.id });
  }
}
