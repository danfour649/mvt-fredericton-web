// Run against npm run preview with Playwright on NODE_PATH.
// CHROME_BIN=/usr/bin/chromium node tools/three-spike.cjs http://localhost:4173/
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://localhost:4173/');
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    for (const mode of ['maplibre', 'canvas', 'three', 'fallback']) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
        userAgent:
          'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 Chrome/137.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/527.0;]',
      });
      const errors = [],
        modules = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('request', (r) => {
        if (/\/(ThreeStreet|three\.module)-/.test(r.url())) modules.push(r.url());
      });
      await page.route('**/*', (r) =>
        new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort(),
      );
      await page.addInitScript((mode) => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (type === 'webgl2' && mode === 'fallback') return null;
          const ctx = getContext.call(this, type, ...args);
          if (type === 'webgl2' && ctx) window.testGL = ctx;
          return ctx;
        };
      }, mode);
      const url = new URL(base);
      if (mode !== 'maplibre') url.searchParams.set('renderer', mode === 'fallback' ? 'three' : mode);
      if (mode !== 'fallback') url.searchParams.set('scenario', 'demo');
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__mvtBooted && !document.querySelector('#loading'));
      const layer = (expected) =>
        page.waitForFunction(
          (expected) => document.querySelector('#map canvas')?.dataset.street === expected,
          expected,
        );
      if (mode === 'maplibre') assert.match(await page.locator('#renderer-name').textContent(), /MapLibre/);
      if (mode === 'fallback') {
        await page.touchscreen.tap(190, 475);
        await layer('canvas');
        assert.match(await page.locator('#renderer-name').textContent(), /fallback/);
      } else {
        if (mode === 'three') await layer('three');
        assert.equal(modules.length > 0, mode === 'three');
        assert.equal(await page.evaluate(() => window.__game.buildFrame().playerInCar), true);
        // End-to-end animation frame cadence, not GPU timings or a hardware budget.
        const intervals = await page.evaluate(async () => {
          const ticks = [];
          for (let i = 0; i < 36; i++) ticks.push(await new Promise(requestAnimationFrame));
          return ticks
            .slice(6)
            .map((t, i) => t - ticks[i + 5])
            .sort((a, b) => a - b);
        });
        console.log(mode, '30 frame intervals (ms)', {
          median: intervals[15].toFixed(1),
          p95: intervals[28].toFixed(1),
        });
        if (mode === 'three') {
          await page.setViewportSize({ width: 844, height: 390 });
          await page.evaluate(() => window.__game.setZoomView(420));
          await layer('overview');
          await page.evaluate(() => window.__game.setZoomView(null));
          await layer('three');
          await page.evaluate(() => {
            window.testLoss = window.testGL.getExtension('WEBGL_lose_context');
            window.testLoss.loseContext();
          });
          await layer('canvas');
          await page.evaluate(() => window.testLoss.restoreContext());
          await layer('three');
        }
      }
      assert.deepEqual(errors, []);
      console.log(mode, 'passed');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
