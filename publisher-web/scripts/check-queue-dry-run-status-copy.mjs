import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { api, draftInput } from './dispatch-fixture.mjs';

// Run 15: dry-run simulations whose only gate is missing provider keys must read
// as "Simulated · keys missing" in /queue, not as a scary "Blocked" state.
// Real blocks (duplicate policy block) must keep the "Blocked" label.

async function simulate(title, channels, preferredConnectors, extra = {}) {
  const draft = await api('drafts', 'POST', { ...draftInput, title, body: 'Run 15 dry-run status copy check.' }, 201);
  return api('drafts/' + draft.id + '/orchestrate', 'POST', { channels, preferredConnectors, ...extra }, 201);
}

const stamp = Date.now().toString(36).toUpperCase();
const nativeTitle = 'Run15 native keys ' + stamp;
const typefullyTitle = 'Run15 typefully keys ' + stamp;
const dupTitle = 'Run15 duplicate block ' + stamp;

const native = await simulate(nativeTitle, ['LinkedIn', 'Threads'], { LinkedIn: 'native_linkedin', Threads: 'native_threads' });
assert.equal(native.run.mode, 'dry_run');
assert.equal(native.run.liveAllowed, false);
assert(native.items.every((i) => i.status === 'missing_config'), 'Native items without keys must be missing_config');
assert(native.items.every((i) => i.liveAllowed === false));
assert(['blocked_by_gate', 'queued'].includes(native.run.status), 'Stored run status stays blocked_by_gate (or queued when scheduled)');

const typefully = await simulate(typefullyTitle, ['X'], { X: 'typefully' });
assert(typefully.items.every((i) => i.status === 'missing_config'), 'Typefully items without keys must be missing_config');

// Duplicate block: same draft simulated twice with dedupPolicy block.
const dupDraft = await api('drafts', 'POST', { ...draftInput, title: dupTitle, body: 'Duplicate block copy check.' }, 201);
await api('drafts/' + dupDraft.id + '/orchestrate', 'POST', { channels: ['X'], preferredConnectors: { X: 'typefully' } }, 201);
const dup = await api('drafts/' + dupDraft.id + '/orchestrate', 'POST', { channels: ['X'], preferredConnectors: { X: 'typefully' }, dedupPolicy: 'block' }, 201);
assert(dup.items.some((i) => i.status === 'blocked_by_gate'), 'Duplicate block must mark the item blocked_by_gate');

const catalog = await api('connectors');
const list = catalog.items ?? catalog.connectors ?? catalog;
const liKeys = list.find((c) => c.id === 'native_linkedin')?.configKeys ?? [];
const thKeys = list.find((c) => c.id === 'native_threads')?.configKeys ?? [];
assert.deepEqual(liKeys, ['LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_AUTHOR_URN']);
assert.deepEqual(thKeys, ['THREADS_ACCESS_TOKEN', 'THREADS_USER_ID']);

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(15000);
  await page.route('**/*', (route) => (new URL(route.request().url()).origin === base ? route.continue() : route.abort()));

  async function cardFor(title) {
    await page.goto(base + '/queue', { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Search by title, account or channel').fill(title);
    const card = page.locator('article.op-run').filter({ hasText: title }).first();
    await card.waitFor();
    return card;
  }

  for (const [title, keys] of [
    [nativeTitle, [...liKeys, ...thKeys]],
    [typefullyTitle, null],
  ]) {
    const card = await cardFor(title);
    const header = card.locator('header').first();
    const headerText = (await header.innerText()).replace(/\s+/g, ' ');
    assert(!/\bBlocked\b/.test(headerText), title + ' run header must not say Blocked (got: ' + headerText + ')');
    assert.equal(await card.locator('[data-run-display-status="simulated_keys_missing"]').count(), 1, title + ' run must show the simulated keys-missing badge');
    const itemBadges = card.locator('[data-dry-run-keys-missing="true"]');
    assert((await itemBadges.count()) >= 1, title + ' items must show Simulated · keys missing');
    const cardText = (await card.innerText()).replace(/\s+/g, ' ');
    assert(!cardText.includes('Setup required'), title + ' must not show Setup required');
    const hints = await card.locator('[data-keys-missing-hint="true"]').allInnerTexts();
    assert(hints.length >= 1, title + ' must show a keys-missing hint');
    assert(hints.every((h) => h.includes('Dry-run only')), 'Hint must say dry-run only');
    if (keys) {
      for (const key of keys) assert(hints.some((h) => h.includes(key)), 'Native hint must name ' + key);
      assert(cardText.includes('Account from env'), 'Native items without label must say Account from env');
      assert(!cardText.includes('No account assigned'), 'Native items must not say No account assigned');
    }
  }

  const dupCard = await cardFor(dupTitle);
  const dupHeader = (await dupCard.locator('header').first().innerText()).replace(/\s+/g, ' ');
  assert(/\bBlocked\b/.test(dupHeader), 'Duplicate-blocked run must keep the Blocked label (got: ' + dupHeader + ')');
  assert.equal(await dupCard.locator('[data-run-display-status="simulated_keys_missing"]').count(), 0);

  console.log('[check-queue-dry-run-status-copy] PASS - missing-key dry-run simulations (native LinkedIn/Threads and Typefully) show "Simulated · keys missing" with env var names; duplicate blocks stay "Blocked".');
} finally {
  await browser.close();
}
