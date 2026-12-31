import { installLoadedNavigation, openComposerPresets } from './composer-test-helpers.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { verifyIsolation } from './test-server.mjs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';

await verifyIsolation(base, process.env);
const folder = join(process.env.OPEN_PUBLISHER_TEST_DIR, 'screens');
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
  installLoadedNavigation(page);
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
    assert.equal(metrics.navOverflow, 0, `Navigation clips a route on ${path} at ${metrics.innerWidth}px`);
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
  async function setTheme(targetTheme) {
    const current = await page.evaluate(
      () => document.documentElement.dataset.theme || 'dark',
    );
    if (current !== targetTheme) {
      await page.getByRole('button', { name: 'Toggle theme', exact: true }).click({ timeout: 30000 });
      await page.waitForFunction(
        (expected) => document.documentElement.dataset.theme === expected,
        targetTheme,
      );
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.dataset.theme),
      targetTheme,
      `Expected theme to switch to ${targetTheme}`,
    );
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
    assert.equal(body.dryRunOnly, undefined);
    assert.equal(body.liveAllowed, undefined);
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
  // Verify Slice 17 Publishing quickstart checklist banner on Composer
  const quickstart = page.locator('[data-quickstart-banner="true"]');
  await quickstart.waitFor();
  assert.equal(await quickstart.locator('[data-quickstart-step]').count(), 4);
  // Verify Focus mode toggle on / (button click activates, Control+Shift+F restores normal layout)
  assert.equal(await page.locator('.rail').isVisible(), true);
  assert.equal(await page.locator('.inspector').isVisible(), true);
  await page.locator('[data-focus-toggle="true"]').click();
  await page.locator('.publisher[data-focus-mode="true"]').waitFor();
  await page.locator('[data-focus-mode-bar="true"]').waitFor();
  assert.equal(
    await page.locator('.rail').isVisible(),
    false,
    'Focus mode must hide the left rail',
  );
  assert.equal(
    await page.locator('.inspector').isVisible(),
    false,
    'Focus mode must hide the right inspector',
  );
  await page.keyboard.press('Control+Shift+F');
  await page.locator('[data-focus-mode-bar="true"]').waitFor({ state: 'detached' });
  assert.equal(
    await page.locator('.rail').isVisible(),
    true,
    'Toggling Focus mode off must restore the left rail',
  );
  assert.equal(
    await page.locator('.inspector').isVisible(),
    true,
    'Toggling Focus mode off must restore the right inspector',
  );
  const splitSource = page.locator('#post-0');
  await splitSource.fill('First second part');
  await splitSource.evaluate((field) => field.setSelectionRange(6, 12));
  await splitSource.press('Control+Shift+Enter');
  await page.locator('#post-1:focus').waitFor();
  assert.equal(await splitSource.inputValue(), 'First');
  assert.equal(await page.locator('#post-1').inputValue(), 'second part');
  await button('Delete post 2').click();
  await splitSource.fill('');
  const title = 'Fotografía urbana · ' + Date.now().toString(36).toUpperCase();
  await page.getByLabel('Internal title').fill(title);
  const firstPost = page.locator('#post-0');
  await firstPost.waitFor();
  assert.equal(
    await page.locator('[data-thread-empty-hint]').count(),
    0,
    'Composer must not show the inline shortcuts hint',
  );
  await firstPost.fill('First second');
  await firstPost.evaluate((field) => field.setSelectionRange(5, 5));
  await firstPost.press('Control+Shift+Enter');
  await page.locator('#post-1:focus').waitFor();
  assert.equal(await firstPost.inputValue(), 'First');
  assert.equal(await page.locator('#post-1').inputValue(), 'second');
  await button('Delete post 2').click();
  // Verify thread Alt+ArrowDown reorder with 2 posts in Composer
  await firstPost.fill('First thread post for reorder');
  await page.locator('button.add-thread-post').click();
  const secondPost = page.locator('#post-1');
  await secondPost.waitFor();
  await secondPost.fill('Second thread post for reorder');
  await firstPost.click();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForFunction(
    () =>
      document.getElementById('post-0')?.value === 'Second thread post for reorder' &&
      document.getElementById('post-1')?.value === 'First thread post for reorder',
  );
  assert.equal(await firstPost.inputValue(), 'Second thread post for reorder');
  assert.equal(await secondPost.inputValue(), 'First thread post for reorder');
  await page.locator('#post-1:focus').waitFor();
  await page.keyboard.press('Alt+ArrowUp');
  await page.locator('#post-0:focus').waitFor();
  assert.equal(await firstPost.inputValue(), 'First thread post for reorder');
  await page.locator('[data-thread-post="0"] .thread-drag-handle').dragTo(
    page.locator('[data-thread-post="1"] .thread-post-heading'),
  );
  assert.equal(await secondPost.inputValue(), 'First thread post for reorder');
  await page.getByRole('button', { name: 'Delete post 2', exact: true }).click();
  await secondPost.waitFor({ state: 'detached' });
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
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await page.locator('.op-panel .op-warn').first().waitFor();
  await page
    .locator('#post-0')
    .fill(
      'Busca la luz que rebota en las fachadas. Guia practica: https://crafterstation.com/fotografia.',
    );
  // Verify Slice 13 reusable snippets, deterministic UTM builder & first-comment auto-plug
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  const snippetSelect = page.getByLabel('Reusable snippets');
  await snippetSelect.waitFor();
  await snippetSelect.selectOption('builtin-hashtags-builders');
  await button('Insert into copy').click();
  await page.getByLabel('UTM campaign').fill('fotografia urbana');
  await button('Apply UTM to active channels').click();
  await page.locator('[data-destination-chip="X"]').click();
  await page.getByRole('tab', { name: /X \/ Twitter/ }).click();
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
      (b) => /Preview (payload|batch)/.test(b.textContent) && !b.disabled,
    ),
  );
  const cover = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  const dataTransfer = await page.evaluateHandle((bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], 'drop.png', { type: 'image/png' }));
    return transfer;
  }, [...cover]);
  const tray = page.locator('[data-media-tray]');
  await tray.dispatchEvent('dragenter', { dataTransfer });
  const banner = page.locator('[data-composer-drop-banner]');
  await banner.waitFor();
  await tray.dispatchEvent('dragover', { dataTransfer });
  await tray.dispatchEvent('drop', { dataTransfer });
  await dataTransfer.dispose();
  const chip = page.locator('[data-media-chip]').filter({ hasText: 'drop.png' });
  await chip.waitFor();
  assert.equal(await banner.count(), 0, 'Drop must clear the Composer highlight');
  assert.equal(await chip.locator('small').textContent(), `image/png · ${cover.length} B`);
  await button('Remove drop.png').click();
  await chip.waitFor({ state: 'detached' });
  // Check authentic native multi-channel preview cards in Composer "Preview" mode (Dark & Light)
  await button('Preview').click();
  await page.locator('[data-preview-channel="X"]').waitFor();
  assert.equal(await page.locator('[data-destination-picker]').count(), 1, 'Composer must render one channel selector');
  assert.equal(await page.locator('.quick-channels, .op-pv-tabs').count(), 0);
  if ((await page.locator('[data-destination-chip="X"]').getAttribute('aria-pressed')) !== 'true')
    await page.locator('[data-destination-chip="X"]').click();
  await page.locator('[data-preview-channel="X"] .op-pv-verified').waitFor();
  await page.locator('[data-preview-channel="X"] .op-pv-x-actions').waitFor();
  await page
    .locator('[data-preview-channel="X"] [data-first-comment-preview="true"]')
    .waitFor();
  for (const [, channelAttr, requiredSelector] of [
    ['LinkedIn', 'LinkedIn', '.op-pv-li-actions'],
    ['Threads', 'Threads', '.op-pv-threads-actions'],
    ['Bluesky', 'Bluesky', '.op-pv-bsky-actions'],
    ['Dev.to', 'Devto', '.op-pv-editorial-footer'],
    ['Reddit', 'Reddit', '.op-pv-reddit-pills'],
  ]) {
    await page.locator('[data-channel-add]').click();
    await page.locator('[data-directory-channel="' + channelAttr + '"]').click();
    await page.locator('[data-channel-add]').click();
    const tab = page.locator('[data-composer-tab="' + channelAttr + '"]');
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    await page.locator(`[data-preview-channel="${channelAttr}"]`).waitFor();
    await page
      .locator(`[data-preview-channel="${channelAttr}"] ${requiredSelector}`)
      .waitFor();
  }
  await page.locator('[data-composer-tab="X"]').click();
  await page.locator('[data-preview-channel="X"]').waitFor();
  await page.locator('.preview-area').scrollIntoViewIfNeeded();
  await page.screenshot({
    path: join(folder, '07-preview-cards-desktop.png'),
    animations: 'disabled',
  });
  await setTheme('light');
  await assertResponsiveLayout('/ (preview light desktop)');
  await page.screenshot({
    path: join(folder, '27-preview-cards-light-desktop.png'),
    animations: 'disabled',
  });
  await setTheme('dark');
  await button('Write').click();
  {
    const tools = page.locator('[data-inspector-tools="true"]');
    if ((await tools.count()) && !(await tools.evaluate((el) => el.open))) {
      await tools.locator(':scope > summary').click();
    }
  }
  await openComposerPresets(page);
  // Verify Slice 9 campaign presets selector and local copy adapter preview
  const presetSelect = page.getByLabel('Campaign presets');
  await presetSelect.waitFor();
  await presetSelect.selectOption('builtin-distilled-brew');
  await page.getByRole('button', { name: 'Adapt copy by channel' }).click();
  await page.locator('[data-copy-adapter-preview="true"]').waitFor();
  await button('Close').click();
  // The unified selector controls which channels receive the adapted copy.
  const presetChannels = await page.locator('[data-destination-chip][aria-pressed="true"]').evaluateAll(
    (els) => els.map((el) => el.getAttribute('data-destination-chip')),
  );
  for (const channel of presetChannels) {
    if (channel !== 'X' && channel !== 'Threads') {
      await page.locator('[data-destination-chip="' + channel + '"]').click();
    }
  }
  for (const channel of ['X', 'Threads']) {
    const chip = page.locator('[data-destination-chip="' + channel + '"]');
    if (!(await chip.count())) {
      await page.locator('[data-channel-add]').click();
      await page.locator('[data-directory-channel="' + channel + '"]').click();
      await page.locator('[data-channel-add]').click();
    } else if ((await chip.getAttribute('aria-pressed')) !== 'true') {
      await chip.click();
    }
  }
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
  await button('Preview batch').click();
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
  await setTheme('light');
  await assertResponsiveLayout('/ (light desktop)');
  await page.waitForFunction(() => {
    const btn = document.querySelector('.rail-new-draft');
    if (!btn) return false;
    // The compact sidebar action must remain readable in the light theme.
    const luminance = (color) => {
      const rgb = (color.match(/[\d.]+/g) || []).slice(0, 3).map(Number).map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    };
    const style = getComputedStyle(btn);
    let background = style.backgroundColor;
    for (let el = btn.parentElement; el && (background === 'transparent' || background === 'rgba(0, 0, 0, 0)'); el = el.parentElement) {
      background = getComputedStyle(el).backgroundColor;
    }
    const fg = luminance(style.color), bg = luminance(background);
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) >= 4.5;
  });
  await shoot('22-editor-light-desktop');
  await setTheme('dark');
  await page.locator('.op-result a').click();
  await page.waitForURL('**/queue#run-' + run.id);
  const card = page.locator('#run-' + run.id);
  // Large local histories require several paginated requests before the queue renders.
  await card.waitFor({ timeout: 45000 });
  await page.getByLabel('Search previews').fill(title);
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
  assert(handoffMd.includes('Campaign Preview Handoff Checklist'));
  assert(handoffMd.includes('America/Lima'));
  assert(handoffMd.includes(title));
  await shoot('02-queue-desktop');
  await setTheme('light');
  await assertResponsiveLayout('/queue (light desktop)');
  await shoot('28-queue-light-desktop');
  await setTheme('dark');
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
  const scheduleDay = schedule.slice(0, 10);
  const event = page.getByTitle(title, { exact: true });
  if (!(await event.count())) {
    const dayCell = page.locator(`[data-calendar-day="${scheduleDay}"]`);
    if (!(await dayCell.count())) await button('Next').click();
    const moreBtn = page.locator(`[data-calendar-more="${scheduleDay}"]`);
    if (await moreBtn.count()) await moreBtn.click();
  }
  await event.first().click();
  await card.waitFor();
  await card.locator('[data-best-time-slots]').waitFor();
  await card.locator('[data-preview-channel]').first().waitFor();
  const drawerEditLink = card.locator('[data-drawer-edit-composer="true"]');
  await drawerEditLink.waitFor();
  assert.equal(
    await drawerEditLink.getAttribute('href'),
    '/?draft=' + run.draftId,
    'Calendar detail drawer must link directly to /?draft=<run.draftId>',
  );
  const quickRescheduleResp = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/v1/queue/' + run.id) &&
      r.request().method() === 'PATCH',
  );
  await card.locator('[data-quick-reschedule="plus_1h"]').click();
  assert.equal((await quickRescheduleResp).status(), 200);
  const rescheduleNotice = card.locator('[data-drawer-reschedule-notice="true"]');
  await rescheduleNotice.waitFor();
  const noticeText = (await rescheduleNotice.textContent()) || '';
  assert(
    noticeText.includes('Rescheduled') && noticeText.includes('Lima'),
    `Quick reschedule notice must confirm new Lima timestamp (got: ${noticeText})`,
  );
  assert.equal(
    await rescheduleNotice.evaluate((el) => getComputedStyle(el).fontVariantNumeric),
    'tabular-nums',
    'Reschedule confirmation notice must use tabular-nums',
  );
  assert.equal(
    new URL(page.url()).pathname,
    '/calendar',
    'Quick Lima reschedule must stay on /calendar',
  );
  await shoot('03-calendar-desktop');
  await setTheme('light');
  await assertResponsiveLayout('/calendar (light desktop)');
  await shoot('24-calendar-light-desktop');
  await setTheme('dark');
  await button('Week').click();
  await event.first().waitFor();
  await button('Agenda').click();
  await page.locator('[data-calendar-view="agenda"]').waitFor();
  await button('Today').click();
  await button('Month').click();
  await visit('/');
  assert.equal(await page.locator('[data-connect-apps-rail]').count(), 0, 'Extra empty Connect apps rail must be gone');
  assert(
    (await page.locator('.rail [data-connect-apps]').count()) >= 1,
    'Connect apps must sit in the original drafts sidebar',
  );
  await visit('/connectors');
  await page.waitForSelector('[data-connect-apps-page]');
  await page.getByRole('button', { name: /^Connectors ·/ }).click();
  assert.equal(await page.locator('.op-providers article').count(), 34);
  // Verify 3-step guided connector setup wizard on /connectors
  const wizard = page.locator('[data-setup-wizard="true"]');
  await wizard.waitFor();
  await wizard.locator('[data-wizard-pane="1"]').waitFor();
  await wizard.locator('[data-wizard-provider="composio"]').click();
  assert.equal(await wizard.getByLabel('Adapter for Composio').inputValue(), 'composio_linkedin');
  const postlyOption = wizard.locator('[data-wizard-provider="postly"]');
  await postlyOption.click();
  assert.equal(await postlyOption.getAttribute('aria-pressed'), 'true');
  await wizard.locator('[data-x-threads-note="true"]').waitFor();
  await wizard
    .getByRole('button', { name: /Continue to env checklist/ })
    .click();
  await wizard.locator('[data-wizard-pane="2"]').waitFor();
  assert(
    (await wizard.locator('[data-wizard-env-list="true"] li').count()) > 0,
    'Wizard Step 2 must render the env checklist',
  );
  const envTemplateText =
    (await wizard.locator('[data-wizard-env-template="true"]').textContent()) ||
    '';
  assert(
    envTemplateText.includes('POSTLY_API_KEY=<POSTLY_API_KEY>'),
    'Wizard Step 2 must show copyable .env.local template for selected provider',
  );
  await wizard.locator('[data-wizard-copy-env="true"]').waitFor();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await button('Copy .env.local template').click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), envTemplateText);
  await wizard
    .getByRole('button', { name: /Continue to connection check/ })
    .click();
  await wizard.locator('[data-wizard-pane="3"]').waitFor();
  const wizardProbeResp = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/v1/connectors/probe') &&
      r.request().method() === 'POST',
  );
  await wizard.locator('[data-wizard-run-probe="true"]').click();
  const wizardProbeJson = await (await wizardProbeResp).json();
  assert.equal(wizardProbeJson.liveGate, undefined);
  assert(
    wizardProbeJson.items.some((item) => item.connectorId === 'postly'),
    'Wizard Step 3 probe must check the selected provider',
  );
  await wizard.locator('[data-wizard-probe-summary="true"]').waitFor();
  const wizardComposerLink = wizard.locator('[data-wizard-open-composer="true"]');
  await wizardComposerLink.waitFor();
  assert.equal(await wizardComposerLink.getAttribute('href'), '/');
  await page.locator('[data-health-readiness="true"]').waitFor();
  const probeResponse = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/v1/connectors/probe') &&
      r.request().method() === 'POST',
  );
  await page.locator('[data-run-probe="true"]').click();
  const probeJson = await (await probeResponse).json();
  assert.equal(probeJson.liveGate, undefined);
  assert.equal(probeJson.items.length, 34);
  await page.locator('[data-probe-notice="true"]').waitFor();
  await page.locator('[data-probe-status]').first().waitFor();
  await page.locator('[data-missing-env="true"]').first().waitFor();
  await page.locator('[data-fallback-route="true"]').first().waitFor();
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
  await setTheme('light');
  await assertResponsiveLayout('/connectors (light desktop)');
  await shoot('29-connectors-light-desktop');
  await setTheme('dark');
  await button('Channels · 66').click();
  await page.locator('[data-channels-integrations="true"]').waitFor();
  assert.equal(await page.locator('[data-channel-row]').count(), 66);
  await page.getByLabel('Search channels or connectors').fill('Bluesky');
  assert.equal(await page.locator('[data-channel-row]').count(), 1);
  await visit('/analytics');
  await page.locator('.op-analytics-kpi dd').first().waitFor();
  assert.equal(await page.locator('.op-analytics-kpi dd').count(), 6);
  await page.locator('[data-analytics-chart="daily"] svg').first().waitFor();
  await page.locator('[data-analytics-chart="channels"] svg').first().waitFor();
  await page.locator('[data-analytics-chart="connectors"] svg').first().waitFor();
  await shoot('08-analytics-desktop');
  await setTheme('light');
  await assertResponsiveLayout('/analytics (light desktop)');
  await shoot('26-analytics-light-desktop');
  await setTheme('dark');
  await button('7d').click();
  await page.locator('[data-analytics-range="7d"][data-analytics-loaded-range="7d"]').waitFor();
  await button('30d').click();
  await page.locator('[data-analytics-range="30d"][data-analytics-loaded-range="30d"]').waitFor();
  await button('All').click();
  await page.locator('[data-analytics-range="all"][data-analytics-loaded-range="all"]').waitFor();
  await button('30d').click();
  await page.locator('[data-analytics-range="30d"][data-analytics-loaded-range="30d"]').waitFor();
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
  await visit('/events');
  const commands = [];
  page.on('request', (req) => {
    if (req.url() === base + '/api/v1/publications' && req.method() === 'POST') {
      commands.push(req.postDataJSON().action);
    }
  });
  await page.locator('[data-event-field="start"]').fill('2099-01-14T19:00');
  await page.locator('[data-event-field="end"]').fill('2099-01-14T21:00');
  await button('Preview event').click();
  const luma = page.locator('[data-event-target="LumaEventPage"]');
  await luma.waitFor();
  assert.deepEqual(commands, [], 'Preview must not request publication');
  assert.equal(await page.locator('[data-event-target="Partiful"] [data-publication-prepare]').count(), 0);
  const review = page.getByRole('dialog', { name: 'Confirm publish' });
  await luma.getByRole('button', { name: 'Publish' }).click();
  await review.waitFor();
  const target = await review.innerText();
  for (const label of ['Account:', 'Brand:', 'Luma']) assert(target.includes(label));
  await review.getByRole('button', { name: 'Cancel' }).click();
  assert.deepEqual(commands, ['prepare']);
  await luma.getByRole('button', { name: 'Publish' }).click();
  await review.locator('[data-publication-confirm]').click();
  const status = process.env.OPEN_PUBLISHER_MOCK_KEYS === '0' ? 'failed' : 'sent';
  await luma.locator('[data-publication-status="' + status + '"]').waitFor();
  assert.deepEqual(commands, ['prepare', 'prepare', 'confirm']);

  await visit('/settings');
  const safetyPanel = page.locator('[data-safety-audit="true"]');
  await safetyPanel.waitFor();
  await safetyPanel.locator('[data-safety-notion-invariants="true"]').waitFor();
  await safetyPanel.locator('[data-mcp-snippet="true"] pre').waitFor();
  await safetyPanel.locator('[data-safety-connectors="true"] summary').click();
  assert.equal(
    await safetyPanel.locator('[data-connector-audit]').count(),
    34,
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
    15,
    'Quick-Jump palette must list all 15 routes',
  );
  assert.deepEqual(
    (await quickJumpDialog.locator('[data-quick-jump-route]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-quick-jump-route')))).sort((a, b) => a.localeCompare(b)),
    ['/', '/agents', '/analytics', '/calendar', '/channels', '/connectors', '/events', '/formats', '/media', '/onboarding', '/providers', '/queue', '/reviews', '/settings', '/sources'],
    'Quick-Jump palette must include every app page',
  );
  await quickJumpDialog.locator('[data-quick-jump-action="load-demo"]').waitFor();
  await quickJumpDialog
    .locator('[data-quick-jump-action="safety-audit"]')
    .waitFor();
  await page.keyboard.press('Escape');
  await quickJumpDialog.waitFor({ state: 'detached' });
  // Trigger Quick-Jump via ? outside a text input -> Shortcuts tab -> Escape close
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.keyboard.press('?');
  await quickJumpDialog.waitFor();
  assert.equal(
    await quickJumpDialog.getAttribute('data-quick-jump-view'),
    'shortcuts',
    'Pressing ? outside a text input must open Quick Jump on the Shortcuts tab',
  );
  assert.equal(
    await quickJumpDialog
      .locator('[data-quick-jump-tab="shortcuts"]')
      .getAttribute('aria-selected'),
    'true',
    'Shortcuts tab must be aria-selected when opened via ?',
  );
  await quickJumpDialog.locator('[data-shortcuts-sheet="true"]').waitFor();
  for (const id of ['quick-jump', 'save', 'new-draft', 'thread-split', 'thread-reorder', 'sheet', 'close']) {
    await quickJumpDialog.locator(`[data-shortcut-row="shortcut-${id}"] kbd`).first().waitFor();
  }
  await page.keyboard.press('Tab');
  await quickJumpDialog.locator('.op-quick-jump-close:focus').waitFor();
  await page.keyboard.press('Shift+Tab');
  await quickJumpDialog.locator('[data-quick-jump-tab="shortcuts"]:focus').waitFor();
  await page.keyboard.press('ArrowLeft');
  await quickJumpDialog.locator('input:focus').waitFor();
  await page.keyboard.press('Tab');
  await quickJumpDialog.locator('[data-shortcuts-sheet="true"]').waitFor();
  await page.keyboard.press('Escape');
  await quickJumpDialog.waitFor({ state: 'detached' });
  // Reopen via ? and run safe local demo seed + cleanup
  await page.keyboard.press('?');
  await quickJumpDialog.waitFor();
  const demoSeedResp = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/v1/demo-seed') && r.request().method() === 'POST',
  );
  await quickJumpDialog.locator('[data-quick-jump-action="load-demo"]').click();
  const demoSeedJson = await (await demoSeedResp).json();
  assert.equal(demoSeedJson.dryRunOnly, undefined);
  assert.equal(demoSeedJson.liveAllowed, undefined);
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
  const mobileLightCaptures = new Map([
    ['/connectors', '30-connectors-light-mobile'],
    ['/sources', '31-sources-light-mobile'],
    ['/reviews', '32-reviews-light-mobile'],
    ['/analytics', '33-analytics-light-mobile'],
    ['/settings', '34-settings-light-mobile'],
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
    if (path === '/') {
      const pillMetrics = await page.evaluate(() => {
        const pills = Array.from(
          document.querySelectorAll('.uc-accounts .uc-account'),
        );
        const xPill = document.querySelector(
          '.uc-accounts button[data-destination-chip="X"]',
        );
        const rect = xPill ? xPill.getBoundingClientRect() : null;
        return {
          x: rect ? { width: rect.width, height: rect.height } : null,
          maxHeight: Math.max(
            0,
            ...pills.map((pill) => pill.getBoundingClientRect().height),
          ),
          allSingleLine: pills.every(
            (pill) => pill.getBoundingClientRect().height <= 40,
          ),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      assert(pillMetrics.x, 'Mobile Composer must render the X channel pill');
      assert(
        pillMetrics.x.width >= 44 && pillMetrics.x.height >= 44,
        'Mobile 390px X account must provide a 44px touch target',
      );
      assert.equal(
        pillMetrics.overflow,
        0,
        'Mobile Composer must have 0 horizontal overflow',
      );
      // Verify Slice N2-12 mobile Composer ergonomics at 390x844
      const mobileStudioBar = page.locator('[data-mobile-studio-bar="true"]');
      await mobileStudioBar.waitFor();
      assert.equal(
        await mobileStudioBar.isVisible(),
        true,
        'Mobile studio bar must be visible at 390x844',
      );
      const mobileActionBar = page.locator('[data-mobile-action-bar="true"]');
      await mobileActionBar.waitFor();
      assert.equal(
        await mobileActionBar.isVisible(),
        true,
        'Mobile sticky bottom action bar must be visible at 390x844',
      );
      const mobileBarMetrics = await page.evaluate(() => {
        const textarea = document.querySelector('#post-0, #copy');
        const taRect = textarea ? textarea.getBoundingClientRect() : null;
        const bar = document.querySelector('[data-mobile-action-bar="true"]');
        const barRect = bar ? bar.getBoundingClientRect() : null;
        const barButtons = Array.from(bar ? bar.querySelectorAll('button') : []);
        const quickstart = document.querySelector('[data-quickstart-banner="true"]');
        return {
          textareaTop: taRect ? Math.round(taRect.top) : null,
          textareaBottom: taRect ? Math.round(taRect.bottom) : null,
          actionBarTop: barRect ? Math.round(barRect.top) : null,
          minActionBtnHeight: Math.min(
            ...barButtons.map((b) => Math.round(b.getBoundingClientRect().height)),
          ),
          quickstartMobileExpanded: quickstart?.getAttribute('data-mobile-expanded'),
          quickstartStepCount: quickstart
            ? quickstart.querySelectorAll('[data-quickstart-step]').length
            : 0,
        };
      });
      assert.equal(
        mobileBarMetrics.quickstartMobileExpanded,
        'false',
        'Publishing guide must collapse to a slim row by default on 390x844 mobile',
      );
      assert.equal(
        mobileBarMetrics.quickstartStepCount,
        4,
        'All 4 Publishing quickstart steps must remain in the DOM on mobile',
      );
      assert(
        mobileBarMetrics.textareaTop !== null &&
          mobileBarMetrics.actionBarTop !== null &&
          mobileBarMetrics.textareaTop < mobileBarMetrics.actionBarTop - 80,
        `Mobile 390x844 writing textarea must be clearly visible above the sticky bottom bar (textareaTop=${mobileBarMetrics.textareaTop}, actionBarTop=${mobileBarMetrics.actionBarTop})`,
      );
      assert(
        mobileBarMetrics.minActionBtnHeight >= 44,
        `Mobile sticky bottom action bar buttons must have >=44px touch targets (got ${mobileBarMetrics.minActionBtnHeight}px)`,
      );
      // Verify destination controls on narrow mobile screens.
      const destinationViewport = page.viewportSize();
      try {
        for (const width of [320, 360, 390]) {
          await page.setViewportSize({ ...destinationViewport, width });
          const destinations = page.locator('[data-destination-picker="true"]').first();
          await destinations.waitFor();
          const metrics = await destinations.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const controls = [...el.querySelectorAll('button, select, a')]
              .filter((control) => {
                const rect = control.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0;
              })
              .map((control) => {
                const rect = control.getBoundingClientRect();
                const style = getComputedStyle(control);
                return {
                  name: (control.innerText || control.getAttribute('aria-label') || control.tagName).trim(),
                  width: rect.width,
                  height: rect.height,
                  fontSize: parseFloat(style.fontSize),
                  inside: rect.left >= box.left - 1 && rect.right <= box.right + 1,
                  clipped: control.scrollWidth > control.clientWidth + 1,
                };
              });
            return {
              overflow: document.documentElement.scrollWidth - window.innerWidth,
              pickerOverflow: el.scrollWidth - el.clientWidth,
              controls,
            };
          });
          assert(metrics.controls.length > 0, 'Destination controls must be visible');
          assert(metrics.overflow <= 0, 'Mobile destination page overflow at ' + width + 'px');
          assert(metrics.pickerOverflow <= 1, 'Destination picker overflow at ' + width + 'px');
          for (const control of metrics.controls) {
            const detail = width + 'px: ' + JSON.stringify(control);
            assert(control.width >= 43.9 && control.height >= 43.9, 'Destination touch target below 44px at ' + detail);
            assert(control.fontSize >= 13, 'Destination control text too small at ' + detail);
            assert(control.inside && !control.clipped, 'Destination control clipped at ' + detail);
          }
        }
      } finally {
        await page.setViewportSize(destinationViewport);
      }

      // Verify Mobile Drafts sheet open + Escape close
      await page.locator('[data-mobile-drafts-toggle="true"]').click();
      const draftsSheet = page.locator('[data-mobile-drafts-sheet="true"]');
      await draftsSheet.waitFor();
      await page.keyboard.press('Escape');
      await draftsSheet.waitFor({ state: 'detached' });
    }
    const shotName = mobileCaptures.get(path);
    if (shotName) await shoot(shotName);
    if (path === '/') {
      await setTheme('light');
      await assertResponsiveLayout('/ (light mobile)');
      await shoot('23-editor-light-mobile');
      await setTheme('dark');
    }
    if (path === '/calendar') {
      await setTheme('light');
      await assertResponsiveLayout('/calendar (light mobile)');
      await shoot('25-calendar-light-mobile');
      await setTheme('dark');
      await checkWindowSuggestion();
    }
    const mobileLightShot = mobileLightCaptures.get(path);
    if (mobileLightShot) {
      await setTheme('light');
      await assertResponsiveLayout(`${path} (light mobile)`);
      await shoot(mobileLightShot);
      await setTheme('dark');
    }
  }
  await visit('/?draft=' + run.draftId);
  assert.equal(
    await page.getByLabel('Variant group for new file').isVisible(),
    false,
    'Variant group must be hidden behind Media Options by default',
  );
  await page.locator('[data-media-options="true"] > summary').click();
  await page.getByLabel('Variant group for new file').fill('cover');
  await page.locator('[data-media-options="true"] > summary').click();
  await page
    .getByLabel('Add image, video or audio')
    .setInputFiles({
      name: 'cover.png',
      mimeType: 'image/png',
      buffer: cover,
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
  // Run 32: read-only channel formats and limits.
  await page.setViewportSize(desktop);
  await visit('/connectors');
  await page.getByRole('button', { name: /^Channels ·/ }).click();
  await page.locator('[data-formats-link="true"]').click();
  await page.waitForURL(/\/formats$/);
  const formatsPage = page.locator('[data-formats-page="true"]');
  await formatsPage.waitFor();
  const formatChannels = formatsPage.locator('[data-formats-channel]');
  const totalFormatChannels = await formatChannels.count();
  assert.equal(totalFormatChannels, 66, 'Formats page lists every catalog channel');
  assert.equal(
    await formatsPage.locator('[data-formats-channel] input, [data-formats-channel] textarea, [data-formats-channel] select, [data-formats-channel] [contenteditable="true"]').count(),
    0,
    'Format data is read-only',
  );
  const xStandard = formatsPage.locator('[data-formats-channel="X"] [data-format="standard"] [data-format-limit="chars"]');
  assert((await xStandard.innerText()).includes('280'));
  assert.equal(await xStandard.locator('a').getAttribute('href'), 'https://docs.x.com/fundamentals/counting-characters');
  assert.equal(await xStandard.locator('time').getAttribute('datetime'), '2026-12-30');
  const evidenceCheck = await formatsPage.evaluate(() => {
    const values = [...document.querySelectorAll('[data-formats-page] [data-format-limit]')];
    return {
      count: values.length,
      missingDate: values.filter((v) => !v.querySelector('time[datetime]')).length,
      missingEvidence: values.filter((v) => {
        const unknown = v.querySelector('.formats-value-main [data-format-unknown]');
        if (v.querySelector('[data-format-na]')) return !v.querySelector('a[href^="https://"]');
        return unknown ? unknown.textContent !== 'no hallado' : !v.querySelector('a[href^="https://"]');
      }).length,
    };
  });
  assert(evidenceCheck.count > 0);
  assert.equal(evidenceCheck.missingDate, 0, 'Every format limit shows its check date');
  assert.equal(evidenceCheck.missingEvidence, 0, 'Every format limit has a source or an unknown badge');

  assert.equal(await xStandard.locator('time').isVisible(), false, 'Repeated check dates are hidden by default');
  await formatsPage.locator('[data-formats-details="true"]').check();
  assert.equal(await xStandard.locator('time').isVisible(), true, 'Verification details can be shown');
  await formatsPage.locator('[data-formats-details="true"]').uncheck();
  const dataFilter = formatsPage.locator('[data-formats-data-filter="true"]');
  await dataFilter.selectOption('chars');
  await formatsPage.locator('[data-formats-channel="Medium"]').waitFor();
  assert.equal(await formatsPage.locator('[data-formats-channel="X"] [data-format="standard"]').count(), 0);
  assert.equal(await formatsPage.locator('[data-format-limit="chars"]').count(), await formatsPage.locator('[data-format-limit="chars"][data-format-state="unknown"]').count());
  await dataFilter.selectOption('duration');
  assert.equal(await formatsPage.locator('[data-formats-channel="TikTok"] [data-format="photo"]').count(), 0);
  await formatsPage.getByRole('button', { name: 'Clear filters', exact: true }).click();
  assert.equal(await formatsPage.locator('[data-formats-channel="TikTok"] [data-format="photo"] [data-format-limit="duration"]').getAttribute('data-format-state'), 'na');
  const formatsSearch = formatsPage.locator('[data-formats-search="true"]');
  await formatsSearch.fill('Facebook');
  await page.waitForFunction(() => document.querySelectorAll('[data-formats-channel]').length === 1);
  assert.equal(await formatChannels.getAttribute('data-formats-channel'), 'Facebook');
  assert.equal(await formatChannels.locator('[data-format-limit="chars"] [data-format-kind-badge="consensus"]').innerText(), 'Consensus');
  assert.ok((await formatChannels.locator('[data-format-limit="chars"]').first().innerText()).includes('63,206'));
  await formatsSearch.fill('no-such-channel-zzzz');
  await formatsPage.locator('[data-formats-empty="true"]').waitFor();
  await formatsPage.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await formatsPage.locator('[data-formats-channel-filter="true"]').selectOption('Bluesky');
  await page.waitForFunction(() => document.querySelector('[data-formats-count]')?.getAttribute('data-formats-count') === '1');
  assert.equal(await formatChannels.getAttribute('data-formats-channel'), 'Bluesky');
  assert.equal(await formatChannels.locator('[data-format="post"] [data-format-limit="media"] a').getAttribute('href'), 'https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/embed/images.json');
  await formatsPage.getByRole('button', { name: 'Clear filters', exact: true }).click();

  await page.keyboard.press('Control+k');
  const formatsPalette = page.locator('[data-quick-jump-dialog="true"]');
  await formatsPalette.waitFor();
  await formatsPalette.locator('[data-quick-jump-route="/formats"]').waitFor();
  await page.keyboard.press('Escape');
  await formatsPalette.waitFor({ state: 'detached' });

  await assertResponsiveLayout('/formats (desktop)');
  await page.setViewportSize(mobile);
  await visit('/formats');
  await formatsPage.locator('[data-formats-channel="X"]').waitFor();
  await page.setViewportSize(desktop);

  assert.deepEqual(errors, []);
  console.log('9 routes, 2 viewports, 30 screenshots (dark + light), 0 errors.', folder);
} finally {
  await browser.close();
}
