import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { TIER1, TIER1_SLOTS, TIME } from '../content/company';
import { SLOT_ITEMS, ITEM } from '../content/items';
import { PROJECT, PROJECTS, type SecurityControl } from '../content/projects';
import { REQUEST } from '../content/requests';
import { advise, type Advice, type AdviceAction } from '../sim/advisor';
import { GOALS, openGoals } from '../sim/goals';
import { activeRequest, calendar } from '../sim/state';
import { canBuy, canContract, canExpand, canHire, canStartProject, canStartRequest, controlName, missingControls } from '../sim/step';
import type { PersonRole, PickInfo } from '../scene/scene';
import { money, num, pct, waitText } from './format';
import type { Ctx } from './App';

const ROLE_LABEL: Record<PersonRole, string> = { employee: 'Employee', it: 'IT Support', player: 'IT Manager' };

/** Who someone is to you. IT roles use the IT colour (same as their shirts in the office). */
export function RoleTag({ role }: { role?: PersonRole }) {
  if (!role) return null;
  return <span class={`role ${role === 'employee' ? 'user' : 'it'}`}>{ROLE_LABEL[role]}</span>;
}

export function Tip(props: { tip: string; children: ComponentChildren; class?: string }) {
  return (
    <span class={`tip ${props.class ?? ''}`} data-tip={props.tip}>
      {props.children}
    </span>
  );
}

function Bar(props: { value: number; max?: number; tone?: 'ok' | 'warn' | 'bad' | 'neutral'; marker?: number }) {
  const v = Math.max(0, Math.min(1, props.value / (props.max ?? 1)));
  return (
    <div class={`bar ${props.tone ?? 'neutral'}`}>
      <div class="fill" style={{ width: `${v * 100}%` }} />
      {props.marker !== undefined && <div class="marker" style={{ left: `${props.marker * 100}%` }} />}
    </div>
  );
}

function tone(good: boolean, warn: boolean): 'ok' | 'warn' | 'bad' {
  return good ? 'ok' : warn ? 'warn' : 'bad';
}

/** Where a smoothed KPI is drifting: the honest answer to "why did this number move?". */
function heading(now: number, target: number, eps: number): '↗' | '↘' | '' {
  return target - now > eps ? '↗' : now - target > eps ? '↘' : '';
}

function signed(v: number, digits = 0): string {
  const r = Number(v.toFixed(digits));
  return `${r < 0 ? '−' : '+'}${Math.abs(r).toFixed(digits)}`;
}

// ── top bar ────────────────────────────────────────────────────────────────

type KpiId = 'sla' | 'uptime' | 'csat' | 'board' | 'queue' | 'growth';

/** Game days per real minute at 1× (1 day = 6 s). */
const DAYS_PER_MIN = 60 / TIME.secondsPerDay;

export function TopBar({ ctx, onSettings }: { ctx: Ctx; onSettings: () => void }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const cal = calendar(s.day);
  const t = s.qbr.targets;
  const net = r.incomePerDay - r.expensePerDay;
  const [open, setOpen] = useState<KpiId | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.('.kpis, .company')) setOpen(null);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  const chip = (id: KpiId, label: string, value: string, goal: string, status: 'ok' | 'warn' | 'bad', arrow: string, arrowTip: string) => (
    <div class="chip-wrap">
      <button
        class={`chip ${status} ${open === id ? 'open' : ''}`}
        data-kpi={id}
        aria-expanded={open === id}
        onClick={() => {
          ctx.sfx.click();
          setOpen(open === id ? null : id);
        }}
      >
        <span class="chip-label">
          {label} <span class="chip-goal">{goal}</span>
        </span>
        <span class="chip-value">
          {value}
          {arrow && (
            <span class="heading" title={arrowTip}>
              {' '}
              {arrow}
            </span>
          )}
        </span>
      </button>
      {open === id && <KpiDetail ctx={ctx} id={id} onClose={() => setOpen(null)} />}
    </div>
  );
  const speeds: [number, string][] = [[0, '❚❚'], [1, '1×'], [2, '2×'], [3, '3×']];
  const slaArrow = heading(s.kpi.sla, r.slaInstant, 0.01);
  const csatArrow = heading(s.kpi.csat, r.csatTarget, 0.5);
  const upArrow = s.outage.remaining > 0 ? '↘' : s.kpi.uptime < 0.999 ? '↗' : '';
  const sweepSoon = r.overCap > 0 && r.daysToQuarterEnd <= 20;
  return (
    <header class="topbar">
      <div class="company chip-wrap">
        <div class="company-name">{s.company.name}</div>
        <div class="company-sub">
          <button
            class={`growth-link ${open === 'growth' ? 'open' : ''} ${r.growthPerDay < 0 ? 'bad' : ''}`}
            data-kpi="growth"
            aria-expanded={open === 'growth'}
            title="Why is the company growing this fast? Click for the breakdown."
            onClick={() => {
              ctx.sfx.click();
              setOpen(open === 'growth' ? null : 'growth');
            }}
          >
            {Math.floor(s.company.headcount)} employees <span class="heading">{signed(r.growthPerDay * DAYS_PER_MIN, 1)}/min</span>
          </button>{' '}
          ·{' '}
          <Tip tip="Employees are your users: they file the tickets. IT is you plus your techs, and isn't counted in the company headcount.">
            <span class="it-on-dark">{s.techs.length + 1} in IT</span>
          </Tip>{' '}
          · Y{cal.year} Q{cal.quarter} · day {cal.dayOfQuarter}
        </div>
        {open === 'growth' && <KpiDetail ctx={ctx} id="growth" onClose={() => setOpen(null)} />}
      </div>
      <div class="kpis">
        {chip('sla', 'SLA', pct(s.kpi.sla), `goal ${pct(t.sla)}`, tone(s.kpi.sla >= t.sla, s.kpi.sla >= t.sla - 0.15), slaArrow, `Heading to ${pct(r.slaInstant)}`)}
        {chip('uptime', 'Uptime', pct(s.kpi.uptime, 1), `goal ${pct(t.uptime, 0)}`, tone(s.kpi.uptime >= t.uptime, s.kpi.uptime >= t.uptime - 0.02), upArrow, s.outage.remaining > 0 ? 'Falling: outage' : 'Recovering')}
        {chip('csat', 'CSAT', num(s.kpi.csat, 0), `goal ${t.csat}`, tone(s.kpi.csat >= t.csat, s.kpi.csat >= t.csat - 10), csatArrow, `Heading to ${Math.round(r.csatTarget)}`)}
        {chip('board', 'Board', num(s.confidence, 0), `×${s.confidenceMult.toFixed(2)}`, tone(s.confidence >= 60, s.confidence >= 35), '', '')}
        {chip('queue', 'Queue', `${Math.round(s.backlog)} open`, `${num(r.inflowPerDay)}/d in`, tone(s.backlog < 4, s.backlog < 12), heading(0, r.inflowPerDay - r.capacityPerDay, 0.05) === '↗' ? '↗' : '', 'Growing: more in than out')}
      </div>
      <div class="right">
        <Tip
          tip={`IT budget. Income ${money(r.incomePerDay)}/day (${pct(TIER1.itShare)} of revenue × board multiplier) − costs ${money(r.expensePerDay)}/day.\n\nUse it or lose it: at quarter end (${Math.ceil(r.daysToQuarterEnd)} days) Finance takes back anything over ${money(r.carryoverCap)}.`}
          class="budget"
        >
          <span class={`budget-value ${s.budget < 0 ? 'bad' : ''}`}>{money(s.budget)}</span>
          <span class={`budget-rate ${net < 0 ? 'bad' : 'ok'}`}>
            {money(net, true)}/day
            {sweepSoon && <span class="warn"> · {money(r.overCap)} over cap</span>}
          </span>
        </Tip>
        <div class="speed" role="group" aria-label="Game speed">
          {speeds.map(([v, label]) => (
            <button
              class={s.speed === v ? 'on' : ''}
              title={v === 0 ? 'Pause (Space)' : `Speed ${label} (${v})`}
              onClick={() => {
                ctx.sfx.click();
                ctx.game.command({ type: 'setSpeed', speed: v });
                ctx.refresh();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button class="icon-btn" title="Settings" onClick={onSettings}>
          ⚙
        </button>
      </div>
    </header>
  );
}

/** "Why did this number move?" One popover per KPI, built from the sim's own numbers. */
function KpiDetail({ ctx, id, onClose }: { ctx: Ctx; id: KpiId; onClose: () => void }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const t = s.qbr.targets;
  const gap = r.inflowPerDay - r.capacityPerDay;
  const flow = (
    <table class="breakdown">
      <tbody>
        <tr>
          <td>Tickets in</td>
          <td>{num(r.inflowPerDay)}/day</td>
        </tr>
        <tr>
          <td>Team capacity</td>
          <td>{num(r.staffCapacity)}/day</td>
        </tr>
        {r.projectActive && (
          <tr class="minus">
            <td>− project work</td>
            <td>{num(r.projectCapacity)}</td>
          </tr>
        )}
        {r.requestActive && (
          <tr class="minus">
            <td>− department request</td>
            <td>{num(r.requestCapacity)}</td>
          </tr>
        )}
        <tr class="minus">
          <td>− upkeep ({Math.round(s.apps)} apps)</td>
          <td>{num(r.upkeepDone)}</td>
        </tr>
        <tr class="sum">
          <td>Tickets out</td>
          <td>{num(r.capacityPerDay)}/day</td>
        </tr>
      </tbody>
    </table>
  );
  let body: ComponentChildren;
  if (id === 'sla') {
    body = (
      <>
        <h4>SLA: share of tickets fixed within a work-day</h4>
        <p>
          Now <b>{pct(s.kpi.sla)}</b>, heading to <b>{pct(r.slaInstant)}</b>. It drifts there over a few days rather than jumping.
        </p>
        <p>
          It's set by how long tickets wait: <b>{waitText(r.waitDays)}</b> on average ({Math.round(s.backlog)} open ÷ {num(r.capacityPerDay)} fixed per day). A one-day wait gives 50%; shorter waits push it towards 100%.
        </p>
        {flow}
        <p class={gap > 0 ? 'bad' : 'ok'}>{gap > 0.05 ? `The queue grows by ${num(gap)} a day.` : 'Out ≥ in: the queue is draining.'}</p>
        <p class="muted">To raise it: more people or better desks (out ↑), automation projects (in ↓, upkeep ↓), or fix tickets by hand. Board goal {pct(t.sla)}; it rises when you hit it.</p>
      </>
    );
  } else if (id === 'csat') {
    const sum = r.csatParts.reduce((a, p) => a + p.value, 0);
    body = (
      <>
        <h4>CSAT: how your users feel about IT (0–100)</h4>
        <p>
          Now <b>{Math.round(s.kpi.csat)}</b>, heading to <b>{Math.round(r.csatTarget)}</b>. It drifts there over about a week.
        </p>
        <table class="breakdown">
          <tbody>
            {r.csatParts.filter((p) => Math.abs(p.value) >= 0.5 || p.label === 'Baseline').map((p) => (
              <tr class={p.value < -0.5 ? 'minus' : ''}>
                <td>{p.label}</td>
                <td>{signed(p.value)}</td>
              </tr>
            ))}
            <tr class="sum">
              <td>Heading to{sum > 100 ? ' (max 100)' : sum < 0 ? ' (min 0)' : ''}</td>
              <td>{Math.round(r.csatTarget)}</td>
            </tr>
          </tbody>
        </table>
        <p class="muted">The big lever is SLA: every 10 points of SLA is worth 6 points of CSAT. Board goal {t.csat}.</p>
      </>
    );
  } else if (id === 'uptime') {
    const perQuarter = 1 - Math.exp(-r.hazardPerDay * 90);
    body = (
      <>
        <h4>Uptime: availability over roughly the last 30 days</h4>
        <p>
          Now <b>{pct(s.kpi.uptime, 1)}</b>. {s.outage.remaining > 0 ? 'Falling: there is an outage right now.' : 'Recovering towards 100% while nothing is down.'}
        </p>
        <p>
          Chance of an outage this quarter: <b>{pct(Math.min(0.99, perQuarter))}</b>. It rises with server load ({pct(r.infraUtil)}; steeply above 80%) and tech debt ({pct(s.techDebt)}).
        </p>
        <p class="muted">Outages so far: {s.outage.count}. Board goal {pct(t.uptime, 1)}.</p>
      </>
    );
  } else if (id === 'board') {
    body = (
      <>
        <h4>Board confidence (0–100)</h4>
        <p>
          Sets your income multiplier: <b>×{s.confidenceMult.toFixed(2)}</b> this quarter (from ×0.70 at 0 to ×1.30 at 100).
        </p>
        <p>
          It moves at each board review (in {Math.ceil(r.daysToQuarterEnd)} days): +6 per target met, −7 per target missed if you're honest. It also drops every day your budget is negative. Goals add a little.
        </p>
      </>
    );
  } else if (id === 'growth') {
    const H = s.company.headcount;
    const next = H < TIER1.securityActHeadcount ? TIER1.securityActHeadcount : H < TIER1.milestoneHeadcount ? TIER1.milestoneHeadcount : 0;
    const eta = next && r.growthPerDay > 0 ? (next - H) / r.growthPerDay / DAYS_PER_MIN : 0;
    const serviceMaxed = r.health > 0 && r.growthParts[1].note === 'maxed out';
    body = (
      <>
        <h4>Company growth: why headcount moves</h4>
        <p>
          <b>{Math.floor(H)}</b> employees, {r.growthPerDay >= 0 ? 'growing' : 'shrinking'} <b>{signed(r.growthPerDay * DAYS_PER_MIN, 1)}/min</b> at 1× ({signed(r.growthPerDay, 2)}/day).
        </p>
        {r.health >= 0 ? (
          <table class="breakdown">
            <tbody>
              {r.growthParts.map((g) => (
                <tr class={g.label === 'Business enablement' ? 'highlight' : ''}>
                  <td>
                    {g.label} {g.note && <span class="muted small">· {g.note}</span>}
                  </td>
                  <td>{g.value}</td>
                </tr>
              ))}
              <tr class="sum">
                <td>× {Math.floor(H)} employees</td>
                <td>{signed(r.growthPerDay, 2)}/day</td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p class="bad">The company is shrinking: blocked tickets{s.outage.remaining > 0 ? ' and an outage' : ''} are costing people their productivity. Fix the queue first.</p>
        )}
        {eta > 0 && (
          <p>
            {next === TIER1.milestoneHeadcount ? 'Series A' : 'The security act'} ({next}) in about <b>{eta < 1 ? 'under a minute' : `${Math.round(eta)} min`}</b> at this rate.
          </p>
        )}
        <p class="muted">
          {serviceMaxed
            ? 'IT service is already maxed out. To grow faster, deliver department requests (right side): each one raises the enablement multiplier for good.'
            : 'Good service (short queue, no outages, happy users) raises the IT service factor. Delivered department requests raise enablement for good.'}
        </p>
      </>
    );
  } else {
    body = (
      <>
        <h4>The ticket queue</h4>
        <p>
          <b>{Math.round(s.backlog)}</b> open. People file tickets ({num(r.inflowPerDay - r.onboardingPerDay)}/day) and every new hire needs setting up ({num(r.onboardingPerDay)}/day).
        </p>
        {flow}
        <p class={gap > 0 ? 'bad' : 'ok'}>{gap > 0.05 ? `More in than out: the queue grows ${num(gap)} a day.` : 'Out ≥ in: the queue is draining.'}</p>
      </>
    );
  }
  return (
    <div class={`kpi-detail panel ${id === 'growth' ? 'anchor-start' : ''}`} role="dialog" data-detail={id}>
      <button class="icon-btn close" title="Close" onClick={onClose}>
        ✕
      </button>
      {body}
    </div>
  );
}

// ── advisor + goals ────────────────────────────────────────────────────────

export function runAdvice(ctx: Ctx, a: AdviceAction): void {
  switch (a.kind) {
    case 'slot':
      ctx.showSlot(a.slot);
      return;
    case 'project':
      ctx.showProject(a.id);
      return;
    case 'request':
      ctx.flash(`req-${a.uid}`);
      return;
    case 'expand':
      ctx.flash('expand-it');
      return;
    case 'letGo':
      ctx.sfx.click();
      ctx.game.command({ type: 'letGo' });
      break;
    case 'hire':
      ctx.sfx.click();
      ctx.game.command({ type: 'hire' });
      break;
    case 'contract':
      ctx.sfx.click();
      ctx.game.command({ type: 'contract' });
      break;
    case 'fix':
      ctx.game.command({ type: 'personalFix' });
      break;
  }
  ctx.refresh();
}

/** The one thing to look at right now. */
export function AdvisorBar({ ctx }: { ctx: Ctx }) {
  const list = advise(ctx.game.state, ctx.game.rates);
  const top: Advice = list[0];
  const more = list.filter((a) => a.tone !== 'ok' && a !== top).length;
  const icon = top.tone === 'bad' ? '!' : top.tone === 'warn' ? '▲' : top.tone === 'info' ? 'i' : '✓';
  return (
    <div class={`advisor ${top.tone}`} data-advice={top.id}>
      <span class="advisor-icon">{icon}</span>
      <span class="advisor-text">{top.text}</span>
      {top.action && (
        <button class="btn small" onClick={() => runAdvice(ctx, top.action!)}>
          {top.action.label}
        </button>
      )}
      {more > 0 && (
        <Tip tip={list.filter((a) => a.tone !== 'ok' && a !== top).map((a) => `• ${a.text}`).join('\n')} class="advisor-more">
          +{more} more
        </Tip>
      )}
    </div>
  );
}

export function GoalsPanel({ ctx }: { ctx: Ctx }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const goals = openGoals(s, 3);
  const done = GOALS.filter((g) => s.flags[`g_${g.id}`]).length;
  return (
    <section class="panel goals">
      <h3>
        Goals <span class="muted">· {done}/{GOALS.length} done</span>
      </h3>
      {goals.length === 0 && <div class="muted small">Every goal done. The board is, briefly, speechless.</div>}
      <ol>
        {goals.map((g, i) => {
          const p = g.progress?.(s, r);
          return (
            <li class={i === 0 ? 'current' : ''} data-goal={g.id}>
              <div class="goal-text">{g.text}</div>
              {i === 0 && <div class="muted small">{g.hint}</div>}
              {p && g.id !== 'upkeep' && <Bar value={p[0]} max={p[1]} tone="ok" />}
              {p && g.id === 'upkeep' && (
                <div class="muted small">
                  Now {p[0]}% · goal under {p[1]}%
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Department requests (D39): the business asking IT for things. Delivering them grows the company. */
export function RequestsPanel({ ctx }: { ctx: Ctx }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const open = s.requests.open;
  if (!open.length) return null;
  const active = activeRequest(s);
  const cmd = (c: Parameters<typeof ctx.game.command>[0]) => {
    ctx.sfx.click();
    ctx.game.command(c);
    ctx.refresh();
  };
  return (
    <section class="panel requests">
      <h3>
        Requests{' '}
        <span class="muted">
          · {s.requests.delivered.length} delivered · growth ×{(1 + r.enablement).toFixed(2)}
        </span>
      </h3>
      {active && <div class="muted small">One at a time: it takes {pct(TIER1.requestShare)} of your own team's time while it runs.</div>}
      {open.map((q) => {
        const t = REQUEST[q.id];
        const isActive = active?.uid === q.uid;
        const err = canStartRequest(s, q.uid);
        const missing = missingControls(s, q);
        const left = q.expires - s.day;
        return (
          <div class={`request ${isActive ? 'active' : ''} ${missing.length ? 'blocked' : ''}`} id={`req-${q.uid}`} data-request={q.id}>
            <Tip tip={`${t.desc}\n\nReal world: ${t.realWorld}`}>
              <div class="request-name">
                <span class="dept">{t.dept}</span> {t.name}
              </div>
            </Tip>
            <div class="small">
              <b class="ok">growth +{pct(t.boost)}</b> · {t.apps ? `+${t.apps} app${t.apps === 1 ? '' : 's'}` : 'no new apps'}
              {!isActive && (
                <Tip tip={`If you haven't started it by then, ${t.dept} buys its own tool: +${t.shadowApps} apps you didn't choose, none of the growth, board −${-TIER1.requestLapseConfidence}.`}>
                  <span class={left < 10 ? 'warn' : 'muted'}> · lapses in {Math.max(0, Math.ceil(left))} days</span>
                </Tip>
              )}
            </div>
            {isActive && <Bar value={q.progress} max={t.effort} tone="ok" />}
            {!isActive && missing.length > 0 && (
              <div class="hint">
                Their security questionnaire needs:{' '}
                {missing.map((c, i) => (
                  <>
                    {i > 0 && ', '}
                    <button class="link" onClick={() => ctx.showProject(PROJECTS.find((p) => p.effects.control === c)?.id ?? '')}>
                      {controlName(c)}
                    </button>
                  </>
                ))}
              </div>
            )}
            {!isActive && (
              <div class="row">
                <button class="btn small" disabled={!!err} title={err ?? ''} onClick={() => cmd({ type: 'startRequest', uid: q.uid })}>
                  Start · {money(q.cost)} · {t.effort} staff-days
                </button>
                <button
                  class="link small"
                  title={`Say no. They'll buy their own: +${t.shadowApps} unmanaged apps, board −${-TIER1.requestDeclineConfidence}.`}
                  onClick={() => cmd({ type: 'declineRequest', uid: q.uid })}
                >
                  Decline
                </button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

// ── left panel: the department ─────────────────────────────────────────────
// The panel is a summary: one line per thing that can go wrong, coloured by how it is doing.
// The detail behind each line opens beside the panel (a "drill-down"), so the panel itself
// never needs to scroll.

const CONTROL_LABEL: Record<SecurityControl, string> = {
  mfa: 'MFA',
  backups: 'Tested backups',
  patching: 'Patch management',
  sso: 'Single sign-on',
  training: 'Phishing training',
};

type DrillId = 'tickets' | 'upkeep' | 'systems' | 'security' | 'projects';
const DRILL_TITLE: Record<DrillId, string> = {
  tickets: 'Tickets: in, out and waiting',
  upkeep: 'Maintenance: keeping the systems running',
  systems: 'Systems',
  security: 'Security',
  projects: 'Projects',
};

// Which drill-down is open, and where its row was when it opened. Module-level so the advisor's
// "show me this project" can open the project list from outside the panel.
let drillOpen: DrillId | null = null;
let drillAnchor = 66;

export function openDrill(id: DrillId): void {
  drillOpen = id;
}

type Tone = 'ok' | 'warn' | 'bad' | 'neutral';

/** One summary line: label, a meter, the number, and a chevron that opens the detail. */
function OpRow(props: { id: DrillId; label: string; value: ComponentChildren; tone: Tone; bar?: number; marker?: number; tip: string; onToggle: (id: DrillId, top: number) => void }) {
  const open = drillOpen === props.id;
  return (
    <button
      class={`op-row ${props.tone} ${open ? 'open' : ''}`}
      data-drill-row={props.id}
      title={open ? undefined : props.tip}
      aria-expanded={open}
      onClick={(e) => props.onToggle(props.id, (e.currentTarget as HTMLElement).getBoundingClientRect().top)}
    >
      <span class="op-label">{props.label}</span>
      {props.bar !== undefined ? <Bar value={props.bar} tone={props.tone} marker={props.marker} /> : <span />}
      <span class="op-value">{props.value}</span>
      <span class="op-chev" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

export function LeftPanel({ ctx }: { ctx: Ctx }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const [, force] = useState(0);
  const drillRef = useRef<HTMLDivElement>(null);
  const hireErr = canHire(s);
  const contractErr = canContract(s);
  const expandErr = canExpand(s);
  const baseDesksFull = TIER1_SLOTS.filter((x) => x.type === 'it_desk' && !x.requires).every((x) => s.slots[x.id]);
  const freeDeskSlot = TIER1_SLOTS.find((x) => x.type === 'it_desk' && !s.slots[x.id] && (!x.requires || s.flags[x.requires]));
  const cmd = (c: Parameters<typeof ctx.game.command>[0]) => {
    ctx.sfx.click();
    ctx.game.command(c);
    ctx.refresh();
  };
  const toggle = (id: DrillId, top: number) => {
    ctx.sfx.click();
    drillAnchor = top;
    drillOpen = drillOpen === id ? null : id;
    force((n) => n + 1);
  };
  const close = () => {
    drillOpen = null;
    force((n) => n + 1);
  };

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (drillOpen && !(e.target as Element | null)?.closest?.('.drill, .op-row')) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drillOpen) close();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  // Keep the drill-down level with its row, but always on screen.
  useLayoutEffect(() => {
    const el = drillRef.current;
    if (!el) return;
    const top = Math.max(66, Math.min(drillAnchor - 34, window.innerHeight - 8 - el.offsetHeight));
    el.style.top = `${top}px`;
  });

  // Two separate questions (Op5). "Are tickets getting fixed?" is tickets in ÷ the time kept for
  // tickets. "Is the upkeep getting done?" is its own number: a team can clear every ticket and
  // still skip most of its maintenance.
  const ticketLoad = r.inflowPerDay / r.capacityPerDay;
  const ticketTone: Tone = ticketLoad < 0.85 ? 'ok' : ticketLoad < 1 ? 'warn' : 'bad';
  const upkeepShareDone = r.upkeepDemand > 0.01 ? r.upkeepDone / r.upkeepDemand : 1;
  const skipping = r.upkeepDeferred > 0.05;
  const upkeepTone: Tone = skipping ? 'bad' : r.upkeepShare > 0.35 ? 'warn' : 'ok';
  const serverTone: Tone = r.infraUtil < 0.8 ? 'ok' : r.infraUtil < 1 ? 'warn' : 'bad';
  const postureTone: Tone = r.posture >= 60 ? 'ok' : r.posture >= 35 ? 'warn' : 'bad';
  const outage = s.outage.remaining > 0;
  const controls = r.mods.controls;
  const active = s.activeProject ? PROJECT[s.activeProject] : null;
  const projectsDone = PROJECTS.filter((p) => s.projects[p.id].done).length;
  const projectsReady = PROJECTS.filter((p) => !s.projects[p.id].done && s.activeProject !== p.id && !canStartProject(s, p.id)).length;
  const meetingsLine = r.meetings > 0.995 ? 'No standing meetings yet' : `Meetings eat ${pct(1 - r.meetings)}`;

  return (
    <>
      <aside class="panel left">
        <section>
          <h3>You · IT Manager</h3>
          <div class="row">
            <Tip tip="Focus: personal fixes. Regenerates 1 per day. Click a red/amber ! bubble in the office, or use the button.">
              <span class="pips">
                {Array.from({ length: TIER1.focusMax }, (_, i) => (
                  <i class={i < Math.floor(s.focus) ? 'on' : ''} />
                ))}
              </span>
            </Tip>
            <button class="btn small" disabled={s.focus < 1 || s.backlog < 0.5} onClick={() => cmd({ type: 'personalFix' })}>
              Fix a ticket
            </button>
          </div>
          <Tip tip="As the company grows, meetings eat your ticket time. Your passive throughput shrinks: hire, or automate.">
            <div class="muted small you-note">
              {meetingsLine} · you clear {num(r.playerCapacity)}/day
            </div>
          </Tip>
        </section>

        <section>
          <h3>
            Your IT team <span class="muted">· Service Desk · {s.techs.length} tech{s.techs.length === 1 ? '' : 's'}</span>
          </h3>
          {s.techs.length === 0 && <div class="muted small">Just you. Each tech clears ~{TIER1.techTicketsPerDay}/day and needs a desk.</div>}
          <ul class="staff">
            {s.techs.map((t) => (
              <li>
                <span class="dot" /> {t.name}
              </li>
            ))}
            {s.contractors.map((c) => (
              <li class="contractor" data-tip={`Contractor: ${Math.ceil(c.until - s.day)} days left`}>
                <span class="dot hollow" /> {c.name} <span class="muted small">· {Math.ceil(c.until - s.day)}d</span>
              </li>
            ))}
          </ul>
          <div class="row">
            <button class="btn" disabled={!!hireErr} title={hireErr ?? ''} onClick={() => cmd({ type: 'hire' })}>
              Hire tech · {money(TIER1.hireFee)} + {money(TIER1.techSalaryPerDay)}/day
            </button>
          </div>
          {hireErr && (
            <div class="hint">
              {hireErr}{' '}
              {hireErr.startsWith('No free desk') && freeDeskSlot && (
                <button class="link" onClick={() => ctx.showSlot(freeDeskSlot.id)}>
                  Show me →
                </button>
              )}
              {hireErr.startsWith('No free desk') && !freeDeskSlot && !s.flags.annex && 'The IT area is full: expand it below.'}
            </div>
          )}
          {baseDesksFull && !s.flags.annex && (
            <div class="expand" id="expand-it">
              <Tip tip="Facilities offers the corner between the corridor and the server closet: three more IT desk slots. You still buy the desks.">
                <button class="btn small" disabled={!!expandErr} title={expandErr ?? ''} onClick={() => cmd({ type: 'expand' })}>
                  Expand the IT area (+3 desk slots) · {money(TIER1.annexCost)}
                </button>
              </Tip>
            </div>
          )}
          <div class="links">
            <Tip tip={`A remote contractor (an MSP) for ${TIER1.contractorDays} days: +${TIER1.contractorTicketsPerDay} tickets/day, no desk needed, no burnout. Costs ~1.8× a tech. Up to ${TIER1.contractorMax} at once.`}>
              <button class="link" disabled={!!contractErr} title={contractErr ?? ''} onClick={() => cmd({ type: 'contract' })}>
                Contractor · {money(TIER1.contractorPerDay)}/day →
              </button>
            </Tip>
            {s.techs.length > 0 && (
              <button class="link" onClick={() => cmd({ type: 'letGo' })}>
                Let someone go…
              </button>
            )}
          </div>
          <Tip
            tip={`Burnout follows everything asked of the team, tickets plus maintenance, against its time: now ${pct(r.utilization)}. It rises above 85% and recovers below 70%. Above 80 burnout, people quit.`}
          >
            <div class="kv">
              <span>Burnout</span>
              <Bar value={s.burnout} max={100} tone={s.burnout < 50 ? 'ok' : s.burnout < 80 ? 'warn' : 'bad'} />
            </div>
          </Tip>
        </section>

        <section class="ops">
          <h3>Operations</h3>
          <OpRow
            id="tickets"
            label="Tickets"
            tone={ticketTone}
            bar={ticketLoad / 1.2}
            marker={0.85 / 1.2}
            value={pct(Math.min(9.99, ticketLoad))}
            tip={`Ticket load: ${num(r.inflowPerDay)} in per day ÷ ${num(r.capacityPerDay)} the team can fix. The marker is 85%: above it, waits grow fast. This is the number behind SLA.`}
            onToggle={toggle}
          />
          <OpRow
            id="upkeep"
            label="Upkeep"
            tone={upkeepTone}
            bar={upkeepShareDone}
            value={skipping ? `${pct(upkeepShareDone)} done` : 'all done'}
            tip={`Maintenance the systems need: ${num(r.upkeepDemand)}/day. Done: ${num(r.upkeepDone)}. Skipped: ${num(r.upkeepDeferred)}. Skipped maintenance becomes tech debt; it doesn't slow tickets down today.`}
            onToggle={toggle}
          />
          {skipping && <div class="hint bad op-note">Skipping {num(r.upkeepDeferred)}/day: it becomes tech debt.</div>}
          <OpRow
            id="systems"
            label="Servers"
            tone={outage ? 'bad' : serverTone}
            bar={r.infraUtil / 1.2}
            marker={0.8 / 1.2}
            value={`${Math.floor(s.company.headcount)} / ${r.infraUsers}`}
            tip="Users your servers carry, against what they can carry. Above ~80%, outage risk climbs steeply. Add rack hardware in the server closet."
            onToggle={toggle}
          />
          {outage && <div class="alert">OUTAGE · {s.outage.remaining < 0.05 ? 'restoring…' : `~${waitText(s.outage.remaining)} to restore`}</div>}
          {r.securityActive ? (
            <OpRow
              id="security"
              label="Security"
              tone={postureTone}
              bar={r.posture / 100}
              value={`${Math.round(r.posture)} / 100`}
              tip="Posture: how much your controls cut the incident rate compared with having none. Skipped maintenance (unpatched systems) drags it down."
              onToggle={toggle}
            />
          ) : (
            <OpRow id="security" label="Security" tone="neutral" value={<span class="muted">not yet</span>} tip={`Nobody targets a ${Math.floor(s.company.headcount)}-person startup. Things change at ${TIER1.securityActHeadcount} employees.`} onToggle={toggle} />
          )}
          {r.securityActive && s.security.ask >= 0 && (
            <Tip tip="Your cyber insurer's renewal questionnaire, relayed by the board. Each board review checks it: met +6 confidence, missed −7. Meet it and next year's list is longer.">
              <div class="board-ask" id="board-ask">
                <div class="small">
                  Board checks at the review in <b>{Math.max(0, Math.ceil(s.security.askDue - s.day))} days</b>:
                </div>
                <div class="small">
                  {TIER1.boardAsks[s.security.ask].map((c) => (
                    <span class={controls[c] ? 'ok' : 'bad'}>
                      {controls[c] ? '✓' : '✗'} {CONTROL_LABEL[c]}{' '}
                    </span>
                  ))}
                </div>
              </div>
            </Tip>
          )}
        </section>

        <section class="ops">
          <h3>
            Projects <span class="muted">· automation {s.automation}%</span>
          </h3>
          {active && (
            <div class="project active" data-active-project={active.id}>
              <div class="project-name">
                {active.name} <span class={`kind ${active.kind}`}>{active.kind}</span>
              </div>
              <Bar value={s.projects[active.id].progress} max={active.effort} tone="ok" />
              <div class="muted small">Takes {pct(TIER1.projectShare)} of your team's time.</div>
            </div>
          )}
          <OpRow
            id="projects"
            label={active ? 'All projects' : 'Nothing running'}
            tone="neutral"
            value={`${projectsDone}/${PROJECTS.length} done${projectsReady ? ` · ${projectsReady} ready` : ''}`}
            tip="Projects cost staff time while they run, then save it for good. One at a time."
            onToggle={toggle}
          />
        </section>
      </aside>

      {drillOpen && (
        <div class="panel drill" role="dialog" aria-label={DRILL_TITLE[drillOpen]} data-drill={drillOpen} ref={drillRef} style={{ top: `${Math.max(66, drillAnchor - 34)}px` }}>
          <div class="drill-head">
            <h3>{DRILL_TITLE[drillOpen]}</h3>
            <button class="icon-btn" title="Close" onClick={close}>
              ✕
            </button>
          </div>
          {drillOpen === 'tickets' && <TicketsDrill ctx={ctx} ticketLoad={ticketLoad} tone={ticketTone} />}
          {drillOpen === 'upkeep' && <UpkeepDrill ctx={ctx} done={upkeepShareDone} tone={upkeepTone} />}
          {drillOpen === 'systems' && <SystemsDrill ctx={ctx} tone={serverTone} />}
          {drillOpen === 'security' && <SecurityDrill ctx={ctx} />}
          {drillOpen === 'projects' && <ProjectsDrill ctx={ctx} cmd={cmd} />}
        </div>
      )}
    </>
  );
}

function TicketsDrill({ ctx, ticketLoad, tone }: { ctx: Ctx; ticketLoad: number; tone: Tone }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  return (
    <>
      <table class="breakdown">
        <tbody>
          <tr>
            <td>Team capacity</td>
            <td>{num(r.staffCapacity)}/day</td>
          </tr>
          {r.projectActive && (
            <tr class="minus">
              <td>− project</td>
              <td>{num(r.projectCapacity)}</td>
            </tr>
          )}
          {r.requestActive && (
            <tr class="minus">
              <td>− department request</td>
              <td>{num(r.requestCapacity)}</td>
            </tr>
          )}
          <tr class="minus">
            <td>− maintenance done</td>
            <td>{num(r.upkeepDone)}</td>
          </tr>
          <tr class="sum">
            <td>Left for tickets</td>
            <td>{num(r.capacityPerDay)}/day</td>
          </tr>
          <tr>
            <td>Tickets in</td>
            <td>{num(r.inflowPerDay)}/day</td>
          </tr>
        </tbody>
      </table>
      <div class="kv">
        <span>Ticket load</span>
        <Bar value={ticketLoad} max={1.2} marker={0.85 / 1.2} tone={tone} />
      </div>
      <div class="kv">
        <span>Now</span>
        <b class={tone === 'ok' ? '' : tone}>{pct(ticketLoad)}</b>
      </div>
      <div class="kv">
        <span>Open</span>
        <b>{Math.round(s.backlog)}</b>
      </div>
      <div class="kv">
        <span>Avg wait</span>
        <b>{waitText(r.waitDays)}</b>
      </div>
      <p class="muted small">
        Ticket load is tickets in ÷ what's left for tickets. It decides waits, and waits decide SLA. Above the 85% marker, waits grow fast.
      </p>
      <p class="muted small">
        Maintenance is counted separately (see Upkeep). All demand on the team, tickets plus maintenance, is <b class={r.utilization > 1 ? 'bad' : r.utilization > 0.85 ? 'warn' : ''}>{pct(r.utilization)}</b> of its time: that is what drives burnout.
      </p>
    </>
  );
}

function UpkeepDrill({ ctx, done, tone }: { ctx: Ctx; done: number; tone: Tone }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const skipping = r.upkeepDeferred > 0.05;
  return (
    <>
      <table class="breakdown">
        <tbody>
          <tr>
            <td>Needed ({Math.round(s.apps)} apps)</td>
            <td>{num(r.upkeepDemand)}/day</td>
          </tr>
          <tr class="minus">
            <td>Done</td>
            <td>{num(r.upkeepDone)}</td>
          </tr>
          <tr class={`sum ${skipping ? 'bad' : ''}`}>
            <td>Skipped</td>
            <td>{num(r.upkeepDeferred)}/day</td>
          </tr>
        </tbody>
      </table>
      <div class="kv">
        <span>Done</span>
        <Bar value={done} tone={tone} />
      </div>
      <div class="kv">
        <span>Tech debt</span>
        <b class={s.techDebt > 0.3 ? 'bad' : s.techDebt > 0.15 ? 'warn' : ''}>{pct(s.techDebt)}</b>
      </div>
      <p class="muted small">
        Patching, accounts, licences, renewals. It grows with the square of the app count, because every system has to work with the others. Every new hire brings more apps.
      </p>
      <p class="muted small">
        Maintenance takes at most {pct(TIER1.upkeepMaxShare)} of the team's time; the rest is kept for tickets. So a swamped team still fixes tickets on time, and the maintenance it can't reach is skipped.
      </p>
      <p class={skipping ? 'bad small' : 'ok small'}>
        {skipping
          ? 'Skipped maintenance turns into tech debt: more tickets, more outages, weaker security. Automation and consolidation projects cut what is needed.'
          : 'Nothing is being skipped.'}
      </p>
    </>
  );
}

function SystemsDrill({ ctx, tone }: { ctx: Ctx; tone: Tone }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const perQuarter = 1 - Math.exp(-r.hazardPerDay * 90);
  return (
    <>
      <Tip tip="Users your servers can carry. Above ~80%, outage risk climbs steeply. Add rack hardware in the server closet.">
        <div class="kv">
          <span>Servers</span>
          <Bar value={r.infraUtil} max={1.2} marker={0.8 / 1.2} tone={tone} />
        </div>
      </Tip>
      <div class="kv">
        <span>Users</span>
        <b>
          {Math.floor(s.company.headcount)} / {r.infraUsers}
        </b>
      </div>
      <div class="kv">
        <span>Outage risk</span>
        <b class={perQuarter > 0.5 ? 'bad' : perQuarter > 0.25 ? 'warn' : ''}>{pct(Math.min(0.99, perQuarter))} this quarter</b>
      </div>
      <Tip tip="Apps and systems the company runs. Every new hire brings more (Okta's 2025 data: ~71 apps on average at companies under 2,000 people).">
        <div class="kv">
          <span>Apps</span>
          <b>{Math.round(s.apps)}</b>
        </div>
      </Tip>
      <Tip tip="Shortcuts compound: tech debt multiplies ticket volume, upkeep, outage risk and security incidents.">
        <div class="kv">
          <span>Tech debt</span>
          <b class={s.techDebt > 0.3 ? 'bad' : s.techDebt > 0.15 ? 'warn' : ''}>{pct(s.techDebt)}</b>
        </div>
      </Tip>
      <button class="link" onClick={() => ctx.showSlot(TIER1_SLOTS.find((x) => x.type === 'rack' && !s.slots[x.id])?.id ?? 'rack_1')}>
        Show the server closet →
      </button>
    </>
  );
}

function SecurityDrill({ ctx }: { ctx: Ctx }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  if (!r.securityActive) {
    return (
      <p class="muted small">
        Nobody targets a {Math.floor(s.company.headcount)}-person pet-food startup. Yet. Things change at {TIER1.securityActHeadcount} employees.
      </p>
    );
  }
  const perQuarter = r.incidentPerDay * 90;
  const controls = r.mods.controls;
  return (
    <div class="security">
      <Tip tip="Posture = how much your controls cut the incident rate compared with having none. Skipped upkeep (unpatched systems) drags it down.">
        <div class="kv">
          <span>Posture</span>
          <Bar value={r.posture} max={100} tone={r.posture >= 60 ? 'ok' : r.posture >= 35 ? 'warn' : 'bad'} />
        </div>
      </Tip>
      <div class="kv">
        <span>Expect</span>
        <b class={perQuarter > 1.5 ? 'bad' : perQuarter > 0.7 ? 'warn' : ''}>~{num(perQuarter)} incidents/quarter</b>
      </div>
      <div class="kv">
        <span>So far</span>
        <b>
          {s.security.incidents} incident{s.security.incidents === 1 ? '' : 's'}
        </b>
      </div>
      <ul class="controls">
        {(Object.keys(CONTROL_LABEL) as SecurityControl[]).map((c) => (
          <li class={controls[c] ? 'ok' : 'muted'}>
            {controls[c] ? '✓' : '·'} {CONTROL_LABEL[c]}
          </li>
        ))}
      </ul>
      <div class="small muted">Ransomware today: {controls.backups ? 'restore from backups, about a day down.' : 'no backups, so pay up or rebuild for days.'}</div>
    </div>
  );
}

function ProjectsDrill({ ctx, cmd }: { ctx: Ctx; cmd: (c: Parameters<Ctx['game']['command']>[0]) => void }) {
  const s = ctx.game.state;
  return (
    <>
      {PROJECTS.map((p) => {
        const st = s.projects[p.id];
        const active = s.activeProject === p.id;
        const err = canStartProject(s, p.id);
        const locked = !!p.requires && !s.projects[p.requires].done;
        if (st.done)
          return (
            <div class="project done compact" id={`proj-${p.id}`}>
              <Tip tip={`${p.desc}\n\n${p.flavor}`}>✓ {p.name}</Tip>
            </div>
          );
        if (locked)
          return (
            <div class="project locked compact" id={`proj-${p.id}`}>
              <Tip tip={`${p.desc}\n\nReal world: ${p.realWorld}`}>
                {p.name} <span class="muted small">· needs {PROJECT[p.requires!].name}</span>
              </Tip>
            </div>
          );
        return (
          <div class={`project ${active ? 'active' : ''} ${p.kind}`} id={`proj-${p.id}`}>
            <Tip tip={`${p.flavor}\n\nReal world: ${p.realWorld}`}>
              <div class="project-name">
                {p.name} <span class={`kind ${p.kind}`}>{p.kind}</span>
              </div>
            </Tip>
            <div class="muted small">{p.desc}</div>
            {active && <Bar value={st.progress} max={p.effort} tone="ok" />}
            {!active && (
              <button class="btn small" disabled={!!err} title={err ?? ''} onClick={() => cmd({ type: 'startProject', id: p.id })}>
                Start · {money(p.cost)} · {p.effort} staff-days
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}

// ── inspector ──────────────────────────────────────────────────────────────

const FLAVOR: Record<string, string> = {
  'The Printer': 'It is jammed. It is always jammed. It was jammed in the box.',
  '"The Server" (under your desk)': 'Runs email, files, the wiki and, somehow, the door badges. Carries ~30 users before it sounds like a jet engine.',
  'Whiteboard: the network diagram': 'A cloud with a question mark. Technically accurate.',
  'Laptops awaiting imaging': 'Each box is a new hire\'s first impression of IT.',
  'Desk fan ("cooling")': 'Pointed at the rack. Officially part of the cooling strategy.',
  'OUT OF ORDER sign': 'Laminated, because it gets used a lot.',
  'Fridge (passive-aggressive notes inside)': '"Whoever took my yoghurt: I have your IP address." That is not how IP addresses work.',
};

export function Inspector({ ctx, info, onClose }: { ctx: Ctx; info: PickInfo; onClose: () => void }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  let body: ComponentChildren = null;

  const slotId = info.ref && info.kind === 'slot' ? info.ref : null;
  const spec = slotId ? TIER1_SLOTS.find((x) => x.id === slotId) : undefined;
  if (spec) {
    const current = s.slots[spec.id];
    const options = SLOT_ITEMS.filter((i) => i.slotType === spec.type);
    body = (
      <>
        <div class="muted small">{current ? `Installed: ${ITEM[current].name}` : 'Empty slot'}</div>
        {current && <p class="flavor">{ITEM[current].flavor}</p>}
        <div class="options">
          {options.map((it) => {
            const err = canBuy(s, spec.id, it.id);
            const installed = current === it.id;
            return (
              <div class={`option ${installed ? 'installed' : ''}`}>
                <div class="option-head">
                  <b>{it.name}</b>
                  <span>{money(it.cost)}</span>
                </div>
                <div class="small">{it.desc}{it.opexPerDay ? ` Running cost ${money(it.opexPerDay)}/day.` : ''}</div>
                {!installed && (
                  <button
                    class="btn small"
                    disabled={!!err}
                    title={err ?? ''}
                    onClick={() => {
                      ctx.sfx.click();
                      ctx.game.command({ type: 'buyItem', slot: spec.id, item: it.id });
                      ctx.refresh();
                    }}
                  >
                    {current ? 'Upgrade' : 'Install'}
                  </button>
                )}
                {installed && <div class="small ok">Installed</div>}
                {!installed && err && err !== 'Not enough budget.' && <div class="hint">{err}</div>}
              </div>
            );
          })}
        </div>
      </>
    );
  } else if (info.kind === 'person') {
    const ticket = info.ref ? ctx.view.scene.hasTicket(info.ref) : false;
    const isYou = info.ref?.startsWith('player');
    body = isYou ? (
      <p class="flavor">
        You. Focus {Math.floor(s.focus)}/{TIER1.focusMax}. Meetings take {pct(1 - r.meetings)} of your day, and the calendar invites keep coming.
      </p>
    ) : info.role === 'it' ? (
      <p class="flavor">On your Service Desk. Works the ticket queue and walks over to fix things in person.</p>
    ) : (
      <p class="flavor">{ticket ? 'One of your users, with an open ticket. Click them to fix it yourself (costs 1 focus).' : 'One of your users. Working. Probably.'}</p>
    );
  } else {
    body = <p class="flavor">{FLAVOR[info.name] ?? 'Standard-issue office equipment. Beige, mostly.'}</p>;
  }

  return (
    <section class="panel inspector">
      <div class="inspector-head">
        <h3>
          {spec ? spec.label : info.name} <RoleTag role={info.role} />
        </h3>
        <button class="icon-btn" title="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      {body}
    </section>
  );
}

// ── chat ───────────────────────────────────────────────────────────────────

export function Chat({ ctx }: { ctx: Ctx }) {
  const msgs = ctx.game.state.chat.slice(-30).reverse();
  return (
    <section class="panel chat">
      <h3>
        <span class="muted">SlackOff</span> #it-help
      </h3>
      <ul>
        {msgs.map((m) => (
          <li class={`msg ${m.kind}`}>
            <i class="avatar" aria-hidden="true">
              {m.kind === 'system' ? '·' : m.kind === 'outage' ? '!' : m.from.replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase() || '#'}
            </i>
            <div class="msg-body">
              <b>{m.from}</b> <span>{m.text}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
