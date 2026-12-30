import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';

const folder = join(homedir(), 'build/open-publisher-night/screens');
await mkdir(folder, { recursive: true });
const desktop = { width: 1440, height: 900 },
  mobile = { width: 390, height: 844 };
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
try {
  const page = await browser.newPage({
    viewport: desktop,
    timezoneId: 'America/Lima',
  });
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(45000);
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error')
      errors.push('console ' + new URL(page.url()).pathname);
  });
  page.on('pageerror', (e) =>
    errors.push(e.name + ' ' + new URL(page.url()).pathname),
  );
  page.on('response', (r) => {
    if (r.status() >= 400)
      errors.push(r.status() + ' ' + new URL(r.url()).pathname);
  });
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base
      ? route.continue()
      : route.abort(),
  );
  const button = (name) => page.getByRole('button', { name, exact: true });
  async function assertResponsiveLayout(path) {
    const metrics = await page.evaluate(() => {
      const html = document.documentElement;
      const nav = document.querySelector('.op-nav');
      const main = document.querySelector('main#main-content');
      const navRect = nav ? nav.getBoundingClientRect() : null;
      const mainRect = main ? main.getBoundingClientRect() : null;
      return {
        innerWidth: window.innerWidth,
        scrollWidth: html.scrollWidth,
        navOverflow: nav ? nav.querySelector('nav').scrollWidth - nav.querySelector('nav').clientWidth : 0,
        hasNav: Boolean(nav),
        hasMain: Boolean(main),
        navBottom: navRect ? Math.round(navRect.bottom) : null,
        mainTop: mainRect ? Math.round(mainRect.top) : null,
        navHeight: navRect ? Math.round(navRect.height) : null,
      };
    });
    if (metrics.innerWidth === desktop.width)
      assert.equal(metrics.navOverflow, 0, 'Desktop navigation clips a route on ' + path);
    assert(
      metrics.scrollWidth <= metrics.innerWidth,
      `Horizontal overflow on ${path} (${metrics.scrollWidth}px > ${metrics.innerWidth}px)`,
    );
    assert(metrics.hasNav && metrics.hasMain, `Missing nav or main on ${path}`);
    assert(
      metrics.navBottom !== null &&
        metrics.mainTop !== null &&
        metrics.navBottom <= metrics.mainTop + 1,
      `Nav overlaps <main> on ${path} (navBottom=${metrics.navBottom}, mainTop=${metrics.mainTop}, width=${metrics.innerWidth})`,
    );
  }
  async function visit(path) {
    console.log('Visiting', path);
    const response = await page.goto(base + path, { waitUntil: 'networkidle' });
    assert(response?.ok());
    await page.locator('.op-nav').waitFor();
    await assertResponsiveLayout(path);
  }
  async function checkWindowSuggestion() {
    const form = page.locator('form.op-form');
    const strip = form.getByRole('region', { name: 'Best times (America/Lima)' });
    await strip.waitFor();
    await form.getByLabel('Channel', { exact: true }).selectOption('LinkedIn');
    const date = form.locator('input[type=date]');
    const time = form.locator('input[type=time]');
    await date.fill('2099-01-03'); // Saturday, outside the default LinkedIn window.
    const suggestion = strip.getByRole('button', { name: /08:30.*Apply time/ });
    await suggestion.click();
    assert.equal(await date.inputValue(), '2099-01-05');
    assert.equal(await time.inputValue(), '08:00');
    await strip.getByRole('button', { name: /08:30.*Apply time/ }).click();
    assert.equal(await time.inputValue(), '08:30');
    await assertResponsiveLayout('/calendar (applied suggestion)');
    await button('Today').click();
  }
  async function shoot(name) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({
      path: join(folder, name + '.png'),
      animations: 'disabled',
    });
  }
  async function ensureDemoSeed() {
    const response = await page.request.post(base + '/api/v1/demo-seed', {
      data: {},
      headers: { origin: base },
    });
    const status = response.status();
    assert.ok(
      status === 200 || status === 201,
      `POST /api/v1/demo-seed must succeed before route screenshots (got ${status})`,
    );
    const body = await response.json();
    assert.equal(body.seeded, true);
    assert.equal(body.dryRunOnly, true);
    assert.equal(body.liveAllowed, false);
    assert.equal(body.externalCallsMade, 0);
    assert.equal(body.xAndThreadsSeparate, true);
    return body;
  }
  await visit('/signin-with-chatgpt?return_to=/');
  await ensureDemoSeed();
  // Verify Slice 17 accessibility landmarks: skip-link + single <main id="main-content">
  const skipLink = page.locator('[data-skip-link="true"]');
  await skipLink.waitFor({ state: 'attached' });
  assert.equal(await skipLink.getAttribute('href'), '#main-content');
  assert.equal(
    await page.evaluate(() => document.querySelectorAll('main').length),
    1,
    'Page must expose exactly one semantic <main> landmark',
  );
  assert(
    await page.evaluate(() => Boolean(document.querySelector('main#main-content'))),
    'Main landmark must carry id="main-content"',
  );
  // Verify Slice 17 Dry-Run Quickstart checklist banner on Composer
  const quickstart = page.locator('[data-quickstart-banner="true"]');
  await quickstart.waitFor();
  assert.equal(await quickstart.locator('[data-quickstart-step]').count(), 4);
  const title = 'Fotografía urbana · ' + Date.now().toString(36).toUpperCase();
  await page.getByLabel('Internal title').fill(title);
  const firstPost = page.locator('#post-0');
  await firstPost.fill('Line one\nLine two\nLine three\nLine four');
  const initialHeight = await firstPost.evaluate((field) => field.clientHeight);
  assert(initialHeight >= 124);
  await firstPost.fill('Long post\n'.repeat(10));
  assert(await firstPost.evaluate(
    (field, height) => field.clientHeight > height && field.scrollHeight <= field.clientHeight,
    initialHeight,
  ));
  await page.locator('#post-0').fill('[embed video]');
  assert.equal(await firstPost.evaluate((field) => field.clientHeight), initialHeight);
  await page.locator('.op-panel .op-warn').first().waitFor();
  await page
    .locator('#post-0')
    .fill(
      'Busca la luz que rebota en las fachadas. Guia practica: https://crafterstation.com/fotografia.',
    );
  // Verify Slice 13 reusable snippets, deterministic UTM builder & first-comment auto-plug
  const snippetSelect = page.getByLabel('Reusable snippets');
  await snippetSelect.waitFor();
  await snippetSelect.selectOption('builtin-hashtags-builders');
  await button('Insert into copy').click();
  await page.getByLabel('UTM campaign').fill('fotografia urbana');
  await button('Apply UTM to active channels').click();
  const taggedPost = await page.locator('#post-0').inputValue();
  assert(
    taggedPost.includes(
      'https://crafterstation.com/fotografia?utm_source=x&utm_medium=social&utm_campaign=fotografia-urbana.',
    ),
    'UTM builder must tag URL cleanly while preserving trailing period',
  );
  await page
    .getByLabel('First comment / Auto-plug')
    .fill('Recurso y demo completa en https://crafterstation.com/demo');
  await button('Save draft').click();
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('.op-panel button')).some(
      (b) => b.textContent.includes('Simulate orchestration') && !b.disabled,
    ),
  );
  // Check authentic per-channel preview cards in Composer "Preview" mode
  await button('Preview').click();
  await page.locator('[data-preview-channel="X"]').waitFor();
  await page
    .locator('[data-preview-channel="X"] [data-first-comment-preview="true"]')
    .waitFor();
  await page.locator('.op-pv-tabs').getByRole('button', { name: 'Dev.to', exact: true }).click();
  await page.locator('[data-preview-channel="Devto"]').waitFor();
  await page.locator('.op-pv-tabs').getByRole('button', { name: 'X / Twitter', exact: true }).click();
  await page.locator('[data-preview-channel="X"]').waitFor();
  await page.locator('.preview-area').scrollIntoViewIfNeeded();
  await page.screenshot({
    path: join(folder, '07-preview-cards-desktop.png'),
    animations: 'disabled',
  });
  await button('Write').click();
  await button('Multi-channel batch').click();
  // Verify Slice 9 campaign presets selector and local copy adapter preview
  const presetSelect = page.getByLabel('Campaign presets');
  await presetSelect.waitFor();
  await presetSelect.selectOption('builtin-distilled-brew');
  await page.getByRole('button', { name: 'Adapt copy by channel' }).click();
  await page.locator('[data-copy-adapter-preview="true"]').waitFor();
  await button('Close').click();
  await button('Channels with custom copy').click();
  await page
    .locator('.op-choices')
    .getByText('Threads', { exact: true })
    .click();
  await page.locator('.op-check select').nth(1).selectOption('postiz');
  // Verify Slice 14 one-click America/Lima best-time suggestion in Composer
  await button('Suggest best time (Lima)').click();
  await page.locator('[data-best-slot-notice="true"]').waitFor();
  const suggestedSchedule = await page
    .locator('.op-panel input[type=datetime-local]')
    .inputValue();
  assert.match(suggestedSchedule, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  const schedule = await page.evaluate(() => {
    const d = new Date(Date.now() + 2 * 86400000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  });
  await page.locator('.op-panel input[type=datetime-local]').fill(schedule);
  // Verify auto-stagger selector and Lima preview in Composer batch mode
  const staggerSelect = page.getByLabel('Stagger mode');
  await staggerSelect.waitFor();
  await staggerSelect.selectOption('stagger_15m');
  await page.locator('[data-stagger-preview="stagger_15m"] li').nth(1).waitFor();
  await staggerSelect.selectOption('same');
  for (const label of ['Block duplicates across connectors', 'Switch connectors for incompatible files']) {
    const toggle = page.getByLabel(label);
    assert.equal(await toggle.isChecked(), false);
    await toggle.check();
  }
  const response = page.waitForResponse((r) =>
    r.url().endsWith('/orchestrate'),
  );
  await button('Simulate batch (Dry-Run)').click();
  const simulation = await response;
  const options = simulation.request().postDataJSON();
  assert.equal(options.dedupPolicy, 'block');
  assert.equal(options.autoFallback, true);
  const { run, items } = await simulation.json();
  assert.equal(items.length, 2);
  assert(
    items.some((i) => i.channelId === 'Threads' && i.connectorId === 'postiz'),
  );
  await page.locator('.op-counts').waitFor();
  assert.equal(run.mode, 'dry_run');
  await page.locator('.op-result a').waitFor();
  await shoot('01-editor-desktop');
  await page.locator('.op-result a').click();
  await page.waitForURL('**/queue#run-' + run.id);
  const card = page.locator('#run-' + run.id);
  await card.waitFor();
  await page.getByLabel('Search simulations').fill(title);
  assert.equal(await page.locator('.op-kpi dd').count(), 4);
  await button('Pending A3').click();
  await card.waitFor();
  await button('With duplicates').click();
  await card.waitFor({ state: 'detached' });
  await button('With duplicates').click();
  await button('Pending A3').click();
  await card.locator('.op-preview>summary').click();
  await card.locator('[data-preview-channel]').first().waitFor();
  await card.locator('pre').first().waitFor();
  await card.getByText('Por aprobar', { exact: true }).waitFor();
  await button('Import batch (JSON/CSV)').click();
  await page.locator('.op-import-panel').waitFor();
  await button('Import batch (JSON/CSV)').click();
  // Verify Slice 18 one-click Markdown Campaign Handoff export on /queue
  const handoffExportBtn = page.locator('[data-export-markdown-handoff="true"]');
  await handoffExportBtn.waitFor();
  const handoffRespPromise = page.waitForResponse(
    (r) =>
      r.url().includes('/api/v1/queue/export') &&
      r.url().includes('format=markdown') &&
      r.request().method() === 'GET',
  );
  await handoffExportBtn.click();
  const handoffResp = await handoffRespPromise;
  assert.equal(handoffResp.status(), 200);
  const handoffMd = await handoffResp.text();
  assert(handoffMd.includes('DRY-RUN ONLY'));
  assert(handoffMd.includes('America/Lima'));
  assert(handoffMd.includes(title));
  await shoot('02-queue-desktop');
  await card.locator('.op-preview>summary').click();
  await page.setViewportSize(mobile);
  await assertResponsiveLayout('/queue (mobile)');
  await shoot('06-queue-mobile');
  await button('Campaigns').click();
  const campaign = page.locator('.op-run').filter({ hasText: title });
  await campaign.getByText('2 channels', { exact: true }).waitFor();
  await campaign.getByText(/A3 approved/).waitFor();
  await campaign.getByText(/America\/Lima/).waitFor();
  assert.equal(await campaign.getByRole('link', { name: 'Open in Composer' }).getAttribute('href'), '/?draft=' + run.draftId);
  await assertResponsiveLayout('/queue (campaigns, mobile)');
  await campaign.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: join(folder, '21-campaigns-mobile.png'),
    animations: 'disabled',
  });
  await page.setViewportSize(desktop);
  await campaign.locator('summary').click();
  await assertResponsiveLayout('/queue (campaigns, desktop)');
  await shoot('20-campaigns-desktop');
  for (const name of ['Markdown', 'JSON']) {
    const exported = page.waitForResponse(r => r.url().includes('/queue/export?') && r.url().includes('draftId=' + run.draftId));
    await campaign.getByRole('button', { name, exact: true }).click();
    const result = await exported;
    assert(result.ok());
    if (name === 'JSON') {
      const report = await result.json();
      assert.deepEqual(report.runs.map(row => row.draftId), [run.draftId]);
    } else assert((await result.text()).includes(title));
  }
  await button('Runs').click();
  await card.waitFor();
  await visit('/media');
  const asset = page.locator('.op-asset').first();
  await asset.waitFor();
  await asset.getByText(/Postly/).waitFor();
  await asset.getByText(/^Typefully without Pro/).waitFor();
  await asset.getByRole('link').waitFor();
  await shoot('18-media-desktop');
  await page.getByLabel('Media type').selectOption('image');
  await page.getByLabel('Search media').fill('no-match-' + crypto.randomUUID());
  await button('Clear filters').click();
  await asset.waitFor();
  await visit('/calendar');
  await page.locator('.op-tz-badge').waitFor();
  const windowsPanel = page.locator('details').filter({ has: page.locator('.op-evergreen') });
  assert.equal(await windowsPanel.evaluate((panel) => panel.open), false);
  for (const selector of ['.op-month', 'form.op-form']) {
    const box = await page.locator(selector).boundingBox();
    assert(box && box.y >= 0 && box.y < desktop.height, selector + ' must start above the fold');
  }
  await checkWindowSuggestion();
  await windowsPanel.locator('summary').click();
  await page.locator('.op-evergreen-grid').waitFor();
  await windowsPanel.locator('summary').click();
  const event = page.getByTitle(title, { exact: true });
  if (!(await event.count())) await button('Next').click();
  await event.click();
  await card.waitFor();
  await card.locator('[data-best-time-slots]').waitFor();
  await card.locator('[data-preview-channel]').first().waitFor();
  await shoot('03-calendar-desktop');
  await button('Week').click();
  await event.waitFor();
  await button('Agenda').click();
  await page.locator('[data-calendar-view="agenda"]').waitFor();
  await button('Today').click();
  await button('Month').click();
  await visit('/connectors');
  assert.equal(await page.locator('.op-providers article').count(), 27);
  await page.locator('[data-health-readiness="true"]').waitFor();
  const probeResponse = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/v1/connectors/probe') &&
      r.request().method() === 'POST',
  );
  await page.locator('[data-run-probe="true"]').click();
  const probeJson = await (await probeResponse).json();
  assert.equal(probeJson.liveGate, 'dry-run');
  assert.equal(probeJson.items.length, 27);
  await page.locator('[data-probe-notice="true"]').waitFor();
  await page.locator('[data-probe-status]').first().waitFor();
  await page.locator('[data-missing-env="true"]').first().waitFor();
  await page.locator('[data-fallback-route="true"]').first().waitFor();
  await page.locator('[data-live-gate="dry-run"]').first().waitFor();
  await page.locator('.op-routing-editor').waitFor();
  assert.deepEqual(
    (await page.locator('.op-readiness-title').allTextContents()).map((title) => title.trim()),
    ['Typefully', 'Postly', 'Composio', 'Native APIs'],
  );
  const advanced = page.locator('summary').filter({ hasText: 'Postiz compatibility' });
  assert.equal(await page.locator('[data-postiz-inspector="true"]').isVisible(), false);
  await advanced.click();
  await page.locator('[data-postiz-inspector="true"]').waitFor();
  await page.getByLabel('Postiz integration').selectOption('hashnode');
  assert(
    (await page.locator('[data-postiz-payload="true"]').textContent()).includes(
      '"__type": "hashnode"',
    ),
  );
  await page.getByLabel('Postiz schedule (America/Lima)').fill('2026-12-29T09:00');
  const postizApiResponse = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/v1/postiz/dry-run') &&
      r.request().method() === 'POST',
  );
  await page.locator('[data-postiz-compile="true"]').click();
  const postizApiJson = await (await postizApiResponse).json();
  assert.equal(postizApiJson.dryRun, true);
  assert.equal(postizApiJson.httpPostSent, false);
  assert.equal(postizApiJson.schedule.utcIso, '2026-12-29T14:00:00.000Z');
  assert(
    (await page.locator('[data-postiz-curl="true"]').textContent()).includes(
      'Authorization: <POSTIZ_API_KEY>',
    ),
  );
  await page.getByLabel('Postiz integration').selectOption('x');
  await page.locator('.op-health .op-tag').first().waitFor();
  await advanced.click();
  await shoot('04-connectors-desktop');
  await button('Channels · 50').click();
  assert.equal(await page.locator('.op-matrix>div').count(), 51);
  await page.getByLabel('Search channels or connectors').fill('Bluesky');
  assert((await page.locator('.op-matrix>div').count()) < 51);
  await visit('/analytics');
  assert.equal(await page.locator('.op-analytics-kpi dd').count(), 6);
  await page.locator('[data-analytics-chart="daily"] svg').first().waitFor();
  await page.locator('[data-analytics-chart="channels"] svg').first().waitFor();
  await page.locator('[data-analytics-chart="connectors"] svg').first().waitFor();
  await shoot('08-analytics-desktop');
  await button('7d').click();
  await page.locator('[data-analytics-range="7d"]').waitFor();
  await button('All').click();
  await page.locator('[data-analytics-range="all"]').waitFor();
  await button('30d').click();
  await page.locator('[data-analytics-range="30d"]').waitFor();
  await visit('/reviews');
  const teamPanel = page.locator('[data-team-roles="true"]');
  await teamPanel.waitFor();
  await teamPanel
    .locator('[data-session-badge="true"][data-role-badge="administrator"]')
    .waitFor();
  await teamPanel.locator('[data-role-matrix="true"]').waitFor();
  await teamPanel.locator('[data-team-manage="true"]').waitFor();
  await page.getByLabel('Draft for A3').selectOption(run.draftId);
  await button('Request A3').click();
  const decision = page
    .locator('.op-a3 .op-decision')
    .filter({ hasText: title })
    .first();
  await decision.waitFor();
  const a3Summary = page.locator('[data-a3-summary="true"]');
  await a3Summary.waitFor();
  assert.equal(await a3Summary.locator('[data-a3-kpi]').count(), 4);
  const editorLink = decision.getByRole('link', { name: 'Open in Composer' });
  await editorLink.waitFor();
  assert(
    (await editorLink.getAttribute('href'))?.includes(run.draftId),
    'A3 row must link back to the draft editor',
  );
  let approvalPatched = false;
  const watchApprovalPatch = (request) => {
    if (
      request.method() === 'PATCH' &&
      request.url().includes('/api/v1/approvals/')
    )
      approvalPatched = true;
  };
  page.on('request', watchApprovalPatch);
  await decision
    .getByRole('button', { name: 'Approve once', exact: true })
    .click();
  await decision.getByLabel('Reviewer note').fill('Nota de humo, sin confirmar');
  await decision.getByRole('button', { name: 'Cancel', exact: true }).click();
  await decision.getByLabel('Reviewer note').waitFor({ state: 'detached' });
  page.off('request', watchApprovalPatch);
  assert.equal(approvalPatched, false, 'Cancel must not record the A3 decision');
  await page.locator('[data-a3-filter="history"]').click();
  await page.locator('[data-a3-filter="all"]').click();
  await decision.waitFor();
  await shoot('05-reviews-a3-desktop');
  await visit('/sources');
  const bridgeSection = page.locator('[data-notion-bridge="true"]');
  await bridgeSection.waitFor();
  assert(
    (await bridgeSection.textContent())?.includes(
      'collection://23bda243-5b46-81f8-9470-000b99ae1182',
    ),
  );
  await page.locator('[data-bridge-diff-table="true"] tbody tr').nth(5).waitFor();
  assert.equal(
    await page.locator('[data-bridge-diff-table="true"] tbody tr').count(),
    6,
  );
  const xSnippet = await page
    .locator('[data-bridge-field="X Post"] p')
    .textContent();
  const twitterSnippet = await page
    .locator('[data-bridge-field="Twitter Post"] p')
    .textContent();
  assert(xSnippet && twitterSnippet && xSnippet !== twitterSnippet);
  await page
    .getByLabel('Notion Publisher DB bridge record')
    .selectOption('fixture-release-digest');
  await bridgeSection
    .getByRole('link', {
      name: 'https://www.threads.net/@openpublisher/post/C9demoDigest01',
    })
    .waitFor();
  await page
    .getByLabel('Notion Publisher DB bridge record')
    .selectOption('fixture-launch-thread');
  await bridgeSection.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: join(folder, '09-sources-notion-bridge-desktop.png'),
    animations: 'disabled',
  });
  await visit('/settings');
  const safetyPanel = page.locator('[data-safety-audit="true"]');
  await safetyPanel.waitFor();
  await safetyPanel.locator('[data-live-gate-pill="off"]').waitFor();
  await safetyPanel.locator('[data-safety-notion-invariants="true"]').waitFor();
  await safetyPanel.locator('[data-mcp-snippet="true"] pre').waitFor();
  await safetyPanel.locator('[data-safety-connectors="true"] summary').click();
  assert.equal(
    await safetyPanel.locator('[data-connector-audit]').count(),
    27,
  );
  await safetyPanel.locator('[data-safety-connectors="true"] summary').click();
  await shoot('10-settings-safety-audit-desktop');
  // Verify Slice 17 Quick-Jump modal (Ctrl+K, 9 routes, safe actions, Escape close, ? shortcut)
  await page.keyboard.press('Control+k');
  const quickJumpDialog = page.locator('[data-quick-jump-dialog="true"]');
  await quickJumpDialog.waitFor();
  assert.equal(await quickJumpDialog.getAttribute('role'), 'dialog');
  assert.equal(await quickJumpDialog.getAttribute('aria-modal'), 'true');
  assert.equal(
    await quickJumpDialog.locator('[data-quick-jump-route]').count(),
    9,
    'Quick-Jump palette must list all 9 routes',
  );
  await quickJumpDialog.locator('[data-quick-jump-action="load-demo"]').waitFor();
  await quickJumpDialog
    .locator('[data-quick-jump-action="safety-audit"]')
    .waitFor();
  await page.keyboard.press('Escape');
  await quickJumpDialog.waitFor({ state: 'detached' });
  // Trigger Quick-Jump via ? shortcut and run safe local demo seed + cleanup
  await page.keyboard.press('?');
  await quickJumpDialog.waitFor();
  const demoSeedResp = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/v1/demo-seed') && r.request().method() === 'POST',
  );
  await quickJumpDialog.locator('[data-quick-jump-action="load-demo"]').click();
  const demoSeedJson = await (await demoSeedResp).json();
  assert.equal(demoSeedJson.dryRunOnly, true);
  assert.equal(demoSeedJson.liveAllowed, false);
  assert.equal(demoSeedJson.externalCallsMade, 0);
  await quickJumpDialog.locator('[data-quick-jump-feedback="true"]').waitFor();
  const demoClearResp = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/v1/demo-seed') &&
      r.request().method() === 'DELETE',
  );
  await quickJumpDialog
    .locator('[data-quick-jump-action="clear-demo"]')
    .click();
  const demoClearJson = await (await demoClearResp).json();
  assert.equal(demoClearJson.deleted, true);
  await page.keyboard.press('Escape');
  await quickJumpDialog.waitFor({ state: 'detached' });
  await page.setViewportSize(mobile);
  await ensureDemoSeed();
  const mobileCaptures = new Map([
    ['/', '11-editor-mobile'],
    ['/media', '19-media-mobile'],
    ['/calendar', '12-calendar-mobile'],
    ['/connectors', '13-connectors-mobile'],
    ['/analytics', '14-analytics-mobile'],
    ['/reviews', '15-reviews-mobile'],
    ['/sources', '16-sources-mobile'],
    ['/settings', '17-settings-mobile'],
  ]);
  for (const path of [
    '/',
    '/queue',
    '/media',
    '/calendar',
    '/connectors',
    '/analytics',
    '/reviews',
    '/sources',
    '/settings',
  ]) {
    await visit(path);
    const shotName = mobileCaptures.get(path);
    if (shotName) await shoot(shotName);
    if (path === '/calendar') await checkWindowSuggestion();
  }
  await visit('/?draft=' + run.draftId);
  await page.getByLabel('Variant group for new file').fill('cover');
  await page
    .getByLabel('Add image, video or audio')
    .setInputFiles({
      name: 'cover.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    });
  const group = page.getByLabel('Group for cover.png', { exact: true });
  await group.waitFor();
  assert.equal(await group.inputValue(), 'cover');
  assert.equal(await page.locator('.media-variants tr').count(), 4);
  await group.fill('updated');
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === 'PATCH' &&
      r.url().endsWith('/drafts/' + run.draftId),
  );
  await button('Save draft').click();
  assert((await saved).ok());
  await page.waitForFunction(
    () =>
      document.querySelector('button.save-button')?.disabled ||
      !Array.from(document.querySelectorAll('button')).some(
        (b) => b.textContent === 'Save draft' && !b.disabled,
      ),
  );
  await visit('/?draft=' + run.draftId);
  assert.equal(await group.inputValue(), 'updated');
  assert.deepEqual(errors, []);
  console.log('9 routes, 2 viewports, 21 screenshots, 0 errors.', folder);
} finally {
  await browser.close();
}
