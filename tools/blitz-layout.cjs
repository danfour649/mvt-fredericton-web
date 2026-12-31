// Run against npm run preview. As with River Quest, this needs Playwright.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function audit() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--disable-webgl'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      userAgent:
        'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 Chrome/137.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/527.0.0.42.76;]',
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw Error('storage disabled');
        },
      });
      window.AudioContext = class {
        constructor() {
          throw Error('audio disabled');
        }
      };
    });
    await page.goto(process.argv[2] ?? 'http://localhost:4173/gnb?fbclid=layout');
    await page.waitForSelector('main.flat[data-started]');
    await page.evaluate(() => document.fonts.ready);
    const sizes = [
      [390, 844],
      [360, 740],
      [800, 360],
      [320, 480],
      [360, 620],
      [412, 770],
      [568, 320],
      [844, 390],
      [280, 545],
      [640, 280],
    ];
    for (const stage of ['ready', 'playing']) {
      if (stage === 'playing') await page.locator('#start').tap();
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        for (const scale of [1, 1.7, 2]) {
          const problems = await page.evaluate(
            async ({ stage, scale }) => {
              document.documentElement.style.webkitTextSizeAdjust = scale * 100 + '%';
              for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
              const failures = [];
              if (stage === 'playing') {
                document.querySelector('#cash').textContent = '$975,000,000';
                document.querySelector('#clock').textContent = '123.45s';
              }
              const rect = (q) => document.querySelector(q).getBoundingClientRect();
              if (Math.abs(rect('.text-probe').height - scale * 100) > 2) failures.push('text scale');
              const selectors =
                stage === 'ready'
                  ? ['.tools', 'h1', '#start', '.best', '.intro p']
                  : ['.tools', '.bar', '.desk', '.pin'];
              const els = [...document.querySelectorAll(selectors.join(','))];
              const name = (e) => e.id || e.className || e.localName;
              for (const [i, a] of els.entries()) {
                const r = a.getBoundingClientRect();
                if (
                  r.left < -0.6 ||
                  r.top < -0.6 ||
                  r.right > innerWidth + 0.6 ||
                  r.bottom > innerHeight + 0.6
                )
                  failures.push('clip ' + name(a));
                for (const b of els.slice(i + 1)) {
                  const s = b.getBoundingClientRect();
                  if (r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top)
                    failures.push('overlap ' + name(a) + ' ' + name(b));
                }
              }
              for (const q of [
                '#sound',
                '#help',
                ...(stage === 'ready' ? ['#start'] : ['#shortcuts button']),
              ]) {
                if (rect(q).height < 44 || rect(q).width < 44) failures.push('touch ' + q);
              }
              if (rect('#help').left - rect('#sound').right < 10) failures.push('tool spacing');
              return failures;
            },
            { stage, scale },
          );
          if (problems.length) errors.push([stage, width, height, scale, problems]);
        }
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // Simulate a toolbar expanding without firing window.resize.
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { value: 620, configurable: true });
      visualViewport.dispatchEvent(new Event('resize'));
    });
    assert.equal(await page.locator('main').evaluate((el) => el.offsetHeight), 620);
    await page.locator('#shortcuts button').first().tap();
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    await page.waitForSelector('dialog[open]');
    const frozen = await page.locator('#clock').textContent();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('#clock').textContent(), frozen);
    await page.locator('#go').tap();
    await page.waitForFunction(() => document.querySelector('#action').textContent === 'Run back');
    await page.locator('#action').tap();
    await page.waitForFunction(() => document.querySelector('#cash').textContent === '$100,000,000');
    if (errors.length) console.log(JSON.stringify(errors));
    assert.equal(errors.length, 0);
    console.log(
      'PASS: 60 title and map layouts, toolbar, pause, resume and a touch round trip with WebGL, audio and storage disabled.',
    );
  } finally {
    await browser.close();
  }
}
audit().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
