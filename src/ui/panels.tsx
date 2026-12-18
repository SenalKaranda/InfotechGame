import type { ComponentChildren } from 'preact';
import { TIER1, TIER1_SLOTS } from '../content/company';
import { SLOT_ITEMS, ITEM } from '../content/items';
import { PROJECTS } from '../content/projects';
import { calendar } from '../sim/state';
import { canBuy, canHire, canStartProject } from '../sim/step';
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

// ── top bar ────────────────────────────────────────────────────────────────

export function TopBar({ ctx, onSettings }: { ctx: Ctx; onSettings: () => void }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const cal = calendar(s.day);
  const t = s.qbr.targets;
  const net = r.incomePerDay - r.expensePerDay;
  const chip = (label: string, value: string, status: 'ok' | 'warn' | 'bad', tip: string) => (
    <Tip tip={tip} class={`chip ${status}`}>
      <span class="chip-label">{label}</span>
      <span class="chip-value">
        {status === 'ok' ? '▲' : status === 'warn' ? '■' : '▼'} {value}
      </span>
    </Tip>
  );
  const speeds: [number, string][] = [[0, '❚❚'], [1, '1×'], [2, '2×'], [3, '3×']];
  return (
    <header class="topbar">
      <div class="company">
        <div class="company-name">{s.company.name}</div>
        <Tip tip="Employees are your users: they file the tickets. IT is you plus your techs, and isn't counted in the company headcount.">
          <div class="company-sub">
            {Math.floor(s.company.headcount)} employees · <span class="it-on-dark">{s.techs.length + 1} in IT</span> · Y{cal.year} Q{cal.quarter} · day {cal.dayOfQuarter}
          </div>
        </Tip>
      </div>
      <div class="kpis">
        {chip('SLA', pct(s.kpi.sla), tone(s.kpi.sla >= t.sla, s.kpi.sla >= t.sla - 0.15), `Share of tickets resolved within the 1-day target. Board target: ${pct(t.sla)}. Comes from queue wait time (Little's law: wait = backlog ÷ throughput).`)}
        {chip('Uptime', pct(s.kpi.uptime, 1), tone(s.kpi.uptime >= t.uptime, s.kpi.uptime >= t.uptime - 0.02), `Rolling ~30-day availability. Board target: ${pct(t.uptime, 1)}. Outages also cause ticket storms.`)}
        {chip('CSAT', num(s.kpi.csat, 0), tone(s.kpi.csat >= t.csat, s.kpi.csat >= t.csat - 10), `User satisfaction with IT (0–100). Board target: ${t.csat}. Driven by SLA and uptime; tech debt adds friction.`)}
        {chip('Board', num(s.confidence, 0), tone(s.confidence >= 60, s.confidence >= 35), `Board confidence. Sets next quarter's budget multiplier (×${s.confidenceMult.toFixed(2)}). Changes at each QBR.`)}
        <Tip tip={`Open tickets. Inflow ${num(r.inflowPerDay)}/day vs capacity ${num(r.capacityPerDay)}/day.`} class={`chip ${tone(s.backlog < 4, s.backlog < 12)}`}>
          <span class="chip-label">Queue</span>
          <span class="chip-value">{Math.round(s.backlog)} open</span>
        </Tip>
      </div>
      <div class="right">
        <Tip tip={`IT budget. Income ${money(r.incomePerDay)}/day (${pct(TIER1.itShare)} of revenue × board multiplier) − costs ${money(r.expensePerDay)}/day.`} class="budget">
          <span class={`budget-value ${s.budget < 0 ? 'bad' : ''}`}>{money(s.budget)}</span>
          <span class={`budget-rate ${net < 0 ? 'bad' : 'ok'}`}>{money(net, true)}/day</span>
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

// ── left panel: the department ─────────────────────────────────────────────

export function LeftPanel({ ctx }: { ctx: Ctx }) {
  const s = ctx.game.state;
  const r = ctx.game.rates;
  const hireErr = canHire(s);
  const cmd = (c: Parameters<typeof ctx.game.command>[0]) => {
    ctx.sfx.click();
    ctx.game.command(c);
    ctx.refresh();
  };
  return (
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
          <div class="muted small">
            {r.meetings > 0.995 ? 'No standing meetings yet. Enjoy it.' : `Meetings eat ${pct(1 - r.meetings)} of your time.`} You clear {num(r.playerCapacity)}/day.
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
        </ul>
        <div class="row">
          <button class="btn" disabled={!!hireErr} title={hireErr ?? ''} onClick={() => cmd({ type: 'hire' })}>
            Hire tech · {money(TIER1.hireFee)} + {money(TIER1.techSalaryPerDay)}/day
          </button>
        </div>
        {hireErr && (
          <div class="hint">
            {hireErr}{' '}
            {hireErr.startsWith('No free desk') && (
              <button class="link" onClick={() => ctx.showSlot(TIER1_SLOTS.find((x) => x.type === 'it_desk' && !s.slots[x.id])?.id ?? 'it_desk_1')}>
                Show me →
              </button>
            )}
          </div>
        )}
        <Tip tip="Team burnout rises when utilization stays above 85% (queueing theory: waits explode near full load). Above 80, people quit.">
          <div class="kv">
            <span>Burnout</span>
            <Bar value={s.burnout} max={100} tone={s.burnout < 50 ? 'ok' : s.burnout < 80 ? 'warn' : 'bad'} />
          </div>
        </Tip>
        {s.techs.length > 0 && (
          <button class="link" onClick={() => cmd({ type: 'letGo' })}>
            Let someone go…
          </button>
        )}
      </section>

      <section>
        <h3>Ticket queue</h3>
        <div class="kv">
          <span>Inflow</span>
          <b>{num(r.inflowPerDay)}/day</b>
        </div>
        <div class="kv">
          <span>Capacity</span>
          <b>{num(r.capacityPerDay)}/day</b>
        </div>
        <Tip tip="Utilization = inflow ÷ capacity. The marker is 85%: above it, waits grow fast and so does burnout.">
          <div class="kv">
            <span>Load</span>
            <Bar value={r.utilization} max={1.2} marker={0.85 / 1.2} tone={r.utilization < 0.85 ? 'ok' : r.utilization < 1 ? 'warn' : 'bad'} />
          </div>
        </Tip>
        <div class="kv">
          <span>Avg wait</span>
          <b>{waitText(r.waitDays)}</b>
        </div>
        {r.projectActive && <div class="hint">A project is using {pct(TIER1.projectShare)} of everyone's time.</div>}
      </section>

      <section>
        <h3>Infrastructure</h3>
        <Tip tip="Users your servers can carry. Above ~80%, outage risk climbs steeply. Add rack hardware in the server closet.">
          <div class="kv">
            <span>Capacity</span>
            <Bar value={r.infraUtil} max={1.2} marker={0.8 / 1.2} tone={r.infraUtil < 0.8 ? 'ok' : r.infraUtil < 1 ? 'warn' : 'bad'} />
          </div>
        </Tip>
        <div class="kv">
          <span>Users</span>
          <b>
            {Math.floor(s.company.headcount)} / {r.infraUsers}
          </b>
        </div>
        <Tip tip="Shortcuts compound: tech debt multiplies ticket volume, outage risk and user friction.">
          <div class="kv">
            <span>Tech debt</span>
            <b class={s.techDebt > 0.3 ? 'bad' : s.techDebt > 0.15 ? 'warn' : ''}>{pct(s.techDebt)}</b>
          </div>
        </Tip>
        <button class="link" onClick={() => ctx.showSlot(TIER1_SLOTS.find((x) => x.type === 'rack' && !s.slots[x.id])?.id ?? 'rack_1')}>
          Show the server closet →
        </button>
        {s.outage.remaining > 0 && <div class="alert">OUTAGE · {s.outage.remaining < 0.05 ? 'restoring…' : `~${waitText(s.outage.remaining)} to restore`}</div>}
      </section>

      <section>
        <h3>
          Projects <span class="muted">· automation {s.automation}%</span>
        </h3>
        {PROJECTS.map((p) => {
          const st = s.projects[p.id];
          const active = s.activeProject === p.id;
          const err = canStartProject(s, p.id);
          return (
            <div class={`project ${st.done ? 'done' : ''} ${active ? 'active' : ''}`}>
              <Tip tip={`${p.flavor}\n\nReal world: ${p.realWorld}`}>
                <div class="project-name">
                  {st.done ? '✓ ' : ''}
                  {p.name}
                </div>
              </Tip>
              <div class="muted small">{p.desc}</div>
              {active && <Bar value={st.progress} max={p.effort} tone="ok" />}
              {!st.done && !active && (
                <button class="btn small" disabled={!!err} title={err ?? ''} onClick={() => cmd({ type: 'startProject', id: p.id })}>
                  Start · {money(p.cost)} · {p.effort} staff-days
                </button>
              )}
            </div>
          );
        })}
      </section>
    </aside>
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
            <b>{m.from}</b> <span>{m.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
