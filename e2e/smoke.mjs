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
await page.waitForTimeout(400);
const goal0 = await page.locator('.goals li.current').textContent().catch(() => '');
check('goals panel starts at "Put a desk in the IT area"', /Put a desk/.test(goal0 ?? ''), goal0 ?? 'no goals panel');
const adv0 = (await page.locator('.advisor').textContent().catch(() => '')) ?? '';
check('the advisor agrees with the goals on a fresh start (one voice)', /Put a desk/.test(adv0), adv0);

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

// Close the inspector: the goals panel comes back, two goals further on.
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
const goal2 = await page.locator('.goals li.current').textContent().catch(() => '');
const goalsHead = await page.locator('.goals h3').textContent().catch(() => '');
check('desk + hire tick off two goals; the next one is a project', /automation project/.test(goal2 ?? '') && /2\/\d+ done/.test(goalsHead ?? ''), `${goalsHead} | ${goal2}`);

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

// KPI chips explain themselves: click opens "why", clicking elsewhere closes it.
await page.evaluate(() => window.__game.command({ type: 'setSpeed', speed: 0 }));
await page.locator('[data-kpi="sla"]').click();
await page.waitForTimeout(250);
const slaText = await page.locator('.kpi-detail').textContent().catch(() => '');
check('SLA chip opens a breakdown with where it is heading', /heading to/i.test(slaText ?? '') && /Tickets out/.test(slaText ?? ''));
await page.locator('[data-kpi="csat"]').click();
await page.waitForTimeout(250);
const csatText = await page.locator('.kpi-detail').textContent().catch(() => '');
check('CSAT chip lists what CSAT is made of', /Service level \(SLA\)/.test(csatText ?? '') && /Baseline/.test(csatText ?? ''));
await shot('05b-csat-detail');
await page.mouse.click(720, 560);
await page.waitForTimeout(250);
check('clicking elsewhere closes the breakdown', (await page.locator('.kpi-detail').count()) === 0);
await page.keyboard.press('Escape');

// The advisor's buttons go somewhere real. Hot servers → the server closet.
const saved = await page.evaluate(() => {
  const s = window.__game.state;
  const keep = { headcount: s.company.headcount, backlog: s.backlog };
  s.company.headcount = 28;
  s.backlog = 0;
  window.__game.command({ type: 'setSpeed', speed: 0 });
  return keep;
});
await page.waitForTimeout(450);
const adv1 = await page.locator('.advisor').textContent().catch(() => '');
await page.locator('.advisor .btn').click().catch(() => {});
await page.waitForTimeout(600);
const rackTitle = (await page.locator('.inspector h3').count()) ? await page.locator('.inspector h3').textContent() : '';
check('advisor: hot servers → its button opens a rack slot', /Servers at/.test(adv1 ?? '') && /rack slot/i.test(rackTitle ?? ''), `${adv1} → ${rackTitle}`);
await page.keyboard.press('Escape');

// Security act with no controls → the advisor points at a project, and its button finds it.
await page.evaluate(() => {
  const s = window.__game.state;
  s.slots.rack_1 = 'proper_rack';
  s.company.headcount = 31;
  s.flags.secAct = true;
  window.__game.command({ type: 'setSpeed', speed: 0 });
});
await page.waitForTimeout(450);
const adv2 = await page.locator('.advisor').textContent().catch(() => '');
await page.locator('.advisor .btn').click().catch(() => {});
await page.waitForTimeout(400);
const flashed = await page.locator('#proj-mfa.flash').count();
check('advisor: weak security → its button finds the MFA project', /Security/.test(adv2 ?? '') && flashed === 1, adv2 ?? '');
await shot('05c-security');
await page.evaluate((keep) => {
  const s = window.__game.state;
  s.company.headcount = keep.headcount;
  s.backlog = keep.backlog;
  s.slots.rack_1 = null;
  delete s.flags.secAct;
}, saved);

// Department requests (D39): the panel shows one, Start works, and the headcount explains growth.
await page.evaluate(() => {
  const s = window.__game.state;
  s.requests.open = [{ uid: 90, id: 'crm', cost: 800, arrived: s.day, expires: s.day + 40, progress: 0 }];
  s.requests.active = null;
  s.requests.nextAt = 1e9;
  s.budget = Math.max(s.budget, 5000);
  window.__game.command({ type: 'setSpeed', speed: 0 });
});
await page.waitForTimeout(450);
const reqCards = await page.locator('.requests [data-request="crm"]').count();
await page.locator('#req-90 .btn').click();
await page.waitForTimeout(250);
const activeReq = await page.evaluate(() => window.__game.state.requests.active);
check('a department request shows in Requests, and Start puts the team on it', reqCards === 1 && activeReq === 90, `cards ${reqCards}, active ${activeReq}`);
await page.locator('[data-kpi="growth"]').click();
await page.waitForTimeout(250);
const growthText = (await page.locator('[data-detail="growth"]').textContent().catch(() => '')) ?? '';
await shot('05d-growth');
check('clicking the headcount explains growth, including business enablement', /Business enablement/.test(growthText) && /Room to grow/.test(growthText), growthText.slice(0, 120));
await page.mouse.click(720, 640);

// IT area expansion (D40): fill the three desks, expand, and the annex slots open.
await page.evaluate(() => {
  const s = window.__game.state;
  for (const id of ['it_desk_1', 'it_desk_2', 'it_desk_3']) s.slots[id] ??= 'standard_desk';
  s.budget = Math.max(s.budget, 12000);
});
await page.waitForTimeout(450);
await page.locator('#expand-it .btn').click();
await page.waitForTimeout(250);
const annex = await page.evaluate(() => ({ flag: !!window.__game.state.flags.annex }));
await page.evaluate(() => window.__game.command({ type: 'buyItem', slot: 'it_desk_4', item: 'folding_table' }));
const desk4 = await page.evaluate(() => window.__game.state.slots.it_desk_4);
check('expanding the IT area unlocks the annex desk slots', annex.flag && desk4 === 'folding_table', JSON.stringify({ ...annex, desk4 }));
await shot('05e-annex');

// Breach fallout (D42): a breach shows up in the growth breakdown as customer trust.
await page.evaluate(() => {
  const s = window.__game.state;
  s.flags.secAct = true;
  s.security.fallout = 0.2;
  window.__game.command({ type: 'setSpeed', speed: 0 });
});
await page.waitForTimeout(450);
await page.locator('[data-kpi="growth"]').click();
await page.waitForTimeout(250);
const trustText = (await page.locator('[data-detail="growth"]').textContent().catch(() => '')) ?? '';
check('a breach shows in the growth breakdown as customer trust', /Customer trust/.test(trustText) && /×0\.80/.test(trustText) && /after a breach/.test(trustText), trustText.slice(0, 160));
await page.mouse.click(720, 640);
await page.evaluate(() => { window.__game.state.security.fallout = 0; delete window.__game.state.flags.secAct; });

// The board's security ask (D43): the security act brings the insurer's list to the Security panel.
await page.evaluate(() => {
  const s = window.__game.state;
  s.security.ask = -1;
  s.company.headcount = 30.5;
  window.__game.command({ type: 'setSpeed', speed: 1 });
});
await page.waitForFunction(() => window.__game.state.security.ask === 0, null, { timeout: 8000 }).catch(() => {});
await page.evaluate(() => window.__game.command({ type: 'setSpeed', speed: 0 }));
await page.waitForTimeout(400);
const askText = (await page.locator('#board-ask').textContent().catch(() => '')) ?? '';
check("the security act brings the insurer's list to the Security panel", /Board checks at the review in \d+ days/.test(askText) && /MFA/.test(askText) && /Tested backups/.test(askText), askText);
await page.evaluate(() => {
  const s = window.__game.state;
  s.requests.open = [];
  s.requests.active = null;
});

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

// ── Approved review fixes (R2, R4a, R5, R19) ──
await page.evaluate(() => { const s = window.__game.state; s.card = null; s.qbr.pending = null; window.__game.command({ type: 'setSpeed', speed: 3 }); });
// R5: full-screen settings stop the clock.
await page.click('button[title=Settings]');
await page.waitForSelector('.modal.settings');
const dayA = await page.evaluate(() => window.__game.state.day);
await page.waitForTimeout(1500);
const dayB = await page.evaluate(() => window.__game.state.day);
check('settings stops the clock (R5)', dayB === dayA, `day ${dayA} -> ${dayB}`);
// R2: a malformed import is refused and the game carries on.
await page.fill('.modal.settings textarea', btoa(JSON.stringify({ v: 5, savedAt: 0, state: {} })));
await page.getByRole('button', { name: 'Import' }).click();
await page.waitForTimeout(300);
const importMsg = (await page.locator('.modal.settings').textContent()) ?? '';
const stillOk = await page.evaluate(() => typeof window.__game.state.company?.headcount === 'number');
check('a malformed import is refused and the live game is untouched (R2)', /Import failed/.test(importMsg) && stillOk, importMsg.slice(-80));
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
const dayC = await page.evaluate(() => window.__game.state.day);
await page.waitForTimeout(800);
const dayD = await page.evaluate(() => window.__game.state.day);
check('the clock runs again after settings closes', dayD > dayC, `day ${dayC} -> ${dayD}`);
// R5: the board review shows how long you have, in real seconds, at 3×.
await page.evaluate(() => { const s = window.__game.state; s.day = s.qbr.next - 0.02; });
await page.waitForSelector('#qbr-timer', { timeout: 8000 }).catch(() => {});
const qt1 = Number(((await page.locator("#qbr-timer").textContent().catch(() => '')) ?? '').match(/(\d+) s/)?.[1] ?? NaN);
await page.waitForTimeout(3000);
const qt2 = Number(((await page.locator("#qbr-timer").textContent().catch(() => '')) ?? '').match(/(\d+) s/)?.[1] ?? NaN);
check("the review countdown runs in real seconds at 3× (R5)", qt1 >= 20 && qt1 - qt2 >= 2 && qt1 - qt2 <= 4, `${qt1}s -> ${qt2}s`);
await page.evaluate(() => window.__game.command({ type: 'chooseQbr', choice: 'honest' }));
// R4a: a hidden tab catches up when it comes back.
const dayE = await page.evaluate(() => window.__game.state.day);
await page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  const real = Date.now;
  Date.now = () => real() + 10 * 60 * 1000; // ten minutes later
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Date.now = real;
});
await page.waitForTimeout(400);
const dayF = await page.evaluate(() => window.__game.state.day);
const outShown = (await page.locator('[aria-label="While you were out"]').count()) === 1;
check('a hidden tab catches up when it comes back (R4a)', dayF - dayE > 15 && outShown, `+${(dayF - dayE).toFixed(1)} days, report ${outShown}`);
await page.locator('[aria-label="While you were out"] .btn').first().click().catch(() => {});
// R19: Escape clears the 3D selection as well as the inspector.
await page.evaluate(() => { window.__view.scene.selectedId = 5; });
await page.keyboard.press('Escape');
const sel = await page.evaluate(() => window.__view.scene.selectedId);
check('Escape clears the 3D selection (R19)', sel === 0, `selectedId ${sel}`);
// O3a: Series A waits for a pending board review, then ends the build; a new run backs up the old one.
await page.evaluate(() => {
  const s = window.__game.state;
  s.card = null;
  s.company.headcount = 59.99;
  s.company.peakHeadcount = 59.99;
  s.day = s.qbr.next - 0.02;
  window.__game.command({ type: 'setSpeed', speed: 3 });
});
await page.waitForFunction(() => window.__game.state.flags.seriesA && !!window.__game.state.qbr.pending, null, { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(400);
const stacked = (await page.locator('[aria-label="Series A"]').count()) > 0;
await page.evaluate(() => window.__game.command({ type: 'chooseQbr', choice: 'honest' }));
await page.waitForSelector('[aria-label="Series A"]', { timeout: 5000 }).catch(() => {});
const primary = (await page.locator('[aria-label="Series A"] .btn.primary').textContent().catch(() => '')) ?? '';
check('Series A waits for the board review, then shows with "Keep playing" as the safe default (O3a)', !stacked && /Keep playing/.test(primary), `stacked ${stacked}, primary "${primary}"`);
const oldDay = await page.evaluate(() => window.__game.state.day);
await page.getByRole('button', { name: 'Start a new run' }).click();
await page.waitForSelector('.welcome', { timeout: 5000 }).catch(() => {});
const fresh = await page.evaluate(() => {
  const bak = localStorage.getItem('infotech.save.bak');
  return { day: window.__game.state.day, seriesA: !!window.__game.state.flags.seriesA, bakDay: bak ? JSON.parse(bak).state.day : null };
});
check('"Start a new run" starts fresh and keeps the old run as the backup', fresh.day === 0 && !fresh.seriesA && (await page.locator('.welcome').count()) === 1 && Math.abs((fresh.bakDay ?? 0) - oldDay) < 1, JSON.stringify({ ...fresh, oldDay }));
await page.click('.welcome .btn.primary');
await page.evaluate(() => window.__game.command({ type: 'setSpeed', speed: 0 }));

// Sandboxed frames and some private modes throw on localStorage access: the game must still boot and run.
// ── follow-ups: the left panel summary (F3, Op5), the office growing (R13), reduced motion (R17) ──
const fu = await browser.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
fu.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
fu.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await fu.goto(url);
await fu.waitForFunction(() => !!window.__game, null, { timeout: 20000 });
// A clean start, so no saved game or "while you were out" report is in the way.
await fu.evaluate(() => localStorage.clear());
await fu.reload();
await fu.waitForSelector('.welcome', { timeout: 15000 });
await fu.click('.welcome .btn.primary');
await fu.waitForSelector('.welcome', { state: 'detached' });
const seated = () => fu.evaluate(() => window.__view.scene.characters.filter((c) => c.role === 'employee' && c.present).length);
const grow = (n) =>
  fu.evaluate((n) => {
    const s = window.__game.state;
    s.company.headcount = n;
    s.company.peakHeadcount = Math.max(s.company.peakHeadcount, n);
    s.qbr.next = s.day + 60;
    s.flags.seriesA = true;
    s.flags.milestoneSeen = true;
  }, n);
await fu.evaluate(() => window.__game.command({ type: 'setSpeed', speed: 0 }));
await grow(16);
await fu.waitForTimeout(400);
const at16 = await seated();
await grow(30);
await fu.waitForTimeout(400);
const at30 = await seated();
await grow(60);
await fu.waitForTimeout(400);
const at60 = await seated();
check('the office shows the company growing past 16 people (R13)', at16 === 16 && at30 === 30 && at60 > 40, `${at16} / ${at30} / ${at60} at 16 / 30 / 60`);
// A team that fixes every ticket but skips most of its maintenance: two numbers, not one "load".
await fu.evaluate(() => {
  const s = window.__game.state;
  s.apps = 70;
  s.backlog = 1;
  s.flags.secAct = true;
  window.__game.command({ type: 'setSpeed', speed: 1 });
});
await fu.waitForTimeout(600);
await fu.evaluate(() => window.__game.command({ type: 'setSpeed', speed: 0 }));
await fu.waitForTimeout(300);
const fits = await fu.evaluate(() => {
  const e = document.querySelector('.panel.left');
  return [e.scrollHeight, e.clientHeight];
});
check('the left panel fits without scrolling at 1440×860 (F3)', fits[0] <= fits[1], `${fits[0]} / ${fits[1]} px`);
const ticketsRow = (await fu.locator('[data-drill-row="tickets"]').textContent().catch(() => '')) ?? '';
const upkeepRow = (await fu.locator('[data-drill-row="upkeep"]').textContent().catch(() => '')) ?? '';
await fu.locator('[data-drill-row="upkeep"]').click();
const upkeepText = (await fu.locator('.drill').textContent().catch(() => '')) ?? '';
check('ticket load and skipped upkeep are separate values (Op5)', /Tickets\s*\d+%/.test(ticketsRow) && /% done/.test(upkeepRow) && /Skipped[\d.]+\/day/.test(upkeepText), `${ticketsRow} | ${upkeepRow}`);
await fu.keyboard.press('Escape');
check('Escape closes the drill-down', (await fu.locator('.drill').count()) === 0);
// Reduced motion: the Settings toggle drives the view and the UI's animations.
await fu.click('.icon-btn[title="Settings"]');
await fu.locator('.settings label', { hasText: 'Reduce motion' }).locator('input').check();
const calm = await fu.evaluate(() => [window.__view.settings.reduceMotion, document.documentElement.classList.contains('reduce-motion')]);
await fu.locator('.settings label', { hasText: 'Reduce motion' }).locator('input').uncheck();
const lively = await fu.evaluate(() => window.__view.settings.reduceMotion);
check('the reduce-motion toggle reaches the office and the UI (R17)', calm[0] === true && calm[1] === true && lively === false, JSON.stringify({ calm, lively }));
await fu.close();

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
