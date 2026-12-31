import { installLoadedNavigation, chooseComposerChannels } from './composer-test-helpers.mjs';
import assert from 'node:assert/strict';
import { copyFile, mkdir } from 'node:fs/promises';
import { verifyIsolation } from './test-server.mjs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';

await verifyIsolation(base, process.env);
const SCREEN_DIR = join(process.env.OPEN_PUBLISHER_TEST_DIR, 'screens');
await mkdir(SCREEN_DIR, { recursive: true });
await mkdir('/opt/cursor/artifacts', { recursive: true });

const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  installLoadedNavigation(page);
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(45000);

  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base
      ? route.continue()
      : route.abort(),
  );

  const entry = await page.goto(base + '/', { waitUntil: 'networkidle' });
  assert.equal(entry?.status(), 200);
  await page.locator('.op-nav').waitFor();
  await page.locator('#post-0').waitFor();

  const stamp = Date.now().toString(36).toUpperCase();
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();
  await page.getByLabel('Internal title').fill('Zernio Snapchat ' + stamp);
  await page.locator('#post-0').fill('Snapchat Spotlight via mocked Zernio ' + stamp);

  const mediaCreate = page.waitForResponse(
    (res) => res.url().endsWith('/api/v1/media') && res.request().method() === 'POST',
  );
  const mediaFinish = page.waitForResponse(
    (res) =>
      /\/api\/v1\/media\/[^/?]+$/.test(new URL(res.url()).pathname) &&
      res.request().method() === 'POST',
  );
  await page.locator('input[aria-label="Add image, video or audio"]').setInputFiles({
    name: 'zernio-snapchat-' + stamp.toLowerCase() + '.png',
    mimeType: 'image/png',
    buffer: SAMPLE_PNG_BUFFER,
  });
  assert.equal((await mediaCreate).status(), 201);
  const finished = await (await mediaFinish).json();
  assert.equal(finished.state, 'ready');
  await page.locator(`[data-media-chip="${finished.id}"]`).waitFor();

  const saveButton = page.locator('button.save-button').first();
  if (await saveButton.isEnabled()) await saveButton.click();
  await page.locator('.save-status[data-saved="true"]').waitFor();

  const tools = page.locator('[data-inspector-tools="true"]');
  if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
    await tools.locator(':scope > summary').click();
  }
  await chooseComposerChannels(page, ['Snapchat']);
  assert.equal(
    await page.locator('[data-destination-chip="Snapchat"]').getAttribute('aria-pressed'),
    'true',
  );

  const prepare = page.locator('[data-publication-prepare="true"]');
  await prepare.waitFor();
  await prepare.click();
  const review = page.getByRole('dialog', { name: /Confirm publish/i });
  await review.waitFor();
  const reviewText = await review.innerText();
  assert(reviewText.includes('Snapchat'), reviewText);
  assert(reviewText.toLowerCase().includes('zernio'), reviewText);
  await review.locator('[data-publication-confirm="true"]').click();
  await page.locator('[data-publication-status="sent"]').waitFor();
  const sent = page.locator('[data-publication-status="sent"]').first();
  const sentText = (await sent.innerText()).toLowerCase();
  assert(sentText.includes('snapchat'), sentText);
  assert(sentText.includes('zernio'), sentText);

  const shot = join(SCREEN_DIR, 'zernio-snapchat-composer-publish.png');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: shot, animations: 'disabled', fullPage: true });
  await copyFile(shot, '/opt/cursor/artifacts/zernio-snapchat-composer-publish.png');

  const webhook = await page.request.post(base + '/api/v1/webhooks/zernio', {
    data: {
      type: 'post.published',
      data: { object: { id: 'test-zernio-post' } },
    },
  });
  assert.equal(webhook.status(), 200, await webhook.text());
  const payload = await webhook.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.status, 'sent');
  assert.equal(payload.receipt, 'test-zernio-post');
  await page.locator('[data-publication-status="sent"]').waitFor();

  console.log(
    'PASS Zernio e2e: Snapchat channel selected, mocked publish sent, webhook applied. Screenshot: /opt/cursor/artifacts/zernio-snapchat-composer-publish.png',
  );
} finally {
  await browser.close();
}
