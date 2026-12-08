// Renders the PNG favicon, Apple touch icon and the 1200 × 630 Open Graph image into public/.
// Uses Playwright with the locally installed Microsoft Edge (or Chromium via PW_CHANNEL=chromium).
// Run: npm run icons
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (f) => join(root, 'public', f);
const channel = process.env.PW_CHANNEL === 'chromium' ? undefined : 'msedge';

const mark = (size, color = '#4F46E5', bg = 'transparent', pad = 0) => {
  const cells = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      cells.push(
        `<rect x="${1 + c * 8}" y="${1 + r * 8}" width="6" height="6" rx="1.6" fill="${color}" opacity="${(r + c) % 2 === 0 ? 1 : 0.55}"/>`,
      );
  return `<div style="width:${size}px;height:${size}px;background:${bg};display:grid;place-items:center;border-radius:${pad ? size * 0.18 : 0}px">
    <svg viewBox="0 0 24 24" width="${size - pad * 2}" height="${size - pad * 2}">${cells.join('')}</svg></div>`;
};

// Score fills from Design.md §5.3, used only for the stylized tile grid.
const fills = ['#0F766E', '#7CCB8E', '#FADB5F', '#E8772E', '#B4232A', '#C9CFD8', '#C9CFD8', '#C9CFD8', '#C9CFD8'];
const tiles = Array.from({ length: 40 }, (_, i) => {
  const f = fills[(i * 7 + (i % 3)) % fills.length];
  const hatch = f === '#C9CFD8' ? 'background-image:repeating-linear-gradient(135deg,transparent 0 6px,rgb(0 0 0/8%) 6px 8px);' : '';
  return `<div style="background:${f};${hatch}border-radius:6px"></div>`;
}).join('');

const og = `<div style="width:1200px;height:630px;background:#0B1220;color:#E2E8F0;font-family:'Inter Variable',sans-serif;font-feature-settings:'cv05' 1;display:grid;grid-template-columns:560px 1fr;gap:48px;padding:72px;box-sizing:border-box">
  <div style="display:flex;flex-direction:column;justify-content:center;gap:24px">
    <div style="display:flex;align-items:center;gap:20px">${mark(84, '#A5B4FC')}<span style="font-size:64px;font-weight:600;letter-spacing:-1px">PQC-Azure</span></div>
    <div style="font-size:34px;line-height:1.25;color:#E2E8F0">Azure Services Post-Quantum Cryptography Readiness</div>
    <div style="font-size:22px;color:#94A3B8">Independent community project · evidence from official Microsoft documentation</div>
  </div>
  <div style="display:grid;grid-template-columns:repeat(5,1fr);grid-auto-rows:1fr;gap:10px;align-self:center;height:430px">${tiles}</div>
</div>`;

const browser = await chromium.launch({ channel });
const page = await browser.newPage({ deviceScaleFactor: 1 });
const inter = readFileSync(join(root, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).toString('base64');
const fontCss = `<style>@font-face{font-family:'Inter Variable';src:url(data:font/woff2;base64,${inter}) format('woff2');font-weight:100 900}</style>`;
async function shot(html, w, h, file) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><head>${fontCss}</head><body style="margin:0;background:transparent">${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out(file), omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
}
await shot(mark(32), 32, 32, 'favicon-32.png');
await shot(mark(180, '#4F46E5', '#FFFFFF', 28), 180, 180, 'apple-touch-icon.png');
await shot(og, 1200, 630, 'og-image.png');
await browser.close();
console.log('Rendered public/favicon-32.png, public/apple-touch-icon.png and public/og-image.png');
