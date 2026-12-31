import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.LANDING_URL ?? 'http://127.0.0.1:4173';
const out = process.env.CAPTURE_DIR ?? '/opt/cursor/artifacts';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/usr/local/bin/google-chrome',
  args: ['--disable-font-subpixel-positioning'],
});

async function shoot(width, height, name, extra) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1100);
  if (extra) await extra(page);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  await page.close();
}

await shoot(1440, 900, 'landing-desktop-1440');
await shoot(390, 844, 'landing-mobile-390');

const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForTimeout(1100);
await page.locator('#cascade').screenshot({ path: `${out}/landing-hero-reel.png` });

const typefully = page.locator('#provider-list .chip', { hasText: 'Typefully' });
await typefully.click();
await page.locator('#coverage').screenshot({ path: `${out}/landing-map-typefully.png` });

await page.locator('#waitlist-email').fill('studio@local.test');
await page.locator('#waitlist-form button[type="submit"]').click();
await page.locator('#waitlist').screenshot({ path: `${out}/landing-waitlist.png` });

const marks = await page.locator('#channel-groups .channel .mark, #provider-list .chip .mark').count();
const broken = await page.locator('img[src=""], img:not([src])').count();
console.log(JSON.stringify({ marks, broken }, null, 2));
await page.close();

const videoPage = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: out, size: { width: 1440, height: 900 } },
});
await videoPage.goto(base, { waitUntil: 'networkidle' });
await videoPage.waitForTimeout(4200);
await videoPage.close();

await browser.close();
console.log('wrote captures to', out);
