// Usage: node e2e/shots.mjs <url> <outdir> — screenshots the office at several yaws.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out] = [process.argv[2], process.argv[3]];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.goto(url);
await page.waitForTimeout(2500);
const yaws = [0.55, 2.2, 3.7, 5.3];
for (const [i, yaw] of yaws.entries()) {
  await page.evaluate((y) => { window.__view.renderer.camera.yaw = y; }, yaw);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/yaw${i}.png` });
}
const perf = await page.evaluate(() => JSON.stringify(window.__view.perf));
console.log('perf', perf);
console.log('errors', errors.length ? errors.join('\n') : 'none');
await browser.close();
