// Render the title art without game controls. Run against npm run preview.
const { chromium } = require('playwright');

async function card() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--disable-webgl'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.goto(process.argv[2] ?? 'http://localhost:4173/gnb');
    await page.waitForSelector('main.flat');
    await page.addStyleTag({
      content: [
        '.tools,.best,#start,.intro p {display:none}',
        'header {top:40px;left:54px}.brand{font-size:46px}',
        '.character {width:630px;right:1.4%;bottom:auto;top:24px}',
        '.character .name{top:467px;bottom:auto;font-size:44px;left:46%}',
        '.intro {left:5%;top:53%;font-size:11.7px} h1:after{display:none}',
        '.legal {font-size:17px;left:55px;bottom:34px;opacity:1}',
        '.rays{background-color:#009ece33}',
      ].join('\n'),
    });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await document.querySelector('.character img').decode();
      const scene = new Image();
      scene.src = '/blitz/scene.webp';
      await scene.decode();
    });
    await page.screenshot({ path: 'public/blitz/sue-holt.jpg', type: 'jpeg', quality: 93 });
  } finally {
    await browser.close();
  }
}
card().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
