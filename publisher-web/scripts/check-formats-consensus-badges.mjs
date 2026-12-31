import { installLoadedNavigation } from './composer-test-helpers.mjs';
import assert from 'node:assert/strict';
import { copyFile, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { verifyIsolation } from './test-server.mjs';

if (process.env.OPEN_PUBLISHER_TEST_DIR) {
  await verifyIsolation(base, process.env);
}

const SCREEN_DIR = process.env.OPEN_PUBLISHER_TEST_DIR
  ? join(process.env.OPEN_PUBLISHER_TEST_DIR, 'screens')
  : join(homedir(), 'build/open-publisher-night/screens');
const ARTIFACTS = existsSync('/opt/cursor') ? '/opt/cursor/artifacts' : SCREEN_DIR;
await mkdir(SCREEN_DIR, { recursive: true });
await mkdir(ARTIFACTS, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: 'UTC',
  });
  const page = await context.newPage();
  installLoadedNavigation(page);
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
  );

  const entry = await page.goto(base + '/signin-with-chatgpt?return_to=/formats', { waitUntil: 'networkidle' });
  assert.equal(entry?.status(), 200);
  await page.locator('[data-formats-page="true"]').waitFor();
  await page.locator('.op-local-sign-in').waitFor({ state: 'detached' }).catch(() => {});

  const xChars = page.locator('[data-formats-channel="X"] [data-format="standard"] [data-format-limit="chars"]');
  await xChars.waitFor();
  assert.equal(await xChars.getAttribute('data-format-kind'), 'official');
  assert.equal(await xChars.locator('[data-format-kind-badge="official"]').innerText(), 'Official');
  assert.ok((await xChars.innerText()).includes('280'));

  const facebookChars = page.locator('[data-formats-channel="Facebook"] [data-format="post"] [data-format-limit="chars"]');
  assert.equal(await facebookChars.getAttribute('data-format-kind'), 'consensus');
  assert.equal(await facebookChars.locator('[data-format-kind-badge="consensus"]').innerText(), 'Consensus');
  assert.ok((await facebookChars.innerText()).includes('63,206'));

  const moltbookChars = page.locator('[data-formats-channel="Moltbook"] [data-format="post"] [data-format-limit="chars"]');
  assert.equal(await moltbookChars.getAttribute('data-format-kind'), 'official');
  assert.ok((await moltbookChars.innerText()).includes('40,000'));

  const kitChars = page.locator('[data-formats-channel="Kit"] [data-format="post"] [data-format-limit="chars"]');
  assert.equal(await kitChars.getAttribute('data-format-kind'), 'unknown');
  assert.equal(await kitChars.locator('[data-format-unknown]').innerText(), 'no hallado');

  await page.locator('[data-formats-details="true"]').check();
  await page.evaluate(() => {
    const keep = new Set(['X', 'Facebook', 'Kit']);
    for (const el of document.querySelectorAll('[data-formats-channel]')) {
      if (!keep.has(el.getAttribute('data-formats-channel') ?? '')) el.remove();
    }
    const list = document.querySelector('.formats-list');
    if (list) list.setAttribute('data-formats-evidence-strip', 'true');
  });

  const screenshotName = 'formats-official-consensus-unknown.png';
  const screenshotPath = join(SCREEN_DIR, screenshotName);
  await page.locator('[data-formats-page="true"]').screenshot({ path: screenshotPath, animations: 'disabled' });
  await copyFile(screenshotPath, join(ARTIFACTS, screenshotName));
  console.log('Formats Official/Consensus/no hallado badges passed. Screenshot: ' + join(ARTIFACTS, screenshotName));
} finally {
  await browser.close();
}
