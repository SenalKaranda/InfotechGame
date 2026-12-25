// Visual review shots: the same six scenes every time, so before/after pairs line up.
// Usage: node e2e/polish-shots.mjs <url> <outdir> [suffix] [scene,scene…]
// Scenes: start, midgame, itzone, card, qbr, annex. 1440×860, deviceScaleFactor 1.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? 'test-results/polish';
const suffix = process.argv[4] ?? '';
const only = process.argv[5] ? new Set(process.argv[5].split(',')) : null;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

const shot = async (name) => {
  if (only && !only.has(name)) return;
  await page.screenshot({ path: `${out}/${name}${suffix}.png` });
  const p = await page.evaluate(() => window.__view.perf);
  console.log(`${name}: ${p.instances} instances, ${p.slices} slices, ${p.drawCalls} calls, target ${p.target}`);
};
const cam = (c) =>
  page.evaluate((c) => {
    const v = window.__view;
    const k = v.renderer.camera;
    if (c.yaw !== undefined) k.yaw = c.yaw;
    if (c.x !== undefined) { k.targetX = c.x * 16; k.targetY = c.y * 16; }
    if (c.zoom !== undefined) { v.zoomGoal = c.zoom; k.zoom = c.zoom; }
  }, c);

await page.goto(url);
await page.waitForTimeout(3000);
await page.waitForFunction(() => !!window.__game, null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('.welcome', { timeout: 15000 });
await page.click('.welcome .btn.primary');
await page.waitForTimeout(1500);
// 1. The first thing a new player sees.
await shot('start');

// 2. A mid-game office: desks, techs, a rack, a backlog, requests, a project running.
await page.evaluate(() => {
  const g = window.__game;
  const s = g.state;
  s.rng = 4242;
  s.budget = 60000;
  s.company.headcount = 34;
  s.company.peakHeadcount = 34;
  s.day = 71.3;
  for (const [slot, item] of [['it_desk_1', 'standard_desk'], ['it_desk_2', 'dual_monitor_desk'], ['it_desk_3', 'folding_table'], ['rack_1', 'small_rack']])
    g.command({ type: 'buyItem', slot, item });
  for (let i = 0; i < 3; i++) g.command({ type: 'hire' });
  g.command({ type: 'startProject', id: 'mfa' });
  s.projects.mfa.progress = 0.4;
  s.backlog = 9;
  s.flags.secAct = true;
  s.requests.open = [
    { uid: 90, id: 'crm', cost: 800, arrived: s.day - 5, expires: s.day + 40, progress: 0.35 },
    { uid: 91, id: 'site', cost: 1200, arrived: s.day - 1, expires: s.day + 44, progress: 0 },
  ];
  s.requests.active = 90;
  s.requests.nextAt = 1e9;
  s.budget = 14250;
  g.command({ type: 'setSpeed', speed: 1 });
});
await page.waitForTimeout(9000);
await page.evaluate(() => window.__game.command({ type: 'setSpeed', speed: 0 }));
await page.waitForTimeout(500);
await shot('midgame');

// 3. The IT area up close: people, desks, headsets, the sign.
await cam({ yaw: 0.55, x: 18.6, y: 4.2, zoom: 2.4 });
await page.waitForTimeout(1200);
await shot('itzone');
await cam({ yaw: -0.4, x: 11, y: 7.5, zoom: 1 });
await page.waitForTimeout(600);

// 4. A crisis card over a running office.
await page.evaluate(() => {
  const g = window.__game;
  g.state.card = { id: 'reply_all', deadline: g.state.day + 7.5 };
  g.command({ type: 'setSpeed', speed: 1 });
});
await page.waitForSelector('.card-modal');
await page.waitForTimeout(400);
await shot('card');
await page.locator('.card-modal .card-option').first().click();
await page.waitForTimeout(300);

// 5. The quarterly board review.
await page.evaluate(() => {
  const g = window.__game;
  g.state.qbr.next = g.state.day + 0.05;
  g.command({ type: 'setSpeed', speed: 1 });
});
await page.waitForSelector('.qbr', { timeout: 8000 });
await page.waitForTimeout(400);
await shot('qbr');
await page.locator('.qbr .card-option.default').click();
await page.waitForTimeout(300);

// 6. Annex bought, the closet racked, seen from the other side with a KPI breakdown open.
await page.evaluate(() => {
  const g = window.__game;
  const s = g.state;
  s.budget = 90000;
  g.command({ type: 'expand' });
  for (const [slot, item] of [['it_desk_4', 'standard_desk'], ['it_desk_5', 'standard_desk'], ['rack_2', 'proper_rack']]) g.command({ type: 'buyItem', slot, item });
  g.command({ type: 'hire' });
  g.command({ type: 'hire' });
  s.budget = 8200;
  s.backlog = 3;
  g.command({ type: 'setSpeed', speed: 0 });
});
await cam({ yaw: 2.5, x: 12, y: 8, zoom: 1.25 });
await page.waitForTimeout(1500);
await page.locator('[data-kpi="sla"]').click();
await page.waitForTimeout(400);
await shot('annex');

console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'no console errors');
await browser.close();
