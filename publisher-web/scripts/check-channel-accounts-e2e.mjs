import { installLoadedNavigation } from './composer-test-helpers.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  installLoadedNavigation(page);
  page.setDefaultTimeout(20000);
  await page.goto(base + '/signin-with-chatgpt?return_to=/');
  if (await page.locator('[data-onboarding-skip]').count()) await page.locator('[data-onboarding-skip]').click();
  await page.locator('[data-destination-picker]').waitFor();
  await page.locator('[data-channel-add]').click();
  await page.getByLabel('Search channels').fill('mas');
  await page.locator('[data-account-option][data-account-channel="Mastodon"]').first().waitFor();
  const rows = await page.locator('[data-account-option][data-account-channel="Mastodon"], [data-catalog-channel="Mastodon"]').evaluateAll((els) =>
    els.map((el) => ({
      brand: el.getAttribute('data-account-brand'),
      health: el.getAttribute('data-account-health'),
      pressed: el.getAttribute('aria-pressed'),
      text: el.innerText.replace(/\s+/g, ' ').trim(),
    })),
  );
  const brands = [...new Set(rows.map((row) => row.brand).filter(Boolean))];
  assert.equal(rows.filter((row) => row.brand === 'DistilledBrew').length, 1, 'DistilledBrew Mastodon must appear once');
  assert.equal(rows.filter((row) => row.brand === 'TheVeller').length, 1, 'TheVeller Mastodon must appear once');
  assert.equal(rows.length, 2, 'searching mas must not repeat the catalog row (got ' + JSON.stringify(rows) + ')');
  assert.ok(brands.includes('DistilledBrew') && brands.includes('TheVeller'));
  const brew = page.locator('[data-account-option][data-account-channel="Mastodon"][data-account-brand="DistilledBrew"]');
  await brew.click();
  await page.locator('[data-destination-chip="Mastodon"][aria-pressed="true"]').waitFor();
  if (!(await page.getByLabel('Search channels').count())) await page.locator('[data-channel-add]').click();
  await page.getByLabel('Search channels').fill('mas');
  assert.equal(await brew.getAttribute('aria-pressed'), 'true');
  assert.equal(
    await page.locator('[data-account-option][data-account-channel="Mastodon"][data-account-brand="TheVeller"]').getAttribute('aria-pressed'),
    'false',
  );
  await page.locator('[data-destination-chip="Mastodon"]').click();
  const preview = page.locator('[data-preview-account-select]');
  await page.locator('button[title="Preview"]').click();
  await preview.waitFor();
  const options = await preview.locator('option').allTextContents();
  assert.equal(options.length, 1, 'preview dropdown lists only the selected account');
  assert.match(options[0], /DistilledBrew/);
  assert.match(options[0], /Needs reconnect|Connected|Error/);
  await page.locator('[data-preview-channel="Mastodon"]').waitFor();
  const clone = await page.locator('.preview-area').innerText();
  assert.match(clone, /DistilledBrew/);
  assert.doesNotMatch(clone, /TheVeller/);
  console.log('channel account selector e2e passed');
} finally {
  await browser.close();
}
