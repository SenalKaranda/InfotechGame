import { useEffect, useRef, useState } from 'preact/hooks';
import type { Sfx } from '../audio/sfx';
import type { Game } from '../game/controller';
import type { PickInfo } from '../scene/scene';
import type { SimEvent } from '../sim/step';
import type { WorldView } from '../world/view';
import { CardModal, LoadProblemModal, MilestoneModal, OfflineModal, QbrModal, SettingsModal, WelcomeModal } from './modals';
import { AdvisorBar, Chat, GoalsPanel, Inspector, LeftPanel, openDrill, RequestsPanel, RoleTag, TopBar } from './panels';
import { GOALS } from '../sim/goals';
import { askNames } from '../sim/step';
import { REQUEST } from '../content/requests';

export interface Ctx {
  game: Game;
  view: WorldView;
  sfx: Sfx;
  refresh: () => void;
  /** Pan the camera to a slot and open it in the inspector. */
  showSlot: (slotId: string) => void;
  /** Scroll the left panel to a project and flash it. */
  showProject: (id: string) => void;
  /** Scroll any element into view by id and flash it. */
  flash: (elementId: string) => void;
}

interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'bad' | 'good';
}

interface Floater {
  id: number;
  text: string;
  x: number;
  y: number;
}

let nextId = 1;

export function App({ game, view, sfx }: { game: Game; view: WorldView; sfx: Sfx }) {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const [selected, setSelected] = useState<PickInfo | null>(null);
  const showSlot = (slotId: string) => {
    const slot = view.scene.layout.slots.find((x) => x.id === slotId);
    if (!slot) return;
    sfx.click();
    view.focusOn(slot.x / 16, slot.y / 16);
    setSelected({ kind: 'slot', name: slot.label, ref: slot.id });
  };
  const flash = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (!el) return;
    sfx.click();
    el.scrollIntoView({ block: 'center', behavior: view.settings.reduceMotion ? 'auto' : 'smooth' });
    el.classList.toggle('flash', false);
    void el.offsetWidth; // restart the animation
    el.classList.toggle('flash', true);
  };
  const showProject = (id: string) => {
    // The project list lives in a drill-down beside the left panel: open it, then point at the project.
    openDrill('projects');
    refresh();
    requestAnimationFrame(() => flash(`proj-${id}`));
  };
  const ctx: Ctx = { game, view, sfx, refresh, showSlot, showProject, flash };
  const [hover, setHover] = useState<PickInfo | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [settings, setSettings] = useState(false);
  const [perf, setPerf] = useState(false);
  const [offline, setOffline] = useState(game.offlineReport);
  const [loadProblem, setLoadProblem] = useState(game.loadProblem);
  // The tab came back after being hidden (R4a): show what happened, like any absence.
  useEffect(() => game.onOffline((r) => setOffline(r)), []);
  // Escape and the inspector's close button clear the 3D highlight too (R19).
  const closeInspector = () => {
    setSelected(null);
    view.scene.selectedId = 0;
  };
  const mouse = useRef({ x: 0, y: 0 });
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const lastSpeed = useRef(1);

  const toast = (text: string, kind: Toast['kind'] = 'info', ms = 3800) => {
    const id = nextId++;
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  };
  const floater = (text: string) => {
    const id = nextId++;
    setFloaters((f) => [...f, { id, text, x: mouse.current.x, y: mouse.current.y }]);
    setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 1100);
  };

  useEffect(() => {
    const iv = setInterval(refresh, 200);
    // Slow-frame notice: nobody presses F3, so the game says so itself when it's struggling.
    const fpsSamples: number[] = [];
    let perfWarned = false;
    const perfIv = setInterval(() => {
      if (perfWarned || document.visibilityState !== 'visible' || !game.state.flags.welcomed) return;
      fpsSamples.push(view.perf.fps);
      if (fpsSamples.length > 12) fpsSamples.shift();
      if (fpsSamples.length < 12) return;
      const median = [...fpsSamples].sort((a, b) => a - b)[6];
      if (median > 0 && median < 40) {
        perfWarned = true;
        toast(`The office is drawing at ~${Math.round(median)} fps. Settings → a bigger pixel size makes it lighter. F3 shows details.`, 'bad', 12000);
      }
    }, 1000);
    // One global tooltip for every [data-tip] element: CSS ::after tips get clipped by scrolling panels.
    let tipEl: Element | null = null;
    const onMove = (e: PointerEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
      const el = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
      if (el !== tipEl) {
        tipEl = el;
        if (!el) setTip(null);
        else {
          const b = el.getBoundingClientRect();
          setTip({ text: el.getAttribute('data-tip') ?? '', x: b.left, y: b.bottom + 6 });
        }
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', () => sfx.unlock(), { once: true });

    view.onHover = (info) => setHover(info ?? null);
    view.onPick = (_id, info) => {
      sfx.unlock();
      if (!info) {
        setSelected(null);
        return;
      }
      // Clicking someone with a ticket bubble = personal fix (GDD §5.2).
      if (info.kind === 'person' && info.ref && view.scene.hasTicket(info.ref)) {
        const before = game.state.backlog;
        game.command({ type: 'personalFix' });
        if (game.state.backlog < before) {
          view.scene.popTicket(info.ref);
          floater('+1 fixed');
        }
        refresh();
        return;
      }
      sfx.click();
      setSelected(info);
    };

    game.onEvents((events: SimEvent[]) => {
      for (const e of events) {
        switch (e.type) {
          case 'ticket':
            sfx.ticket();
            if (e.category === 'printer') sfx.printer();
            break;
          case 'resolved':
            sfx.resolved();
            break;
          case 'personalFix':
            sfx.personalFix();
            break;
          case 'outageStart':
            sfx.outage();
            toast('Outage! Everything is down. Users are… noticing.', 'bad');
            break;
          case 'outageEnd':
            toast('Service restored.', 'good');
            break;
          case 'card':
            sfx.card();
            break;
          case 'qbr':
            sfx.card();
            break;
          case 'qbrResolved': {
            const h = game.state.qbr.history.at(-1);
            if (h) toast(`QBR done. Board confidence now ${Math.round(h.confidenceAfter ?? 0)}.`, 'info');
            break;
          }
          case 'hire':
            sfx.hire();
            toast(`${e.name} joined the Service Desk.`, 'good');
            break;
          case 'quit':
            sfx.error();
            toast(`${e.name} quit. Burnout is real.`, 'bad');
            break;
          case 'project':
            sfx.milestone();
            toast('Project complete!', 'good');
            break;
          case 'buy':
            sfx.cash();
            break;
          case 'milestone':
            sfx.milestone();
            break;
          case 'goal':
            sfx.milestone();
            toast(`Goal done: ${GOALS.find((g) => g.id === e.id)?.text ?? e.id}`, 'good');
            break;
          case 'incident':
            sfx.outage();
            toast('Security incident!', 'bad');
            break;
          case 'swept':
            sfx.error();
            toast(`Finance swept $${Math.round(e.amount).toLocaleString('en-US')} of unspent budget.`, 'bad');
            break;
          case 'contractor':
            sfx.hire();
            toast(`${e.name} is on the queue for 30 days.`, 'good');
            break;
          case 'contractEnd':
            toast(`${e.name}'s contract ended.`, 'info');
            break;
          case 'request':
            sfx.card();
            toast(`New request from ${REQUEST[e.id].dept}: ${REQUEST[e.id].name}`, 'info');
            break;
          case 'requestDone':
            sfx.milestone();
            toast(`Delivered: ${REQUEST[e.id].name}. Growth +${Math.round(REQUEST[e.id].boost * 100)}% for good.`, 'good');
            break;
          case 'requestLapsed':
            sfx.error();
            toast(`${REQUEST[e.id].dept} gave up and bought their own. +${REQUEST[e.id].shadowApps} apps you didn't choose.`, 'bad');
            break;
          case 'expand':
            sfx.cash();
            toast('The IT area now has three more desk slots.', 'good');
            break;
          case 'boardAsk':
            toast(`The board relayed your insurer's list: ${askNames(e.controls)}. See the Security panel.`, 'info', 6000);
            break;
          case 'fallout':
            toast(`Customers heard about it. Growth −${Math.round(e.amount * 100)}% for now, fading over ~2 months. Click the headcount for details.`, 'bad', 6000);
            break;
          case 'cardResolved':
            if (e.auto) toast('A decision was made for you (default option).', 'info');
            break;
          case 'error':
            sfx.error();
            toast(e.message, 'bad');
            break;
        }
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      const s = game.state;
      if (e.code === 'Space') {
        e.preventDefault();
        // Defensive: drop focus so no browser turns this Space into a click on the last-clicked button
        // (Chromium already suppresses it because keydown is cancelled; verified in e2e/smoke.mjs).
        (document.activeElement as HTMLElement | null)?.blur?.();
        if (s.speed > 0) {
          lastSpeed.current = s.speed;
          game.command({ type: 'setSpeed', speed: 0 });
        } else game.command({ type: 'setSpeed', speed: lastSpeed.current });
        refresh();
      } else if (['1', '2', '3'].includes(e.key)) {
        game.command({ type: 'setSpeed', speed: +e.key });
        refresh();
      } else if (e.key === 'F3') {
        e.preventDefault();
        setPerf((p) => !p);
      } else if (e.key === 'Escape') {
        closeInspector();
        setSettings(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(iv);
      clearInterval(perfIv);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const s = game.state;
  const welcomed = !!s.flags.welcomed;
  // After any pending board review, so the two never stack.
  const showMilestone = s.flags.seriesA && !s.flags.milestoneSeen && !s.qbr.pending;
  // Full-screen screens stop the clock while they're open (R5).
  game.hold('settings', settings);
  game.hold('offline', welcomed && !!offline);
  game.hold('milestone', welcomed && !offline && showMilestone);
  game.hold('loadProblem', !!loadProblem);
  const p = view.perf;

  return (
    <>
      <TopBar ctx={ctx} onSettings={() => setSettings(true)} />
      <div class="top-stack">
        {welcomed && <AdvisorBar ctx={ctx} />}
        {s.speed === 0 && <div class="paused">PAUSED · Space to resume</div>}
        <div class="toasts">
          {toasts.map((t) => (
            <div class={`toast ${t.kind}`} key={t.id}>
              {t.text}
            </div>
          ))}
        </div>
      </div>
      <LeftPanel ctx={ctx} />
      <div class="right-col">
        {selected ? <Inspector ctx={ctx} info={selected} onClose={closeInspector} /> : <GoalsPanel ctx={ctx} />}
        {welcomed && <RequestsPanel ctx={ctx} />}
        <Chat ctx={ctx} />
      </div>
      {hover && !selected && (
        <div class="hover-tag" style={{ left: `${mouse.current.x + 14}px`, top: `${mouse.current.y + 12}px` }}>
          {hover.name}
          <RoleTag role={hover.role} />
          {hover.kind === 'slot' && <span class="muted"> · click to manage</span>}
          {hover.kind === 'person' && hover.ref && view.scene.hasTicket(hover.ref) && <span class="alert-text"> · click to fix</span>}
        </div>
      )}
      {tip && (
        <div class="tooltip" style={{ left: `${Math.min(tip.x, window.innerWidth - 300)}px`, top: `${Math.min(tip.y, window.innerHeight - 140)}px` }}>
          {tip.text}
        </div>
      )}
      {floaters.map((f) => (
        <div class="floater" key={f.id} style={{ left: `${f.x}px`, top: `${f.y - 20}px` }}>
          {f.text}
        </div>
      ))}
      {welcomed && !s.qbr.pending && <CardModal ctx={ctx} />}
      {welcomed && <QbrModal ctx={ctx} />}
      {!welcomed && (
        <WelcomeModal
          ctx={ctx}
          onStart={() => {
            s.flags.welcomed = true;
            game.save();
            refresh();
          }}
        />
      )}
      {welcomed && offline && <OfflineModal report={offline} onClose={() => setOffline(null)} />}
      {welcomed && !offline && showMilestone && (
        <MilestoneModal
          ctx={ctx}
          onClose={() => {
            s.flags.milestoneSeen = true;
            refresh();
          }}
        />
      )}
      {settings && <SettingsModal ctx={ctx} onClose={() => setSettings(false)} />}
      {loadProblem && <LoadProblemModal problem={loadProblem} onClose={() => setLoadProblem(null)} />}
      {perf && (
        <div class="perf">
          {`${p.fps.toFixed(0)} fps · ${p.frameMs.toFixed(1)} ms cpu\n${p.instances} objects · ${p.slices} slices · sub ${p.sub} · ${p.drawCalls} calls\ntarget ${p.target} · bake ${p.bakeMs.toFixed(0)} ms`}
        </div>
      )}
      <div class="desktop-only">
        <div>
          <h2>Infotech needs a bigger screen</h2>
          <p>This build targets desktop browsers (1280 px wide or more). Phones and tablets get a proper layout later, maybe.</p>
        </div>
      </div>
    </>
  );
}
