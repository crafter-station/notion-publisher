import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { verifyIsolation } from './test-server.mjs';

if (process.env.OPEN_PUBLISHER_TEST_DIR) {
  await verifyIsolation(base, process.env);
}

const ARTIFACTS = join(process.env.OPEN_PUBLISHER_TEST_DIR || tmpdir(), 'screens');
await mkdir(ARTIFACTS, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };

try {
  const page = await browser.newPage({ viewport: desktop, timezoneId: 'America/Lima' });
  page.setDefaultTimeout(20000);
  await page.goto(base + '/signin-with-chatgpt?return_to=/connectors', { waitUntil: 'networkidle' });

  await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
  const channelsTab = page.getByRole('button', { name: /^Channels ·/ });
  if (await channelsTab.count()) await channelsTab.click();
  await page.screenshot({ path: join(ARTIFACTS, 'channels-integrations-before-connectors-channels-desktop.png'), fullPage: true, animations: 'disabled' });
  await page.setViewportSize(mobile);
  await page.screenshot({ path: join(ARTIFACTS, 'channels-integrations-before-connectors-channels-mobile.png'), fullPage: true, animations: 'disabled' });

  await page.setViewportSize(desktop);
  await page.goto(base + '/sources#providers', { waitUntil: 'networkidle' });
  await page.screenshot({ path: join(ARTIFACTS, 'channels-integrations-before-sources-routes-desktop.png'), fullPage: true, animations: 'disabled' });
  await page.setViewportSize(mobile);
  await page.screenshot({ path: join(ARTIFACTS, 'channels-integrations-before-sources-routes-mobile.png'), fullPage: true, animations: 'disabled' });

  await page.setViewportSize(desktop);
  await page.goto(base + '/channels', { waitUntil: 'networkidle' });
  await page.screenshot({ path: join(ARTIFACTS, 'channels-integrations-before-channels-page-desktop.png'), fullPage: true, animations: 'disabled' });
  await page.setViewportSize(mobile);
  await page.screenshot({ path: join(ARTIFACTS, 'channels-integrations-before-channels-page-mobile.png'), fullPage: true, animations: 'disabled' });
  console.log('Before screenshots saved in ' + ARTIFACTS);
} finally {
  await browser.close();
}
