// E2E: publish through Buffer and Metricool with mocked HTTP only. Never hits live APIs.
import assert from 'node:assert/strict';
import { mkdir, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { api, draftInput } from './dispatch-fixture.mjs';
import { verifyIsolation } from './test-server.mjs';
import { base } from './local-test-url.mjs';

await verifyIsolation(base, process.env);
assert.equal(process.env.OPEN_PUBLISHER_PROVIDER_MOCK, '1');

const screenDir = join(process.env.OPEN_PUBLISHER_TEST_DIR || '/tmp', 'screens');
const artifactDir = existsSync('/opt/cursor') ? '/opt/cursor/artifacts' : screenDir;
await mkdir(screenDir, { recursive: true });
await mkdir(artifactDir, { recursive: true });

const draft = await api('drafts', 'POST', {
  ...draftInput,
  title: 'Buffer Metricool mock publish',
  body: 'Mocked publish through Buffer GraphQL and Metricool REST. Never live.',
}, 201);

async function confirm(channel, provider, extra = {}) {
  const body = {
    action: 'prepare',
    draftId: draft.id,
    revision: draft.revision,
    targets: [{ channel, provider }],
    ...extra,
  };
  const plan = await api('publications', 'POST', body);
  assert.equal(plan.items.length, 1, channel + ' plan');
  assert.equal(plan.items[0].status, 'ready', channel + ' ' + provider + ': ' + plan.items[0].error);
  const confirmed = await api('publications', 'POST', {
    ...body,
    action: 'confirm',
    confirmation: plan.confirmation,
  });
  const item = confirmed.items[0];
  assert.equal(item.status, 'sent', channel + ' ' + provider + ': ' + item.error);
  assert.ok(item.receipt, channel + ' ' + provider + ' receipt');
  return item;
}

const bufferNow = await confirm('X', 'buffer');
assert.equal(bufferNow.provider, 'buffer');
assert.equal(bufferNow.receipt, 'test-buffer-post');

const metricoolNow = await confirm('X', 'metricool');
assert.equal(metricoolNow.provider, 'metricool');
assert.equal(metricoolNow.receipt, '99');

const later = new Date(Date.now() + 3600_000).toISOString();
const bufferLater = await confirm('LinkedIn', 'buffer', { scheduledAt: later });
assert.equal(bufferLater.status, 'sent');
assert.equal(bufferLater.scheduledAt, later);

const metricoolLater = await confirm('LinkedIn', 'metricool', { scheduledAt: later });
assert.equal(metricoolLater.status, 'sent');

const listed = await api('publications?draftId=' + draft.id);
assert.equal(listed.items.filter((i) => i.status === 'sent').length, 4);

const connectors = await api('connectors');
assert.ok(connectors.items.some((c) => c.id === 'buffer' && c.capabilityMode === 'publish'));
assert.ok(connectors.items.some((c) => c.id === 'metricool' && c.capabilityMode === 'publish'));

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === base ? route.continue() : route.abort();
  });
  await page.goto(base + '/signin-with-chatgpt?return_to=/queue');
  await page.goto(base + '/queue', { waitUntil: 'networkidle' });
  await page.getByText('Buffer Metricool mock publish').first().waitFor();
  const queueShot = join(screenDir, 'buffer-metricool-queue.png');
  await page.screenshot({ path: queueShot, fullPage: true, animations: 'disabled' });
  await copyFile(queueShot, join(artifactDir, 'buffer-metricool-queue.png'));

  await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /^Connectors ·/ }).click();
  await page.locator('.op-providers article').first().waitFor();
  const bufferCard = page.locator('.op-providers article').filter({ hasText: 'Buffer' });
  const metricoolCard = page.locator('.op-providers article').filter({ hasText: 'Metricool' });
  await bufferCard.first().waitFor();
  await metricoolCard.first().waitFor();
  const connectorsShot = join(screenDir, 'buffer-metricool-connectors.png');
  await page.screenshot({ path: connectorsShot, fullPage: true, animations: 'disabled' });
  await copyFile(connectorsShot, join(artifactDir, 'buffer-metricool-connectors.png'));

  await page.goto(base + '/onboarding', { waitUntil: 'networkidle' });
  await page.locator('[data-provider="buffer"]').waitFor();
  await page.locator('[data-provider="metricool"]').waitFor();
  const onboardingShot = join(screenDir, 'buffer-metricool-onboarding.png');
  await page.screenshot({ path: onboardingShot, fullPage: true, animations: 'disabled' });
  await copyFile(onboardingShot, join(artifactDir, 'buffer-metricool-onboarding.png'));
} finally {
  await browser.close();
}

console.log(
  'PASS Buffer + Metricool e2e (mocked HTTP): publish now, remote schedule, screenshots saved.',
);
