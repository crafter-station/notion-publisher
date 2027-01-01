import { installLoadedNavigation, chooseComposerChannels, selectComposerCopy } from './composer-test-helpers.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { verifyIsolation } from './test-server.mjs';

if (process.env.OPEN_PUBLISHER_TEST_DIR) {
  await verifyIsolation(base, process.env);
}

const SCREEN_DIR = join(process.env.OPEN_PUBLISHER_TEST_DIR || tmpdir(), 'screens');
const ARTIFACTS = SCREEN_DIR;
await mkdir(SCREEN_DIR, { recursive: true });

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

  const errors = [];
  let bootstrapped = false;
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      if (!bootstrapped && msg.text().includes('401')) return;
      errors.push('console.error (' + page.url() + '): ' + msg.text());
    }
  });
  page.on('pageerror', (err) => {
    const text = 'pageerror (' + page.url() + '): ' + err.name + ': ' + err.message;
    errors.push(text);
    console.error(text);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      const path = new URL(res.url()).pathname;
      if (!bootstrapped && res.status() === 401 && path.startsWith('/api/v1/')) return;
      errors.push('HTTP ' + res.status() + ' ' + res.request().method() + ' ' + path);
    }
  });
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
  );

  const entry = await page.goto(base + '/signin-with-chatgpt?return_to=/', { waitUntil: 'networkidle' });
  assert.equal(entry?.status(), 200);
  await page.locator('.op-nav').waitFor();
  await page.locator('#post-0').waitFor();
  await page.locator('.op-local-sign-in').waitFor({ state: 'detached' }).catch(() => {});
  await page.locator('.save-status').filter({ hasNotText: 'Loading studio…' }).waitFor({ state: 'attached' });
  bootstrapped = true;

  page.on('dialog', (dialog) => dialog.accept());
  await page.locator('[data-destination-picker="true"]').waitFor();
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();

  const stamp = Date.now().toString(36).toUpperCase();
  const title = 'Channel badges ' + stamp;
  // The internal title field is hidden in the single-column layout (#168).
  if (await page.locator('.draft-title').isVisible()) {
    await page.locator('.draft-title').fill(title);
    await page.waitForFunction((expected) => document.querySelector('input.draft-title')?.value === expected, title);
  }

  const longPost = Array.from({ length: 14 }, (_, index) =>
    'Sentence ' +
      (index + 1) +
      ' (' +
      stamp +
      '): Threads allows 500 characters, Bluesky 300 graphemes, and Mastodon 500, so this original copy is over the limit for every selected thread channel.',
  ).join(' ');
  assert.ok(Array.from(longPost).length > 500, 'Fixture must exceed Threads and Mastodon limits');
  await page.locator('#post-0').fill(longPost);
  await page.waitForFunction(() => (document.querySelector('#post-0')?.value.length ?? 0) > 500);

  try {
    await chooseComposerChannels(page, ['Threads', 'Bluesky', 'Mastodon']);
    await page.locator('[data-destination-chip="Threads"][aria-pressed="true"]').waitFor();
    await page.locator('[data-composer-tab="Threads"]').waitFor({ state: 'attached' });
    await page.locator('[data-composer-tab="Bluesky"]').waitFor({ state: 'attached' });
    await page.locator('[data-composer-tab="Mastodon"]').waitFor({ state: 'attached' });
    const selected = await page.locator('[data-destination-picker="true"]').getAttribute('data-selected-destinations');
    assert.ok(
      selected?.split(',').includes('Threads') &&
        selected.includes('Bluesky') &&
        selected.includes('Mastodon'),
      'Threads, Bluesky and Mastodon must stay selected (got ' + selected + ')',
    );
  } catch (error) {
    const failPath = join(ARTIFACTS, 'channel-validation-badges-debug.png');
    await page.screenshot({ path: failPath, animations: 'disabled' });
    console.error('Channel picker debug saved to ' + failPath);
    if (errors.length) console.error(errors.join('\n'));
    console.error('pressed=' + await page.locator('[data-destination-chip]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-destination-chip') + ':' + el.getAttribute('aria-pressed')).join(',')));
    console.error('tabs=' + await page.locator('[data-composer-tab]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-composer-tab')).join(',')));
    console.error('selected=' + await page.locator('[data-destination-picker="true"]').getAttribute('data-selected-destinations'));
    console.error('expanded=' + (await page.locator('[data-channel-add="true"]').getAttribute('aria-expanded').catch(() => 'missing')));
    throw error;
  }

  // #184: each over-limit channel tab in the topbar carries a red "!" badge.
  for (const channel of ['Threads', 'Bluesky', 'Mastodon']) {
    await page.locator('[data-composer-tab="' + channel + '"][data-has-error="true"]').waitFor();
    await page.locator('[data-channel-error="' + channel + '"]').waitFor({ state: 'attached' });
  }
  const reason = page.locator('[data-publish-blocked-reason="true"]');
  await reason.waitFor();
  assert.match(await reason.innerText(), /Bluesky is over its 300-character limit/);
  assert.equal(await page.locator('[data-topbar-schedule="true"]').getAttribute('aria-describedby'), 'publish-blocked-reason');

  assert.equal(await page.locator('[data-topbar-schedule="true"]').isDisabled(), true);
  assert.equal(await page.locator('[data-topbar-publish="true"]').isDisabled(), true);
  assert.equal(await page.locator('[data-topbar-schedule="true"]').getAttribute('data-validation-blocked'), 'true');

  const screenshotName = 'channel-validation-badges-threads-bluesky-mastodon.png';
  const screenshotPath = join(SCREEN_DIR, screenshotName);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: screenshotPath, animations: 'disabled' });

  // Adding a channel makes it active; synced mirrors are read-only, so split on
  // the primary (Threads, first in MAU order) which holds the original.
  await selectComposerCopy(page, 'original');
  assert.equal(await page.locator('[data-composer-tab="Threads"]').getAttribute('data-active-channel'), 'true');
  const splitBtn = page.locator('[data-split-long-post="0"]');
  await splitBtn.waitFor();
  assert.match((await splitBtn.textContent())?.trim() ?? '', /Auto-split/);
  await splitBtn.click();

  await page.locator('[data-channel-error="Bluesky"]').waitFor();
  assert.equal(await page.locator('[data-channel-error="Threads"]').count(), 0, 'Auto-split against Threads limit clears the Threads badge');
  assert.equal(await page.locator('[data-channel-error="Mastodon"]').count(), 0, '500-character posts fit Mastodon');
  assert.equal(await page.locator('[data-topbar-schedule="true"]').isDisabled(), true, 'Bluesky still blocks Schedule');

  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('Composer validation badges passed. Screenshot: ' + join(ARTIFACTS, screenshotName));
} finally {
  await browser.close();
}
