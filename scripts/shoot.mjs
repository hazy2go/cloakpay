/**
 * Screenshot + overflow probe for design review.
 *
 * Drives the locally installed Chrome through puppeteer-core with real device
 * emulation, so mobile captures reflect an actual phone viewport rather than a
 * narrow desktop window.
 *
 *   node scripts/shoot.mjs <url> <out-dir> [name]
 */

import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const url = process.argv[2] ?? 'http://localhost:3111/';
const outDir = process.argv[3] ?? '.shots';
const name = process.argv[4] ?? 'home';

mkdirSync(outDir, { recursive: true });

const VIEWPORTS = [
  { id: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false },
  { id: 'mobile', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true },
];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'shell',
  args: ['--hide-scrollbars', '--disable-gpu'],
});

for (const vp of VIEWPORTS) {
  const page = await browser.newPage();
  await page.setViewport(vp);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // Let fonts settle so text metrics are real.
  await page.evaluate(() => document.fonts.ready);
  // Long enough for the board's staggered entrance to finish; a shorter wait
  // captures rows mid-animation and reads as a rendering defect.
  await new Promise(r => setTimeout(r, 5000));

  // Scroll the whole page so scroll-triggered reveals actually fire. Without
  // this a full-page capture shows them at their start state and reports a
  // defect that no real visitor would ever see.
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.75;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 180));
    }
    window.scrollTo(0, 0);
    // Long enough for the last triggered reveal to finish; capturing sooner
    // photographs the animation rather than the design.
    await new Promise(r => setTimeout(r, 2000));
  });

  const report = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      if (r.right > vw + 1 || r.left < -1) {
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.getAttribute('class') || '').slice(0, 48),
          w: Math.round(r.width),
          right: Math.round(r.right),
        });
      }
    }
    return {
      vw,
      scrollW: document.documentElement.scrollWidth,
      overflows: document.documentElement.scrollWidth > vw + 1,
      offenders: offenders.slice(0, 10),
    };
  });

  console.log(`\n[${vp.id}] viewport=${report.vw} scrollWidth=${report.scrollW} overflow=${report.overflows}`);
  for (const o of report.offenders) console.log(`   ${o.tag}.${o.cls} w=${o.w} right=${o.right}`);

  await page.screenshot({ path: `${outDir}/${name}-${vp.id}.png`, fullPage: true });
  await page.close();
}

await browser.close();
console.log(`\nwrote ${outDir}/${name}-{desktop,mobile}.png`);
