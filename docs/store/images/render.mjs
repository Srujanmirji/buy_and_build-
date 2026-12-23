// Draws both Play pictures from the HTML beside this file. Uses installed Chrome.
// Run from the repo root: node docs/store/images/render.mjs [path to playwright-core]
// Chrome saves both as 24-bit PNG, which is right for the feature graphic. Google wants the icon as
// 32-bit, so add its (fully opaque) alpha channel afterwards, with Python's Pillow:
//   python3 -c "from PIL import Image; p='docs/store/images/play-icon-512.png'; Image.open(p).convert('RGBA').save(p, optimize=True)"
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const load = createRequire(import.meta.url);
const { chromium } = load(process.argv[2] ?? 'playwright-core');
const here = (name) => fileURLToPath(new URL(name, import.meta.url));

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [html, png, width, height] of [
    ['play-icon.html', 'play-icon-512.png', 512, 512],
    ['play-feature-graphic.html', 'play-feature-graphic-1024x500.png', 1024, 500],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(new URL(html, import.meta.url).href);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: here(png) });
  }
} finally {
  await browser.close();
}
