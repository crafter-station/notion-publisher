import { chooseComposerChannels, selectComposerCopy } from './composer-test-helpers.mjs';
// Browser e2e: two Zernio accounts on one brand, discovered channels, quota router, Providers screen.
// Dry-run only. Usage: OPEN_PUBLISHER_TEST_URL=http://127.0.0.1:3018 node scripts/check-orchestration-quota-e2e.mjs [screenshotDir]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.OPEN_PUBLISHER_TEST_URL || process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const shots = process.argv[2] || '';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, data: await res.json() };
};
const tag = Date.now().toString(36);
const brand = await call('POST', 'brands', { name: 'QuotaE2E ' + tag, handle: '@e2e-' + tag });
assert.equal(brand.status, 201, JSON.stringify(brand.data?.error));
const brandId = brand.data.createdId;
const a = await call('POST', 'provider-instances', {
  provider: 'zernio', label: 'Zernio Free A ' + tag, brandId,
  quota: { channelLimit: 2, postLimit: 10, period: 'plan', channelsUsed: 2, postsUsed: 10 },
});
const b = await call('POST', 'provider-instances', {
  provider: 'zernio', label: 'Zernio Free B ' + tag, brandId,
  quota: { channelLimit: 2, postLimit: 10, period: 'plan', channelsUsed: 2, postsUsed: 1 },
});
assert.equal(a.status, 201);
assert.equal(b.status, 201);
const idB = b.data.createdId;
const draft = await call('POST', 'drafts', { title: 'Quota e2e ' + tag, body: 'Quota routing e2e, dry-run only.', versions: {} });
const draftId = draft.data.draft?.id || draft.data.item?.id || draft.data.id;
assert.equal((await call('PUT', 'drafts/' + draftId + '/brand', { brandId })).status, 200);
const resolved = await call('POST', 'brands/resolve', { draftId, channels: ['X'] });
assert.equal(resolved.data.resolutions[0].instanceId, idB);

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
await page.goto(base + '/signin-with-chatgpt?return_to=/connectors');
await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-providers-page]');
await page.waitForSelector('[data-provider-card="zernio"]');
const accounts = page.locator('[data-provider-instance-provider-id="zernio"]');
assert(await accounts.count() >= 2, 'two Zernio accounts listed');
await page.locator('[data-provider-card="zernio"]').scrollIntoViewIfNeeded();
if (shots) {
  await mkdir(shots, { recursive: true });
  await page.screenshot({ path: shots + '/providers-connections.png', fullPage: true });
}

await page.goto(base + '/?draft=' + draftId, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-draft-brand-select]');
await page.waitForTimeout(2000);
await page.locator('[data-channel-add="true"]').click();
await page.waitForSelector('[data-channel-group-brand="QuotaE2E ' + tag + '"]');
assert(await page.locator('[data-channel-via]').count() >= 1, 'discovered channels show provider/account');
if (shots) {
  await page.locator('[data-destination-picker]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: shots + '/composer-discovered-channels.png' });
}
await page.locator('[data-channel-add="true"]').click();
const xChip = page.locator('[data-destination-chip="X"]');
await xChip.waitFor();
if ((await xChip.getAttribute('aria-pressed')) !== 'true') await chooseComposerChannels(page, ['X']);
await selectComposerCopy(page, 'X');
await page.waitForSelector('[data-destination-row="X"]');
await page.locator('[data-destination-row="X"] .uc-route-details').evaluate((el) => { el.open = true; });
await page.waitForSelector('[data-destination-instance-route="X"]', { timeout: 15000 });
const chip = (await page.locator('[data-destination-instance-route="X"]').innerText()).trim();
assert.match(chip, /Zernio/);
const explanation = (await page.locator('[data-route-explanation="X"]').innerText()).trim();
assert.match(explanation, /Zernio|Free B|posts/);
if (shots) {
  await page.locator('[data-destination-row="X"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: shots + '/composer-quota-route.png' });
}
await browser.close();
console.log('Orchestration quota e2e passed:', JSON.stringify({ brandId, accountB: idB, explanation }), 'Dry-run only.');
