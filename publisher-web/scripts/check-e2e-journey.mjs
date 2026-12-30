import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';

const SCREEN_DIR = join(homedir(), 'build/open-publisher-night/screens');
await mkdir(SCREEN_DIR, { recursive: true });

// Minimal valid 1x1 PNG buffer (67 bytes, valid PNG signature + IHDR + IDAT + IEND).
const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

const DESKTOP = { width: 1440, height: 900 };

function futureLimaSlot(daysAhead = 2, hour = 14, minute = 30) {
  const limaNowMs = Date.now() - 5 * 60 * 60 * 1000;
  const shifted = new Date(limaNowMs + daysAhead * 86_400_000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const dateKey = `${year}-${month}-${day}`;
  const timeLabel = `${hh}:${mm}`;
  const inputValue = `${dateKey}T${timeLabel}`;
  const utcIso = new Date(
    Date.UTC(year, Number(month) - 1, Number(day), hour + 5, minute, 0, 0),
  ).toISOString();
  return { dateKey, timeLabel, inputValue, utcIso };
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  // Use a non-Lima browser timezone (UTC) to prove America/Lima conversion does not
  // rely on ambiguous browser-local Date parsing.
  const context = await browser.newContext({
    viewport: DESKTOP,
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
      errors.push(`console.error (${page.url()}): ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror (${page.url()}): ${err.name}: ${err.message}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      const path = new URL(res.url()).pathname;
      if (!bootstrapped && res.status() === 401 && path.startsWith('/api/v1/')) return;
      errors.push(
        `HTTP ${res.status()} ${res.request().method()} ${path}`,
      );
    }
  });

  // Strict dry-run network isolation: abort any external request outside localhost.
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base
      ? route.continue()
      : route.abort(),
  );

  const button = (name) => page.getByRole('button', { name, exact: true });

  async function waitForSaved() {
    await page.locator('.save-status[data-saved="true"]').waitFor();
    const statusText = (await page.locator('.save-status').textContent())?.trim();
    assert.equal(statusText, 'Saved', `Expected Saved status, got: ${statusText}`);
  }

  async function shoot(filename) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({
      path: join(SCREEN_DIR, filename),
      animations: 'disabled',
    });
  }

  // =========================================================================
  // JOURNEY A: Full Creator Workflow (with reload persistence checks)
  // =========================================================================
  console.log('[Journey A] 1. Fresh browser context on / (localhost auto-bootstrap)');
  const entryResp = await page.goto(base + '/', { waitUntil: 'networkidle' });
  assert.equal(entryResp?.status(), 200, 'GET / must return HTTP 200 OK without redirect');
  await page.locator('.op-nav').waitFor();
  await page.locator('#post-0').waitFor();
  bootstrapped = true;
  assert.equal(
    await page.locator('.op-local-sign-in').count(),
    0,
    'Fresh browser context on localhost must not show a sign-in wall',
  );
  assert.equal(
    new URL(page.url()).pathname,
    '/',
    'Auto-bootstrap must land directly in Composer at /',
  );

  console.log('[Journey A] 2. Create a new draft with unique title');
  const stamp = Date.now().toString(36).toUpperCase();
  const draftTitle = `E2E Launch Thread ${stamp}`;
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();
  await page.getByLabel('Internal title').fill(draftTitle);

  console.log('[Journey A] 3. Write a 3-post thread and assert character counts');
  const post1Text = `Post 1 (${stamp}): Launching Open Publisher dry-run studio.`;
  const post2Text = `Post 2 (${stamp}): Thread blocks preserve exact order and counts.`;
  const post3Text = `Post 3 (${stamp}): Schedule slots cleanly in America/Lima.`;

  await page.locator('#post-0').fill(post1Text);
  await page.locator('button.add-thread-post').click();
  await page.locator('#post-1').waitFor();
  await page.locator('#post-1').fill(post2Text);
  await page.locator('button.add-thread-post').click();
  await page.locator('#post-2').waitFor();
  await page.locator('#post-2').fill(post3Text);

  assert.equal(
    await page.locator('[data-thread-post]').count(),
    3,
    'All 3 thread blocks must render',
  );
  for (const [idx, expectedText] of [post1Text, post2Text, post3Text].entries()) {
    const expectedCount = `${Array.from(expectedText).length} / 280 characters`;
    const countText = (
      await page
        .locator(`[data-thread-post="${idx}"] .character-count`)
        .textContent()
    )?.trim();
    assert(
      countText?.includes(expectedCount),
      `Post ${idx + 1} character count mismatch: expected "${expectedCount}", got "${countText}"`,
    );
  }

  console.log('[Journey A] 4. Attach PNG media via Composer inline dropzone/input');
  const mediaFileName = `e2e-cover-${stamp.toLowerCase()}.png`;
  const mediaCreateRespPromise = page.waitForResponse(
    (res) =>
      res.url().endsWith('/api/v1/media') && res.request().method() === 'POST',
  );
  const mediaFinishRespPromise = page.waitForResponse(
    (res) =>
      /\/api\/v1\/media\/[^/?]+$/.test(new URL(res.url()).pathname) &&
      res.request().method() === 'POST',
  );
  await page
    .locator('input[aria-label="Add image, video or audio"]')
    .setInputFiles({
      name: mediaFileName,
      mimeType: 'image/png',
      buffer: SAMPLE_PNG_BUFFER,
    });
  const mediaCreateResp = await mediaCreateRespPromise;
  assert.equal(mediaCreateResp.status(), 201, 'POST /api/v1/media must return 201');
  const mediaFinishResp = await mediaFinishRespPromise;
  assert.equal(mediaFinishResp.status(), 200, 'Completing media upload must return 200');
  const finishedMedia = await mediaFinishResp.json();
  assert.equal(finishedMedia.state, 'ready');
  assert.equal(finishedMedia.publishingVerified, false);

  const mediaChip = page.locator(`[data-media-chip="${finishedMedia.id}"]`);
  await mediaChip.waitFor();
  assert(
    (await mediaChip.textContent())?.includes(mediaFileName),
    'Attached media chip must display the uploaded PNG filename',
  );

  console.log('[Journey A] 5. Pick channels (X + LinkedIn) & verify per-channel preview');
  await button('Multi-channel batch').click();
  const batchChoices = page.locator('.op-panel .op-choices').first();
  const xCheckbox = batchChoices.getByLabel('X / Twitter', { exact: true });
  const liCheckbox = batchChoices.getByLabel('LinkedIn', { exact: true });
  if (!(await xCheckbox.isChecked())) await xCheckbox.check();
  if (!(await liCheckbox.isChecked())) await liCheckbox.check();
  assert.equal(await xCheckbox.isChecked(), true, 'X / Twitter must be selected');
  assert.equal(await liCheckbox.isChecked(), true, 'LinkedIn must be selected');

  await button('Split preview').click();
  const xPreview = page.locator('[data-preview-channel="X"]');
  await xPreview.waitFor();
  await xPreview.locator('.op-pv-media-strip').waitFor();
  const xPreviewText = (await xPreview.textContent()) || '';
  assert(xPreviewText.includes(post1Text), 'X preview must include Post 1');
  assert(xPreviewText.includes(post2Text), 'X preview must include Post 2');
  assert(xPreviewText.includes(post3Text), 'X preview must include Post 3');
  assert(
    xPreviewText.includes(mediaFileName),
    'X preview must show the attached PNG media chip',
  );

  // Capture Screenshot 1: Composer with 3-post thread, attached media, and split preview.
  await shoot('e2e-01-composer-thread-media-preview.png');

  await page
    .locator('.op-pv-tabs')
    .getByRole('button', { name: 'LinkedIn', exact: true })
    .click();
  const liPreview = page.locator('[data-preview-channel="LinkedIn"]');
  await liPreview.waitFor();
  const liPreviewText = (await liPreview.textContent()) || '';
  assert(
    liPreviewText.includes(post1Text),
    'LinkedIn preview must update and render the thread copy',
  );
  // Return preview tab to X so the 3-post thread editor is active.
  await page
    .locator('.op-pv-tabs')
    .getByRole('button', { name: 'X / Twitter', exact: true })
    .click();
  await xPreview.waitFor();
  await button('Write').click();

  console.log('[Journey A] 6. Save draft & reload persistence check #1');
  const saveButton = page.locator('button.save-button').first();
  if (await saveButton.isEnabled()) {
    await saveButton.click();
  }
  await waitForSaved();

  const savedDraftId = new URL(page.url()).searchParams.get('draft');
  assert(savedDraftId, 'Composer URL must preserve /?draft=<id> after saving');

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#post-2').waitFor();
  assert.equal(
    await page.getByLabel('Internal title').inputValue(),
    draftTitle,
    'Draft title must persist across reload',
  );
  assert.equal(
    await page.locator('#post-0').inputValue(),
    post1Text,
    'Post 1 must persist in order across reload',
  );
  assert.equal(
    await page.locator('#post-1').inputValue(),
    post2Text,
    'Post 2 must persist in order across reload',
  );
  assert.equal(
    await page.locator('#post-2').inputValue(),
    post3Text,
    'Post 3 must persist in order across reload',
  );
  await page.locator(`[data-media-chip="${finishedMedia.id}"]`).waitFor();
  assert(
    (await page.locator(`[data-media-chip="${finishedMedia.id}"]`).textContent())?.includes(
      mediaFileName,
    ),
    'Attached PNG media chip must persist across reload',
  );

  console.log('[Journey A] 7. Schedule in America/Lima slot & run dry-run batch simulation');
  await button('Multi-channel batch').click();
  const reloadBatchChoices = page.locator('.op-panel .op-choices').first();
  const reloadX = reloadBatchChoices.getByLabel('X / Twitter', { exact: true });
  const reloadLi = reloadBatchChoices.getByLabel('LinkedIn', { exact: true });
  if (!(await reloadX.isChecked())) await reloadX.check();
  if (!(await reloadLi.isChecked())) await reloadLi.check();

  const slot = futureLimaSlot(2, 14, 30);
  await page.locator('.op-panel input[type=datetime-local]').fill(slot.inputValue);
  await page.locator('[data-stagger-preview="same"]').waitFor();
  const staggerText =
    (await page.locator('[data-stagger-preview="same"]').textContent()) || '';
  assert(
    staggerText.includes(slot.dateKey) && staggerText.includes(slot.timeLabel),
    `Stagger preview must reflect America/Lima slot ${slot.dateKey} ${slot.timeLabel} even in UTC browser (got: ${staggerText})`,
  );

  const orchestrateRespPromise = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/v1/drafts/${savedDraftId}/orchestrate`) &&
      res.request().method() === 'POST',
  );
  await button('Simulate batch (Dry-Run)').click();
  const orchestrateResp = await orchestrateRespPromise;
  assert.equal(orchestrateResp.status(), 201, 'Dry-run orchestration must return 201');
  const orchestrateReqBody = orchestrateResp.request().postDataJSON();
  assert.equal(
    orchestrateReqBody.scheduledAt,
    slot.utcIso,
    'Orchestration panel must convert America/Lima datetime-local to exact UTC ISO (+5h)',
  );
  const simulation = await orchestrateResp.json();
  assert.equal(simulation.run.mode, 'dry_run', 'Run mode must be strict dry_run');
  assert.equal(simulation.run.liveAllowed, false, 'liveAllowed must be false');
  assert.equal(simulation.run.status, 'queued', 'Future scheduled run must be queued');
  assert.equal(simulation.run.scheduledAt, slot.utcIso);
  assert.equal(simulation.items.length, 2, 'Batch simulation must contain X and LinkedIn');
  assert(
    simulation.items.some((item) => item.channelId === 'X') &&
      simulation.items.some((item) => item.channelId === 'LinkedIn'),
    'Batch simulation must include both X and LinkedIn items',
  );
  assert(
    simulation.items.every((item) => item.liveAllowed === false),
    'Every simulated item must have liveAllowed=false',
  );
  const runId = simulation.run.id;

  console.log('[Journey A] 8. Verify in /calendar and /queue (with reload persistence)');
  await page.goto(base + '/calendar', { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.op-month').waitFor();

  const calendarEvent = page.getByTitle(draftTitle, { exact: true });
  if (!(await calendarEvent.count())) {
    await button('Next').click();
  }
  await calendarEvent.first().waitFor();
  await calendarEvent.first().click();

  const drawer = page.locator(`#run-${runId}`);
  await drawer.waitFor();
  const drawerText = (await drawer.textContent()) || '';
  assert(drawerText.includes(draftTitle), 'Calendar drawer must show draft title');
  assert(
    drawerText.includes(slot.timeLabel) && drawerText.includes('America/Lima (UTC-5)'),
    `Calendar drawer must show Lima slot ${slot.timeLabel} (got: ${drawerText})`,
  );
  const drawerEditLink = drawer.locator('[data-drawer-edit-composer="true"]');
  await drawerEditLink.waitFor();
  assert.equal(
    await drawerEditLink.getAttribute('href'),
    `/?draft=${savedDraftId}`,
    'Calendar drawer Edit in Composer link must target /?draft=<id>',
  );
  await drawer.locator('[data-preview-channel]').first().waitFor();

  // Capture Screenshot 2: Scheduled run & detail drawer on /calendar.
  await shoot('e2e-02-calendar-queue-scheduled.png');

  await page.goto(base + '/queue', { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  const queueCard = page.locator(`#run-${runId}`);
  await queueCard.waitFor();
  const queueCardText = (await queueCard.textContent()) || '';
  assert(queueCardText.includes(draftTitle), 'Queue card must show draft title');
  assert(queueCardText.includes('X / Twitter'), 'Queue card must show X / Twitter');
  assert(queueCardText.includes('LinkedIn'), 'Queue card must show LinkedIn');
  assert(queueCardText.includes('Queued'), 'Queue card must show Queued dry-run status');

  console.log('[Journey A] 9. Click Edit in Composer, update Post 1, save & reload');
  await queueCard.locator('[data-queue-edit-composer="true"]').click();
  await page.waitForURL(`**/?draft=${savedDraftId}`);
  await page.waitForFunction(
    (expected) => document.getElementById('post-0')?.value === expected,
    post1Text,
  );
  const updatedPost1Text = `${post1Text} [updated]`;
  await page.locator('#post-0').fill(updatedPost1Text);
  await page.locator('button.save-button').first().click();
  await waitForSaved();

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#post-2').waitFor();
  assert.equal(
    await page.locator('#post-0').inputValue(),
    updatedPost1Text,
    'Updated Post 1 text must persist across reload',
  );
  assert.equal(
    await page.locator('#post-1').inputValue(),
    post2Text,
    'Post 2 must remain intact after editing Post 1',
  );
  assert.equal(
    await page.locator('#post-2').inputValue(),
    post3Text,
    'Post 3 must remain intact after editing Post 1',
  );
  await page.locator(`[data-media-chip="${finishedMedia.id}"]`).waitFor();

  console.log('[Journey A] 10. Verify in /reviews (A3 approval + reload) & /analytics');
  await page.goto(base + '/reviews', { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  const pendingRunItem = page
    .locator(`[data-pending-runs-a3="true"] [data-run-a3-item="${savedDraftId}"]`)
    .first();
  await pendingRunItem.waitFor();
  assert(
    (await pendingRunItem.textContent())?.includes(draftTitle),
    'Simulated run awaiting A3 must appear in /reviews',
  );

  await pendingRunItem.getByRole('button', { name: 'Approve once', exact: true }).click();
  const approvalNote = `Dry-run A3 approved ${stamp}`;
  await pendingRunItem.getByLabel('Reviewer note').fill(approvalNote);
  const approvalPostPromise = page.waitForResponse(
    (res) =>
      res.url().endsWith('/api/v1/approvals') && res.request().method() === 'POST',
  );
  await pendingRunItem.getByRole('button', { name: 'Confirm', exact: true }).click();
  const approvalPostResp = await approvalPostPromise;
  assert.equal(approvalPostResp.status(), 201, 'POST /api/v1/approvals must return 201');
  const approvalJson = await approvalPostResp.json();
  assert.equal(approvalJson.status, 'approved_once');
  assert.equal(approvalJson.liveAllowed, false);

  const approvedRow = page
    .locator('.op-a3 .op-decision')
    .filter({ hasText: draftTitle })
    .filter({ hasText: approvalNote })
    .first();
  await approvedRow.waitFor();

  await page.reload({ waitUntil: 'networkidle' });
  const persistedApproval = page
    .locator('.op-a3 .op-decision')
    .filter({ hasText: draftTitle })
    .filter({ hasText: approvalNote })
    .first();
  await persistedApproval.waitFor();
  assert(
    (await persistedApproval.textContent())?.includes('Approved once'),
    'Approved A3 state must persist across reload',
  );

  await page.goto(base + '/analytics', { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(
    await page.locator('.op-analytics-kpi dd').count(),
    6,
    'Analytics must render all 6 KPI cards',
  );
  await page.locator('[data-analytics-chart="daily"] svg').first().waitFor();
  await page.locator('[data-analytics-chart="channels"] svg').first().waitFor();
  const runsKpi = Number(
    (await page.locator('.op-analytics-kpi dd').nth(0).textContent())?.trim() || '0',
  );
  const itemsKpi = Number(
    (await page.locator('.op-analytics-kpi dd').nth(1).textContent())?.trim() || '0',
  );
  assert(runsKpi >= 1, `Analytics total runs must be non-zero (got ${runsKpi})`);
  assert(itemsKpi >= 2, `Analytics total items must be >= 2 (got ${itemsKpi})`);

  // =========================================================================
  // JOURNEY B: Notion Source Import from Fixtures into a Draft
  // =========================================================================
  console.log('[Journey B] 1-2. Open /sources and assert Notion dry-run fixtures render');
  await page.goto(base + '/sources', { waitUntil: 'networkidle' });
  const bridge = page.locator('[data-notion-bridge="true"]');
  await bridge.waitFor();
  assert(
    (await bridge.textContent())?.includes('Local sample · dry-run'),
    'Sources bridge must render in local dry-run fixture mode when Notion is unconfigured',
  );
  const bridgeSelect = page.getByLabel('Notion Publisher DB bridge record');
  await bridgeSelect.waitFor();
  const fixtureTitle = 'Open Publisher launch · Multi-channel thread';
  const fixtureXPost =
    'Open Publisher now previews Notion content by channel without writing to your database.';
  await bridgeSelect.selectOption('fixture-launch-thread');
  assert(
    (await page.locator('[data-bridge-field="X Post"] p').textContent())?.includes(
      fixtureXPost,
    ),
    'Fixture X Post preview must render before import',
  );

  console.log('[Journey B] 3-4. Import fixture via POST /api/v1/notion/import into Composer');
  let capturedImportStatus = 0;
  let capturedImportJson = null;
  await page.route('**/api/v1/notion/import', async (route) => {
    const response = await route.fetch();
    capturedImportStatus = response.status();
    const bodyText = await response.text();
    try {
      capturedImportJson = JSON.parse(bodyText);
    } catch {
      capturedImportJson = null;
    }
    await route.fulfill({ response, body: bodyText });
  });
  await Promise.all([
    page.waitForURL((url) => url.pathname === '/' && url.searchParams.has('draft')),
    page.locator('[data-import-notion-fixture="true"]').click(),
  ]);
  await page.unroute('**/api/v1/notion/import');
  assert.equal(capturedImportStatus, 201, 'POST /api/v1/notion/import must return 201');
  const importJson = capturedImportJson;
  assert(importJson?.id, 'Notion fixture import must return the new draft ID');
  assert.equal(importJson.source, 'local_fixture');
  assert.equal(importJson.dryRun, true);
  assert.equal(importJson.notionWritten, false);
  assert.equal(
    new URL(page.url()).searchParams.get('draft'),
    importJson.id,
    'Importer must navigate to /?draft=<importedId>',
  );
  await page.waitForFunction(
    (expected) =>
      document.querySelector('input.draft-title')?.value === expected,
    fixtureTitle,
  );
  assert.equal(
    await page.getByLabel('Internal title').inputValue(),
    fixtureTitle,
    'Imported fixture title must populate in Composer',
  );
  assert.equal(
    await page.locator('#post-0').inputValue(),
    fixtureXPost,
    'Imported fixture X Post must populate in Composer',
  );

  console.log('[Journey B] 5. Reload Composer and assert imported Notion draft persists');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(
    (expected) =>
      document.querySelector('input.draft-title')?.value === expected,
    fixtureTitle,
  );
  assert.equal(
    await page.getByLabel('Internal title').inputValue(),
    fixtureTitle,
    'Imported fixture title must persist across reload',
  );
  assert.equal(
    await page.locator('#post-0').inputValue(),
    fixtureXPost,
    'Imported fixture X Post must persist across reload',
  );

  // Capture Screenshot 3: Imported Notion fixture draft persisted in Composer.
  await shoot('e2e-03-notion-imported-draft.png');

  assert.deepEqual(
    errors,
    [],
    `Unexpected console, page, or HTTP errors during E2E journey:\n${errors.join('\n')}`,
  );
  console.log(
    '[e2e-journey] All Journey A + Journey B assertions passed (0 console/page/HTTP errors, 3 screenshots saved).',
  );
} finally {
  await browser.close();
}
