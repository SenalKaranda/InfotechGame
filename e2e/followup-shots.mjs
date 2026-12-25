// Before/after shots for the follow-ups (F1 wallboard, F3 left panel, R13 office growth, R17 settings).
// Usage: node e2e/followup-shots.mjs <url> <outdir> <suffix> [scene,scene…]
// 1440×860 unless the scene says otherwise, deviceScaleFactor 1. Prints slices and draw calls.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? 'test-results/followups';
const suffix = process.argv[4] ?? '';
const only = process.argv[5] ? new Set(process.argv[5].split(',')) : null;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];

async function open(width = 1440, height = 860) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(url);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.welcome', { timeout: 15000 });
  await page.click('.welcome .btn.primary');
  await page.waitForTimeout(800);
  return page;
}

/** A department of a given size: desks, techs, racks, and a queue to match. */
const setup = (page, o) =>
  page.evaluate((o) => {
    const g = window.__game;
    const s = g.state;
    s.rng = 4242;
    s.budget = 90000;
    s.company.headcount = o.headcount;
    s.company.peakHeadcount = o.headcount;
    s.day = o.day ?? 71.3;
    s.requests.nextAt = 1e9;
    // No board review or Series A dialog in the way.
    s.qbr.next = s.day + 45;
    s.flags.seriesA = true;
    s.flags.milestoneSeen = true;
    const desks = [['it_desk_1', 'standard_desk'], ['it_desk_2', 'dual_monitor_desk'], ['it_desk_3', 'standard_desk']];
    for (const [slot, item] of desks.slice(0, o.techs ?? 0)) g.command({ type: 'buyItem', slot, item });
    if ((o.techs ?? 0) > 3) {
      g.command({ type: 'expand' });
      for (const slot of ['it_desk_4', 'it_desk_5', 'it_desk_6'].slice(0, o.techs - 3)) g.command({ type: 'buyItem', slot, item: 'standard_desk' });
    }
    for (let i = 0; i < (o.techs ?? 0); i++) g.command({ type: 'hire' });
    if (o.rack) g.command({ type: 'buyItem', slot: 'rack_1', item: o.rack });
    if (o.rack2) g.command({ type: 'buyItem', slot: 'rack_2', item: o.rack2 });
    if (o.apps) s.apps = o.apps;
    if (o.sla !== undefined) s.kpi.sla = o.sla;
    s.backlog = o.backlog ?? 3;
    if (o.secAct) s.flags.secAct = true;
    s.budget = o.budget ?? 14250;
    g.command({ type: 'setSpeed', speed: 1 });
  }, o);

const settle = async (page, ms = 6000) => {
  await page.waitForTimeout(ms);
  await page.evaluate(() => window.__game.command({ type: 'setSpeed', speed: 0 }));
  await page.waitForTimeout(600);
};

const shot = async (page, name, clip) => {
  await page.screenshot({ path: `${out}/${name}${suffix}.png`, ...(clip ? { clip } : {}) });
  const p = await page.evaluate(() => window.__view.perf);
  console.log(`${name}: ${p.instances} instances, ${p.slices} slices, ${p.drawCalls} calls, target ${p.target}`);
};
const want = (name) => !only || only.has(name);

// F1: the IT wallboard from the default camera, with the service level on target.
if (want('f1-wallboard')) {
  const page = await open();
  await setup(page, { headcount: 30, techs: 3, rack: 'small_rack', backlog: 2, sla: 0.95 });
  await settle(page);
  await shot(page, 'f1-wallboard', { x: 700, y: 340, width: 520, height: 420 });
  await page.close();
}

// F3 + Op5: the left panel late in the game, when upkeep swamps the team but tickets still get fixed.
for (const [w, h] of [[1440, 860], [1280, 720]]) {
  const name = `f3-left-panel-${w}x${h}`;
  if (!want(name) && !want('f3-left-panel')) continue;
  const page = await open(w, h);
  await setup(page, { headcount: 110, techs: 6, rack: 'proper_rack', rack2: 'proper_rack', apps: 70, backlog: 2, sla: 0.96, day: 300.2, secAct: true });
  await settle(page, 3000);
  await shot(page, name, { x: 0, y: 0, width: 620, height: h });
  // The drill-down behind the Upkeep row (after the restructure only).
  if (w === 1440 && (await page.locator('[data-drill-row="upkeep"]').count())) {
    await page.locator('[data-drill-row="upkeep"]').click();
    await page.mouse.move(700, 300);
    await page.waitForTimeout(400);
    await shot(page, `${name}-drill`, { x: 0, y: 0, width: 660, height: h });
  }
  await page.close();
}

// R13: the same camera at four company sizes.
for (const n of [16, 30, 60]) {
  const name = `r13-office-${String(n).padStart(3, '0')}`;
  if (!want(name) && !want('r13-office')) continue;
  const page = await open();
  await setup(page, { headcount: n, techs: Math.min(6, 1 + Math.floor(n / 20)), rack: 'proper_rack', rack2: n > 80 ? 'proper_rack' : undefined, backlog: Math.round(n / 3), secAct: n >= 30 });
  await settle(page, 9000);
  await shot(page, name);
  await page.close();
}

// R13: the worst queue the office can show (bubbles are a compressed sample of the backlog).
if (want('r13-queue')) {
  const page = await open();
  await setup(page, { headcount: 60, techs: 4, rack: 'proper_rack', backlog: 200, secAct: true });
  await page.evaluate(() => window.__game.command({ type: 'setSpeed', speed: 0 }));
  await page.waitForTimeout(5000); // let the hiring toasts clear
  await shot(page, 'r13-queue');
  await page.close();
}

// R17: the settings dialog.
if (want('r17-settings')) {
  const page = await open();
  await page.click('.icon-btn[title="Settings"]');
  await page.waitForSelector('.settings');
  await page.waitForTimeout(300);
  await shot(page, 'r17-settings', { x: 420, y: 200, width: 600, height: 480 });
  await page.close();
}

console.log(errors.length ? errors.join('\n') : 'no console errors');
await browser.close();
