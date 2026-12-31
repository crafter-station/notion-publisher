import { selectComposerCopy } from './composer-test-helpers.mjs';
// Run 28 brand model B, browser e2e: destination chips of a TheVeller draft and a DistilledBrew draft.
// TheVeller X -> via Typefully · TheVeller (instance "default"), DistilledBrew X -> via Typefully · DistilledBrew (instance "distilledbrew").
// Dry-run only. Usage: OPEN_PUBLISHER_TEST_URL=http://127.0.0.1:3014 node scripts/check-brands-two-typefully-e2e.mjs [screenshotDir]
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const shots = process.argv[2] || '';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, data: await res.json() };
};
const tag = Date.now().toString(36);
const brands = (await call('GET', 'brands')).data.brands;
const browser = await chromium.launch();
const results = {};
for (const [name, expected] of [['TheVeller', 'via Typefully · TheVeller'], ['DistilledBrew', 'via Typefully · DistilledBrew']]) {
  const brand = brands.find((b) => b.name === name);
  const d = await call('POST', 'drafts', { title: name + ' brand chips e2e ' + tag, body: 'Brand routing e2e, dry-run only.', versions: {} });
  const draftId = d.data.draft?.id || d.data.item?.id || d.data.id;
  assert.equal((await call('PUT', 'drafts/' + draftId + '/brand', { brandId: brand.id })).status, 200);
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  await page.goto(base + '/signin-with-chatgpt?return_to=/');
  await page.goto(base + '/?draft=' + draftId, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-draft-brand-select]');
  await page.waitForTimeout(2000);
  assert.equal(await page.locator('[data-draft-brand-select]').inputValue(), brand.id, name + ' draft shows its brand');
  for (const channel of ['X', 'LinkedIn']) {
    const btn = page.locator('[data-destination-chip="' + channel + '"]');
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
  }
  await selectComposerCopy(page, 'LinkedIn');
  await page.locator('[data-destination-row="LinkedIn"] .uc-route-details').evaluate((el) => { el.open = true; });
  const linkedInRoute = (await page.locator('[data-destination-instance-route="LinkedIn"]').innerText()).trim();
  await selectComposerCopy(page, 'X');
  await page.locator('[data-destination-row="X"] .uc-route-details').evaluate((el) => { el.open = true; });
  await page.waitForSelector('[data-destination-instance-route="X"]', { timeout: 15000 });
  await page.waitForTimeout(1500);
  const chip = (await page.locator('[data-destination-instance-route="X"]').first().innerText()).trim();
  assert.equal(chip, expected, name + ' X chip');
  const liChip = linkedInRoute;
  if (liChip) assert.equal(liChip, 'via Postly · ' + name);
  results[name] = { draftId, chip, liChip };
  if (shots) {
    await page.locator('[data-destination-picker]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: shots + '/brand-chips-' + name.toLowerCase() + '-dev.png' });
  }
  await page.close();
}
await browser.close();
console.log('Brands e2e passed:', JSON.stringify(results), 'Dry-run only.');
