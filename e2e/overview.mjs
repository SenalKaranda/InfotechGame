// Usage: node e2e/overview.mjs <url> <out.png> [yaw] [zoom] [pixelScale]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, yaw = '0.55', zoom = '1.15', ps = '3'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url);
await page.waitForTimeout(1500);
await page.evaluate(([y, z, p]) => { const v = window.__view; v.renderer.camera.yaw = +y; v.renderer.camera.zoom = +z; v.zoomGoal = +z; v.settings.pixelScale = +p; }, [yaw, zoom, ps]);
await page.waitForTimeout(1200);
await page.screenshot({ path: out });
console.log('errors', errors.length ? errors.join('\n') : 'none');
await browser.close();
