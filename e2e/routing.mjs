// Routing check: with three techs busy, nobody may walk through the IT partition (x = 15 m, y < 6.4 m).
// Usage: node e2e/routing.mjs [url]. Exits 1 on any crossing or if techs never left the IT area.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://localhost:5173/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
await page.goto(url);
await page.waitForTimeout(2000);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('.welcome');
await page.click('.welcome .btn.primary');
const res = await page.evaluate(async () => {
  const g = window.__game, sc = window.__view.scene, M = 16;
  g.state.budget = 50000;
  for (const id of ['it_desk_1', 'it_desk_2', 'it_desk_3']) g.command({ type: 'buyItem', slot: id, item: 'standard_desk' });
  for (let i = 0; i < 3; i++) g.command({ type: 'hire' });
  g.state.company.headcount = 16;
  let crossings = 0, samples = 0, trips = 0;
  const last = new Map(), wasOut = new Map();
  const t0 = performance.now();
  while (performance.now() - t0 < 30000) {
    g.state.backlog = Math.max(g.state.backlog, 16);
    for (const c of sc.characters) {
      if (!c.present) continue;
      const p = last.get(c.id);
      // crossing the partition segment: x = 15 m, y in [0, 6.4] m
      if (p && (p.x - 15 * M) * (c.x - 15 * M) < 0) {
        const t = (15 * M - p.x) / (c.x - p.x), y = p.y + t * (c.y - p.y);
        if (y < 6.4 * M) crossings++;
      }
      if (c.role === 'it') {
        const out = c.x < 15 * M;
        if (out && !wasOut.get(c.id)) trips++;
        wasOut.set(c.id, out);
      }
      last.set(c.id, { x: c.x, y: c.y });
      samples++;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  const names = sc.characters.filter((c) => c.present && c.role === 'it').map((c) => c.name);
  return { crossings, samples, trips, names, roster: g.state.techs.map((t) => t.name) };
});
console.log(JSON.stringify(res));
await browser.close();
const ok = res.crossings === 0 && res.trips >= 2 && JSON.stringify(res.names) === JSON.stringify(res.roster);
console.log(ok ? 'PASS  routing: no partition crossings, techs left the IT area, names match the roster' : 'FAIL  routing');
process.exit(ok ? 0 : 1);
