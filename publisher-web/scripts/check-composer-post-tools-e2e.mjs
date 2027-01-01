// #184: the four per-post tool icons (+, image, AI Refine, more) do real work.
// Run isolated: node scripts/run-isolated-check.mjs check-composer-post-tools-e2e.mjs
// Real agent output for Refine (one call to the local claude CLI):
//   OPEN_PUBLISHER_AGENT_CLI_MOCK=off node scripts/run-isolated-check.mjs check-composer-post-tools-e2e.mjs
import { installLoadedNavigation, chooseComposerChannels, selectComposerCopy } from './composer-test-helpers.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { verifyIsolation } from './test-server.mjs';

if (process.env.OPEN_PUBLISHER_TEST_DIR) await verifyIsolation(base, process.env);
const SCREEN_DIR = process.env.CHECK_SCREENS_DIR || join(process.env.OPEN_PUBLISHER_TEST_DIR || tmpdir(), 'screens');
await mkdir(SCREEN_DIR, { recursive: true });
const REAL_AGENT = process.env.OPEN_PUBLISHER_AGENT_CLI_MOCK === 'off';

// A real 64x64 PNG (solid orange) built in memory so the upload is a true image file.
function png(width, height) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(width).fill([240, 120, 40]).flat())]);
  const raw = Buffer.concat(Array(height).fill(row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
const step = (text) => console.log('[post-tools] ' + text);

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'UTC' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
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
  await page.route('**/*', (route) => new URL(route.request().url()).origin === base ? route.continue() : route.abort());

  const entry = await page.goto(base + '/signin-with-chatgpt?return_to=/', { waitUntil: 'networkidle' });
  assert.equal(entry?.status(), 200);
  if (REAL_AGENT) {
    // Real agent detection can route a fresh workspace to onboarding; skip it in the temporary database.
    const agents = await page.evaluate(async () => {
      await fetch('/api/v1/onboarding', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'skip' }) });
      return (await fetch('/api/v1/ai/actions')).json();
    });
    console.log('[post-tools] detected agents: ' + JSON.stringify(agents.agents));
    await page.goto(base + '/', { waitUntil: 'networkidle' });
  }
  // Real agent detection runs the local CLIs once, so the first load can be slower.
  await page.locator('#post-0').waitFor({ timeout: REAL_AGENT ? 90000 : 15000 }).catch(async (error) => {
    await page.screenshot({ path: join(SCREEN_DIR, 'post-tools-load-failure.png') });
    console.log('[post-tools] load failed at ' + page.url());
    throw error;
  });
  await page.locator('.op-local-sign-in').waitFor({ state: 'detached' }).catch(() => {});
  await page.locator('.save-status').filter({ hasNotText: 'Loading studio…' }).waitFor({ state: 'attached' });
  bootstrapped = true;
  page.on('dialog', (dialog) => dialog.accept());
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();
  const stamp = Date.now().toString(36).toUpperCase();

  const tool = (index, id) => page.locator('[data-post-tools="' + index + '"] [data-post-tool="' + id + '"]');
  const tip = (index, id) => page.locator('[data-post-tools="' + index + '"] [data-post-tool-tip="' + id + '"]');
  const menu = (index) => page.locator('[data-post-menu="' + index + '"]');
  const action = (index, id) => menu(index).locator('[data-post-action="' + id + '"]');
  const postValues = () => page.locator('.thread-editor textarea').evaluateAll((els) => els.map((el) => el.value));
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  // Visible means rendered and fully opaque, not only present in the layout.
  const shown = async (locator) => {
    await locator.waitFor({ state: 'visible' });
    await page.waitForFunction((el) => getComputedStyle(el).opacity === '1', await locator.elementHandle());
  };
  const shot = (name) => page.screenshot({ path: join(SCREEN_DIR, name) });

  step('1. Select X, Threads and LinkedIn; write the first X post');
  await chooseComposerChannels(page, ['X', 'Threads', 'LinkedIn']);
  await selectComposerCopy(page, 'X');
  const first = 'First post ' + stamp;
  await page.locator('#post-0').fill(first);

  step('2. Every icon has an aria-label and a tooltip on hover and on keyboard focus');
  for (const id of ['add', 'media', 'refine', 'more']) {
    const button = tool(0, id);
    assert.ok((await button.getAttribute('aria-label'))?.length, id + ' has aria-label');
    const tipId = await button.getAttribute('aria-describedby');
    assert.equal(await tip(0, id).getAttribute('id'), tipId, id + ' tooltip is linked');
    assert.equal(await tip(0, id).getAttribute('role'), 'tooltip');
    await button.hover();
    await shown(tip(0, id));
    if (id === 'refine') await shot('post-tools-tooltip-hover.png');
  }
  await page.mouse.move(5, 5);
  await page.locator('#post-0').focus();
  await page.keyboard.press('Tab');
  let focusedTool = await page.evaluate(() => document.activeElement?.getAttribute('data-post-tool'));
  // Walk forward to the first toolbar button of post 0 (counter or split controls may come first).
  for (let i = 0; i < 6 && focusedTool !== 'add'; i++) {
    await page.keyboard.press('Tab');
    focusedTool = await page.evaluate(() => document.activeElement?.getAttribute('data-post-tool'));
  }
  assert.equal(focusedTool, 'add', 'keyboard reaches the + icon');
  await shown(tip(0, 'add'));
  await page.keyboard.press('Tab');
  await shown(tip(0, 'media'));
  assert.equal(await tip(0, 'add').isVisible(), false, 'tooltip follows focus');
  await shot('post-tools-tooltip-focus.png');
  await page.keyboard.press('Escape');
  await tip(0, 'media').waitFor({ state: 'hidden' });

  step('3. + adds a post below and focuses it');
  await tool(0, 'add').click();
  await page.locator('#post-1').waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'post-1', null, { timeout: 3000 }); // new post is focused
  const second = 'Second post ' + stamp;
  await page.keyboard.type(second);
  assert.deepEqual(await postValues(), [first, second]);

  step('4. More menu: disabled states, Escape and outside click');
  await tool(0, 'more').click();
  await menu(0).waitFor({ state: 'visible' });
  assert.equal(await tool(0, 'more').getAttribute('aria-expanded'), 'true');
  assert.equal(await action(0, 'move-up').getAttribute('aria-disabled'), 'true', 'move up is disabled on the first post');
  assert.equal(await action(0, 'move-down').getAttribute('aria-disabled'), null);
  assert.equal(await action(0, 'delete').getAttribute('aria-disabled'), null);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-post-action')), 'delete', 'focus moves into the menu');
  await shot('post-tools-more-menu.png');
  await page.keyboard.press('Escape');
  await menu(0).waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-post-tool')), 'more', 'Escape returns focus');
  await tool(0, 'more').click();
  await menu(0).waitFor({ state: 'visible' });
  await page.mouse.click(720, 880);
  await menu(0).waitFor({ state: 'detached' });
  await tool(1, 'more').click();
  assert.equal(await action(1, 'move-down').getAttribute('aria-disabled'), 'true', 'move down is disabled on the last post');
  await page.keyboard.press('Escape');

  step('5. Move up, move down, duplicate, delete and copy text');
  await tool(1, 'more').click();
  await action(1, 'move-up').click();
  assert.deepEqual(await postValues(), [second, first], 'moved up');
  await tool(0, 'more').click();
  await action(0, 'move-down').click();
  assert.deepEqual(await postValues(), [first, second], 'moved down');
  await tool(0, 'more').click();
  await action(0, 'duplicate').click();
  assert.deepEqual(await postValues(), [first, first, second], 'duplicated below');
  await tool(1, 'more').click();
  await action(1, 'delete').click();
  assert.deepEqual(await postValues(), [first, second], 'deleted');
  await tool(1, 'more').click();
  await action(1, 'copy').click();
  await page.locator('[data-post-tools-note="1"]').filter({ hasText: 'copied' }).waitFor();
  assert.equal(await clipboard(), second, 'copy text puts the post on the clipboard');
  await tool(1, 'more').click();
  await action(1, 'delete').click();
  assert.deepEqual(await postValues(), [first]);
  await tool(0, 'more').click();
  assert.equal(await action(0, 'delete').getAttribute('aria-disabled'), 'true', 'cannot delete the only post');
  await action(0, 'delete').click({ force: true });
  assert.deepEqual(await postValues(), [first], 'disabled delete does nothing');
  await page.keyboard.press('Escape');

  step('6. Image icon opens the file chooser on an unsaved draft, saves it and shows the image inline and in previews');
  assert.doesNotMatch(page.url(), /draft=/, 'draft is not saved yet');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tool(0, 'media').click()]);
  await chooser.setFiles({ name: 'post-tools-' + stamp + '.png', mimeType: 'image/png', buffer: png(64, 64) });
  await page.waitForURL(/draft=/, { timeout: 30000 });
  const inline = page.locator('[data-post-inline-media] img');
  await inline.waitFor({ state: 'visible', timeout: 30000 });
  assert.ok(await inline.evaluate((img) => img.complete && img.naturalWidth === 64), 'inline image is decoded');
  await page.locator('[data-media-chip]').first().waitFor();
  await shot('post-tools-image-inline.png');
  await page.locator('.topbar-icon-btn[title="Preview"]').click();
  const previewImage = page.locator('.preview-area img[src^="blob:"]').first();
  await previewImage.waitFor({ state: 'visible', timeout: 20000 });
  await shot('post-tools-image-preview.png');
  await page.getByRole('button', { name: 'Close preview' }).click();
  await page.locator('#post-0').waitFor({ state: 'visible' });

  step('7. Sparkle opens Refine for that post and applies the output');
  await tool(0, 'refine').click();
  const dialog = page.locator('dialog.refine-dialog');
  await dialog.waitFor({ state: 'visible' });
  const dialogBox = await dialog.boundingBox();
  assert.ok(dialogBox && dialogBox.width > 200 && dialogBox.height > 100, 'Refine dialog is on screen');
  assert.match(await dialog.getAttribute('aria-label'), /Refine post 1/);
  await shot('post-tools-refine-open.png');
  if (REAL_AGENT) {
    const select = dialog.locator('.refine-agent select');
    await select.waitFor({ timeout: 30000 });
    await select.selectOption('claude');
    await dialog.locator('[data-refine-action="punchier"]').click();
  } else {
    await dialog.locator('[data-refine-action="punchier"]').click();
  }
  const suggestion = dialog.locator('.refine-result textarea');
  await suggestion.waitFor({ timeout: REAL_AGENT ? 120000 : 20000 });
  const sourceKind = await dialog.locator('[data-ai-source]').getAttribute('data-ai-source');
  const refined = await suggestion.inputValue();
  assert.ok(refined.trim().length > 0, 'Refine returned text');
  if (REAL_AGENT) {
    assert.equal(sourceKind, 'agent', 'real local agent output');
    assert.notEqual(refined.trim(), first, 'agent changed the text');
    console.log('[post-tools] real agent (' + (await dialog.locator('[data-ai-source]').innerText()) + ') output: ' + JSON.stringify(refined));
  }
  await shot('post-tools-refine-result.png');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.locator('#post-0').inputValue(), refined, 'Refine output applied to post 1');

  step('8. Synced Threads is read-only: modifying tools explain why, copy still works');
  await selectComposerCopy(page, 'Threads');
  await page.locator('[data-channel-sync-row="Threads"][data-sync-state="synced"]').waitFor();
  for (const id of ['add', 'media', 'refine']) {
    assert.equal(await tool(0, id).getAttribute('aria-disabled'), 'true', id + ' is disabled on a synced channel');
    assert.match(await tip(0, id).textContent(), /synced with X/i, id + ' explains why');
  }
  await tool(0, 'add').click({ force: true });
  assert.deepEqual(await postValues(), [refined], 'disabled + does nothing');
  await tool(0, 'more').click();
  await menu(0).locator('[data-post-menu-note]').waitFor();
  for (const id of ['delete', 'duplicate', 'move-up', 'move-down']) {
    assert.equal(await action(0, id).getAttribute('aria-disabled'), 'true', id + ' is disabled on a synced channel');
  }
  assert.equal(await action(0, 'copy').getAttribute('aria-disabled'), null);
  await action(0, 'unsync').waitFor();
  await shot('post-tools-synced-menu.png');
  await action(0, 'copy').click();
  await page.locator('[data-post-tools-note="0"]').filter({ hasText: 'copied' }).waitFor();
  assert.equal(await clipboard(), refined, 'copy works on a synced channel');
  await tool(0, 'more').click();
  await action(0, 'unsync').click();
  await page.locator('[data-channel-sync-row="Threads"][data-sync-state="custom"]').waitFor();
  await tool(0, 'add').click();
  await page.locator('#post-1').waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'post-1', null, { timeout: 3000 });
  await page.keyboard.type('Threads only ' + stamp);
  await tool(1, 'more').click();
  await action(1, 'move-up').click();
  assert.deepEqual(await postValues(), ['Threads only ' + stamp, refined], 'independent Threads copy reorders');
  await selectComposerCopy(page, 'X');
  assert.deepEqual(await postValues(), [refined], 'X did not change');

  step('9. Independent LinkedIn copy (single post): tools work, thread actions explain the limit');
  await selectComposerCopy(page, 'LinkedIn');
  await page.locator('[data-channel-unsync="LinkedIn"]').click();
  await page.locator('[data-channel-sync-row="LinkedIn"][data-sync-state="custom"]').waitFor();
  const linkedIn = 'LinkedIn copy ' + stamp;
  await page.locator('#copy').fill(linkedIn);
  assert.equal(await tool(0, 'add').getAttribute('aria-disabled'), 'true');
  assert.match(await tip(0, 'add').textContent(), /single post/);
  assert.equal(await tool(0, 'media').getAttribute('aria-disabled'), null);
  await tool(0, 'more').click();
  assert.equal(await action(0, 'duplicate').getAttribute('aria-disabled'), 'true');
  await action(0, 'copy').click();
  await page.locator('[data-post-tools-note="0"]').filter({ hasText: 'copied' }).waitFor();
  assert.equal(await clipboard(), linkedIn);
  if (!REAL_AGENT) {
    await tool(0, 'refine').click();
    await dialog.waitFor({ state: 'visible' });
    await dialog.locator('[data-refine-action="grammar"]').click();
    await suggestion.waitFor();
    const liRefined = await suggestion.inputValue();
    await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await page.locator('#copy').inputValue(), liRefined, 'Refine applies to the LinkedIn copy');
  }
  await page.locator('[data-post-inline-media] img').waitFor({ state: 'visible' });
  await shot('post-tools-linkedin-custom.png');
  await selectComposerCopy(page, 'X');
  assert.deepEqual(await postValues(), [refined], 'X still unchanged');

  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('[post-tools] passed' + (REAL_AGENT ? ' with a real local agent' : '') + '. Screenshots in ' + SCREEN_DIR);
} finally {
  await browser.close();
}
