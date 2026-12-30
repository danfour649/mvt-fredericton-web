// Run against npm run preview with Playwright available to Node.
// Optional CHROME_BIN selects a local Chrome instead of Playwright's Chromium.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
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
const scales = [1, 1.7, 2];

async function audit() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      userAgent:
        'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 Chrome/137.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/527.0.0.42.76;]',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(process.argv[2] ?? 'http://localhost:4173/riverquest?fbclid=layout');
    await page.waitForSelector('#play:enabled');
    await page.evaluate(async () => {
      await document.fonts.ready;
      // Stress the HUD with large scores and a visible catch panel.
      document.querySelector('#best').textContent = '123456';
      document.querySelector('#score').textContent = '12345';
      document.querySelector('#landing').hidden = false;
      document.querySelector('#species').textContent = 'Atlantic sturgeon';
      document.querySelector('#award').textContent = 'Record 12345 · Next sturgeon';
      document.querySelector('#target').textContent = 'Lv 4 · Atlantic sturgeon';
      document.querySelector('#location').textContent = 'Saint John River, NB';
      document.querySelector('#weight').textContent = '24.24 kg · +1111 pts';
    });
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      for (const scale of scales) {
        const failures = await page.evaluate(async (scale) => {
          document.documentElement.style.webkitTextSizeAdjust = scale * 100 + '%';
          // Give the measurement and placement observers a layout pass each.
          for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
          const problems = [];
          const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
          if (Math.abs(rect('.text-probe').height - scale * 100) > 2)
            problems.push('text inflation not reproduced');
          for (const selector of ['#sound', '#pause', '#play']) {
            const box = rect(selector);
            if (box.width < 56 || box.height < 56) problems.push(selector + ' target too small');
          }
          if (rect('#pause').left - rect('#sound').right < 12) problems.push('buttons too close');
          for (const selector of [
            'header h1',
            '.place',
            '.tools',
            '.stats',
            '#play',
            '#landing',
            '#weight',
            '#best',
          ]) {
            const box = rect(selector);
            if (
              box.left < -0.5 ||
              box.right > innerWidth + 0.5 ||
              box.top < 0 ||
              box.bottom > innerHeight + 0.5
            )
              problems.push(selector + ' outside viewport');
          }
          for (const [a, b] of [
            ['.stats', '#play'],
            ['#landing', '#controls'],
            ['header h1', '.tools'],
            ['.place', '.tools'],
            ['.stats span', '#score'],
            ['#target', '.tools'],
            ['#film', '#controls'],
          ]) {
            const x = rect(a),
              y = rect(b);
            if (x.width && x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top)
              problems.push(a + ' overlaps ' + b);
          }
          if (rect('#label').height > rect('#play').height) problems.push('cast label clipped');
          const stats = document.querySelector('.stats'),
            photo = document.querySelector('#photo');
          stats.hidden = true;
          photo.hidden = false;
          const controls = document.querySelector('#controls'),
            keep = document.querySelector('#keep');
          controls.classList.add('decide');
          keep.hidden = false;
          if (
            rect('#photo').width < 56 ||
            rect('#photo').height < 56 ||
            rect('#keep').left - rect('#photo').right < 12 ||
            rect('#keep').width < 56 ||
            rect('#keep').height < 56 ||
            rect('#play').left - rect('#keep').right < 12 ||
            rect('#play').right > innerWidth
          )
            problems.push('photo button too small or close');
          controls.classList.remove('decide');
          keep.hidden = true;
          stats.hidden = false;
          photo.hidden = true;
          return problems;
        }, scale);
        errors.push(...failures.map((reason) => width + 'x' + height + ' ' + scale + 'x ' + reason));
      }
    }
    assert.deepEqual(errors, []);
    console.log(sizes.length * scales.length + ' River Quest layouts passed');
  } finally {
    await browser.close();
  }
}
audit().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
