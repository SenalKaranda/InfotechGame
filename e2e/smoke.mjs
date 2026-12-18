// End-to-end smoke test against a running dev/preview server.
// Usage: node e2e/smoke.mjs [url] [screenshot-dir]
// Drives the real UI: welcome → start → GPU-pick an IT desk slot in the 3D view → install a desk →
// hire → run the clock → card + QBR modals → settings. Fails on any console error.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? 'test-results/smoke';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const state = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__game.state)));

// The first dev-server visit can trigger Vite's dependency pre-bundling and a full reload: let it settle.
await page.goto(url);
await page.waitForTimeout(3000);
await page.waitForFunction(() => !!window.__game, null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('.welcome', { timeout: 15000 });
check('welcome modal shows on a fresh save', true);
const day0 = (await state()).day;
await page.waitForTimeout(800);
check('clock is held until Start', (await state()).day === day0);
await shot('01-welcome');

await page.click('.welcome .btn.primary');
await page.waitForSelector('.welcome', { state: 'detached' });
check('Start closes the welcome modal', true);

// Click the empty IT desk slot in the 3D view: exercises the GPU id pass end to end.
const pt = await page.evaluate(() => {
  const v = window.__view;
  const slot = v.scene.layout.slots.find((s) => s.id === 'it_desk_1');
  const r = v.canvas.getBoundingClientRect();
  const [x, y] = v.renderer.camera.project(slot.x, slot.y, 4, r.width, r.height);
  return { x: r.left + x, y: r.top + y };
});
await page.mouse.move(pt.x, pt.y);
await page.waitForTimeout(400);
await page.mouse.click(pt.x, pt.y);
await page.waitForTimeout(400);
const inspectorTitle = (await page.locator('.inspector h3').count()) ? await page.locator('.inspector h3').textContent() : null;
check('clicking the IT desk slot opens the inspector', !!inspectorTitle && /desk/i.test(inspectorTitle), inspectorTitle ?? 'no inspector');
await shot('02-inspector');

if (inspectorTitle) {
  await page.locator('.inspector .option', { hasText: 'Standard desk' }).locator('button').click();
  await page.waitForTimeout(200);
  check('desk installed through the inspector', (await state()).slots.it_desk_1 === 'standard_desk');
}

const hire = page.locator('.panel.left button', { hasText: 'Hire tech' });
const canHire = await hire.isEnabled();
check('hire button is enabled once a desk exists', canHire);
if (canHire) await hire.click();
await page.waitForTimeout(300);
let s = await state();
check('a tech was hired', s.techs.length === 1, `${s.techs.length} techs, budget ${Math.round(s.budget)}`);

// With the only desk taken, the hire hint offers "Show me", which must open the next empty desk slot.
const showMe = page.locator('.panel.left .hint .link', { hasText: 'Show me' });
if (await showMe.count()) {
  await showMe.click();
  await page.waitForTimeout(600);
}
const t2 = (await page.locator('.inspector h3').count()) ? await page.locator('.inspector h3').textContent() : '';
check('"Show me" opens the next empty IT desk slot', /IT desk 2/.test(t2), t2 || 'no inspector');
await shot('02b-show-me');

// Run the clock at 3x for a while.
await page.click('.speed button:nth-child(4)');
await page.waitForTimeout(6000);
s = await state();
check('time advances at 3x', s.day > 2, `day ${s.day.toFixed(2)}`);
check('tickets are flowing', s.createdTotal > 0 && s.resolvedTotal > 0, `created ${s.createdTotal.toFixed(1)}, resolved ${s.resolvedTotal.toFixed(1)}`);
await shot('03-running');

// Pause with Space, with a button focused: Space must pause, not click the button again.
// The 1x button is always enabled; if Space re-clicked it, the game would unpause at once.
await page.locator('.speed button:nth-child(2)').focus();
await page.keyboard.press('Space');
await page.waitForTimeout(300);
check('Space pauses, even with a speed button focused', (await state()).speed === 0 && (await page.locator('.paused').count()) === 1);
await page.keyboard.press('Space');

// Force a crisis card and check the non-blocking card UI.
await page.evaluate(() => {
  const g = window.__game;
  g.state.card = { id: 'reply_all', deadline: g.state.day + 7.5 };
});
await page.waitForSelector('.card-modal');
await shot('04-card');
await page.locator('.card-modal .card-option').first().click();
await page.waitForTimeout(250);
check('choosing a card option resolves it', (await state()).card === null);

// Jump to the QBR.
await page.evaluate(() => {
  const g = window.__game;
  g.state.qbr.next = g.state.day + 0.05;
});
await page.waitForSelector('.qbr', { timeout: 8000 });
await shot('05-qbr');
await page.locator('.qbr .card-option.default').click();
await page.waitForTimeout(250);
s = await state();
check('QBR resolves and lands in history', s.qbr.pending === null && s.qbr.history.length === 1);

// Settings: pixel scale persists.
await page.click('.icon-btn[title="Settings"]');
await page.waitForSelector('.settings');
await page.locator('.settings input[type=range]').first().fill('3');
await page.waitForTimeout(300);
await shot('06-settings');
check('pixel scale setting persists', (await page.evaluate(() => localStorage.getItem('infotech.pixelScale'))) === '3');
await page.locator('.settings .btn.primary').click();

// Save round trip: reload keeps the game.
await page.evaluate(() => window.__game.save());
const before = (await state()).day;
await page.reload();
await page.waitForTimeout(1500);
s = await state();
check('save survives a reload', s.flags.welcomed && s.techs.length === 1 && s.day >= before - 0.01, `day ${s.day.toFixed(2)}`);
check('no welcome modal after reload', (await page.locator('.welcome').count()) === 0);

// Hover label: the player reads as the IT manager, and the label clears when the camera moves away
// under a still mouse (it used to stay, naming whoever had been under the cursor).
{
  const hp = await page.evaluate(() => {
    const v = window.__view, r = v.canvas.getBoundingClientRect();
    const h = v.scene.headPosition('player_99');
    const [x, y] = v.renderer.camera.project(h[0], h[1], h[2] - 6, r.width, r.height);
    return { x, y };
  });
  await page.mouse.move(hp.x, hp.y);
  await page.waitForTimeout(600);
  const before = (await page.locator('.hover-tag').count()) ? await page.locator('.hover-tag').textContent() : '';
  await page.evaluate(() => window.__view.focusOn(3, 12));
  await page.waitForTimeout(2000);
  const after = (await page.locator('.hover-tag').count()) ? await page.locator('.hover-tag').textContent() : '';
  check('hovering you says IT Manager; label clears when the camera moves away', /IT Manager/.test(before) && !/IT Manager/.test(after), `before "${before}", after "${after}"`);
}

// Sandboxed frames and some private modes throw on localStorage access: the game must still boot and run.
const blocked = await browser.newPage({ viewport: { width: 1440, height: 860 } });
const blockedErrors = [];
blocked.on('pageerror', (e) => blockedErrors.push(e.message));
await blocked.addInitScript(() => {
  Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
});
await blocked.goto(url);
await blocked.waitForSelector('.welcome', { timeout: 15000 }).catch(() => {});
const bootedBlocked = (await blocked.locator('.welcome').count()) === 1;
if (bootedBlocked) {
  await blocked.click('.welcome .btn.primary');
  await blocked.waitForTimeout(1500);
}
const dayBlocked = await blocked.evaluate(() => window.__game?.state.day ?? -1);
check('boots and runs with localStorage blocked', bootedBlocked && dayBlocked > 0 && blockedErrors.length === 0, `day ${dayBlocked.toFixed?.(2)} ${blockedErrors.join(' | ')}`);
await blocked.close();

const perf = await page.evaluate(() => window.__view.perf);
console.log(`perf (SwiftShader, CPU-rendered: not representative of a real GPU): ${perf.fps.toFixed(0)} fps, ${perf.slices} slices, ${perf.drawCalls} calls`);
check('no console errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
