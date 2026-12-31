// Browser + API regression e2e for Issue #159:
// 1) Instagram uploaded image renders immediately in Composer preview (local upload + after reload)
// 2) Closing CascadeAiToolbar while an AI request is in flight causes zero unhandled promise rejections
// 3) Adding a new brand works in API, BrandsPanel, and BrandSwitcher + truthful brand connection counts
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base =
  process.env.OPEN_PUBLISHER_TEST_URL ||
  process.env.TEST_BASE_URL ||
  'http://127.0.0.1:3000';

const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
  redirect: 'manual',
});
const cookieHeader = login.headers.get('set-cookie')?.split(';')[0] ?? '';
assert.ok(cookieHeader, 'expected local auth cookie');
const headers = {
  cookie: cookieHeader,
  origin: new URL(base).origin,
  'content-type': 'application/json',
};
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, data: await res.json() };
};

const tag = Date.now().toString(36);

// Valid 1x1 red PNG written to os.tmpdir() (never /opt/cursor).
const pngBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const testImagePath = join(tmpdir(), `openpublisher-ig-${tag}.png`);
await writeFile(testImagePath, Buffer.from(pngBase64, 'base64'));

// 3a) API check: brand creation (including null optional fields, duplicate rejection) + truthful counts
{
  const created = await call('POST', 'brands', {
    name: 'Issue159 API Brand ' + tag,
    handle: null,
    logo: null,
    timezone: '',
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const brandId = created.data.createdId;
  assert.ok(brandId, 'brand id returned');
  const createdBrand = created.data.brands.find((b) => b.id === brandId);
  assert.ok(createdBrand, 'created brand present in returned list');
  assert.equal(createdBrand.timezone, 'America/Lima');
  assert.equal(createdBrand.connectedCount, 0);
  assert.equal(createdBrand.mappedCount, 0);

  const dup = await call('POST', 'brands', {
    name: 'issue159 api brand ' + tag,
  });
  assert.equal(dup.status, 409, 'case-insensitive duplicate brand must return 409');

  // Connect a mocked Typefully account (API key only, without optional TYPEFULLY_SOCIAL_SET_ID)
  // to this brand and verify connectedCount increases truthfully while unmapped brands stay at 0.
  const inst = await call('POST', 'provider-instances', {
    provider: 'typefully',
    label: 'tf-issue159-' + tag,
    brandId,
  });
  assert.equal(inst.status, 201, JSON.stringify(inst.data));
  const instId = inst.data.createdId;
  const conn = await call('POST', 'provider-instances/' + instId + '/connect', {
    fields: { TYPEFULLY_API_KEY: 'tf-mock-key-' + tag },
  });
  assert.equal(conn.status, 200, JSON.stringify(conn.data));
  assert.equal(conn.data.status, 'connected');

  const afterBrands = await call('GET', 'brands');
  assert.equal(afterBrands.status, 200);
  const updated = afterBrands.data.brands.find((b) => b.id === brandId);
  assert.ok(updated, 'brand present after connect');
  assert.ok(
    updated.connectedCount >= 1,
    `Expected connectedCount >= 1 for connected brand, got ${updated.connectedCount}`,
  );
  assert.equal(updated.connectedAccounts, 1);

  const crafter = afterBrands.data.brands.find(
    (b) => b.name === 'Crafter Station',
  );
  assert.ok(crafter, 'Crafter Station seeded brand exists');
  assert.equal(crafter.connectedCount, 0);
  assert.equal(crafter.mappedCount, 0);

  // Clean up only the temporary provider instance (do NOT delete any brands or drafts).
  await call('DELETE', 'provider-instances/' + instId);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(60000);
  const pageErrors = [];
  const unhandledRejections = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  await page.addInitScript(() => {
    window.__unhandledRejections = [];
    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      const text =
        reason instanceof Error
          ? `${reason.name}: ${reason.message}`
          : String(reason);
      window.__unhandledRejections.push(text);
    });
  });

  await page.goto(base + '/signin-with-chatgpt?return_to=/', {
    waitUntil: 'domcontentloaded',
  });

  // 1) Instagram uploaded image preview in Composer
  {
    const draftRes = await call('POST', 'drafts', {
      title: 'Instagram preview e2e ' + tag,
      body: 'Checking uploaded image preview on Instagram.',
      versions: {},
      channelSettings: { destinations: 'Instagram:feed' },
    });
    assert.ok([200, 201].includes(draftRes.status));
    const draftId = draftRes.data.id;

    await page.goto(base + '/?draft=' + draftId, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('[data-preview-channel="Instagram"]');

    const fileInput = page.locator(
      '[data-media-dropzone="true"] input[type="file"]',
    );
    await fileInput.setInputFiles(testImagePath);

    const previewImg = page.locator(
      '[data-preview-channel="Instagram"] [data-preview-media-image="true"]',
    );
    await previewImg.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => {
      const img = document.querySelector(
        '[data-preview-channel="Instagram"] [data-preview-media-image="true"]',
      );
      return Boolean(img && img.complete && img.naturalWidth > 0);
    });
    const immediateSrc = await previewImg.getAttribute('src');
    assert.ok(
      immediateSrc && (immediateSrc.startsWith('blob:') || immediateSrc.startsWith('data:')),
      `Expected immediate blob/data image src, got ${immediateSrc}`,
    );

    // Save the draft and reload to verify persisted media renders from /api/v1/media/:id?download=1.
    const saveButton = page.locator('button.save-button').first();
    if (await saveButton.isEnabled()) {
      await saveButton.click();
      await page.waitForTimeout(1000);
    }
    await page.goto(base + '/?draft=' + draftId, {
      waitUntil: 'domcontentloaded',
    });
    await previewImg.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => {
      const img = document.querySelector(
        '[data-preview-channel="Instagram"] [data-preview-media-image="true"]',
      );
      return Boolean(img && img.complete && img.naturalWidth > 0);
    });
  }

  // 2) Closing CascadeAiToolbar while an AI request is in flight causes zero unhandled rejections
  {
    let postStartedResolve;
    const postStarted = new Promise((resolve) => {
      postStartedResolve = resolve;
    });
    await page.route('**/api/v1/ai/actions', async (route) => {
      if (route.request().method() === 'POST') {
        postStartedResolve?.();
        await new Promise((r) => setTimeout(r, 2500));
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ suggestions: [] }),
        });
        return;
      }
      await route.continue();
    });

    const suggestBtn = page.locator('[data-cascade-suggest]');
    await suggestBtn.waitFor({ state: 'visible' });
    await suggestBtn.click();
    await postStarted;
    await page.locator('.refine-dialog .refine-status').waitFor({ state: 'visible' });
    await page.locator('.refine-dialog button[aria-label="Close"]').click();
    await page.waitForTimeout(400);

    // Also test closing with Escape while a second request is in flight.
    let secondStartedResolve;
    const secondStarted = new Promise((resolve) => {
      secondStartedResolve = resolve;
    });
    postStartedResolve = secondStartedResolve;
    await suggestBtn.click();
    await secondStarted;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);

    await page.unroute('**/api/v1/ai/actions');
    const captured = await page.evaluate(() => window.__unhandledRejections || []);
    unhandledRejections.push(...captured);
    assert.deepEqual(
      pageErrors,
      [],
      `Unexpected pageerror during CascadeAiToolbar abort: ${pageErrors.join('; ')}`,
    );
    assert.deepEqual(
      unhandledRejections,
      [],
      `Unexpected unhandledrejection during CascadeAiToolbar abort: ${unhandledRejections.join('; ')}`,
    );
  }

  // 3b) Creating a brand in BrandsPanel & BrandSwitcher UI
  {
    const uiBrandName = 'UI Brand ' + tag;
    await page.goto(base + '/connectors?view=Brands', {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('[data-brands-panel="true"]');
    await page.locator('[data-brand-name="true"]').fill(uiBrandName);
    await page.locator('[data-brand-handle="true"]').fill('@uibrand');
    await page.locator('[data-brand-create="true"]').click();
    await page
      .locator(`[data-brand-card="${uiBrandName}"]`)
      .waitFor({ state: 'visible', timeout: 10000 });

    // Verify truthful connected & mapped pills exist on seeded DistilledBrew card.
    const dbCard = page.locator('[data-brand-card="DistilledBrew"]');
    await dbCard.waitFor({ state: 'visible' });
    const mappedAttr = await dbCard
      .locator('[data-brand-mapped-count]')
      .getAttribute('data-brand-mapped-count');
    assert.ok(Number(mappedAttr) >= 9, `Expected DistilledBrew mapped count >= 9, got ${mappedAttr}`);

    // Verify BrandSwitcher also lists the new brand and allows inline creation.
    const switcherBrandName = 'Switcher Brand ' + tag;
    await page.locator('.op-nav .bs-trigger').click();
    await page.locator(`[data-brand-option="${uiBrandName}"]`).waitFor({ state: 'visible' });
    await page.locator('[data-brand-switcher-add="true"]').click();
    await page.locator('[data-brand-switcher-name="true"]').fill(switcherBrandName);
    await page.locator('[data-brand-switcher-submit="true"]').click();
    await page
      .locator(`[data-brand-card="${switcherBrandName}"]`)
      .waitFor({ state: 'visible', timeout: 10000 });
  }

  const finalUnhandled = await page.evaluate(() => window.__unhandledRejections || []);
  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(finalUnhandled, [], `Unexpected unhandled rejections: ${finalUnhandled.join('; ')}`);
  await page.close();
} finally {
  await browser.close();
}

console.log(
  'PASS check-issue-159-e2e: Instagram preview image, CascadeAiToolbar abort safety, and brand creation + truthful counts.',
);
