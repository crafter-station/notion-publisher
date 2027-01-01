// Issue #132: Browser E2E verification for Automatic First-Run Onboarding
// and Brand Switcher across Composer, Queue, Calendar, and Sources.
// Uses mocked providers and mocked agent CLI responses; screenshots saved in os.tmpdir().
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { installLoadedNavigation } from './composer-test-helpers.mjs';
import { verifyIsolation } from './test-server.mjs';
import { base } from './local-test-url.mjs';

await verifyIsolation(base, process.env);

const screenDir = join(
  process.env.OPEN_PUBLISHER_TEST_DIR || tmpdir(),
  'screens-132',
);
await mkdir(screenDir, { recursive: true });

const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };

const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert(cookie, 'sign-in returns session cookie');

async function api(method, path, body, extraHeaders = {}) {
  const res = await fetch(base + '/api/v1/' + path, {
    method,
    headers: {
      cookie,
      origin: base,
      'content-type': 'application/json',
      ...extraHeaders,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, data: await res.json() };
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const page = await browser.newPage({
    viewport: desktop,
    timezoneId: 'America/Lima',
  });
  installLoadedNavigation(page);
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(45000);

  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push('console ' + new URL(page.url()).pathname + ': ' + m.text());
    }
  });
  page.on('pageerror', (e) => {
    errors.push('pageerror ' + new URL(page.url()).pathname + ': ' + e.message);
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('/api/v1/session')) {
      errors.push('http ' + r.status() + ' ' + new URL(r.url()).pathname);
    }
  });

  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base
      ? route.continue()
      : route.abort(),
  );

  async function shoot(name) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({
      path: join(screenDir, name + '.png'),
      animations: 'disabled',
    });
  }

  async function assertNoOverflow(label) {
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert(
      metrics.scrollWidth <= metrics.innerWidth + 1,
      `${label}: horizontal overflow (${metrics.scrollWidth} > ${metrics.innerWidth})`,
    );
  }

  // Sign in via browser first
  await page.goto(base + '/signin-with-chatgpt?return_to=/onboarding', {
    waitUntil: 'networkidle',
  });
  await page.locator('[data-onboarding="true"]').waitFor();

  // --- PART 1: Automatic first-run onboarding redirect & persistence ---
  await api('PATCH', 'onboarding', { action: 'reset' });
  await page.setExtraHTTPHeaders({ 'x-open-publisher-agent-cli-mock': 'none' });

  // 1a) Visiting / with no logged-in agent and no configured providers redirects to /onboarding
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForURL(/\/onboarding$/, { timeout: 15000 });
  await page.locator('[data-onboarding-summary="true"]').waitFor();
  assert.equal(
    await page.locator('[data-onboarding="true"]').getAttribute('data-onboarding-status'),
    'pending',
  );
  const summaryText = await page.locator('[data-onboarding-summary="true"]').innerText();
  assert(summaryText.includes('TheVeller') && summaryText.includes('DistilledBrew'), 'Summary shows detected brands');
  assert(summaryText.includes('None logged in'), 'Summary shows logged-out/no agent state');
  await assertNoOverflow('/onboarding desktop');
  await shoot('01-onboarding-first-run-desktop');

  // Mobile 390 check for /onboarding
  await page.setViewportSize(mobile);
  await assertNoOverflow('/onboarding mobile');
  await shoot('02-onboarding-first-run-mobile');
  await page.setViewportSize(desktop);

  // 1b) Skip persists and subsequent refresh stays on Composer (/)
  const skipResp = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/onboarding') && r.request().method() === 'PATCH',
  );
  await page.locator('[data-onboarding-skip="true"]').click();
  assert((await skipResp).ok());
  await page.waitForURL((url) => new URL(url).pathname === '/', { timeout: 15000 });
  await page.locator('.publisher').waitFor();

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.publisher').waitFor();
  assert.equal(new URL(page.url()).pathname, '/', 'Refresh after Skip must stay on Composer');

  // 1c) Nav "More" menu includes Onboarding / Setup
  await page.locator('[data-nav-more="true"] button').click();
  const navOnboardingLink = page.locator('.op-nav-more-menu a[href="/onboarding"]');
  await navOnboardingLink.waitFor();
  assert((await navOnboardingLink.innerText()).includes('Onboarding / Setup'));
  await page.keyboard.press('Escape');

  // 1d) Cmd+K opens Onboarding / Setup
  await page.keyboard.press('Control+k');
  const palette = page.locator('[data-quick-jump-dialog="true"]');
  await palette.waitFor();
  await palette.locator('[data-quick-jump-route="/onboarding"]').click();
  await page.waitForURL(/\/onboarding$/, { timeout: 15000 });
  await page.locator('[data-onboarding="true"]').waitFor();
  assert.equal(
    await page.locator('[data-onboarding="true"]').getAttribute('data-onboarding-status'),
    'skipped',
  );

  // 1e) Choose an agent and click Done -> persists completed state and stays on Composer
  await page.locator('[data-agent-choose="claude"]').click();
  await page.waitForFunction(
    () => document.querySelector('[data-agent-choose="claude"]')?.getAttribute('aria-pressed') === 'true',
  );
  const doneResp = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/onboarding') && r.request().method() === 'PATCH',
  );
  await page.locator('[data-onboarding-done="true"]').click();
  assert((await doneResp).ok());
  await page.waitForURL((url) => new URL(url).pathname === '/', { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(new URL(page.url()).pathname, '/', 'Refresh after Done must stay on Composer');

  // --- PART 2: Brand Switcher across Composer, Queue, Calendar, Sources ---
  await page.setExtraHTTPHeaders({ 'x-open-publisher-agent-cli-mock': 'one' });

  const brands = (await api('GET', 'brands')).data.brands;
  const veller = brands.find((b) => b.name === 'TheVeller');
  const distilled = brands.find((b) => b.name === 'DistilledBrew');
  const crafter = brands.find((b) => b.name === 'Crafter Station');
  assert(veller && distilled && crafter, 'Seeded brands preserved');

  const tag = Date.now().toString(36);
  const vellerDraft = (
    await api('POST', 'drafts', {
      title: `Veller E2E ${tag}`,
      body: 'TheVeller brand switcher test copy.',
      versions: {},
      brandId: veller.id,
    })
  ).data;
  const distilledDraft = (
    await api('POST', 'drafts', {
      title: `Distilled E2E ${tag}`,
      body: 'DistilledBrew brand switcher test copy.',
      versions: {},
      brandId: distilled.id,
    })
  ).data;
  assert(vellerDraft.id && distilledDraft.id);

  // Switch brand in Composer sidebar to DistilledBrew
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const sidebarSwitcher = page.locator('.rail [data-brand-switcher]');
  await sidebarSwitcher.locator('.bs-trigger').click();
  await shoot('03-brand-switcher-open-desktop');
  await sidebarSwitcher.locator('[data-brand-option="DistilledBrew"]').click();

  await page.waitForFunction(
    (id) => localStorage.getItem('open-publisher:active-brand') === id,
    distilled.id,
  );
  // DistilledBrew draft appears, TheVeller draft is filtered out
  await page.locator(`[data-draft-row="${distilledDraft.id}"]`).waitFor();
  assert.equal(
    await page.locator(`[data-draft-row="${vellerDraft.id}"]`).count(),
    0,
    'TheVeller draft must be hidden when DistilledBrew is active',
  );
  // DraftBrandBar on new draft reflects DistilledBrew
  assert.equal(
    await page.locator('[data-draft-brand-select]').inputValue(),
    distilled.id,
  );

  // Reload Composer and verify brand persistence
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(
    await page.locator('.rail [data-brand-switcher]').getAttribute('data-brand-switcher'),
    distilled.id,
    'Active brand must persist across page reload',
  );

  // Queue inherits active brand and shows filter banner
  await page.goto(base + '/queue', { waitUntil: 'networkidle' });
  const queueBanner = page.locator('[data-brand-filter-banner="true"]');
  await queueBanner.waitFor();
  assert.equal(await queueBanner.getAttribute('data-active-brand'), 'DistilledBrew');
  await assertNoOverflow('/queue desktop');

  // Calendar inherits active brand and shows filter banner
  await page.goto(base + '/calendar', { waitUntil: 'networkidle' });
  const calendarBanner = page.locator('[data-brand-filter-banner="true"]');
  await calendarBanner.waitFor();
  assert.equal(await calendarBanner.getAttribute('data-active-brand'), 'DistilledBrew');
  await assertNoOverflow('/calendar desktop');

  // Sources inherits active brand, supports channel toggle, and assigns imported fixture draft to active brand
  await page.goto(base + '/sources', { waitUntil: 'networkidle' });
  const sourcesBanner = page.locator('[data-brand-filter-banner="true"]');
  await sourcesBanner.waitFor();
  assert.equal(await sourcesBanner.getAttribute('data-active-brand'), 'DistilledBrew');
  await page.locator('[data-sources-brand-channels-toggle="true"]').click();
  await assertNoOverflow('/sources desktop');
  await shoot('04-sources-active-brand-desktop');

  const importResp = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/notion/import') && r.request().method() === 'POST',
  );
  await page.locator('[data-import-notion-fixture="true"]').click();
  const importJson = await (await importResp).json();
  assert.equal(importJson.brandId, distilled.id, 'Sources fixture import assigns active brand');
  await page.waitForURL((url) => new URL(url).pathname === '/', { timeout: 15000 });
  await page.locator('[data-draft-brand-select]').waitFor();
  await page.waitForFunction(
    (id) =>
      document.querySelector('[data-draft-brand-select]')?.value === id,
    distilled.id,
    { timeout: 15000 },
  );
  assert.equal(
    await page.locator('[data-draft-brand-select]').inputValue(),
    distilled.id,
    'Imported draft opens in Composer with DistilledBrew selected',
  );

  // Inline brand creation directly from sidebar BrandSwitcher
  const createdName = `Brand ${tag}`;
  const createdHandle = `@brand${tag}`;
  await page.locator('.rail [data-brand-switcher] .bs-trigger').click();
  await page.locator('.rail [data-brand-create-open="true"]').click();
  await page.locator('.rail [data-brand-switcher-name="true"]').fill(createdName);
  await page.locator('.rail [data-brand-switcher-handle="true"]').fill(createdHandle);
  const createResp = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/brands') && r.request().method() === 'POST',
  );
  await page.locator('.rail [data-brand-switcher-submit="true"]').click();
  const createdJson = await (await createResp).json();
  assert(createdJson.createdId, 'BrandSwitcher inline create returns createdId');

  // Newly created brand is immediately active AND available in DraftBrandBar without page reload
  await page.waitForFunction(
    (id) =>
      document.querySelector('.rail [data-brand-switcher]')?.getAttribute('data-brand-switcher') === id,
    createdJson.createdId,
  );
  assert.equal(
    await page.locator('[data-draft-brand-select]').inputValue(),
    createdJson.createdId,
    'Newly created brand immediately syncs to DraftBrandBar without reload',
  );

  // Existing brands remain intact and BrandsPanel can edit smoothly
  await page.goto(base + '/connectors#brands', { waitUntil: 'networkidle' });
  await page.locator(`[data-brand-card="${createdName}"]`).waitFor();
  await page.locator('[data-brand-card="TheVeller"]').waitFor();
  await page.locator('[data-brand-card="DistilledBrew"]').waitFor();
  await page.locator(`[data-brand-edit="${createdName}"]`).click();
  await page.locator('[data-brand-edit-handle="true"]').fill(`@edited${tag}`);
  const editResp = page.waitForResponse(
    (r) => r.url().includes('/api/v1/brands/') && r.request().method() === 'PATCH',
  );
  await page.locator('.brand-card-edit button[type="submit"]').click();
  assert((await editResp).ok());
  await page.locator(`[data-brand-card="${createdName}"]`).getByText(`@edited${tag}`).waitFor();

  assert.deepEqual(errors, [], 'Unexpected browser errors: ' + errors.join('; '));
  console.log(
    'Onboarding & Brand Switcher E2E passed: auto-redirect, skip/done persistence, nav + Cmd+K, cross-page brand switcher (Composer/Queue/Calendar/Sources), inline brand create & edit, 0 errors. Screenshots in:',
    screenDir,
  );
} finally {
  await browser.close();
}
