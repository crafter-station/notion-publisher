// #184: Typefully-style channel tabs with synced and independent copies.
// Run isolated: node scripts/run-isolated-check.mjs check-composer-synced-tabs-e2e.mjs
import { installLoadedNavigation, chooseComposerChannels, removeComposerChannel, selectComposerCopy } from './composer-test-helpers.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { verifyIsolation } from './test-server.mjs';

if (process.env.OPEN_PUBLISHER_TEST_DIR) await verifyIsolation(base, process.env);
const SCREEN_DIR = process.env.CHECK_SCREENS_DIR || join(process.env.OPEN_PUBLISHER_TEST_DIR || tmpdir(), 'screens');
await mkdir(SCREEN_DIR, { recursive: true });

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
const step = (text) => console.log('[synced-tabs] ' + text);

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'UTC' });
  const page = await context.newPage();
  installLoadedNavigation(page);
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);
  const errors = [];
  let bootstrapped = false;
  page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && (bootstrapped || !msg.text().includes('401'))) errors.push('console.error: ' + msg.text());
  });
  // Nothing may be published: fail on any confirm call to the publications API.
  const publishCalls = [];
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/v1/publications') && req.method() === 'POST') {
      const body = req.postData() ?? '';
      if (body.includes('"confirm"')) publishCalls.push(body);
    }
  });
  await page.route('**/*', (route) => new URL(route.request().url()).origin === base ? route.continue() : route.abort());

  const entry = await page.goto(base + '/signin-with-chatgpt?return_to=/', { waitUntil: 'networkidle' });
  assert.equal(entry?.status(), 200);
  await page.locator('#post-0').waitFor();
  await page.locator('.op-local-sign-in').waitFor({ state: 'detached' }).catch(() => {});
  await page.locator('.save-status').filter({ hasNotText: 'Loading studio…' }).waitFor({ state: 'attached' });
  bootstrapped = true;
  page.on('dialog', (dialog) => dialog.accept());
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();

  const stamp = Date.now().toString(36).toUpperCase();

  const editor = () => page.locator('#post-0, #copy').first();
  const chip = (id) => page.locator('[data-composer-tab="' + id + '"]');
  const row = (id) => page.locator('[data-channel-sync-row="' + id + '"]');

  step('1. Select X, LinkedIn, Threads, Bluesky; X is the primary tab');
  await chooseComposerChannels(page, ['X', 'LinkedIn', 'Threads', 'Bluesky']);
  for (const id of ['X', 'LinkedIn', 'Threads', 'Bluesky']) await chip(id).waitFor();
  assert.equal(await chip('X').getAttribute('data-sync-state'), 'primary');
  // Adding a channel makes it the active tab.
  assert.equal(await chip('Bluesky').getAttribute('data-active-channel'), 'true');
  await selectComposerCopy(page, 'X');
  await page.locator('[data-channel-remove="X"]').waitFor();
  await row('X').waitFor();
  assert.equal(await page.locator('[data-composer-copy-menu]').count(), 0, 'old copy menu is gone');
  const topbarHeight = await page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().height);
  assert.ok(topbarHeight <= 45, 'single 44px top bar (got ' + topbarHeight + ')');
  const order = await page.locator('[data-composer-tab]').evaluateAll((els) => els.map((el) => el.getAttribute('data-composer-tab')));
  assert.deepEqual(order, ['LinkedIn', 'X', 'Threads', 'Bluesky'], 'tabs keep MAU order');

  step('2. Type in X, switch to LinkedIn and see the synced read-only mirror');
  const xText = 'Hello from X ' + stamp;
  await page.locator('#post-0').fill(xText);
  await selectComposerCopy(page, 'LinkedIn');
  await row('LinkedIn').waitFor();
  assert.equal(await row('LinkedIn').getAttribute('data-sync-state'), 'synced');
  assert.equal((await page.locator('[data-sync-status="synced"]').innerText()).trim(), 'Synced with X');
  assert.equal(await editor().inputValue(), xText);
  assert.equal(await editor().evaluate((el) => el.readOnly), true, 'synced copy is read-only');
  assert.match((await page.locator('label.sr-only').first().innerText()), /synced with X/i);
  await page.screenshot({ path: join(SCREEN_DIR, 'synced-tabs-linkedin-synced.png') });

  step('3. Mirror updates live');
  await selectComposerCopy(page, 'X');
  const xText2 = xText + ' updated';
  await page.locator('#post-0').fill(xText2);
  await selectComposerCopy(page, 'LinkedIn');
  assert.equal(await editor().inputValue(), xText2);

  step('4. Unsync LinkedIn and edit it; X is unchanged');
  await page.locator('[data-channel-unsync="LinkedIn"]').click();
  await page.locator('[data-channel-sync-row="LinkedIn"][data-sync-state="custom"]').waitFor();
  assert.equal(await chip('LinkedIn').getAttribute('data-sync-state'), 'custom');
  assert.equal(await editor().evaluate((el) => el.readOnly), false);
  assert.equal(await editor().inputValue(), xText2, 'separate copy starts from the primary');
  const liText = 'LinkedIn only ' + stamp;
  await editor().fill(liText);
  await page.screenshot({ path: join(SCREEN_DIR, 'synced-tabs-linkedin-custom.png') });
  await selectComposerCopy(page, 'X');
  assert.equal(await page.locator('#post-0').inputValue(), xText2, 'X is unchanged');
  await selectComposerCopy(page, 'Threads');
  assert.equal(await editor().inputValue(), xText2, 'Threads still mirrors X');

  step('5. Re-sync asks for confirmation; cancel keeps the copy, confirm restores the mirror');
  await selectComposerCopy(page, 'LinkedIn');
  await page.locator('[data-channel-resync="LinkedIn"]').click();
  await page.locator('[data-resync-dialog="LinkedIn"]').waitFor();
  await page.screenshot({ path: join(SCREEN_DIR, 'synced-tabs-resync-confirm.png') });
  await page.locator('[data-resync-cancel]').click();
  assert.equal(await editor().inputValue(), liText);
  await page.locator('[data-channel-resync="LinkedIn"]').click();
  await page.locator('[data-resync-confirm]').click();
  await page.locator('[data-channel-sync-row="LinkedIn"][data-sync-state="synced"]').waitFor();
  assert.equal(await editor().inputValue(), xText2);

  step('6. Unsync again, save, reload and confirm persistence');
  await page.locator('[data-channel-unsync="LinkedIn"]').click();
  await editor().fill(liText);
  await page.locator('button.save-button').first().click();
  await page.locator('.save-status[data-saved="true"]').waitFor({ state: 'attached' });
  await page.waitForURL(/draft=/);
  await page.reload({ waitUntil: 'networkidle' });
  await chip('LinkedIn').waitFor();
  assert.equal(await chip('X').getAttribute('data-active-channel'), 'true');
  assert.equal(await page.locator('#post-0').inputValue(), xText2);
  assert.equal(await chip('LinkedIn').getAttribute('data-sync-state'), 'custom');
  assert.equal(await chip('Threads').getAttribute('data-sync-state'), 'synced');
  await selectComposerCopy(page, 'LinkedIn');
  assert.equal(await editor().inputValue(), liText);
  assert.equal(await page.locator('button.save-button').first().isDisabled(), true, 'reloaded draft is clean');

  step('7. Over limit on Bluesky blocks Schedule and Publish with a visible reason');
  await selectComposerCopy(page, 'Bluesky');
  await page.locator('[data-channel-unsync="Bluesky"]').click();
  const long = ('Bluesky allows 300 characters. ' + stamp + ' ').repeat(12).trim();
  assert.ok(long.length > 300);
  await editor().fill(long);
  await page.locator('[data-composer-tab="Bluesky"][data-has-error="true"]').waitFor();
  await page.locator('[data-channel-error="Bluesky"]').waitFor();
  await page.locator('[data-over-limit-hint="Bluesky"]').waitFor();
  await page.locator('[data-auto-split-channel="Bluesky"]').waitFor();
  const reason = page.locator('[data-publish-blocked-reason="true"]');
  assert.match(await reason.innerText(), /Bluesky is over its 300-character limit/);
  assert.equal(await page.locator('[data-topbar-schedule]').isDisabled(), true);
  assert.equal(await page.locator('[data-topbar-publish]').isDisabled(), true);
  assert.match(await page.locator('[data-topbar-schedule]').getAttribute('title'), /Bluesky/);
  assert.equal(await chip('X').getAttribute('data-has-error'), null, 'X is within its limit');
  // Still blocked while another channel is active.
  await selectComposerCopy(page, 'X');
  assert.equal(await page.locator('[data-topbar-schedule]').isDisabled(), true, 'blocked from any tab');
  await reason.waitFor();
  await page.screenshot({ path: join(SCREEN_DIR, 'synced-tabs-over-limit.png') });
  await selectComposerCopy(page, 'Bluesky');
  await page.locator('[data-auto-split-channel="Bluesky"]').click();
  await page.locator('[data-composer-tab="Bluesky"]:not([data-has-error])').waitFor();
  assert.ok((await page.locator('#post-1').count()) > 0, 'auto-split made a Bluesky thread');

  step('8. Remove a channel from its active tab');
  await removeComposerChannel(page, 'Threads');
  assert.equal(await chip('Threads').count(), 0);

  step('9. Removing the primary keeps content; re-adding restores it');
  await removeComposerChannel(page, 'X');
  await page.locator('[data-composer-tab="LinkedIn"][data-sync-state="primary"]').waitFor();
  await selectComposerCopy(page, 'LinkedIn');
  assert.equal(await editor().inputValue(), liText, 'LinkedIn copy becomes the original');
  await chooseComposerChannels(page, ['X']);
  await page.locator('[data-composer-tab="X"][data-sync-state="primary"]').waitFor();
  await selectComposerCopy(page, 'X');
  assert.equal(await page.locator('#post-0').inputValue(), xText2, 'X text restored');
  await selectComposerCopy(page, 'LinkedIn');
  assert.equal(await editor().inputValue(), liText, 'LinkedIn keeps its copy');

  step('10. Schedule on an unsaved draft saves it and opens a visible popover');
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();
  await page.locator('#post-0').fill('Schedule test ' + stamp);
  await chooseComposerChannels(page, ['Facebook', 'LinkedIn', 'X', 'Bluesky']);
  const schedule = page.locator('[data-topbar-schedule]');
  assert.equal(await schedule.isDisabled(), false);
  await schedule.click();
  const popover = page.locator('[data-schedule-popover="true"]');
  await popover.waitFor({ state: 'visible' });
  await page.waitForURL(/draft=/);
  await page.locator('.save-status[data-saved="true"]').waitFor({ state: 'attached' });
  const input = page.locator('[data-schedule-input]');
  await input.waitFor({ state: 'visible' });
  const box = await popover.boundingBox();
  assert.ok(box && box.width > 200 && box.height > 80 && box.y >= 0, 'popover is on screen');
  await page.screenshot({ path: join(SCREEN_DIR, 'synced-tabs-schedule-popover.png') });
  await page.keyboard.press('Escape');
  await popover.waitFor({ state: 'detached' });
  // Choosing a time and reviewing opens the confirmation dialog; nothing is sent until it is confirmed.
  await schedule.click();
  await popover.waitFor({ state: 'visible' });
  const future = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 10) + 'T10:30';
  await page.locator('[data-schedule-input]').fill(future);
  const confirm = page.locator('[data-schedule-confirm]');
  await page.waitForFunction(() => !document.querySelector('[data-schedule-confirm]')?.disabled);
  await confirm.click();
  const dialog = page.locator('dialog.publication-dialog');
  await dialog.waitFor({ state: 'visible' });
  await page.locator('[data-publication-confirm]').waitFor({ state: 'visible' });
  await dialog.getByRole('button', { name: /cancel|close|back/i }).first().click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(publishCalls.length, 0, 'nothing was published or scheduled');

  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('[synced-tabs] passed. Screenshots in ' + SCREEN_DIR);
} finally {
  await browser.close();
}
