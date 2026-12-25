import { useState } from 'preact/hooks';
import { TIER1, TIME } from '../content/company';
import type { LoadProblem } from '../game/controller';
import { SAVE_KEY } from '../sim/save';
import { CARD } from '../content/events';
import type { OfflineReport } from '../sim/offline';
import { store } from '../game/storage';
import { exportString, importString } from '../sim/save';
import { calendar } from '../sim/state';
import { optionHint } from '../sim/hints';
import { askNames, optionAvailable } from '../sim/step';
import { setReduceMotion } from '../world/motion';
import { money, pct } from './format';
import type { Ctx } from './App';

export function CardModal({ ctx }: { ctx: Ctx }) {
  const s = ctx.game.state;
  if (!s.card) return null;
  const card = CARD[s.card.id];
  const left = Math.max(0, s.card.deadline - s.day);
  return (
    <div class={`card-modal ${card.security ? 'security' : ''}`} role="dialog" aria-label={card.title}>
      {card.security && <div class="incident-tag">Security incident</div>}
      <div class="card-from">From: {card.from}</div>
      <h2>{card.title}</h2>
      <p>{card.body}</p>
      <div class="card-options">
        {card.options.map((o) => {
          const ok = optionAvailable(s, o);
          return (
            <button
              class={`card-option ${o.isDefault ? 'default' : ''}`}
              disabled={!ok}
              onClick={() => {
                ctx.sfx.click();
                ctx.game.command({ type: 'chooseCard', option: o.id });
                ctx.refresh();
              }}
            >
              <b>{o.label}</b>
              <span class="small">{optionHint(o, s)}</span>
              {o.isDefault && <span class="small muted">Default if you don't decide</span>}
            </button>
          );
        })}
      </div>
      <div class="timer">
        <div class="fill" style={{ width: `${(left / 7.5) * 100}%` }} />
      </div>
      <div class="why small muted">Why it matters: {card.teaches}</div>
    </div>
  );
}

export function QbrModal({ ctx }: { ctx: Ctx }) {
  const q = ctx.game.state.qbr.pending;
  if (!q) return null;
  // The review covers the quarter that just ended.
  const cal = calendar(Math.max(0, q.day - 1));
  const rows: [string, string, string, boolean][] = [
    ['SLA', pct(q.sla), `≥ ${pct(q.targets.sla)}`, q.met.sla],
    ['Uptime', pct(q.uptime, 1), `≥ ${pct(q.targets.uptime, 1)}`, q.met.uptime],
    ['User satisfaction', q.csat.toFixed(0), `≥ ${q.targets.csat}`, q.met.csat],
    ['IT budget', money(q.budget), '≥ $0', q.met.budget],
  ];
  if (q.met.security !== undefined) rows.push(['Major security incidents', String(q.incidents ?? 0), '0', q.met.security]);
  if (q.met.controls !== undefined && q.asked) rows.push(["The insurer's list", `${q.askedDone ?? 0} of ${q.asked.length}`, askNames(q.asked), q.met.controls]);
  const sec = ctx.game.state.security;
  const upcoming = sec.ask >= 0 && q.met.controls === undefined ? askNames(TIER1.boardAsks[sec.ask]) : null;
  const choose = (choice: 'honest' | 'spin') => {
    ctx.sfx.cash();
    ctx.game.command({ type: 'chooseQbr', choice });
    ctx.refresh();
  };
  return (
    <div class="modal-backdrop">
      <div class="modal qbr" role="dialog" aria-label="Quarterly business review">
        <div class="card-from">
          Quarterly Business Review · Y{cal.year} Q{cal.quarter}
        </div>
        <h2>The board will see you now</h2>
        <QbrTimer ctx={ctx} />
        <table>
          <thead>
            <tr>
              <th>KPI</th>
              <th>Actual</th>
              <th>Target</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, a, t, m]) => (
              <tr class={m ? 'ok' : 'bad'}>
                <td>{k}</td>
                <td>{a}</td>
                <td>{t}</td>
                <td>{m ? '✓ met' : '✗ missed'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {upcoming && <p class="small muted">Next review, the board also checks the insurer's list: {upcoming}.</p>}
        {q.swept !== undefined && (
          <p class="small bad">
            Use it or lose it: Finance swept {money(q.swept)} of unspent budget back before the meeting. The budget above is what's left.
          </p>
        )}
        <p class="small muted">
          Targets you hit go up next quarter. Board confidence sets next quarter's budget multiplier (now ×{ctx.game.state.confidenceMult.toFixed(2)}).
        </p>
        <div class="card-options">
          <button class="card-option default" onClick={() => choose('honest')}>
            <b>Present the numbers honestly</b>
            <span class="small">Met: +6 confidence each · Missed: −7 each · owning misses: integrity +1</span>
          </button>
          <button class="card-option" onClick={() => choose('spin')}>
            <b>Spin the numbers ("Momentum")</b>
            <span class="small">Misses only cost −2 each, +3 bonus · integrity −4 · SLA target +3 pts</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function WelcomeModal({ ctx, onStart }: { ctx: Ctx; onStart: () => void }) {
  return (
    <div class="modal-backdrop">
      <div class="modal welcome" role="dialog" aria-label="Welcome">
        <div class="card-from">Codename: Infotech · core slice (M2)</div>
        <h2>Congratulations, you're IT now.</h2>
        <p>
          {TIER1.name}: {TIER1.tagline.charAt(0).toLowerCase() + TIER1.tagline.slice(1)}. Twelve employees, one server under your desk, and a printer that has never once worked.
        </p>
        <ul class="small">
          <li>
            <b class="it-text">Cyan polo + headset = your IT team</b>, working from the teal-floored IT area. You're the one in the white shirt and cyan tie. Everyone else is a user.
          </li>
          <li>Keep tickets moving. Click the <b class="alert-text">!</b> bubbles over users to fix things yourself; hire help as you grow.</li>
          <li>Good IT grows the company, and a growing company means more users, more tickets and a hotter server.</li>
          <li>Every quarter the board reviews your numbers. Confidence sets your budget, and Finance takes back what you don't spend.</li>
          <li>Stuck? The bar at the top names your biggest problem; <b>Goals</b> (right) say where you're headed. Click any KPI to see why it moves.</li>
          <li>Goal for this slice: help {TIER1.name} reach <b>{TIER1.milestoneHeadcount} employees</b> (Series A).</li>
        </ul>
        <div class="modes">
          <button class="mode on">
            <b>Standard</b>
            <span class="small">Soft pressure. You can't lose, only struggle.</span>
          </button>
          <button class="mode" disabled title="Arrives after v1 (ROADMAP M9)">
            <b>Challenge</b>
            <span class="small">Get fired, change jobs. Coming later.</span>
          </button>
          <button class="mode" disabled title="Arrives after v1 (ROADMAP M9)">
            <b>Hardcore</b>
            <span class="small">Fired = game over. Coming later.</span>
          </button>
        </div>
        <p class="small muted">Drag to rotate · right-drag or WASD to pan · scroll to zoom · Space pauses · F3 shows performance</p>
        <button
          class="btn primary"
          onClick={() => {
            ctx.sfx.unlock();
            ctx.sfx.hire();
            onStart();
          }}
        >
          Start your first day
        </button>
      </div>
    </div>
  );
}

/** How long until the board hears it honestly (R5). Timers run in real seconds at any speed. */
function QbrTimer({ ctx }: { ctx: Ctx }) {
  const q = ctx.game.state.qbr.pending;
  if (!q) return null;
  const secs = Math.max(0, Math.ceil((q.deadline - ctx.game.state.day) * TIME.secondsPerDay));
  return (
    <p class="small muted qbr-timer" id="qbr-timer">
      If you don't choose in <b>{secs} s</b>, you present the numbers honestly.
    </p>
  );
}

/** The save couldn't be loaded (R2): say what happened, and keep the broken save for a bug report. */
export function LoadProblemModal({ problem, onClose }: { problem: LoadProblem; onClose: () => void }) {
  const [msg, setMsg] = useState('');
  return (
    <div class="modal-backdrop">
      <div class="modal" role="dialog" aria-label="Your save couldn't be loaded">
        <h2>Your save couldn't be loaded</h2>
        <p>
          {problem.kind === 'backup'
            ? 'It was damaged, so the game restored your last good backup. You may have lost the last few minutes.'
            : 'It was damaged and there was no backup, so this is a new game.'}
        </p>
        <p class="small muted">The damaged save is kept. Copy it if you want to report the problem: {problem.message}</p>
        <div class="row">
          <button class="btn" onClick={onClose}>
            Continue
          </button>
          <button
            class="btn small"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(store?.getItem(`${SAVE_KEY}.corrupt`) ?? "");
                setMsg('Copied.');
              } catch {
                setMsg('Copying was blocked by the browser.');
              }
            }}
          >
            Copy the damaged save
          </button>
          {msg && <span class="small muted">{msg}</span>}
        </div>
      </div>
    </div>
  );
}

export function OfflineModal({ report, onClose }: { report: OfflineReport; onClose: () => void }) {
  const hours = report.awaySeconds / 3600;
  return (
    <div class="modal-backdrop">
      <div class="modal email" role="dialog" aria-label="While you were out">
        <div class="card-from">Inbox · 1 unread · RE: RE: RE: While you were out</div>
        <h2>While you were out</h2>
        <p class="small muted">
          You were away {hours < 1 ? `${Math.round(hours * 60)} minutes` : `${hours.toFixed(1)} hours`}. Things kept going without you at about a fifth of the pace, for at most {TIME.offlineMaxDays} game days. Nobody quits while you're away, and at most {TIME.offlineMaxCards} decisions get their default answer.
        </p>
        <ul>
          <li>
            Headcount {Math.floor(report.headcountBefore)} → <b>{Math.floor(report.headcountAfter)}</b>
          </li>
          <li>
            Tickets: {Math.round(report.ticketsCreated)} came in, {Math.round(report.ticketsResolved)} got resolved
          </li>
          <li>
            Budget {money(report.budgetBefore)} → <b>{money(report.budgetAfter)}</b>
          </li>
          {report.outages > 0 && <li class="bad">{report.outages} outage(s). Users have Opinions.</li>}
          {report.qbrs > 0 && <li>{report.qbrs} QBR(s) presented on your behalf (honestly, by default).</li>}
          {report.quits.map((q) => (
            <li class="bad">{q} quit.</li>
          ))}
        </ul>
        {report.cards.length > 0 && (
          <>
            <h3>Decided for you, by the default option</h3>
            <ul class="small">
              {report.cards.map((c) => (
                <li>
                  <b>{c.title}:</b> {c.result}
                </li>
              ))}
            </ul>
          </>
        )}
        <button class="btn primary" onClick={onClose}>
          Back to work
        </button>
      </div>
    </div>
  );
}

export function MilestoneModal({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const s = ctx.game.state;
  const minutes = (s.day * 6) / 60;
  return (
    <div class="modal-backdrop">
      <div class="modal" role="dialog" aria-label="Series A">
        <div class="card-from">#general · CEO</div>
        <h2>Series A closed!</h2>
        <p>
          {s.company.name} hit {TIER1.milestoneHeadcount} employees in {minutes.toFixed(0)} minutes of game time. The board says IT "wasn't the reason we failed", which they meant as a compliment.
        </p>
        <ul class="small">
          <li>Tickets resolved: {Math.round(s.resolvedTotal)}</li>
          <li>Automation: {s.automation}% · Outages: {s.outage.count} · QBRs: {s.qbr.history.length}</li>
          <li>Integrity: {s.integrity >= 0 ? '+' : ''}{s.integrity} (it doesn't affect anything yet)</li>
        </ul>
        <p class="small muted">
          This is as far as this build goes. The company stops growing here: the next office and the rest of tier 1 aren't built yet. Keep playing to tidy up (nothing will collapse), or start a new run and try to beat {minutes.toFixed(0)} minutes.
        </p>
        <div class="row">
          <button class="btn primary" onClick={onClose}>
            Keep playing here
          </button>
          <button
            class="btn"
            onClick={() => {
              ctx.game.reset(s.mode);
              ctx.refresh();
            }}
          >
            Start a new run
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const v = ctx.view.settings;
  const [, force] = useState(0);
  const [io, setIo] = useState('');
  const [msg, setMsg] = useState('');
  // Two-click confirm: window.confirm() is blocked in sandboxed frames and is ugly anyway.
  const [armed, setArmed] = useState(false);
  const upd = () => force((x) => x + 1);
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal settings" role="dialog" aria-label="Settings">
        <h2>Settings</h2>
        <label class="field">
          <span>
            Pixel size: <b>{v.pixelScale}×</b> {v.pixelScale === 2 ? '(default)' : v.pixelScale >= 3 ? '(chunky; the office will need more panning)' : '(crisp, smoothest rotation)'}
          </span>
          <input
            type="range"
            min={1}
            max={4}
            step={1}
            value={v.pixelScale}
            onInput={(e) => {
              v.pixelScale = +(e.target as HTMLInputElement).value;
              store?.setItem('infotech.pixelScale', String(v.pixelScale));
              upd();
            }}
          />
        </label>
        <label class="field check">
          <input
            type="checkbox"
            checked={v.outline}
            onChange={(e) => {
              v.outline = (e.target as HTMLInputElement).checked;
              upd();
            }}
          />
          <span>Pixel outlines</span>
        </label>
        <label class="field check">
          <input
            type="checkbox"
            checked={v.reduceMotion}
            onChange={(e) => {
              setReduceMotion(ctx.view, (e.target as HTMLInputElement).checked);
              upd();
            }}
          />
          <span>
            Reduce motion <span class="muted small">· stills idle animation, blinking lights and camera glides. Follows your system setting until you change it.</span>
          </span>
        </label>
        <label class="field">
          <span>Sound effects: {Math.round(ctx.sfx.volume * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={ctx.sfx.volume}
            onInput={(e) => {
              ctx.sfx.volume = +(e.target as HTMLInputElement).value;
              store?.setItem('infotech.volume', String(ctx.sfx.volume));
              ctx.sfx.click();
              upd();
            }}
          />
        </label>
        <h3>Save</h3>
        <textarea placeholder="Exported save appears here; paste one to import." value={io} onInput={(e) => setIo((e.target as HTMLTextAreaElement).value)} />
        <div class="row">
          <button
            class="btn small"
            onClick={() => {
              setIo(exportString(ctx.game.state));
              setMsg('Exported. Copy the text somewhere safe.');
            }}
          >
            Export
          </button>
          <button
            class="btn small"
            onClick={() => {
              try {
                ctx.game.replaceState(importString(io));
                setMsg('Imported.');
                ctx.refresh();
              } catch (e) {
                setMsg(`Import failed: ${(e as Error).message}`);
              }
            }}
          >
            Import
          </button>
          <button
            class="btn small danger"
            onClick={() => {
              if (!armed) {
                setArmed(true);
                setMsg('Click "Really start over?" to overwrite your save.');
                return;
              }
              ctx.game.reset();
              ctx.refresh();
              onClose();
            }}
          >
            {armed ? 'Really start over?' : 'New game'}
          </button>
        </div>
        {msg && <div class="hint">{msg}</div>}
        <button class="btn primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
