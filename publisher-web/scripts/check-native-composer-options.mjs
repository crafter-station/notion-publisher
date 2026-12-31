import { chooseComposerChannels } from './composer-test-helpers.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';

// Slice N2-25: optional Composer controls for native LinkedIn and native Threads.
// Strict dry-run: the only orchestration performed is a dry-run simulation.

const SCREEN_DIR = join(homedir(), 'build/open-publisher-night/screens');
await mkdir(SCREEN_DIR, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: 'UTC',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);

  const errors = [];
  let bootstrapped = false;
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      if (!bootstrapped && msg.text().includes('401')) return;
      errors.push('console.error (' + page.url() + '): ' + msg.text());
    }
  });
  page.on('pageerror', (err) => {
    errors.push('pageerror (' + page.url() + '): ' + err.name + ': ' + err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      const path = new URL(res.url()).pathname;
      if (!bootstrapped && res.status() === 401 && path.startsWith('/api/v1/')) return;
      errors.push('HTTP ' + res.status() + ' ' + res.request().method() + ' ' + path);
    }
  });
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
  );

  const liOptions = page.locator('[data-native-options="linkedin"]');
  const thOptions = page.locator('[data-native-options="threads"]');
  const authorInput = page.locator('[data-native-option="linkedin_author_urn"]');
  const liVisibility = page.locator('[data-native-option="linkedin_visibility"]');
  const thUser = page.locator('[data-native-option="threads_user_id"]');
  const thReply = page.locator('[data-native-option="threads_reply_control"]');
  const connectorSelect = page.locator('.op-check select').first();

  async function pickConnector(id) {
    {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await connectorSelect.waitFor();
    await connectorSelect.selectOption(id);
    assert.equal(await connectorSelect.inputValue(), id, 'Connector select must switch to ' + id);
  }

  async function saveDraft() {
    const saveButton = page.locator('button.save-button').first();
    if (await saveButton.isEnabled()) await saveButton.click();
    await page.locator('.save-status[data-saved="true"]').waitFor();
  }

  console.log('[native-composer-options] 1. Open Composer and create a draft');
  const entry = await page.goto(base + '/', { waitUntil: 'networkidle' });
  assert.equal(entry?.status(), 200);
  await page.locator('#post-0').waitFor();
  bootstrapped = true;
  const stamp = Date.now().toString(36).toUpperCase();
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();
  await page.getByLabel('Internal title').fill('Native options ' + stamp);
  await page.locator('#post-0').fill('Native LinkedIn and Threads composer options dry-run check.');

  console.log('[native-composer-options] 2. LinkedIn default route hides native options');
  await page.locator('[data-destination-chip="LinkedIn"]').click();
  await page.locator('[data-composer-tab="LinkedIn"]').click();
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await connectorSelect.waitFor();
  const liDefault = await connectorSelect.inputValue();
  assert.notEqual(liDefault, 'native_linkedin', 'LinkedIn default route must stay non-native');
  assert.equal(await liOptions.count(), 0, 'LinkedIn native options must be hidden on the default route');
  assert.equal(await thOptions.count(), 0, 'Threads native options must be hidden on LinkedIn');

  console.log('[native-composer-options] 3. native_linkedin shows author URN and visibility');
  await pickConnector('native_linkedin');
  await liOptions.waitFor();
  assert.equal(await authorInput.count(), 1);
  assert.equal(await liVisibility.inputValue(), 'PUBLIC', 'Visibility defaults to PUBLIC');
  assert.equal(await thOptions.count(), 0, 'Threads options must not show for native_linkedin');
  await authorInput.fill('not-a-urn');
  await page.locator('[data-native-option-error="linkedin_author_urn"]').waitFor();
  assert.equal(await authorInput.getAttribute('aria-invalid'), 'true');
  await authorInput.fill('urn:li:organization:555');
  assert.equal(
    await page.locator('[data-native-option-error="linkedin_author_urn"]').count(),
    0,
    'Valid organization URN clears the inline error',
  );
  await liVisibility.selectOption('CONNECTIONS');
  await pickConnector(liDefault);
  assert.equal(await liOptions.count(), 0, 'Switching away from native_linkedin hides the options');
  await pickConnector('native_linkedin');
  await liOptions.waitFor();
  assert.equal(await authorInput.inputValue(), 'urn:li:organization:555', 'Author URN kept while switching routes');
  assert.equal(await liVisibility.inputValue(), 'CONNECTIONS');

  console.log('[native-composer-options] 4. native_threads shows user ID and reply control');
  await page.locator('[data-destination-chip="LinkedIn"]').click();
  await page.locator('[data-destination-chip="Threads"]').click();
  await page.locator('[data-composer-tab="Threads"]').click();
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await connectorSelect.waitFor();
  const thDefault = await connectorSelect.inputValue();
  assert.notEqual(thDefault, 'native_threads', 'Threads default route must stay Typefully');
  assert.equal(await thOptions.count(), 0, 'Threads native options must be hidden on the default route');
  assert.equal(await liOptions.count(), 0, 'LinkedIn options must not show on Threads');
  await pickConnector('native_threads');
  await thOptions.waitFor();
  assert.equal(await thReply.inputValue(), 'everyone', 'Reply control defaults to everyone');
  await thUser.fill('bad id!');
  await page.locator('[data-native-option-error="threads_user_id"]').waitFor();
  await thUser.fill('17841400000000009');
  assert.equal(await page.locator('[data-native-option-error="threads_user_id"]').count(), 0);
  await thReply.selectOption('mentioned_only');

  console.log('[native-composer-options] 5. Batch mode shows both native option groups');
  await saveDraft();
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  for (const channel of ['LinkedIn', 'Threads']) {
    const choice = page.locator('[data-destination-chip="' + channel + '"]');
    if ((await choice.getAttribute('aria-pressed')) !== 'true') await choice.click();
  }
  const liCard = page.locator('.op-check').filter({ has: page.locator('[data-native-options="linkedin"]') });
  // Ensure both channels route natively inside the batch.
  const checks = page.locator('.op-check');
  const checkCount = await checks.count();
  for (let i = 0; i < checkCount; i++) {
    const sel = checks.nth(i).locator('select').first();
    const values = await sel.locator('option').evaluateAll((opts) => opts.map((o) => o.value));
    if (values.includes('native_linkedin')) await sel.selectOption('native_linkedin');
    if (values.includes('native_threads')) await sel.selectOption('native_threads');
  }
  await liOptions.waitFor();
  await thOptions.waitFor();
  assert.equal(await liCard.count(), 1);
  assert.equal(await authorInput.inputValue(), 'urn:li:organization:555');
  assert.equal(await liVisibility.inputValue(), 'CONNECTIONS');
  assert.equal(await thUser.inputValue(), '17841400000000009');
  assert.equal(await thReply.inputValue(), 'mentioned_only');
  await liOptions.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(SCREEN_DIR, 'n2-25-native-options-dark.png') });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await page.screenshot({ path: join(SCREEN_DIR, 'n2-25-native-options-light.png') });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));

  console.log('[native-composer-options] 6. Save, reload, and confirm persistence');
  await saveDraft();
  const draftId = new URL(page.url()).searchParams.get('draft');
  assert(draftId, 'Draft id must be present after save');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#post-0').waitFor();
  const stored = await page.evaluate(async (id) => {
    const res = await fetch('/api/v1/drafts/' + id);
    return (await res.json()).channelSettings;
  }, draftId);
  assert.equal(stored.linkedin_author_urn, 'urn:li:organization:555');
  assert.equal(stored.linkedin_visibility, 'CONNECTIONS');
  assert.equal(stored.threads_user_id, '17841400000000009');
  assert.equal(stored.threads_reply_control, 'mentioned_only');

  console.log('[native-composer-options] 7. Dry-run batch simulation carries the options into native payloads');
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await chooseComposerChannels(page, ['LinkedIn', 'Threads']);
  const checks2 = page.locator('.op-check');
  const count2 = await checks2.count();
  for (let i = 0; i < count2; i++) {
    const sel = checks2.nth(i).locator('select').first();
    const values = await sel.locator('option').evaluateAll((opts) => opts.map((o) => o.value));
    if (values.includes('native_linkedin')) await sel.selectOption('native_linkedin');
    if (values.includes('native_threads')) await sel.selectOption('native_threads');
  }
  await liOptions.waitFor();
  assert.equal(await authorInput.inputValue(), 'urn:li:organization:555', 'Author URN persists across reload');
  assert.equal(await thReply.inputValue(), 'mentioned_only', 'Reply control persists across reload');

  assert.equal(await page.locator('.op-panel button.op-schedule').count(), 0, 'Dry-run button must not appear in Composer UI');
  const simulation = await page.evaluate(async (id) => {
    const res = await fetch('/api/v1/drafts/' + id + '/orchestrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channels: ['LinkedIn', 'Threads'],
        preferredConnectors: { LinkedIn: 'native_linkedin', Threads: 'native_threads' },
      }),
    });
    if (res.status !== 201) throw new Error('Expected 201, got ' + res.status);
    return res.json();
  }, draftId);
  assert.equal(simulation.run.mode, 'dry_run');
  assert.equal(simulation.run.liveAllowed, undefined);
  const liItem = simulation.items.find((item) => item.connectorId === 'native_linkedin');
  const thItem = simulation.items.find((item) => item.connectorId === 'native_threads');
  assert(liItem, 'Simulation must include native_linkedin');
  assert(thItem, 'Simulation must include native_threads');
  assert.equal(liItem.payloadPreview.author, 'urn:li:organization:555');
  assert.equal(liItem.payloadPreview.visibility, 'CONNECTIONS');
  const thSteps = thItem.payloadPreview.steps || [];
  assert(thSteps.length > 0, 'Threads payload must include steps');
  assert(
    thSteps.some((step) => String(step.endpoint || '').includes('/v1.0/17841400000000009/')),
    'Threads steps must target the chosen user ID',
  );
  assert(
    thSteps.some((step) => step.body && step.body.reply_control === 'mentioned_only'),
    'Threads container must carry reply_control mentioned_only',
  );
  assert(simulation.items.every((item) => item.liveAllowed === undefined));

  assert.equal(errors.length, 0, 'Unexpected browser errors:\n' + errors.join('\n'));
  console.log('[check-native-composer-options] PASS - native LinkedIn/Threads Composer options show only for native routes, validate inline, persist, and reach dry-run payloads.');
} finally {
  await browser.close();
}
