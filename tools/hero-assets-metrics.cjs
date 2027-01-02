// Production-build street metrics. Software WebGL (SwiftShader) is fine.
// CHROME_BIN=/usr/local/bin/google-chrome node tools/hero-assets-metrics.cjs http://127.0.0.1:4173/
const { chromium } = require('playwright');
const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/');

async function measure(browser, renderer) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  const bytes = { total: 0, street: 0, files: [] };
  page.on('response', async (res) => {
    try {
      const url = res.url();
      const buf = await res.body();
      bytes.total += buf.length;
      if (url.includes('/street/') || url.includes('/riverquest/rob.glb')) {
        bytes.street += buf.length;
        bytes.files.push({ url: url.replace(base.origin, ''), bytes: buf.length });
      }
    } catch {
      /* body unavailable */
    }
  });
  await page.addInitScript(() => {
    const counts = { calls: 0 };
    const wrap = (proto, name) => {
      const orig = proto[name];
      if (!orig) return;
      proto[name] = function (...args) {
        counts.calls++;
        return orig.apply(this, args);
      };
    };
    for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
      wrap(proto, 'drawElements');
      wrap(proto, 'drawArrays');
      wrap(proto, 'drawElementsInstanced');
      wrap(proto, 'drawArraysInstanced');
    }
    window.__drawCounts = counts;
    window.__resetDraws = () => {
      counts.calls = 0;
    };
  });
  const url = new URL(base);
  url.searchParams.set('renderer', renderer);
  url.searchParams.set('scenario', 'demo');
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__mvtBooted && !document.querySelector('#loading'));
  if (renderer === 'three') {
    await page.waitForFunction(() => document.querySelector('#map canvas')?.dataset.street === 'three');
  }
  await page.waitForTimeout(1500);
  const sample = await page.evaluate(async () => {
    const intervals = [];
    const draws = [];
    let last = await new Promise(requestAnimationFrame);
    for (let i = 0; i < 40; i++) {
      window.__resetDraws();
      const now = await new Promise(requestAnimationFrame);
      intervals.push(now - last);
      draws.push(window.__drawCounts.calls);
      last = now;
    }
    intervals.sort((a, b) => a - b);
    draws.sort((a, b) => a - b);
    return {
      medianMs: intervals[20],
      p95Ms: intervals[38],
      medianDraws: draws[20],
      p95Draws: draws[38],
      street: document.querySelector('#map canvas')?.dataset.street || null,
      hero: window.__mvtHeroAssets ? window.__mvtHeroAssets() : null,
      rob: window.__mvtMiniRob ? window.__mvtMiniRob() : null,
    };
  });
  await page.close();
  return { renderer, ...sample, bytes };
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/local/bin/google-chrome',
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const three = await measure(browser, 'three');
    const maplibre = await measure(browser, 'maplibre');
    const canvas = await measure(browser, 'canvas');
    console.log(JSON.stringify({ three, maplibre, canvas }, null, 2));
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
