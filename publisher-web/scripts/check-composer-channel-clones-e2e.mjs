// #187: every channel tab's editor renders as a clone of the platform post, with the
// textarea in place of the post text, and images attach to the post whose tool added them.
// Run isolated: node scripts/run-isolated-check.mjs check-composer-channel-clones-e2e.mjs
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

// MAU order (lib/channel-order.ts).
const CHANNELS = ['Facebook', 'Instagram', 'LinkedIn', 'Threads', 'TikTok', 'X', 'Bluesky', 'Mastodon'];

// A real PNG (solid color) built in memory so the upload is a true image file.
function png(width, height, rgb) {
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
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(width).fill(rgb).flat())]);
  const raw = Buffer.concat(Array(height).fill(row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
const step = (text) => console.log('[channel-clones] ' + text);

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
    if (new URL(req.url()).pathname.startsWith('/api/v1/publications') && req.method() === 'POST' && (req.postData() ?? '').includes('"confirm"')) publishCalls.push(req.url());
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

  const clone = () => page.locator('[data-editor-clone]');
  const editor = () => clone().locator('textarea.ccl-edit-input').first();
  const tool = (index, id) => page.locator('[data-post-tools="' + index + '"] [data-post-tool="' + id + '"]');
  const tip = (index, id) => page.locator('[data-post-tools="' + index + '"] [data-post-tool-tip="' + id + '"]');
  const shot = (name, locator = page) => locator.screenshot({ path: join(SCREEN_DIR, name) });

  step('1. Select all eight channels; X is the original');
  await chooseComposerChannels(page, ['X', ...CHANNELS.filter((id) => id !== 'X')]);
  await selectComposerCopy(page, 'X');
  const text = 'Shipping the clone editor ' + stamp + ' with @crafterstation #buildinpublic https://example.com/launch';
  await page.locator('#post-0').fill(text);

  step('2. Every tab renders its own clone with the text editable in place');
  for (const id of CHANNELS) {
    await selectComposerCopy(page, id);
    const frame = page.locator('[data-editor-clone="' + id + '"]');
    await frame.waitFor({ state: 'visible' });
    assert.equal(await clone().count(), 1, id + ': one clone in the editor');
    assert.equal(await frame.getAttribute('data-ccl'), id, id + ': clone tokens apply');
    // No generic studio identity inside the clone.
    assert.doesNotMatch(await frame.innerText(), /Your Brand/, id + ': no generic brand row');
    const field = editor();
    assert.equal(await field.inputValue(), text, id + ': text mirrors the original');
    // The textarea sits inside the post and inherits the platform typography from the mirror.
    const typo = await field.evaluate((el) => {
      const mirror = el.parentElement.querySelector('.ccl-edit-mirror');
      const a = getComputedStyle(el);
      const b = getComputedStyle(mirror);
      return {
        inPost: Boolean(el.closest('[data-ccl-post]')),
        same: ['fontFamily', 'fontSize', 'lineHeight', 'fontWeight', 'letterSpacing'].every((k) => a[k] === b[k]),
        transparent: a.color === 'rgba(0, 0, 0, 0)' || a.webkitTextFillColor === 'rgba(0, 0, 0, 0)',
        mirrorText: mirror.textContent.replace(/\u200b/g, ''),
      };
    });
    assert.ok(typo.inPost, id + ': textarea is inside the post');
    assert.ok(typo.same, id + ': textarea and mirror share typography');
    assert.ok(typo.transparent, id + ': the mirror paints the text');
    assert.ok(typo.mirrorText.includes('Shipping the clone editor ' + stamp), id + ': mirror shows the text');
    // Mentions, hashtags or links are painted in the platform's entity colors where the platform colors them.
    if (!['Instagram', 'TikTok'].includes(id)) assert.ok(await frame.locator('.ccl-edit-mirror [data-ccl-entity]').count() > 0, id + ': entities are colored');
    // Counter, sync state and the four tools stay available inside the clone.
    await frame.locator('.character-count').first().waitFor();
    for (const t of ['add', 'media', 'refine', 'more']) if (await tool(0, t).count()) await tool(0, t).waitFor({ state: 'attached' });
    if (id === 'X') {
      assert.equal(await page.locator('[data-sync-status="primary"]').count(), 1, 'X is the original');
      assert.equal(await field.evaluate((el) => el.readOnly), false, 'X is editable');
    } else {
      assert.match(await page.locator('[data-sync-status="synced"]').innerText(), /Synced with X/, id + ': synced banner');
      assert.equal(await field.evaluate((el) => el.readOnly), true, id + ': synced mirror is read-only');
    }
    await shot('channel-clones-' + id.toLowerCase() + '.png', frame);
  }

  step('3. The four per-post tools keep their labels and tooltips inside the X clone');
  await selectComposerCopy(page, 'X');
  for (const id of ['add', 'media', 'refine', 'more']) {
    const button = clone().locator('[data-post-tools="0"] [data-post-tool="' + id + '"]');
    assert.ok((await button.getAttribute('aria-label'))?.length, id + ' has aria-label');
    assert.equal(await tip(0, id).getAttribute('id'), await button.getAttribute('aria-describedby'), id + ' tooltip is linked');
    await button.hover();
    await tip(0, id).waitFor({ state: 'visible' });
  }
  await page.mouse.move(5, 5);

  step('4. Edit separately and type directly in a non-primary clone (LinkedIn)');
  await selectComposerCopy(page, 'LinkedIn');
  await page.locator('[data-channel-unsync="LinkedIn"]').click();
  await page.locator('[data-channel-sync-row="LinkedIn"][data-sync-state="custom"]').waitFor();
  await editor().fill('');
  await editor().pressSequentially('LinkedIn only ' + stamp);
  assert.equal(await editor().inputValue(), 'LinkedIn only ' + stamp);
  await page.locator('[data-editor-clone="LinkedIn"] .ccl-edit-mirror').filter({ hasText: 'LinkedIn only ' + stamp }).waitFor();
  await page.locator('[data-channel-resync="LinkedIn"]').waitFor();

  step('5. Long LinkedIn text shows the "…more" fold without hiding editable text');
  const long = ('A longer LinkedIn paragraph that runs past the fold. ' + stamp + ' ').repeat(6).trim();
  await editor().fill(long);
  const fold = page.locator('[data-editor-clone="LinkedIn"] [data-ccl-editor]');
  assert.ok(Number(await fold.getAttribute('data-fold')) <= 210, 'fold at or before 210 characters');
  assert.equal(await page.locator('[data-editor-clone="LinkedIn"] .ccl-fold-label').innerText(), '…more');
  assert.equal(await editor().inputValue(), long, 'all text stays in the textarea');

  step('6. Over the Bluesky limit: counter turns over, hint shows, clone stays');
  await selectComposerCopy(page, 'Bluesky');
  await page.locator('[data-channel-unsync="Bluesky"]').click();
  const over = ('Bluesky allows 300 characters. ' + stamp + ' ').repeat(12).trim();
  await editor().fill(over);
  await page.locator('[data-over-limit-hint="Bluesky"]').waitFor();
  await page.locator('[data-editor-clone="Bluesky"] .character-count[data-tone="over"]').first().waitFor();
  await page.locator('[data-composer-tab="Bluesky"][data-has-error="true"]').waitFor();
  await shot('channel-clones-bluesky-over-limit.png');
  await page.locator('[data-channel-resync="Bluesky"]').click();
  await page.locator('[data-resync-confirm]').click();
  await page.locator('[data-channel-sync-row="Bluesky"][data-sync-state="synced"]').waitFor();

  step('7. An image added from the second post\'s tool attaches to the second post');
  await selectComposerCopy(page, 'X');
  await page.locator('#post-0').press('End');
  await tool(0, 'add').click();
  await page.locator('#post-1').fill('Second post ' + stamp);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tool(1, 'media').click()]);
  await chooser.setFiles({ name: 'clones-' + stamp + '.png', mimeType: 'image/png', buffer: png(96, 64, [40, 120, 240]) });
  await page.waitForURL(/draft=/, { timeout: 30000 });
  const second = page.locator('[data-editor-clone="X"] [data-post-media-for="1"] img');
  await second.waitFor({ state: 'visible', timeout: 30000 });
  assert.equal(await page.locator('[data-editor-clone="X"] [data-post-media-for="0"] img').count(), 0, 'first post has no image');
  assert.ok(await second.evaluate((img) => img.complete && img.naturalWidth === 96), 'image is decoded');
  await page.locator('.save-status[data-saved="true"]').waitFor({ state: 'attached' });
  await shot('channel-clones-per-post-media.png', clone());
  if (process.env.CLONE_SHOT) await clone().screenshot({ path: process.env.CLONE_SHOT });

  step('8. The preview drawer shows the image under the second post too');
  await page.locator('.topbar-icon-btn[title="Preview"]').click();
  const previewX = page.locator('[data-preview-clone="X"]');
  await previewX.waitFor({ state: 'visible', timeout: 20000 });
  const previewPosts = previewX.locator('[data-ccl-post]');
  assert.equal(await previewPosts.count(), 2, 'preview shows both posts');
  assert.equal(await previewPosts.nth(0).locator('img[data-preview-media-image], [data-preview-media-image] img').count(), 0, 'no image on preview post 1');
  await previewPosts.nth(1).locator('img').first().waitFor({ state: 'visible' });
  await previewX.scrollIntoViewIfNeeded();
  await shot('channel-clones-per-post-media-preview.png', previewX);
  if (process.env.CLONE_PREVIEW_SHOT) await previewX.screenshot({ path: process.env.CLONE_PREVIEW_SHOT });
  await page.getByRole('button', { name: 'Close preview' }).click();
  await page.locator('#post-0').waitFor({ state: 'visible' });

  step('9. Reload: the image is still under the second post');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('[data-composer-tab="X"]').waitFor();
  await selectComposerCopy(page, 'X');
  await page.locator('#post-1').waitFor();
  await page.locator('[data-editor-clone="X"] [data-post-media-for="1"] img').waitFor({ state: 'visible', timeout: 30000 });
  assert.equal(await page.locator('[data-editor-clone="X"] [data-post-media-for="0"] img').count(), 0, 'still nothing on post 1 after reload');

  step('10. Deleting the second post drops its image from the editor');
  await tool(1, 'more').click();
  await page.locator('[data-post-menu="1"] [data-post-action="delete"]').click();
  await page.locator('#post-1').waitFor({ state: 'detached' });
  assert.equal(await page.locator('[data-editor-clone="X"] [data-post-inline-media] img').count(), 0, 'the deleted post\'s image is gone');

  assert.equal(publishCalls.length, 0, 'nothing was published');
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('[channel-clones] passed. Screenshots in ' + SCREEN_DIR);
} finally {
  await browser.close();
}
