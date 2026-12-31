import assert from 'node:assert/strict';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { verifyIsolation } from './test-server.mjs';

if (process.env.OPEN_PUBLISHER_TEST_DIR) {
  await verifyIsolation(base, process.env);
}

const ARTIFACTS = existsSync('/opt/cursor') ? '/opt/cursor/artifacts' : join(process.env.OPEN_PUBLISHER_TEST_DIR || '/tmp', 'screens');
await mkdir(ARTIFACTS, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

const label = process.env.CHANNELS_SHOT_LABEL || 'after';
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };

async function shoot(page, name) {
  const file = `channels-integrations-${label}-${name}.png`;
  const dest = join(ARTIFACTS, file);
  await page.screenshot({ path: dest, fullPage: true, animations: 'disabled' });
  const isolated = process.env.OPEN_PUBLISHER_TEST_DIR;
  if (isolated) {
    await mkdir(join(isolated, 'screens'), { recursive: true });
    await copyFile(dest, join(isolated, 'screens', file));
  }
  return dest;
}

try {
  const page = await browser.newPage({ viewport: desktop, timezoneId: 'America/Lima' });
  page.setDefaultTimeout(20000);
  await page.goto(base + '/signin-with-chatgpt?return_to=/connectors', { waitUntil: 'networkidle' });

  await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /^Connectors ·/ }).click();
  await page.locator('[data-primary-providers-band="true"]').waitFor();
  await page.getByRole('button', { name: /^Channels ·/ }).click();
  const studio = page.locator('[data-channels-integrations="true"]');
  await studio.waitFor();
  assert.ok(await studio.locator('[data-channel-row]').count() >= 20, 'channel cards render');
  await shoot(page, 'connectors-channels-desktop');

  await page.getByRole('button', { name: 'Matrix', exact: true }).click();
  await page.locator('[data-route-matrix="true"]').waitFor();
  await shoot(page, 'connectors-matrix-desktop');

  await page.locator('[data-provider-filter="true"]').selectOption('Typefully');
  await page.locator('[data-provider-preview="true"]').waitFor();
  const preview = await page.locator('[data-provider-preview="true"]').innerText();
  assert.match(preview, /What you get by connecting Typefully/);
  await shoot(page, 'connectors-typefully-preview-desktop');

  await page.locator('[data-provider-filter="true"]').selectOption('all');
  await page.getByRole('button', { name: 'Channels', exact: true }).click();
  await page.setViewportSize(mobile);
  await shoot(page, 'connectors-channels-mobile');
  await page.getByRole('button', { name: 'Matrix', exact: true }).click();
  await page.locator('[data-route-matrix="true"]').waitFor();
  await shoot(page, 'connectors-matrix-mobile');

  await page.setViewportSize(desktop);
  await page.goto(base + '/sources', { waitUntil: 'networkidle' });
  await page.locator('[data-notion-bridge="true"]').waitFor();
  assert.equal(await page.locator('#providers').count(), 0, 'Sources page must not duplicate publishing providers');
  assert.equal(await page.locator('#channels').count(), 0, 'Sources page must not duplicate channel catalog');
  await shoot(page, 'sources-routes-desktop');
  await page.setViewportSize(mobile);
  await shoot(page, 'sources-routes-mobile');

  await page.setViewportSize(desktop);
  await page.goto(base + '/channels', { waitUntil: 'networkidle' });
  await page.locator('[data-channels-integrations="true"]').waitFor();
  await page.locator('[data-game-proposals="true"]').waitFor();
  await shoot(page, 'channels-page-desktop');
  await page.setViewportSize(mobile);
  await shoot(page, 'channels-page-mobile');

  console.log('Channels integrations e2e passed. Screenshots labeled ' + label + ' in ' + ARTIFACTS);
} finally {
  await browser.close();
}
