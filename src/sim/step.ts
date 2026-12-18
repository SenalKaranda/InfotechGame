import { BOARD, CEO, FIX_LINES, HIRE_LINES, OUTAGE_LINES, QUIT_LINES, TECH_NAMES, TICKET_LINES, type TicketCategory } from '../content/chat';
import { TIER1, TIER1_SLOTS, TIME } from '../content/company';
import { CARDS, CARD, type CardOption, type Effects } from '../content/events';
import { ITEM } from '../content/items';
import { PROJECT } from '../content/projects';
import { computeRates, type Rates } from './rates';
import { pickLine, random, type ChatMsg, type GameState, type QbrResult } from './state';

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
  | { type: 'error'; message: string };

export interface StepOptions {
  /** Offline catch-up: cards and QBRs resolve immediately with defaults (GDD §12). */
  offline?: boolean;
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
  // e.outage is applied by the caller, which owns the event list.
  if (e.flag) s.flags[e.flag] = true;
}

function setConfidence(s: GameState, c: number): void {
  // Standard mode: confidence floors at 10 (GDD §11).
  s.confidence = Math.min(100, Math.max(s.mode === 'standard' ? 10 : 0, c));
}

function startOutage(s: GameState, days: number, out: SimEvent[]): void {
  if (s.outage.remaining > 0) return;
  s.outage.remaining = days * (s.projects.kb?.done ? 0.8 : 1) * (1 + s.techDebt);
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
  | { type: 'startProject'; id: string }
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

export function canStartProject(s: GameState, id: string): string | null {
  const p = PROJECT[id];
  if (!p) return 'Unknown project.';
  if (s.projects[id].done) return 'Already done.';
  if (s.activeProject) return 'Finish the current project first (one at a time).';
  if (p.requires && !s.projects[p.requires].done) return `Needs "${PROJECT[p.requires].name}" first.`;
  if (s.budget < p.cost) return 'Not enough budget.';
  return null;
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
  s.cardLog.push({ day: s.day, id: card.id, option: opt.id, result, auto });
  if (s.cardLog.length > 30) s.cardLog.shift();
  s.cardCooldowns[card.id] = s.day + 75;
  s.card = null;
  chat(s, 'IT', `${card.title}: ${result}`, 'it');
  out.push({ type: 'cardResolved', id: card.id, auto, result });
}

function resolveQbr(s: GameState, choice: 'honest' | 'spin', out: SimEvent[]): void {
  const q = s.qbr.pending;
  if (!q) return;
  const metList = Object.values(q.met);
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
    case 'startProject': {
      if (fail(canStartProject(s, c.id))) return;
      s.budget -= PROJECT[c.id].cost;
      s.activeProject = c.id;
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
    case 'chooseCard':
      resolveCard(s, c.option, false, out);
      return;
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

  // growth
  s.company.headcount = Math.max(8, H0 + r.growthPerDay * dt);
  s.company.peakHeadcount = Math.max(s.company.peakHeadcount, s.company.headcount);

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
  const upTerm = Math.min(1, Math.max(-1, (s.kpi.uptime - 0.95) / 0.05));
  // Users are never 100% happy: ~85 is a great department. Tech debt shows up as friction.
  const csatTarget = Math.min(100, Math.max(0, 15 + 60 * s.kpi.sla + 10 * upTerm - 25 * s.techDebt + r.itemsCsat + s.kpi.csatBonus));
  s.kpi.csat += (csatTarget - s.kpi.csat) * Math.min(1, dt / 8);
  s.kpi.uptime += ((s.outage.remaining > 0 ? 0 : 1) - s.kpi.uptime) * Math.min(1, dt / 30);

  // infrastructure
  if (s.outage.remaining > 0) {
    s.outage.remaining -= dt;
    if (s.outage.remaining <= 0) {
      s.outage.remaining = 0;
      chat(s, 'IT', 'Service restored. Nobody says thank you. Everyone says "finally".', 'it');
      out.push({ type: 'outageEnd' });
    }
  } else if (random(s) < r.hazardPerDay * dt) {
    startOutage(s, T.outageDays, out);
  }
  if (r.infraUtil > 1) s.techDebt += 0.002 * dt;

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
      if (p.id === 'kb') s.techDebt = Math.max(0, s.techDebt - 0.05);
      if (p.id === 'scripts') s.techDebt += 0.04;
      chat(s, 'IT', `Project complete: ${p.name}.`, 'it');
      out.push({ type: 'project', id: p.id });
    }
  }

  // burnout & attrition (GDD §5.6)
  if (r.utilization > 0.85) s.burnout += (r.utilization - 0.85) * 60 * dt;
  else if (r.utilization < 0.7) s.burnout -= (0.7 - r.utilization) * 25 * r.burnoutRecovery * dt;
  s.burnout = Math.min(100, Math.max(0, s.burnout));
  if (s.burnout > 80 && s.techs.length && random(s) < 0.03 * dt) {
    const quitter = s.techs.splice(Math.floor(random(s) * s.techs.length), 1)[0];
    s.burnout -= 10;
    chat(s, 'HR', pickLine(s, 'quit', QUIT_LINES).replace('{name}', quitter.name), 'system');
    out.push({ type: 'quit', name: quitter.name });
  }

  s.focus = Math.min(T.focusMax, s.focus + T.focusRegenPerDay * dt);

  // money
  s.budget += (r.incomePerDay - r.expensePerDay) * dt;
  if (s.budget < 0) setConfidence(s, s.confidence - 0.4 * dt);

  s.day += dt;

  // crisis cards
  if (s.card) {
    if (opts.offline || s.day >= s.card.deadline) resolveCard(s, null, true, out);
  } else if (s.day > 12 && random(s) < dt / 18) {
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
    s.qbr.pending = {
      day: s.day,
      quarter: Math.round(s.qbr.next / TIME.daysPerQuarter),
      sla: s.kpi.sla,
      uptime: s.kpi.uptime,
      csat: s.kpi.csat,
      budget: s.budget,
      met: { sla: s.kpi.sla >= t.sla, uptime: s.kpi.uptime >= t.uptime, csat: s.kpi.csat >= t.csat, budget: s.budget >= 0 },
      targets: { ...t },
      deadline: s.day + QBR_WAIT_DAYS,
    };
    out.push({ type: 'qbr' });
    if (opts.offline) resolveQbr(s, 'honest', out);
  } else if (s.qbr.pending && s.day >= s.qbr.pending.deadline) {
    resolveQbr(s, 'honest', out);
  }

  tutorial(s, r);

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
}
