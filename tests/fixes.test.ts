import { describe, expect, it } from 'vitest';
import { TIER1, TIME } from '../src/content/company';
import { REQUEST } from '../src/content/requests';
import { Game } from '../src/game/controller';
import { BOARD } from '../src/content/chat';
import { CARDS, SECURITY_CARDS, type Effects } from '../src/content/events';
import { optionHint } from '../src/sim/hints';
import { GOALS } from '../src/sim/goals';
import { catchUp } from '../src/sim/offline';
import { computeRates } from '../src/sim/rates';
import { deserialize, exportString, importString, SAVE_KEY, serialize } from '../src/sim/save';
import { newGame, type GameState } from '../src/sim/state';
import { applyCommand, step, type SimEvent } from '../src/sim/step';

/** Approved fixes from the Opus 5.6 review (R1–R18), one regression test each. */

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}
const mem = () => new MemStorage() as unknown as Storage & MemStorage;

function calm(seed = 1): GameState {
  const s = newGame(seed);
  s.flags.welcomed = true;
  s.flags.t_welcome = true;
  s.company.headcount = 30;
  s.company.peakHeadcount = 30;
  s.slots.it_desk_1 = 'standard_desk';
  s.slots.it_desk_2 = 'standard_desk';
  s.slots.rack_1 = 'proper_rack';
  s.techs.push({ id: 1, name: 'A' }, { id: 2, name: 'B' });
  s.nextTechId = 3;
  s.budget = 30000;
  for (const g of GOALS) s.flags[`g_${g.id}`] = true;
  return s;
}
const b64 = (o: unknown) => btoa(JSON.stringify(o));

describe('R2: a bad import never replaces a good save', () => {
  it('rejects an empty state, a wrong type, and a NaN', () => {
    expect(() => importString(b64({ v: 5, savedAt: 0, state: {} }))).toThrow(/Not an Infotech save/);
    const s = JSON.parse(serialize(calm()));
    s.state.company.headcount = 'lots';
    expect(() => deserialize(JSON.stringify(s))).toThrow(/damaged \(state\.company\.headcount\)/);
    const n = JSON.parse(serialize(calm()));
    n.state.kpi.csat = null; // what NaN becomes in JSON
    expect(() => deserialize(JSON.stringify(n))).toThrow(/damaged \(state\.kpi\.csat\)/);
  });

  it('the reviewer\'s repro leaves the live game and the stored save untouched', () => {
    const storage = mem();
    const game = new Game(storage);
    game.state.flags.welcomed = true;
    game.state.budget = 12345;
    game.save();
    const before = storage.getItem(SAVE_KEY);
    expect(() => game.replaceState(importString(b64({ v: 5, savedAt: 0, state: {} })))).toThrow();
    expect(game.state.budget).toBe(12345);
    expect(storage.getItem(SAVE_KEY)).toBe(before);
    // and replaceState itself checks before it swaps
    expect(() => game.replaceState({} as GameState)).toThrow();
    expect(game.state.budget).toBe(12345);
    expect(storage.getItem(SAVE_KEY)).toBe(before);
  });

  it('a corrupt save falls back to the last good backup, and says so', () => {
    const storage = mem();
    const good = calm();
    good.budget = 777;
    storage.setItem(SAVE_KEY, serialize(good));
    new Game(storage); // loads fine, so it becomes the backup
    storage.setItem(SAVE_KEY, JSON.stringify({ v: 5, savedAt: 0, state: { day: 1, company: {}, flags: {}, budget: 'x' } }));
    const g2 = new Game(storage);
    expect(g2.loadProblem?.kind).toBe('backup');
    expect(g2.state.budget).toBeCloseTo(777, 0);
    expect(storage.getItem(`${SAVE_KEY}.corrupt`)).toContain('"budget":"x"');
  });

  it('a valid import still works, and keeps the replaced save as the backup', () => {
    const storage = mem();
    const game = new Game(storage);
    game.state.budget = 1;
    game.save();
    const other = calm();
    other.budget = 4242;
    game.replaceState(importString(exportString(other)));
    expect(game.state.budget).toBe(4242);
    expect(JSON.parse(storage.getItem(`${SAVE_KEY}.bak`)!).state.budget).toBe(1);
  });
});

describe('R18: new content never crashes an old save', () => {
  it('a save missing a project and a slot loads with them filled in', () => {
    const s = JSON.parse(serialize(calm()));
    delete s.state.projects.backups;
    delete s.state.slots.rack_2;
    const back = deserialize(JSON.stringify(s)).state;
    expect(back.projects.backups).toEqual({ progress: 0, done: false });
    expect('rack_2' in back.slots).toBe(true);
    expect(() => computeRates(back)).not.toThrow();
  });
});

describe('R1: time away can\'t wreck the company', () => {
  for (const [label, day] of [['early', 30], ['mid', 100], ['late', 150]] as const) {
    it(`12 hours away, ${label} game: capped, no quits, at most 3 default decisions and one review`, () => {
      const s = calm(day);
      s.day = day;
      s.qbr.next = Math.ceil((day + 1) / 90) * 90;
      s.burnout = 100; // the worst case: an exhausted team
      const techs = s.techs.length;
      const h = s.company.headcount;
      const rep = catchUp(s, 12 * 3600)!;
      expect(rep.simulatedDays).toBeLessThanOrEqual(TIME.offlineMaxDays);
      expect(rep.qbrs).toBeLessThanOrEqual(1);
      expect(rep.cards.length).toBeLessThanOrEqual(TIME.offlineMaxCards);
      expect(rep.quits).toEqual([]);
      expect(s.techs.length).toBe(techs);
      expect(s.company.headcount).toBeGreaterThanOrEqual(h * 0.9 - 1e-9);
    });
  }
});

describe('R1: nobody quits while you are away', () => {
  it('an overloaded, burnt-out team loses people online but not offline', () => {
    const quits = (offline: boolean) => {
      const s = calm(7);
      s.company.headcount = 150; // far more users than two techs can handle
      s.company.peakHeadcount = 150;
      s.burnout = 100;
      s.requests.nextAt = 1e9;
      const out: SimEvent[] = [];
      // 200 days: quitting is random (~3% a day at burnout over 80), so give it room to show up
      for (let i = 0; i < 4000; i++) step(s, TIME.dt, out, { offline });
      return out.filter((e) => e.type === 'quit').length;
    };
    expect(quits(false)).toBeGreaterThan(0);
    expect(quits(true)).toBe(0);
  });
});

describe('R4a: a hidden tab catches up when it comes back', () => {
  it('10 minutes hidden simulates 20 game days at the offline rate; paused or held, nothing', () => {
    const g = new Game(mem());
    Object.assign(g.state, calm());
    const d0 = g.state.day;
    let shown = 0;
    g.onOffline(() => shown++);
    const rep = g.resume(600);
    expect(rep?.simulatedDays).toBeCloseTo((600 * TIME.offlineEfficiency) / TIME.secondsPerDay, 5);
    expect(g.state.day - d0).toBeCloseTo(20, 5);
    expect(shown).toBe(1);
    g.state.speed = 0;
    expect(g.resume(600)).toBeNull();
    g.state.speed = 1;
    g.hold('settings', true);
    expect(g.resume(600)).toBeNull();
  });
});

describe('R5: the clock and decision timers', () => {
  it('a full-screen screen holds the clock', () => {
    const g = new Game(mem());
    Object.assign(g.state, calm());
    const d0 = g.state.day;
    g.hold('settings', true);
    g.tick(5);
    expect(g.state.day).toBe(d0);
    g.hold('settings', false);
    g.tick(1);
    expect(g.state.day).toBeGreaterThan(d0);
  });

  it('a card waits while the board review is up', () => {
    const s = calm();
    s.card = { id: 'printer', deadline: s.day + 1 };
    s.qbr.pending = { day: s.day, quarter: 1, sla: 1, uptime: 1, csat: 80, budget: 0, met: { sla: true, uptime: true, csat: true, budget: true }, targets: { ...s.qbr.targets }, deadline: s.day + 1e9 };
    for (let i = 0; i < 100; i++) step(s, TIME.dt, []); // 5 game days
    expect(s.card?.id).toBe('printer');
    expect(s.card!.deadline - s.day).toBeCloseTo(1, 5);
  });

  it('at 3× a card gives you the same real seconds as at 1×', () => {
    const realSecondsToDefault = (speed: number) => {
      const s = calm();
      s.speed = speed;
      s.card = { id: 'printer', deadline: s.day + 7.5 };
      let days = 0;
      while (s.card?.id === 'printer' && days < 100) { step(s, TIME.dt, []); days += TIME.dt; }
      return (days * TIME.secondsPerDay) / speed;
    };
    expect(realSecondsToDefault(3)).toBeCloseTo(realSecondsToDefault(1), 0);
    expect(realSecondsToDefault(1)).toBeCloseTo(45, 0);
  });
});

describe('R8: an outage from a card during another outage', () => {
  it('extends the running one instead of vanishing', () => {
    const s = calm();
    s.outage.remaining = 0.1;
    s.card = { id: 'ransomware', deadline: s.day + 5 };
    const out: SimEvent[] = [];
    applyCommand(s, { type: 'chooseCard', option: 'rebuild' }, out);
    expect(s.outage.remaining).toBeGreaterThan(3);
  });
});

describe('R9: apps when headcount wobbles', () => {
  it('regrowing to a previous peak adds no apps', () => {
    const s = calm();
    s.requests.nextAt = 1e9; // no department requests: lapsed ones add shadow-IT apps of their own
    const apps0 = s.apps;
    for (let cycle = 0; cycle < 5; cycle++) {
      s.company.headcount = 27; // shrink below the peak of 30
      while (s.company.headcount < 29.9) step(s, TIME.dt, []);
    }
    expect(s.apps).toBeCloseTo(apps0, 5);
  });
});

describe('copy fixes (R11, R16)', () => {
  it('Globex only asks for MFA, everywhere the player reads it', () => {
    const g = REQUEST.globex;
    expect(g.needs).toEqual(['mfa']);
    for (const text of [g.ask, g.desc, g.realWorld, GOALS.find((x) => /enterprise/i.test(x.hint ?? ''))?.hint ?? '']) expect(text).not.toMatch(/backup/i);
  });
  it("the insurer's longer list doesn't claim to be a year away", () => {
    expect(BOARD.askMore).not.toMatch(/year/i);
  });
});

describe('R15: card hints are generated from the effects, so none can hide a cost', () => {
  const named: [keyof Effects, RegExp][] = [
    ['budget', /\$/], ['backlog', /ticket/], ['csat', /CSAT/], ['confidence', /board/], ['integrity', /integrity/],
    ['fallout', /growth/], ['techDebt', /tech debt/], ['apps', /app/], ['burnout', /burnout/], ['outage', /outage/],
  ];
  it('every effect of every option, both outcomes of every gamble, shows in its hint', () => {
    const s = calm();
    for (const c of [...CARDS, ...SECURITY_CARDS]) {
      for (const o of c.options) {
        const hint = optionHint(o, s);
        for (const e of [o.effects, o.risk?.effects ?? {}])
          for (const [k, re] of named) if (e[k]) expect(hint, `${c.id}/${o.id}: ${k}`).toMatch(re);
        if (o.risk) expect(hint, `${c.id}/${o.id}`).toMatch(new RegExp(`${Math.round(o.risk.p * 100)}%`));
      }
    }
  });
  it("an outage's ticket storm is counted for the company as it is now", () => {
    const s = calm();
    s.company.headcount = 60;
    const tonight = SECURITY_CARDS.find((c) => c.id === 'exploit')!.options.find((o) => o.id === 'tonight')!;
    expect(optionHint(tonight, s)).toMatch(/\+18 tickets/);
  });
  it('the reviewer\'s examples now show their hidden costs', () => {
    const s = calm();
    const opt = (card: string, id: string) => [...CARDS, ...SECURITY_CARDS].find((c) => c.id === card)!.options.find((o) => o.id === id)!;
    expect(optionHint(opt('gift_cards', 'ignore'), s)).toMatch(/30%: someone buys the cards \(−\$2,000, board −4\)/);
    expect(optionHint(opt('account_takeover', 'ignore'), s)).toMatch(/CSAT −3/);
    expect(optionHint(opt('friday_deploy', 'approve'), s)).toMatch(/tech debt \+0\.02/);
    expect(optionHint(opt('exploit', 'window'), s)).toMatch(/tech debt \+0\.03/);
  });
});

describe('O3a: the build ends at Series A', () => {
  it('after Series A the company stops growing', () => {
    const s = calm(3);
    s.company.headcount = TIER1.milestoneHeadcount - 0.5;
    s.company.peakHeadcount = s.company.headcount;
    s.techs.push({ id: 3, name: 'C' }, { id: 4, name: 'D' }, { id: 5, name: 'E' }, { id: 6, name: 'F' });
    s.slots.it_desk_3 = 'standard_desk';
    s.slots.it_desk_4 = 'standard_desk';
    s.requests.nextAt = 1e9;
    for (let i = 0; i < 200 * 20; i++) step(s, TIME.dt, []); // 200 days
    expect(s.flags.seriesA).toBe(true);
    expect(s.company.headcount).toBeLessThanOrEqual(TIER1.milestoneHeadcount + 0.01);
  });
});

describe('No random outage in the first minute (grace period)', () => {
  it('no new game has an outage before the grace period ends; outages can still happen after it', () => {
    let early = 0;
    let later = 0;
    for (let k = 0; k < 600; k++) {
      const s = newGame(5000 + k);
      s.flags.welcomed = true;
      for (let i = 0; i < Math.round(25 / TIME.dt); i++) {
        step(s, TIME.dt, []);
        if (s.outage.count > 0) {
          if (s.day <= TIER1.outageGraceDays) early++;
          else later++;
          break;
        }
      }
    }
    expect(early).toBe(0);
    expect(later).toBeGreaterThan(0);
  }, 20_000);
});
