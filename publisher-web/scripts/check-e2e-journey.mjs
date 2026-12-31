import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { checkBrandDestinationRoutes } from './check-brand-destination-routes.mjs';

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

  const railTabs = page.locator('[data-rail-view-tabs="true"]');
  const queueBadge = railTabs.locator('a[href="/queue"] .rail-view-count');
  assert.equal(await queueBadge.count(), 1, 'Queue tab must show an active run count');
  const initialCount = Number(await queueBadge.innerText());
  assert(Number.isInteger(initialCount) && initialCount >= 0);
  const preflight = page.locator('[data-thread-preflight-pill="true"]');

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
    const expectedCount = `${Array.from(expectedText).length} / 280 X weighted characters`;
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

  const handle = (index) => page.locator(`[data-thread-post="${index}"] .thread-drag-handle`);
  async function assertOrder(...expected) {
    const actual = await page.locator('[data-thread-post] textarea').evaluateAll(
      (fields) => fields.map((field) => field.value),
    );
    assert.deepEqual(actual, expected);
  }
  await page.locator('button.save-button').first().click();
  await waitForSaved();
  const postDropTarget = page.locator('[data-thread-post="2"] .thread-post-heading');
  const postDt = await page.evaluateHandle(() => new DataTransfer());
  await handle(0).dispatchEvent('dragstart', { dataTransfer: postDt });
  await postDropTarget.dispatchEvent('dragenter', { dataTransfer: postDt });
  await postDropTarget.dispatchEvent('dragover', { dataTransfer: postDt });
  await postDropTarget.dispatchEvent('drop', { dataTransfer: postDt });
  await handle(0).dispatchEvent('dragend', { dataTransfer: postDt }).catch(() => {});
  await postDt.dispose();
  await assertOrder(post2Text, post3Text, post1Text);
  await waitForSaved();
  await page.reload();
  await page.locator('#post-2').waitFor();
  await assertOrder(post2Text, post3Text, post1Text);
  await page.setViewportSize({ ...DESKTOP, height: 1200 });
  await shoot('e2e-13-thread-drag-reorder.png');
  await page.setViewportSize(DESKTOP);
  await handle(2).focus();
  await page.keyboard.press('Alt+ArrowUp');
  await assertOrder(post2Text, post1Text, post3Text);
  await page.keyboard.press('Alt+ArrowDown');
  await assertOrder(post2Text, post3Text, post1Text);
  await page.keyboard.press('Alt+ArrowUp');
  await page.keyboard.press('Alt+ArrowUp');
  await assertOrder(post1Text, post2Text, post3Text);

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
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await button('Multi-channel batch').click();
  const batchChoices = page.locator('.op-panel .op-choices').first();
  const xCheckbox = batchChoices.getByLabel('X / Twitter', { exact: true });
  const liCheckbox = batchChoices.getByLabel('LinkedIn', { exact: true });
  if (!(await xCheckbox.isChecked())) await xCheckbox.check();
  if (!(await liCheckbox.isChecked())) await liCheckbox.check();
  assert.equal(await xCheckbox.isChecked(), true, 'X / Twitter must be selected');
  assert.equal(await liCheckbox.isChecked(), true, 'LinkedIn must be selected');

  await button('Split preview').click();
  assert.equal(await preflight.innerText(), '3 posts · All within limit');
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
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await button('Multi-channel batch').click();
  const reloadBatchChoices = page.locator('.op-panel .op-choices').first();
  const reloadX = reloadBatchChoices.getByLabel('X / Twitter', { exact: true });
  const reloadLi = reloadBatchChoices.getByLabel('LinkedIn', { exact: true });
  assert.equal(await reloadX.isChecked(), true, 'Batch simulation must preselect the saved X destination');
  assert.equal(await reloadLi.isChecked(), true, 'Batch simulation must preselect the saved LinkedIn destination');

  // Verify Slice N2-14 1-click "Next free slot" America/Lima scheduler
  const nextFreeBtn = page.locator('[data-next-free-slot="true"]');
  await nextFreeBtn.waitFor();
  await nextFreeBtn.click();
  const nextFreeChip = page.locator('[data-next-free-slot-chip="true"]');
  await nextFreeChip.waitFor();
  const nextFreeChipText = (await nextFreeChip.textContent())?.trim() || '';
  assert(
    nextFreeChipText.includes('Next free Lima slot:') &&
      nextFreeChipText.includes('Lima'),
    `Next free slot confirmation chip must confirm America/Lima slot (got: ${nextFreeChipText})`,
  );
  const autoScheduleVal = await page
    .locator('.op-panel input[type=datetime-local]')
    .inputValue();
  assert.match(
    autoScheduleVal,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
    `Next free slot must fill a valid YYYY-MM-DDTHH:mm Lima timestamp (got: ${autoScheduleVal})`,
  );
  const autoUtcMs = Date.parse(`${autoScheduleVal}:00-05:00`);
  assert(
    Number.isFinite(autoUtcMs) && autoUtcMs > Date.now(),
    `Next free slot timestamp must be strictly in the future (got: ${autoScheduleVal})`,
  );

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
  await queueBadge.filter({ hasText: new RegExp('^' + (initialCount + 1) + '$') }).waitFor();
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
    const slotCell = page.locator(`[data-calendar-day="${slot.dateKey}"]`);
    if (!(await slotCell.count())) {
      await button('Next').click();
    }
    const slotMore = page.locator(`[data-calendar-more="${slot.dateKey}"]`);
    if (await slotMore.count()) {
      await slotMore.click();
    }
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
  const statusPills = page.locator('[data-queue-status-pill]');
  assert.deepEqual(await statusPills.allTextContents(), ['All', 'Queued', 'Paused', 'Blocked', 'Canceled']);
  const statusSelect = page.getByLabel('Status', { exact: true });
  for (const value of ['blocked_by_gate', 'queued', 'canceled', 'paused', '']) {
    const pill = page.locator(`[data-queue-status-pill="${value || 'all'}"]`);
    await pill.click();
    assert.equal(await statusSelect.inputValue(), value);
    assert.equal(await pill.getAttribute('aria-pressed'), 'true');
  }
  const queueCard = page.locator(`#run-${runId}`);
  await queueCard.waitFor();
  const queueCardText = (await queueCard.textContent()) || '';
  assert(queueCardText.includes(draftTitle), 'Queue card must show draft title');
  assert(queueCardText.includes('X / Twitter'), 'Queue card must show X / Twitter');
  assert(queueCardText.includes('LinkedIn'), 'Queue card must show LinkedIn');
  assert(queueCardText.includes('Queued'), 'Queue card must show Queued dry-run status');

  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await button('Campaigns').click();
  const copyHandoff = button(`Copy handoff Markdown for ${draftTitle}`);
  const handoffResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/v1/queue/export' &&
      url.searchParams.get('format') === 'markdown' &&
      url.searchParams.get('draftId') === savedDraftId;
  });
  await copyHandoff.click();
  await copyHandoff.filter({ hasText: 'Copied' }).waitFor();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  assert(clipboard.includes(draftTitle), 'Copied handoff must include the campaign title');
  assert.equal(clipboard, await (await handoffResponse).text());
  await button('Runs').click();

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

  // Verify Slice N2-13 inline "Preview copy" toggle on pending A3 approval row
  const previewCopyToggle = pendingRunItem
    .locator('[data-review-preview-toggle]')
    .first();
  await previewCopyToggle.waitFor();
  await previewCopyToggle.click();
  const inlineCopyPreview = pendingRunItem.locator('[data-review-copy-preview]');
  await inlineCopyPreview.waitFor();
  await page.waitForFunction(
    (expected) =>
      Array.from(document.querySelectorAll('[data-review-copy-preview]')).some(
        (el) => el.textContent?.includes(expected),
      ),
    updatedPost1Text,
  );
  await previewCopyToggle.click();
  await inlineCopyPreview.waitFor({ state: 'detached' });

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

  // Verify /analytics range toggle (7d -> 30d -> All) and light-mode readability
  for (const [label, expectedRange] of [
    ['7d', '7d'],
    ['30d', '30d'],
    ['All', 'all'],
  ]) {
    const rangeRespPromise = page.waitForResponse(
      (res) =>
        new URL(res.url()).pathname === '/api/v1/analytics' &&
        new URL(res.url()).searchParams.get('range') === expectedRange &&
        res.request().method() === 'GET',
    );
    await page.locator('.op-range').getByRole('button', { name: label, exact: true }).click();
    const rangeResp = await rangeRespPromise;
    assert.equal(rangeResp.status(), 200, `/api/v1/analytics?range=${expectedRange} must return 200`);
    await page
      .locator(`[data-analytics-range="${expectedRange}"][data-analytics-loaded-range="${expectedRange}"]`)
      .waitFor();
    assert.equal(
      await page
        .locator('.op-range')
        .getByRole('button', { name: label, exact: true })
        .getAttribute('aria-pressed'),
      'true',
      `Range button ${label} must be aria-pressed=true`,
    );
  }
  await page.locator('[data-analytics-chart="daily"] svg').first().waitFor();
  await page.getByRole('button', { name: 'Toggle theme', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await shoot('e2e-09-analytics-light.png');
  await page.getByRole('button', { name: 'Toggle theme', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');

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

  // =========================================================================
  // JOURNEY C: Secondary Flows (Publication Sets, Presets, Queue, Media, Settings, Calendar "+N more")
  // =========================================================================
  console.log('[Journey C] 1. Publication Set create/select + Campaign Preset create/apply (with reload persistence)');
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();
  const secondaryDraftTitle = `E2E Secondary Set ${stamp}`;
  await page.getByLabel('Internal title').fill(secondaryDraftTitle);
  await page.locator('#post-0').fill(`Testing Publication Sets and Campaign Presets in dry-run (${stamp}).`);
  await page.locator('button.save-button').first().click();
  await waitForSaved();
  const secondaryDraftId = new URL(page.url()).searchParams.get('draft');
  assert(secondaryDraftId, 'Secondary draft must save with /?draft=<id>');

  const setName = `E2E Brand Set ${stamp}`;
  await page.locator('[data-set-create-toggle="true"]').click();
  const setPanel = page.locator('[data-set-create-panel="true"]');
  await setPanel.waitFor();
  await setPanel.getByLabel('Set name').fill(setName);
  await setPanel.getByLabel('Dry-run channel').selectOption('x');
  await setPanel.locator('[data-set-add-account="true"]').click();
  await setPanel.getByLabel('Dry-run channel').selectOption('linkedin');
  await setPanel.locator('[data-set-add-account="true"]').click();

  const createSetRespPromise = page.waitForResponse(
    (res) => res.url().endsWith('/api/v1/sets') && res.request().method() === 'POST',
  );
  await setPanel.locator('[data-set-create-submit="true"]').click();
  const createSetResp = await createSetRespPromise;
  assert.equal(createSetResp.status(), 201, 'POST /api/v1/sets must return 201');
  const createdSet = await createSetResp.json();
  assert.equal(createdSet.name, setName);
  assert.equal(createdSet.accounts.length, 2);
  assert.equal(createdSet.publicationAuthorized, false);

  await page.locator('button.save-button').first().click();
  await waitForSaved();

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('[data-set-select="true"]').waitFor();
  await page.waitForFunction(
    (expectedId) =>
      document.querySelector('[data-set-select="true"]')?.value === expectedId,
    createdSet.id,
  );

  // Create and apply a custom Campaign Preset, verify persistence across reload
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await button('Multi-channel batch').click();
  const secondaryBatchChoices = page.locator('.op-panel .op-choices').first();
  const secX = secondaryBatchChoices.getByLabel('X / Twitter', { exact: true });
  const secLi = secondaryBatchChoices.getByLabel('LinkedIn', { exact: true });
  if (!(await secX.isChecked())) await secX.check();
  if (!(await secLi.isChecked())) await secLi.check();

  const customPresetName = `E2E Preset ${stamp}`;
  await button('Save current preset').click();
  await page.getByLabel('Preset name').fill(customPresetName);
  await page.getByLabel('Preset description').fill('Dry-run X and LinkedIn preset');
  const createPresetPromise = page.waitForResponse(
    (res) => res.url().endsWith('/api/v1/presets') && res.request().method() === 'POST',
  );
  await button('Confirm preset').click();
  const createPresetResp = await createPresetPromise;
  assert.equal(createPresetResp.status(), 201, 'POST /api/v1/presets must return 201');
  const createdPreset = await createPresetResp.json();
  assert.equal(createdPreset.name, customPresetName);
  assert.equal(createdPreset.liveAllowed, false);

  await page.reload({ waitUntil: 'networkidle' });
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await button('Multi-channel batch').click();
  const presetSelect = page.getByLabel('Campaign presets');
  await presetSelect.waitFor();
  await presetSelect.selectOption(createdPreset.id);
  assert(
    (await page.locator('[data-presets-panel="true"]').textContent())?.includes(
      `Preset "${customPresetName}" applied`,
    ),
    'Applying persisted campaign preset must confirm selection',
  );
  assert.equal(
    await page.locator('.op-panel .op-choices').first().getByLabel('X / Twitter', { exact: true }).isChecked(),
    true,
    'Applied preset must select X / Twitter',
  );
  assert.equal(
    await page.locator('.op-panel .op-choices').first().getByLabel('LinkedIn', { exact: true }).isChecked(),
    true,
    'Applied preset must select LinkedIn',
  );

  // Schedule a dry-run batch pinned to the new Publication Set
  const setSlot = futureLimaSlot(3, 15, 0);
  await page.locator('.op-panel input[type=datetime-local]').fill(setSlot.inputValue);
  const setOrchPromise = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/v1/drafts/${secondaryDraftId}/orchestrate`) &&
      res.request().method() === 'POST',
  );
  await button('Simulate batch (Dry-Run)').click();
  const setOrchResp = await setOrchPromise;
  assert.equal(setOrchResp.status(), 201);
  const setSim = await setOrchResp.json();
  assert.equal(setSim.run.publicationSetId, createdSet.id);
  assert.equal(setSim.run.status, 'queued');
  const setRunId = setSim.run.id;

  console.log('[Journey C] 2. /queue filter by Publication Set, Pause / Resume / Cancel & Handoff Export');
  await page.goto(base + '/queue', { waitUntil: 'networkidle' });
  const setFilter = page.getByLabel('Publication set');
  await setFilter.waitFor();
  await setFilter.selectOption(createdSet.id);
  const setRunCard = page.locator(`#run-${setRunId}`);
  await setRunCard.waitFor();
  assert.equal(
    await page.locator(`#run-${runId}`).count(),
    0,
    'Filtering /queue by Publication Set must hide runs without that set',
  );
  await setFilter.selectOption('');
  await page.locator(`#run-${runId}`).waitFor();

  // Pause run and verify reload persistence + Paused status filter
  const pausePromise = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/v1/queue/${setRunId}`) &&
      res.request().method() === 'PATCH',
  );
  await setRunCard.locator(`[data-queue-pause="${setRunId}"]`).click();
  const pauseResp = await pausePromise;
  assert.equal(pauseResp.status(), 200);
  const pauseJson = await pauseResp.json();
  assert.equal(pauseJson.run.status, 'paused');
  assert.equal(pauseJson.run.paused, true);

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator(`#run-${setRunId}[data-run-status="paused"]`).waitFor();
  await statusSelect.selectOption('paused');
  assert.equal(await page.locator('[data-queue-status-pill="paused"]').getAttribute('aria-pressed'), 'true');
  await page.locator(`#run-${setRunId}[data-run-status="paused"]`).waitFor();
  assert.equal(
    await page.locator(`#run-${runId}`).count(),
    0,
    'Status=paused filter must only show paused runs',
  );

  // Capture Screenshot 4: /queue showing paused run, status & publication set filters.
  await shoot('e2e-04-queue-secondary-flows.png');

  // Resume run and verify reload persistence
  const resumePromise = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/v1/queue/${setRunId}`) &&
      res.request().method() === 'PATCH',
  );
  await page.locator(`[data-queue-resume="${setRunId}"]`).click();
  const resumeResp = await resumePromise;
  assert.equal(resumeResp.status(), 200);
  const resumeJson = await resumeResp.json();
  assert.equal(resumeJson.run.status, 'queued');
  assert.equal(resumeJson.run.paused, false);

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator(`#run-${setRunId}[data-run-status="queued"]`).waitFor();

  // Verify Export Handoff (Markdown & JSON via /api/v1/queue/export)
  const mdExportPromise = page.waitForResponse(
    (res) =>
      res.url().includes('/api/v1/queue/export') &&
      res.url().includes('format=markdown') &&
      res.request().method() === 'GET',
  );
  await page.locator('[data-export-markdown-handoff="true"]').click();
  const mdExportResp = await mdExportPromise;
  assert.equal(mdExportResp.status(), 200);
  const mdExportText = await mdExportResp.text();
  assert(mdExportText.includes('DRY-RUN ONLY') && mdExportText.includes('America/Lima'));

  const jsonExportPromise = page.waitForResponse(
    (res) =>
      res.url().includes('/api/v1/queue/export') &&
      res.url().includes('format=json') &&
      res.request().method() === 'GET',
  );
  await page.locator('[data-export-json-handoff="true"]').click();
  const jsonExportResp = await jsonExportPromise;
  assert.equal(jsonExportResp.status(), 200);
  const jsonExportBody = await jsonExportResp.json();
  assert.equal(jsonExportBody.dryRunOnly, true);
  assert.equal(jsonExportBody.liveAllowed, false);
  assert.equal(jsonExportBody.timezone, 'America/Lima');
  assert(
    jsonExportBody.runs.some((r) => r.id === setRunId),
    'JSON handoff export must include the active queue run',
  );

  // Cancel run and verify reload persistence under Canceled filter
  page.once('dialog', (dialog) => void dialog.accept());
  const cancelPromise = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/v1/queue/${setRunId}`) &&
      res.request().method() === 'PATCH',
  );
  await page.locator(`[data-queue-cancel="${setRunId}"]`).click();
  const cancelResp = await cancelPromise;
  assert.equal(cancelResp.status(), 200);
  assert.equal((await cancelResp.json()).run.status, 'canceled');

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByLabel('Status').selectOption('canceled');
  await page.locator(`#run-${setRunId}[data-run-status="canceled"]`).waitFor();

  console.log('[Journey C] 3. /media library upload, cross-draft attach in Composer, and delete (with reload persistence)');
  await page.goto(base + '/media', { waitUntil: 'networkidle' });
  const uploadMediaFromLibrary = async (fileName) => {
    const createResp = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/v1/media') && res.request().method() === 'POST',
    );
    const completeResp = page.waitForResponse(
      (res) =>
        /\/api\/v1\/media\/[^/?]+$/.test(new URL(res.url()).pathname) &&
        res.request().method() === 'POST',
    );
    await page.locator('input[aria-label="Upload media to library"]').setInputFiles({
      name: fileName,
      mimeType: 'image/png',
      buffer: SAMPLE_PNG_BUFFER,
    });
    assert.equal((await createResp).status(), 201);
    const done = await completeResp;
    assert.equal(done.status(), 200);
    const json = await done.json();
    await page.locator(`[data-media-asset="${json.id}"]`).waitFor();
    return json;
  };

  const libReuseName = `e2e-lib-reuse-${stamp.toLowerCase()}.png`;
  const libDeleteName = `e2e-lib-delete-${stamp.toLowerCase()}.png`;
  const libReuseAsset = await uploadMediaFromLibrary(libReuseName);
  const libDeleteAsset = await uploadMediaFromLibrary(libDeleteName);

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator(`[data-media-asset="${libReuseAsset.id}"]`).waitFor();
  await page.locator(`[data-media-asset="${libDeleteAsset.id}"]`).waitFor();

  // Capture Screenshot 5: /media library with newly uploaded assets and Attach/Remove controls.
  await shoot('e2e-05-media-library-upload.png');

  // Delete unused asset and verify persistence across reload
  page.once('dialog', (dialog) => void dialog.accept());
  const deleteMediaPromise = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/v1/media/${libDeleteAsset.id}`) &&
      res.request().method() === 'DELETE',
  );
  await page.locator(`[data-media-delete="${libDeleteAsset.id}"]`).click();
  const deleteMediaResp = await deleteMediaPromise;
  assert.equal(deleteMediaResp.status(), 200);
  const deleteMediaJson = await deleteMediaResp.json();
  assert.equal(deleteMediaJson.deleted, true);
  assert.equal(deleteMediaJson.storageDeleted, false);

  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(
    await page.locator(`[data-media-asset="${libDeleteAsset.id}"]`).count(),
    0,
    'Deleted media asset must stay removed across reload',
  );

  // Reuse/attach libReuseAsset into Journey A's draft in Composer (cross-draft reuse)
  await page.getByLabel('Target draft for attach').selectOption(savedDraftId);
  await Promise.all([
    page.waitForURL((url) => url.pathname === '/' && url.searchParams.get('draft') === savedDraftId),
    page.locator(`[data-media-attach="${libReuseAsset.id}"]`).click(),
  ]);
  await page.locator(`[data-media-chip="${libReuseAsset.id}"]`).waitFor();
  await page.locator('button.save-button').first().click();
  await waitForSaved();

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator(`[data-media-chip="${libReuseAsset.id}"]`).waitFor();
  assert(
    (await page.locator(`[data-media-chip="${libReuseAsset.id}"]`).textContent())?.includes(
      libReuseName,
    ),
    'Reused library asset attached to draft must persist across reload',
  );

  console.log('[Journey C] 4. /settings Safety Audit & Agent Connection / token lifecycle');
  await page.goto(base + '/settings', { waitUntil: 'networkidle' });
  const safetyPanel = page.locator('[data-safety-audit="true"]');
  await safetyPanel.waitFor();
  await safetyPanel.locator('[data-live-gate-pill="off"]').waitFor();
  await safetyPanel.locator('[data-safety-notion-invariants="true"]').waitFor();
  await safetyPanel.locator('[data-mcp-snippet="true"] pre').waitFor();
  await safetyPanel.locator('[data-safety-connectors="true"] summary').click();
  assert.equal(await safetyPanel.locator('[data-connector-audit]').count(), 31);
  await safetyPanel.locator('[data-safety-connectors="true"] summary').click();

  const connSelect = page.getByLabel('Connection type');
  await connSelect.selectOption('http');
  assert(
    (await page.getByLabel('Connection instructions').textContent())?.includes('/api/v1/mcp'),
    'Agent Connection HTTP instructions must show /api/v1/mcp',
  );
  await connSelect.selectOption('cli');
  assert(
    (await page.getByLabel('Connection instructions').textContent())?.includes('open-publisher.mjs'),
    'Agent Connection CLI instructions must show open-publisher.mjs',
  );

  const tokenName = `E2E Agent Token ${stamp}`;
  await page.locator('#agents input[required]').fill(tokenName);
  const createTokenPromise = page.waitForResponse(
    (res) => res.url().endsWith('/api/v1/tokens') && res.request().method() === 'POST',
  );
  await page.locator('[data-token-create="true"]').click();
  const createTokenResp = await createTokenPromise;
  assert.equal(createTokenResp.status(), 201);
  const issuedToken = await createTokenResp.json();
  assert(issuedToken.token.startsWith('op_'), 'Issued token must use op_ prefix');
  await page.locator('[data-token-secret="true"]').waitFor();

  // Capture Screenshot 6: /settings Safety Audit, Agent Access token, and Agent Connection.
  await shoot('e2e-06-settings-safety-audit.png');

  await page.reload({ waitUntil: 'networkidle' });
  const tokenRow = page.locator(`[data-token-row="${issuedToken.id}"]`);
  await tokenRow.waitFor();
  assert((await tokenRow.textContent())?.includes(tokenName));

  const revokeTokenPromise = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/v1/tokens/${issuedToken.id}`) &&
      res.request().method() === 'DELETE',
  );
  await page.locator(`[data-token-revoke="${issuedToken.id}"]`).click();
  assert.equal((await revokeTokenPromise).status(), 200);

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator(`[data-token-row="${issuedToken.id}"]`).waitFor();
  assert(
    (await page.locator(`[data-token-row="${issuedToken.id}"]`).textContent())?.includes('Revoked'),
    'Revoked token state must persist across reload',
  );
  assert.equal(
    await page.locator(`[data-token-revoke="${issuedToken.id}"]`).count(),
    0,
    'Revoked token must no longer show Revoke button',
  );

  console.log('[Journey C] 5. /calendar Month view "+N more" collapse/expand with >=4 items on one day');
  const busyHours = [9, 11, 13, 15];
  const busyDayKey = futureLimaSlot(4, 9, 0).dateKey;
  const busyRunIds = [];
  for (let idx = 0; idx < busyHours.length; idx += 1) {
    const busySlot = futureLimaSlot(4, busyHours[idx], 0);
    const busyDraftResp = await page.request.post(base + '/api/v1/drafts', {
      headers: { origin: base },
      data: {
        title: `E2E Busy Day #${idx + 1} ${stamp}`,
        body: `Scheduled dry-run slot #${idx + 1} for Month +N more check.`,
        versions: { X: `Busy slot #${idx + 1} (${stamp})` },
      },
    });
    assert.equal(busyDraftResp.status(), 201);
    const busyDraft = await busyDraftResp.json();
    const busyOrchResp = await page.request.post(
      base + `/api/v1/drafts/${busyDraft.id}/orchestrate`,
      {
        headers: { origin: base },
        data: { channels: ['X'], scheduledAt: busySlot.utcIso },
      },
    );
    assert.equal(busyOrchResp.status(), 201);
    const busySim = await busyOrchResp.json();
    busyRunIds.push(busySim.run.id);
  }

  await page.goto(base + '/calendar', { waitUntil: 'networkidle' });
  await page.locator('.op-month').waitFor();
  const busyDayCell = page.locator(`[data-calendar-day="${busyDayKey}"]`);
  if (
    !(await busyDayCell.count()) ||
    (await busyDayCell.evaluate((el) => el.classList.contains('out')))
  ) {
    await button('Next').click();
  }
  await busyDayCell.waitFor();
  const moreButton = busyDayCell.locator(`[data-calendar-more="${busyDayKey}"]`);
  await moreButton.waitFor();
  assert.match(
    (await moreButton.textContent())?.trim() || '',
    /^\+\d+ more$/,
    'Month day cell with >=4 items must show a clean "+N more" button',
  );
  assert.equal(
    await moreButton.evaluate((el) => getComputedStyle(el).fontVariantNumeric),
    'tabular-nums',
    '"+N more" button must use tabular-nums',
  );
  assert.equal(
    await busyDayCell.locator(':scope > button.op-event-compact').count(),
    3,
    'Collapsed Month day cell must display exactly 3 compact chips',
  );

  // Capture Screenshot 7: /calendar Month view with compact 3 chips + "+N more" pill.
  await shoot('e2e-07-calendar-month-more-collapsed.png');

  const gridBoxBefore = await page.locator('.op-month .op-grid').boundingBox();
  assert(gridBoxBefore, 'Month grid bounding box must be measurable');

  await moreButton.click();
  const dayPopover = page.locator(`[data-calendar-day-popover="${busyDayKey}"]`);
  await dayPopover.waitFor();
  const popoverChipCount = await dayPopover.locator('button.op-event-compact').count();
  assert(
    popoverChipCount >= 4,
    `Expanded day popover must list all items for that day (got ${popoverChipCount})`,
  );

  const gridBoxAfter = await page.locator('.op-month .op-grid').boundingBox();
  assert(gridBoxAfter, 'Expanded Month grid bounding box must be measurable');
  assert(
    Math.abs(gridBoxAfter.height - gridBoxBefore.height) <= 2,
    `Expanding "+N more" must not blow up the month grid height (before=${gridBoxBefore.height}px, after=${gridBoxAfter.height}px)`,
  );

  // Click the 4th chip inside the expanded popover and assert CalendarDetailDrawer opens cleanly
  // and finishes loading its Channel preview (never stalls on "Loading channel preview...")
  await dayPopover.locator('button.op-event-compact').nth(3).click();
  const popoverDrawer = page.locator('article.op-drawer');
  await popoverDrawer.waitFor();
  await popoverDrawer.locator('[data-channel-preview-status="ready"]').waitFor();
  await popoverDrawer.locator('[data-preview-channel]').first().waitFor();
  const popoverDrawerText = (await popoverDrawer.textContent()) || '';
  assert(
    !popoverDrawerText.includes('Loading channel preview'),
    'Calendar drawer channel preview must finish loading when opened from Month "+N more"',
  );

  // Capture Screenshot 8: /calendar Month view with "+N more" expanded + CalendarDetailDrawer open.
  await shoot('e2e-08-calendar-month-more-expanded.png');

  await dayPopover.locator(`[data-calendar-less="${busyDayKey}"]`).click();
  await dayPopover.waitFor({ state: 'detached' });

  // Verify Slice N2-12 + N2-13 mobile 390x844 Calendar non-clipping dots + "+N more" viewport-clamped sheet
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileDots = busyDayCell.locator(`[data-calendar-day-dots="${busyDayKey}"]`);
  await mobileDots.waitFor();
  assert.equal(
    await mobileDots.isVisible(),
    true,
    'Mobile <=640px Month day cell must render non-clipping dot indicators',
  );
  assert.equal(
    await busyDayCell.locator(':scope > button.op-event-compact').first().isVisible(),
    false,
    'Mobile <=640px Month day cell must hide clipped inline text chips',
  );
  await busyDayCell.locator(`[data-calendar-more="${busyDayKey}"]`).click();
  await dayPopover.waitFor();
  const mobilePopoverBox = await dayPopover.boundingBox();
  assert(mobilePopoverBox, 'Mobile Calendar "+N more" sheet must be measurable');
  assert(
    mobilePopoverBox.x >= 0 && mobilePopoverBox.x + mobilePopoverBox.width <= 391,
    `Mobile Calendar "+N more" sheet must fit horizontally within 390px viewport (x=${mobilePopoverBox.x}, width=${mobilePopoverBox.width})`,
  );
  assert(
    mobilePopoverBox.y >= 0 && mobilePopoverBox.y + mobilePopoverBox.height <= 845,
    `Mobile Calendar "+N more" sheet must fit vertically within 844px viewport (y=${mobilePopoverBox.y}, height=${mobilePopoverBox.height})`,
  );
  const mobileCalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.equal(
    mobileCalOverflow,
    0,
    'Mobile 390x844 Calendar with "+N more" sheet open must have 0 horizontal overflow',
  );
  await page.keyboard.press('Escape');
  await dayPopover.waitFor({ state: 'detached' });
  await page.setViewportSize(DESKTOP);

  console.log('[Journey C] 6. Composer auto-split long post into thread, stats footer, and safe inline draft delete');
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.locator('.rail').waitFor();
  assert.equal(
    await page.locator('.rail').getByRole('button', { name: 'Composer', exact: true }).count(),
    0,
    'Redundant Composer button must be removed from left drafts sidebar',
  );
  await page.locator('.rail').getByRole('button', { name: '+ New draft', exact: true }).click();
  const splitTitle = `E2E Auto-Split ${stamp}`;
  await page.getByLabel('Internal title').fill(splitTitle);
  const longXPost =
    `Sentence one (${stamp}): Open Publisher keeps every channel in strict dry-run mode while validating limits before you schedule anything. ` +
    'Sentence two: When a single X post grows past 280 characters, the studio surfaces a calm inline action right beside the character ring. ' +
    'Sentence three: Clicking Split into thread breaks the text on clean sentence and word boundaries so every resulting post fits neatly within the X character limit and saves automatically.';
  assert(Array.from(longXPost).length > 280, 'Test input must exceed 280 characters for X');
  await page.locator('#post-0').fill(longXPost);

  assert.equal(await preflight.innerText(), '1 post · 1 over limit');
  const splitBtn = page.locator('[data-split-long-post="0"]');
  await splitBtn.waitFor();
  assert.equal(
    (await splitBtn.textContent())?.trim(),
    'Split into thread',
    'Inline auto-split button must read "Split into thread"',
  );
  await splitBtn.click();
  await waitForSaved();

  const splitCount = await page.locator('[data-thread-post]').count();
  assert(
    splitCount >= 2,
    `Split into thread must produce at least 2 posts (got ${splitCount})`,
  );
  const splitValues = [];
  for (let idx = 0; idx < splitCount; idx += 1) {
    const val = await page.locator(`#post-${idx}`).inputValue();
    assert(val.trim().length > 0, `Split post ${idx + 1} must be non-empty`);
    assert(
      Array.from(val).length <= 280,
      `Split post ${idx + 1} must fit within 280 chars (got ${Array.from(val).length})`,
    );
    splitValues.push(val);
  }
  assert.equal(
    await page.locator('[data-split-long-post]').count(),
    0,
    'No post should remain over limit after splitting into thread',
  );

  assert.equal(await preflight.innerText(), splitCount + ' posts · All within limit');
  const threadStats = page.locator('[data-thread-stats="true"]');
  await threadStats.waitFor();
  const threadStatsText = (await threadStats.textContent())?.trim() || '';
  assert.match(
    threadStatsText,
    /^\d+ posts · \d+ words · \d+ chars · ~\d+[sm].* read$/,
    `Thread stats footer must match compact format (got: ${threadStatsText})`,
  );
  assert.equal(
    await threadStats.evaluate((el) => getComputedStyle(el).fontVariantNumeric),
    'tabular-nums',
    'Thread stats footer must use tabular-nums',
  );

  const splitDraftId = new URL(page.url()).searchParams.get('draft');
  assert(splitDraftId, 'Auto-split immediate autosave must persist draft ID in URL');

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator(`#post-${splitCount - 1}`).waitFor();
  assert.equal(
    await page.locator('[data-thread-post]').count(),
    splitCount,
    'Auto-split thread post count must persist across reload',
  );
  for (let idx = 0; idx < splitCount; idx += 1) {
    const persisted = await page.locator(`#post-${idx}`).inputValue();
    assert.equal(persisted, splitValues[idx], `Split post ${idx + 1} must persist across reload`);
    assert(Array.from(persisted).length <= 280, `Persisted post ${idx + 1} must stay <= 280 chars`);
  }

  // Delete the temporary auto-split draft via safe inline confirm (no browser dialog)
  const deleteTrigger = page.locator(`[data-draft-delete="${splitDraftId}"]`);
  await deleteTrigger.waitFor();
  await deleteTrigger.click();
  const deleteConfirm = page.locator(`[data-draft-delete-confirm="${splitDraftId}"]`);
  await deleteConfirm.waitFor();
  const deleteDraftRespPromise = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/v1/drafts/${splitDraftId}`) &&
      res.request().method() === 'DELETE',
  );
  await deleteConfirm.click();
  const deleteDraftResp = await deleteDraftRespPromise;
  assert.equal(deleteDraftResp.status(), 200, 'DELETE /api/v1/drafts/:id must return 200');
  const deleteDraftJson = await deleteDraftResp.json();
  assert.equal(deleteDraftJson.deleted, true);
  assert.equal(deleteDraftJson.dryRunOnly, true);
  assert.equal(deleteDraftJson.liveAllowed, false);
  await page.locator(`[data-draft-row="${splitDraftId}"]`).waitFor({ state: 'detached' });

  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(
    await page.locator(`[data-draft-row="${splitDraftId}"]`).count(),
    0,
    'Deleted draft must remain removed after reload',
  );

  console.log('[Journey C] 7. Cmd+K Quick Jump draft search, theme toggle, Focus mode, and Shortcuts tab');
  await page.keyboard.press('Control+k');
  const quickJump = page.locator('[data-quick-jump-dialog="true"]');
  await quickJump.waitFor();
  await quickJump.locator('[data-quick-jump-group="drafts"]').waitFor();
  assert(
    (await quickJump.locator('[data-quick-jump-draft]').count()) >= 1,
    'Cmd+K Quick Jump must fetch and list recent drafts',
  );
  const quickJumpSearch = quickJump.getByLabel('Filter drafts, sections and actions');
  await quickJumpSearch.fill(draftTitle);
  const matchedDraftBtn = quickJump.locator(`[data-quick-jump-draft="${savedDraftId}"]`);
  await matchedDraftBtn.waitFor();
  await matchedDraftBtn.click();
  await quickJump.waitFor({ state: 'detached' });
  await page.waitForFunction(
    (expected) => document.querySelector('input.draft-title')?.value === expected,
    draftTitle,
  );
  assert.equal(
    new URL(page.url()).searchParams.get('draft'),
    savedDraftId,
    'Selecting a draft in Cmd+K must switch Composer directly to that draft',
  );

  // Toggle Light / Dark theme from Cmd+K and verify sync with localStorage + documentElement
  await page.keyboard.press('Control+k');
  await quickJump.waitFor();
  await quickJump.locator('[data-quick-jump-action="toggle-theme"]').click();
  await quickJump.waitFor({ state: 'detached' });
  await page.waitForFunction(
    () =>
      document.documentElement.dataset.theme === 'light' &&
      localStorage.getItem('op-theme') === 'light',
  );
  await page.keyboard.press('Control+k');
  await quickJump.waitFor();
  await quickJump.locator('[data-quick-jump-action="toggle-theme"]').click();
  await quickJump.waitFor({ state: 'detached' });
  await page.waitForFunction(
    () =>
      document.documentElement.dataset.theme === 'dark' &&
      localStorage.getItem('op-theme') === 'dark',
  );

  // Verify Tab switches to Shortcuts sheet with <kbd> pills
  await page.keyboard.press('Control+k');
  await quickJump.waitFor();
  await page.keyboard.press('Tab');
  await quickJump.locator('[data-shortcuts-sheet="true"]').waitFor();
  assert.equal(
    await quickJump.getAttribute('data-quick-jump-view'),
    'shortcuts',
    'Pressing Tab inside Cmd+K must switch to the Shortcuts tab',
  );
  assert(
    (await quickJump.locator('[data-shortcuts-sheet="true"] kbd').count()) >= 10,
    'Shortcuts tab must list working shortcuts with <kbd> pills',
  );
  await page.keyboard.press('Escape');
  await quickJump.waitFor({ state: 'detached' });

  // Verify Toggle Focus mode instant action inside Cmd+K
  await page.keyboard.press('Control+k');
  await quickJump.waitFor();
  await quickJump.locator('[data-quick-jump-action="toggle-focus"]').click();
  await quickJump.waitFor({ state: 'detached' });
  await page.locator('.publisher[data-focus-mode="true"]').waitFor();
  await page.keyboard.press('Control+Shift+F');
  await page.locator('[data-focus-mode-bar="true"]').waitFor({ state: 'detached' });

  console.log('[Journey C] 8. Calendar Week & Agenda ergonomics, 1-click reschedule, and filtered empty state');
  await page.goto(base + '/calendar', { waitUntil: 'networkidle' });
  await page.locator('.op-month').waitFor();
  await button('Week').click();
  const weekGrid = page.locator('[data-calendar-view="week"]');
  await weekGrid.waitFor();
  assert.equal(
    await weekGrid.locator('[data-calendar-day]').count(),
    7,
    'Calendar Week view must display 7 days',
  );
  assert.equal(
    await weekGrid.locator('.op-week-day-head').count(),
    7,
    'Calendar Week view must render clear Lima day headers for all 7 days',
  );

  // Switch to Agenda view, verify chronological Lima grouping and 1-click +1 day reschedule
  await button('Agenda').click();
  const agendaView = page.locator('[data-calendar-view="agenda"]');
  await agendaView.waitFor();
  assert(
    (await agendaView.locator('[data-agenda-day]').count()) >= 1,
    'Calendar Agenda view must group scheduled slots by Lima day',
  );
  const firstAgendaPlus1d = agendaView.locator('[data-entry-reschedule="plus_1d"]').first();
  await firstAgendaPlus1d.waitFor();
  const agendaReschedulePromise = page.waitForResponse(
    (res) =>
      /\/api\/v1\/queue\/[^/?]+$/.test(new URL(res.url()).pathname) &&
      res.request().method() === 'PATCH',
  );
  await firstAgendaPlus1d.click();
  assert.equal((await agendaReschedulePromise).status(), 200);
  await page.locator('[data-calendar-reschedule-notice="true"]').waitFor();

  // Verify empty-filter state + 1-click Clear filters CTA
  const channelFilterSelect = page.getByLabel('Filter by channel');
  const emptyChannelValue = await channelFilterSelect.evaluate((select) => {
    const options = Array.from(select.options).map((o) => o.value).filter(Boolean);
    return options.find((val) => !['X', 'LinkedIn', 'Threads', 'Instagram', 'Bluesky', 'Devto'].includes(val)) || options[options.length - 1] || '';
  });
  assert(emptyChannelValue, 'Calendar must expose an unused channel option to test empty-filter state');
  await channelFilterSelect.selectOption(emptyChannelValue);
  const emptyFilteredCard = page.locator('[data-empty-state="calendar-filtered"]');
  await emptyFilteredCard.waitFor();
  const clearFiltersCta = emptyFilteredCard.locator('[data-calendar-clear-filters="true"]');
  await clearFiltersCta.waitFor();
  await clearFiltersCta.click();
  await emptyFilteredCard.waitFor({ state: 'detached' });
  await agendaView.locator('[data-agenda-day]').first().waitFor();

  // Verify mobile 390x844 Week & Agenda views have zero horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    0,
    'Mobile 390x844 Calendar Agenda view must have 0 horizontal overflow',
  );
  await button('Week').click();
  await weekGrid.waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    0,
    'Mobile 390x844 Calendar Week view must have 0 horizontal overflow',
  );
  await page.setViewportSize(DESKTOP);

  console.log('[Journey C] 9. Calendar desktop drag-and-drop + keyboard reschedule & Typefully media tray');
  await button('Month').click();
  const monthGrid = page.locator('[data-calendar-view="month"]');
  await monthGrid.waitFor();
  const firstDraggable = monthGrid.locator('[data-draggable-run]').last();
  await firstDraggable.waitFor();
  assert.equal(
    await firstDraggable.getAttribute('draggable'),
    'true',
    'Calendar Month run chips must be draggable on desktop',
  );
  // Keyboard alternative: Shift+ArrowRight moves the focused entry +1 day in America/Lima
  await firstDraggable.focus();
  const kbReschedulePromise = page.waitForResponse(
    (res) =>
      /\/api\/v1\/queue\/[^/?]+$/.test(new URL(res.url()).pathname) &&
      res.request().method() === 'PATCH',
  );
  const kbReloadPromise = page.waitForResponse(
    (res) =>
      new URL(res.url()).pathname === '/api/v1/queue' &&
      res.request().method() === 'GET',
  );
  await page.keyboard.press('Shift+ArrowRight');
  assert.equal((await kbReschedulePromise).status(), 200);
  assert.equal((await kbReloadPromise).status(), 200);
  await page.locator('[data-calendar-reschedule-notice="true"]').waitFor();

  // Drag-and-drop between days in Month view
  const dndChip = monthGrid.locator('[data-draggable-run][draggable="true"]').last();
  await dndChip.waitFor();
  await dndChip.evaluate((chip) => chip.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const sourceDate = await dndChip.getAttribute('data-run-date');
  assert(sourceDate, 'Draggable calendar chip must expose data-run-date');
  // Prefer the next day, but stay in the same week row: a cross-row native drag
  // is unreliable in headless Chromium. Fall back to the previous day in the row.
  const targetDropDay = await monthGrid.evaluate((grid, fromDate) => {
    const cells = Array.from(grid.querySelectorAll('[data-calendar-drop-day]'));
    const source = cells.find(
      (el) => el.getAttribute('data-calendar-drop-day') === fromDate,
    );
    if (!source) return null;
    const rowTop = source.getBoundingClientRect().top;
    const sameRow = (el) =>
      Boolean(el) && Math.abs(el.getBoundingClientRect().top - rowTop) < 2;
    const idx = cells.indexOf(source);
    const next = cells[idx + 1];
    if (sameRow(next)) return next.getAttribute('data-calendar-drop-day');
    const prev = idx > 0 ? cells[idx - 1] : null;
    if (sameRow(prev)) return prev.getAttribute('data-calendar-drop-day');
    return null;
  }, sourceDate);
  if (targetDropDay) {
    // Deterministic HTML5 drag: dispatch the drag lifecycle with one shared
    // DataTransfer. Headless Chromium does not reliably start a native drag
    // from synthetic mouse moves, which caused intermittent missing PATCH requests.
    const dragChip = monthGrid
      .locator('[data-draggable-run][draggable="true"][data-run-date="' + sourceDate + '"]')
      .last();
    await dragChip.waitFor();
    const draggedRunId = await dragChip.getAttribute('data-draggable-run');
    assert(draggedRunId, 'Draggable calendar chip must expose data-draggable-run');
    const dropCell = monthGrid.locator('[data-calendar-drop-day="' + targetDropDay + '"]');
    await dropCell.waitFor();
    const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
    await dragChip.dispatchEvent('dragstart', { dataTransfer });
    await dropCell.dispatchEvent('dragenter', { dataTransfer });
    await dropCell.dispatchEvent('dragover', { dataTransfer });
    await dropCell.dispatchEvent('drop', { dataTransfer });
    await dragChip.dispatchEvent('dragend', { dataTransfer }).catch(() => {});
    await dataTransfer.dispose();
    // Wait until the moved run renders on the target day (no blind sleeps).
    const movedChip = monthGrid.locator(
      '[data-calendar-drop-day="' + targetDropDay + '"] [data-draggable-run="' + draggedRunId + '"][data-run-date="' + targetDropDay + '"]',
    );
    // A busy target day collapses extra chips behind "+N more"; expand it so the moved chip is rendered.
    const targetMore = monthGrid.locator('[data-calendar-more="' + targetDropDay + '"]');
    await Promise.race([
      movedChip.first().waitFor({ state: 'attached' }),
      targetMore.waitFor(),
    ]).catch(() => {});
    if ((await movedChip.count()) === 0 && (await targetMore.count()) > 0) {
      if ((await targetMore.getAttribute('aria-expanded')) !== 'true') await targetMore.click();
      await page.locator('[data-calendar-day-popover="' + targetDropDay + '"]').waitFor();
    }
    const movedAnywhere = page.locator(
      '[data-draggable-run="' + draggedRunId + '"][data-run-date="' + targetDropDay + '"]',
    );
    await movedAnywhere.first().waitFor();
    assert.equal(
      await page
        .locator('[data-draggable-run="' + draggedRunId + '"][data-run-date="' + sourceDate + '"]')
        .count(),
      0,
      'Dragged run must leave its source day ' + sourceDate,
    );
    if ((await targetMore.count()) > 0 && (await targetMore.getAttribute('aria-expanded')) === 'true') {
      // The open day popover covers the "+N more" toggle, so collapse it with its own "Show less" button.
      await page.locator('[data-calendar-less="' + targetDropDay + '"]').click();
      await page.locator('[data-calendar-day-popover="' + targetDropDay + '"]').waitFor({ state: 'detached' });
    }
    await page.locator('[data-calendar-reschedule-notice="true"]').waitFor();
  } else {
    assert.fail('Calendar drag needs a drop day in the same week row as ' + sourceDate);
  }

  // Verify Composer media tray hides native browser file input chrome
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.locator('[data-media-tray="true"]').waitFor();
  const fileInputBox = await page
    .locator('.op-media-attach-btn input[type="file"]')
    .boundingBox();
  assert(
    fileInputBox && fileInputBox.width <= 2 && fileInputBox.height <= 2,
    `Native file input must stay visually hidden behind the Typefully media tray (got ${JSON.stringify(fileInputBox)})`,
  );

  console.log('[Journey C] 10. Connectors wizard & bands, Queue bulk actions + payload inspector (Dark & Light), Calendar Week 390px touch');
  // 10a. /connectors setup wizard formats + Primary vs Postiz visual separation
  await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
  await page.locator('[data-primary-providers-band="true"]').waitFor();
  await page.locator('[data-postiz-compat-band="true"]').waitFor();
  const primaryHasTypefully = await page
    .locator('[data-primary-providers-band="true"] [data-connector-card="typefully"]')
    .count();
  const compatHasPostiz = await page
    .locator('[data-postiz-compat-band="true"] [data-connector-card="postiz"]')
    .count();
  assert(primaryHasTypefully >= 1, 'Primary providers band must include Typefully');
  assert(compatHasPostiz >= 1, 'Postiz compatibility band must separate Postiz');
  await page.locator('[data-wizard-step="2"]').click();
  await page.locator('[data-wizard-no-secrets="true"]').waitFor();
  await page.locator('[data-wizard-snippet-format="export"]').click();
  const exportText = await page.locator('[data-wizard-env-template="true"]').innerText();
  assert(exportText.includes('export '), 'Shell export snippet format must render export lines');
  await page.locator('[data-wizard-snippet-format="names"]').click();
  const namesText = await page.locator('[data-wizard-env-template="true"]').innerText();
  assert(!namesText.includes('='), 'Var names only format must not contain = values');
  const firstCopyVarBtn = page.locator('[data-wizard-copy-var]').first();
  await firstCopyVarBtn.waitFor();
  await firstCopyVarBtn.click();

  // 10b. /queue bulk actions & Dry-Run Payload Inspector in Dark and Light
  await page.goto(base + '/queue', { waitUntil: 'networkidle' });
  await page.locator('[data-queue-bulk-bar="true"]').waitFor();
  const firstRunCheckbox = page.locator('[data-queue-select-run]').first();
  await firstRunCheckbox.waitFor();
  await firstRunCheckbox.check();
  const bulkPausePatch = page.waitForResponse(
    (res) =>
      /\/api\/v1\/queue\/[^/?]+$/.test(new URL(res.url()).pathname) &&
      res.request().method() === 'PATCH',
  );
  await page.locator('[data-queue-bulk-action="pause"]').click();
  assert.equal((await bulkPausePatch).status(), 200);
  await page.locator('[data-queue-bulk-notice="true"]').waitFor();

  // Resume back via bulk action so queue state stays clean
  await page.locator('[data-queue-select-run]').first().check();
  const bulkResumePatch = page.waitForResponse(
    (res) =>
      /\/api\/v1\/queue\/[^/?]+$/.test(new URL(res.url()).pathname) &&
      res.request().method() === 'PATCH',
  );
  await page.locator('[data-queue-bulk-action="resume"]').click();
  assert.equal((await bulkResumePatch).status(), 200);
  await page.locator('[data-queue-bulk-notice="true"]').waitFor();

  // Open Dry-Run Payload Inspector and verify Dark + Light readability & Copy JSON
  const firstPreviewDetails = page.locator('details.op-preview').first();
  await firstPreviewDetails.locator('> summary').click();
  await firstPreviewDetails.locator('[data-dry-run-payload-inspector="true"]').waitFor();
  await firstPreviewDetails.locator('[data-copy-dry-run-payload="true"]').click();
  await page.screenshot({
    path: join(SCREEN_DIR, 'e2e-10-queue-bulk-payload-dark.png'),
  });
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await page.screenshot({
    path: join(SCREEN_DIR, 'e2e-11-queue-bulk-payload-light.png'),
    animations: 'disabled',
  });
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
  });

  // 10c. /calendar Week view touch ergonomics at 390x844
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/calendar', { waitUntil: 'networkidle' });
  await button('Week').click();
  await page.locator('[data-calendar-week-strip="true"]').waitFor();
  const weekMobileCheck = await page.evaluate(() => {
    const overflow =
      document.documentElement.scrollWidth - window.innerWidth;
    const stripPills = Array.from(
      document.querySelectorAll('[data-week-jump-day]'),
    );
    const minPillHeight = stripPills.reduce(
      (min, el) => Math.min(min, el.getBoundingClientRect().height),
      999,
    );
    const dayHead = document.querySelector('.op-week-day-head');
    const dayHeadHeight = dayHead ? dayHead.getBoundingClientRect().height : 0;
    return {
      overflow,
      pillCount: stripPills.length,
      minPillHeight,
      dayHeadHeight,
    };
  });
  assert(
    weekMobileCheck.overflow <= 1,
    `Calendar Week at 390x844 must not overflow horizontally (got ${weekMobileCheck.overflow}px)`,
  );
  assert.equal(weekMobileCheck.pillCount, 7, 'Week jump strip must have 7 day pills');
  assert(
    weekMobileCheck.minPillHeight >= 44,
    `Week jump pills must be >= 44px tall on mobile (got ${weekMobileCheck.minPillHeight})`,
  );
  assert(
    weekMobileCheck.dayHeadHeight >= 44,
    `Week day header must be >= 44px tall on mobile (got ${weekMobileCheck.dayHeadHeight})`,
  );
  await page.screenshot({
    path: join(SCREEN_DIR, 'e2e-12-calendar-week-mobile-390.png'),
  });
  await page.setViewportSize(DESKTOP);

  // Clean up custom preset and synthetic busy-day runs created during Journey C
  await page.request.delete(base + `/api/v1/presets/${encodeURIComponent(createdPreset.id)}`, {
    headers: { origin: base },
  });
  for (const busyId of busyRunIds) {
    await page.request.patch(base + `/api/v1/queue/${encodeURIComponent(busyId)}`, {
      headers: { origin: base },
      data: { status: 'canceled' },
    });
  }

  console.log('[Journey C] 11. Brand route details and chips agree for both brands');
  await checkBrandDestinationRoutes({ browser, base });

  assert.deepEqual(
    errors,
    [],
    `Unexpected console, page, or HTTP errors during E2E journey:\n${errors.join('\n')}`,
  );
  console.log(
    '[e2e-journey] All Journey A + Journey B + Journey C assertions passed (0 console/page/HTTP errors, 13 screenshots saved).',
  );
} finally {
  await browser.close();
}
