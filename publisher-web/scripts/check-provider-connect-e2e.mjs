// Browser e2e: Connect apps catalog, Zernio detail, two accounts, composer inline prompt.
// Mocked HTTP only. Never publishes.
import assert from 'node:assert/strict';
import { mkdir, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.OPEN_PUBLISHER_TEST_URL || process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const screenDir = process.argv[2] || join(process.env.OPEN_PUBLISHER_TEST_DIR || '/tmp', 'screens');
const artifactDir = existsSync('/opt/cursor') ? '/opt/cursor/artifacts' : screenDir;
await mkdir(screenDir, { recursive: true });
await mkdir(artifactDir, { recursive: true });

const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, data: await res.json() };
};
const tag = Date.now().toString(36);
const listed = await call('GET', 'provider-instances');
for (const inst of listed.data.instances ?? []) {
  if (inst.provider === 'zernio') await call('DELETE', 'provider-instances/' + inst.id);
}
const brand = await call('POST', 'brands', { name: 'ConnectE2E ' + tag, handle: '@connect-' + tag });
assert.equal(brand.status, 201, JSON.stringify(brand.data?.error));
const brandId = brand.data.createdId;
const draft = await call('POST', 'drafts', { title: 'Connect e2e ' + tag, body: 'Connect apps e2e, dry-run only.', versions: {} });
const draftId = draft.data.draft?.id || draft.data.item?.id || draft.data.id;
assert.equal((await call('PUT', 'drafts/' + draftId + '/brand', { brandId })).status, 200);

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const desktop = { width: 1440, height: 1100 };
const mobile = { width: 390, height: 844 };

async function shot(page, name) {
  const file = name + '.png';
  await page.screenshot({ path: join(screenDir, file), fullPage: true });
  await copyFile(join(screenDir, file), join(artifactDir, file)).catch(() => undefined);
}

try {
  const page = await browser.newPage({ viewport: desktop });
  await page.goto(base + '/signin-with-chatgpt?return_to=/connectors');
  await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-connect-apps-page]');
  await page.waitForSelector('[data-provider-card="zernio"]');
  await shot(page, 'connect-apps-catalog-desktop');

  await page.setViewportSize(mobile);
  await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-provider-card="zernio"]');
  await shot(page, 'connect-apps-catalog-mobile');
  await page.setViewportSize(desktop);

  await page.goto(base + '/', { waitUntil: 'networkidle' });
  assert(await page.locator('.rail [data-connect-apps]').count() >= 1, 'Connect apps in drafts sidebar');
  assert.equal(await page.locator('[data-connect-apps-rail]').count(), 0, 'No extra empty left rail');

  await page.goto(base + '/?draft=' + draftId, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-destination-picker]');
  await page.locator('[data-channel-add="true"]').click();
  await page.waitForSelector('[data-directory-channel="WhatsApp"]');
  await page.locator('[data-directory-channel="WhatsApp"]').click();
  await page.waitForSelector('[data-connect-inline="zernio"]');
  assert.match(await page.locator('[data-connect-inline="zernio"]').innerText(), /Connect Zernio to post to WhatsApp/);
  await shot(page, 'composer-inline-connect');

  await page.goto(base + '/providers/zernio', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-provider-detail-page="zernio"]');
  await shot(page, 'connect-zernio-detail-before');

  async function connectAccount(name, key) {
    const before = await page.locator('[data-provider-instance-provider-id="zernio"]').count();
    await page.locator('[data-provider-connect="true"]').click();
    await page.waitForSelector('[data-connect-key-form]');
    await page.locator('[data-connect-field="ZERNIO_API_KEY"]').fill(key);
    await page.locator('input[placeholder^="Account"]').fill(name);
    await page.locator('[data-provider-account-brand="true"] option[value="' + brandId + '"]').waitFor({ state: 'attached' });
    await page.locator('[data-provider-account-brand="true"]').selectOption(brandId);
    await page.locator('[data-connect-submit="true"]').click();
    await page.waitForFunction(
      (n) => document.querySelectorAll('[data-provider-instance-provider-id="zernio"]').length > n,
      before,
    );
    await page.waitForFunction((label) => {
      return [...document.querySelectorAll('[data-provider-instance-name="true"]')].some((el) => el.value === label);
    }, name);
    await page.waitForSelector('[data-account-status="connected"]');
  }

  await connectAccount('Zernio A', 'zernio-e2e-key-AAA1');
  await connectAccount('Zernio B', 'zernio-e2e-key-BBB2');
  assert((await page.locator('[data-provider-instance-provider-id="zernio"]').count()) >= 2);
  assert((await page.locator('[data-discovered-channel]').count()) >= 1);
  await page.waitForFunction(() => {
    const n = Number(document.querySelector('[data-connect-apps-count]')?.getAttribute('data-connect-apps-count') || '0');
    return n >= 2;
  });
  await shot(page, 'connect-zernio-detail-two-accounts');
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-connect-apps-count="2"]');

  const leak = await call('GET', 'provider-instances');
  const blob = JSON.stringify(leak.data);
  assert.equal(blob.includes('zernio-e2e-key-AAA1'), false);
  assert.equal(blob.includes('zernio-e2e-key-BBB2'), false);

  await page.goto(base + '/?draft=' + draftId, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-destination-picker]');
  await page.locator('[data-channel-add="true"]').click();
  await page.waitForSelector('[data-channel-group-brand="ConnectE2E ' + tag + '"]');
  assert(await page.locator('[data-channel-via]').count() >= 1, 'discovered channels in composer');
  await shot(page, 'composer-after-zernio-connect');
} finally {
  await browser.close();
}

console.log('PASS connect apps e2e: catalog, detail, two Zernio accounts, composer. Dry-run only.');
