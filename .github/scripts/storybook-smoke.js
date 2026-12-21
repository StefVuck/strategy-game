// Loads the storybook, scrolls through every page and fails on any script error.
//   node storybook-smoke.js <url>
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(process.argv[2]);
  await page.waitForFunction(() => window.READY, null, { timeout: 120000 });
  const n = await page.evaluate(() => document.querySelectorAll('.step').length);
  for (let i = 0; i < n; i++) {
    await page.evaluate(i => {
      const el = document.querySelectorAll('.step')[i];
      scrollTo(0, el.offsetTop + el.offsetHeight / 2 - innerHeight / 2);
    }, i);
    await page.waitForTimeout(300);
  }
  await browser.close();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log(`storybook ok: ${n} pages`);
})().catch(e => { console.error(e); process.exit(1); });
