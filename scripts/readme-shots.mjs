/**
 * Screenshots for the README, from a running site, in showcase mode so the
 * whole flow can be captured without a wallet or money.
 *
 *   node scripts/readme-shots.mjs [base-url] [out-dir]
 *   node scripts/readme-shots.mjs https://cloakpay-mu.vercel.app docs/images
 */

import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = process.argv[2] ?? 'https://cloakpay-mu.vercel.app';
const OUT = process.argv[3] ?? 'docs/images';
mkdirSync(OUT, { recursive: true });

const wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'shell', args: ['--hide-scrollbars'] });

async function page(width, height, mobile = false) {
  const p = await browser.newPage();
  await p.setViewport({ width, height, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  return p;
}
async function go(p, path, settle = 3500) {
  await p.goto(BASE + path, { waitUntil: 'networkidle2', timeout: 120_000 });
  await p.evaluate(() => document.fonts.ready);
  await wait(settle);
}
async function click(p, text, settle = 1200) {
  const ok = await p.evaluate(t => {
    const el = [...document.querySelectorAll('button,a')].find(e => e.textContent.trim().startsWith(t));
    el?.click();
    return Boolean(el);
  }, text);
  if (!ok) throw new Error(`no button "${text}"`);
  await wait(settle);
}
/** Screenshot, then shrink to 1x width and compress, so images stay light on GitHub. */
async function shot(p, name, opts = {}) {
  const buf = await p.screenshot({ ...opts, type: 'png' });
  const vw = p.viewport().width;
  await sharp(buf).resize({ width: vw <= 500 ? vw * 2 : vw }).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(`${OUT}/${name}.png`);
  console.log('wrote', name);
}
async function shotSection(p, selectorText, name, pad = 0) {
  // The sticky header would sit on top of a section scrolled into view.
  await p.evaluate(() => { document.querySelector('header').style.position = 'static'; });
  const box = await p.evaluate(t => {
    const h = [...document.querySelectorAll('h2')].find(e => e.textContent.trim().startsWith(t));
    const s = h?.closest('section');
    if (!s) return null;
    s.scrollIntoView();
    const r = s.getBoundingClientRect();
    return { x: 0, y: r.top + window.scrollY, width: document.documentElement.clientWidth, height: r.height };
  }, selectorText);
  if (!box) throw new Error(`no section "${selectorText}"`);
  await wait(600);
  await shot(p, name, { clip: { ...box, y: box.y - pad, height: box.height + pad * 2 }, captureBeyondViewport: true });
}

// ── Home ────────────────────────────────────────────────────────────────
const d = await page(1440, 900);
await go(d, '/?showcase=0', 4500);
await shot(d, 'hero');
await shotSection(d, 'The payment is public', 'cutaway');
await shotSection(d, 'What it costs', 'costs');
await shotSection(d, 'Pay from', 'networks', 48);

const m = await page(390, 844, true);
await go(m, '/?showcase=0', 4500);
await shot(m, 'hero-mobile');

// ── The account gate, with its preview ─────────────────────────────────
await go(d, '/dashboard?showcase=0');
await shot(d, 'gate');

// ── Showcase: create → link → checkout → paid → shield ──────────────────
const s = await page(1280, 860);
await go(s, '/create?showcase=1');
await click(s, 'Phantom');
await click(s, 'Sign message', 2000);
await s.type('input[inputmode=decimal]', '420');
await s.type('input[maxlength="280"]', 'Podcast edit, ep. 12');
await shot(s, 'create');
await click(s, 'Create link', 1800);
await shot(s, 'created');

await go(s, '/p/demo?a=420&m=Podcast%20edit%2C%20ep.%2012', 9000);
await shot(s, 'checkout', { fullPage: true });
await click(s, 'Connect wallet', 4000);
await click(s, 'Pay 420', 11_500);
await shot(s, 'paid', { fullPage: true });

await go(s, '/dashboard');
await click(s, 'Phantom');
await click(s, 'Sign message', 2500);
await click(s, 'Shield', 6500);
await shot(s, 'dashboard', { fullPage: true });

const sm = await page(390, 844, true);
await go(sm, '/p/demo?a=420&m=Podcast%20edit%2C%20ep.%2012&showcase=1', 9000);
await shot(sm, 'checkout-mobile');

await browser.close();
