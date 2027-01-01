import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';
import { verifyIsolation } from './test-server.mjs';

if (process.env.OPEN_PUBLISHER_TEST_DIR) {
  await verifyIsolation(base, process.env);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    timezoneId: 'America/Lima',
  });
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);

  const consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  await page.goto(base + '/signin-with-chatgpt?return_to=/', {
    waitUntil: 'load',
  });
  await page.locator('.op-nav').waitFor();
  await page.locator('.rail').waitFor();
  await page.locator('.publisher[data-sidebar-hydrated="true"]').waitFor();

  // --- Bug 2: No duplicate navbar brand switcher ---
  assert.equal(
    await page.locator('.op-nav [data-brand-switcher]').count(),
    0,
    'Navbar must not render a duplicate brand switcher',
  );
  assert.equal(
    await page.locator('.rail [data-brand-switcher]').count(),
    1,
    'Sidebar must keep the single brand switcher at top-left',
  );

  // --- Bug 1: Single toggle button, collapse/expand without overlay, persistence, no flash, Cmd+B/Ctrl+B, Shortcuts ---
  const toggles = page.locator('[data-sidebar-toggle="true"]');
  assert.equal(await toggles.count(), 1, 'Exactly one sidebar toggle button must exist');
  assert.equal(
    await page.locator('.rail button[aria-label="Collapse sidebar"]').count(),
    0,
    'Duplicate rail collapse button must be removed',
  );

  const railBoxOpen = await page.locator('.rail').boundingBox();
  const deskBoxOpen = await page.locator('.desk').boundingBox();
  assert.ok(railBoxOpen && railBoxOpen.width >= 240 && railBoxOpen.width <= 270, 'Expanded sidebar has expected rail width');
  assert.ok(deskBoxOpen && deskBoxOpen.x >= railBoxOpen.x + railBoxOpen.width - 2, 'Desk sits cleanly beside expanded sidebar');

  // Collapse via button in Write mode
  await toggles.click();
  await page.locator('.publisher[data-sidebar-collapsed="true"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), false, 'Collapsed sidebar must hide .rail without overlaying editor');
  const deskBoxCollapsed = await page.locator('.desk').boundingBox();
  const toggleBoxCollapsed = await toggles.boundingBox();
  assert.ok(deskBoxCollapsed && deskBoxCollapsed.x <= 2 && deskBoxCollapsed.width >= 1400, 'Editor expands to full width when collapsed');
  assert.ok(toggleBoxCollapsed && toggleBoxCollapsed.x < 100, 'Toggle button must stay on the left, never jump to far right');
  assert.equal(
    await page.evaluate(() => localStorage.getItem('open-publisher:sidebar-collapsed')),
    '1',
    'Collapsed state must persist in localStorage',
  );

  // Reload while collapsed: must stay collapsed with zero flash of .rail or "All brands"
  await page.addInitScript(() => {
    window.__railFlashedVisible = false;
    const observer = new MutationObserver(() => {
      const rail = document.querySelector('.rail');
      if (rail && getComputedStyle(rail).display !== 'none') {
        window.__railFlashedVisible = true;
      }
    });
    observer.observe(document, { childList: true, subtree: true, attributes: true });
  });
  await page.reload({ waitUntil: 'load' });
  await page.locator('.publisher[data-sidebar-hydrated="true"][data-sidebar-collapsed="true"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), false, 'Collapsed state must persist across reload');
  assert.equal(
    await page.evaluate(() => window.__railFlashedVisible),
    false,
    'Sidebar (and All brands) must not flash visible on reload when collapsed',
  );

  // Expand back via toggle button
  await toggles.click();
  await page.locator('.publisher[data-sidebar-collapsed="false"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), true, 'Toggle button must reliably re-expand sidebar');
  assert.equal(
    await page.evaluate(() => localStorage.getItem('open-publisher:sidebar-collapsed')),
    null,
    'Re-expanding sidebar clears collapsed key in localStorage',
  );

  // Keyboard shortcut Ctrl+B / Meta+B in Write mode
  await page.keyboard.press('Control+b');
  await page.locator('.publisher[data-sidebar-collapsed="true"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), false, 'Ctrl+B collapses sidebar in Write mode');
  await page.keyboard.press('Meta+b');
  await page.locator('.publisher[data-sidebar-collapsed="false"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), true, 'Cmd+B expands sidebar in Write mode');

  // Shortcuts dialog lists Cmd+B / Ctrl+B
  await page.locator('header.op-nav').click({ position: { x: 20, y: 10 } });
  await page.keyboard.press('Shift+?');
  const shortcutsSheet = page.locator('[data-shortcuts-sheet="true"]');
  if (!(await shortcutsSheet.isVisible().catch(() => false))) {
    await page.locator('[data-quick-jump-trigger="true"]').click();
    await page.locator('[data-quick-jump-tab="shortcuts"]').click();
  }
  await shortcutsSheet.waitFor();
  const sidebarShortcutRow = shortcutsSheet.locator('[data-shortcut-row="shortcut-toggle-sidebar"]');
  await sidebarShortcutRow.waitFor();
  const shortcutText = await sidebarShortcutRow.innerText();
  assert.ok(shortcutText.includes('⌘B') && shortcutText.includes('Ctrl+B'), `Shortcuts sheet must list Cmd+B and Ctrl+B (got: ${shortcutText})`);
  await page.keyboard.press('Escape');
  await shortcutsSheet.waitFor({ state: 'detached' });

  // --- Bug 3: Navbar More menu visibility, z-index, outside click, Escape ---
  const moreBtn = page.locator('.op-nav-more-btn');
  await moreBtn.click();
  const moreMenu = page.locator('[data-nav-more-menu="true"]');
  await moreMenu.waitFor({ state: 'visible' });
  const moreBox = await moreMenu.boundingBox();
  assert.ok(moreBox && moreBox.width >= 200 && moreBox.height >= 160, 'More menu must render visibly with real dimensions');
  assert.ok(moreBox.y >= 44 && moreBox.x >= 0 && moreBox.x + moreBox.width <= 1440, 'More menu must sit cleanly below navbar inside viewport');

  for (const label of ['Media', 'Channels & integrations', 'Agents & Integrations', 'Sources', 'Reviews', 'Settings']) {
    const item = moreMenu.getByRole('menuitem', { name: label, exact: true });
    await item.waitFor({ state: 'visible' });
  }
  // Confirm top-most hit-test at center of first menuitem actually hits the menu (not covered by lower z-index)
  const hitInMenu = await moreMenu.evaluate((el) => {
    const first = el.querySelector('a[role="menuitem"]');
    if (!first) return false;
    const rect = first.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return Boolean(hit && el.contains(hit));
  });
  assert.equal(hitInMenu, true, 'More menu items must sit visually above page content');

  // Escape closes More menu
  await page.keyboard.press('Escape');
  await moreMenu.waitFor({ state: 'detached' });

  // Outside click closes More menu
  await moreBtn.click();
  await moreMenu.waitFor({ state: 'visible' });
  await page.mouse.click(700, 500);
  await moreMenu.waitFor({ state: 'detached' });

  // --- Bug 4: Channels link -> /connectors & distinct icons for Channels vs Agents ---
  const railModeTrigger = page.locator('.rail .mode-trigger');
  await railModeTrigger.click();
  const modeMenu = page.locator('.mode-menu[data-open]');
  await modeMenu.waitFor({ state: 'visible' });

  const channelsLink = modeMenu.locator('[data-mode-link="channels"]');
  const agentsLink = modeMenu.locator('[data-mode-link="agents"]');
  assert.equal(await channelsLink.getAttribute('href'), '/connectors', 'Channels and integrations must link to /connectors');
  assert.equal(await agentsLink.getAttribute('href'), '/agents', 'Agents & Integrations must link to /agents');

  const channelsSvg = await modeMenu.locator('[data-mode-icon="channels"]').innerHTML();
  const agentsSvg = await modeMenu.locator('[data-mode-icon="agents"]').innerHTML();
  assert.notEqual(channelsSvg, agentsSvg, 'Channels and Agents menu items must have distinct icons');

  // Bug 6 check in Write mode: mode menu must stay within sidebar width
  const railRectWrite = await page.locator('.rail').boundingBox();
  const modeMenuRectWrite = await modeMenu.boundingBox();
  assert.ok(
    railRectWrite &&
      modeMenuRectWrite &&
      modeMenuRectWrite.x + modeMenuRectWrite.width <= railRectWrite.x + railRectWrite.width + 1,
    `Mode menu must not overflow sidebar in Write mode (menu right=${modeMenuRectWrite ? modeMenuRectWrite.x + modeMenuRectWrite.width : 'none'}, rail right=${railRectWrite ? railRectWrite.x + railRectWrite.width : 0})`,
  );

  // Switch to Plan mode (Bug 6 alignment + dropdown containment + Bug 1 toggle/Cmd+B in Plan mode)
  await modeMenu.getByRole('menuitem', { name: /Plan/ }).click();
  await page.locator('.mode-menu').waitFor({ state: 'detached' });
  await page.locator('#plan-heading').waitFor();
  const planAlign = await page.evaluate(() => {
    const trigger = document.querySelector('.rail .bs-trigger');
    const context = document.querySelector('.rail .mode-rail-context');
    if (!trigger || !context) return null;
    const tRect = trigger.getBoundingClientRect();
    const cRect = context.getBoundingClientRect();
    const tPad = parseFloat(getComputedStyle(trigger).paddingLeft);
    const cPad = parseFloat(getComputedStyle(context).paddingLeft);
    return {
      triggerTextLeft: Math.round(tRect.left + tPad),
      contextTextLeft: Math.round(cRect.left + cPad),
    };
  });
  assert.ok(planAlign && Math.abs(planAlign.triggerTextLeft - planAlign.contextTextLeft) <= 2, `Plan mode sidebar text must align with brand switcher (${JSON.stringify(planAlign)})`);

  await railModeTrigger.click();
  await modeMenu.waitFor({ state: 'visible' });
  const railRectPlan = await page.locator('.rail').boundingBox();
  const modeMenuRectPlan = await modeMenu.boundingBox();
  assert.ok(
    railRectPlan && modeMenuRectPlan && modeMenuRectPlan.x + modeMenuRectPlan.width <= railRectPlan.x + railRectPlan.width + 1,
    'Mode dropdown must stay within sidebar width in Plan mode',
  );
  await page.keyboard.press('Escape');
  await page.locator('.mode-menu').waitFor({ state: 'detached' });

  // Toggle collapse/expand in Plan mode (button + Ctrl+B)
  await toggles.click();
  await page.locator('.publisher[data-sidebar-collapsed="true"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), false, 'Sidebar collapses cleanly in Plan mode');
  await page.keyboard.press('Control+b');
  await page.locator('.publisher[data-sidebar-collapsed="false"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), true, 'Ctrl+B expands sidebar in Plan mode');

  // Switch to Analyze mode (Bug 6 alignment + dropdown containment + Bug 1 toggle/Cmd+B in Analyze mode)
  await railModeTrigger.click();
  await modeMenu.waitFor({ state: 'visible' });
  await modeMenu.getByRole('menuitem', { name: /Analyze/ }).click();
  await page.locator('.mode-menu').waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: 'Analyze' }).waitFor();

  const analyzeAlign = await page.evaluate(() => {
    const trigger = document.querySelector('.rail .bs-trigger');
    const context = document.querySelector('.rail .mode-rail-context');
    if (!trigger || !context) return null;
    const tRect = trigger.getBoundingClientRect();
    const cRect = context.getBoundingClientRect();
    const tPad = parseFloat(getComputedStyle(trigger).paddingLeft);
    const cPad = parseFloat(getComputedStyle(context).paddingLeft);
    return {
      triggerTextLeft: Math.round(tRect.left + tPad),
      contextTextLeft: Math.round(cRect.left + cPad),
    };
  });
  assert.ok(analyzeAlign && Math.abs(analyzeAlign.triggerTextLeft - analyzeAlign.contextTextLeft) <= 2, `Analyze mode sidebar text must align with brand switcher (${JSON.stringify(analyzeAlign)})`);

  await railModeTrigger.click();
  await modeMenu.waitFor({ state: 'visible' });
  const railRectAnalyze = await page.locator('.rail').boundingBox();
  const modeMenuRectAnalyze = await modeMenu.boundingBox();
  assert.ok(
    railRectAnalyze && modeMenuRectAnalyze && modeMenuRectAnalyze.x + modeMenuRectAnalyze.width <= railRectAnalyze.x + railRectAnalyze.width + 1,
    'Mode dropdown must stay within sidebar width in Analyze mode',
  );
  await page.keyboard.press('Escape');
  await page.locator('.mode-menu').waitFor({ state: 'detached' });

  await toggles.click();
  await page.locator('.publisher[data-sidebar-collapsed="true"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), false, 'Sidebar collapses cleanly in Analyze mode');
  await toggles.click();
  await page.locator('.publisher[data-sidebar-collapsed="false"]').waitFor();
  assert.equal(await page.locator('.rail').isVisible(), true, 'Sidebar expands cleanly in Analyze mode');

  // Switch back to Write mode and click Channels and integrations to verify real navigation to /connectors
  await railModeTrigger.click();
  await modeMenu.waitFor({ state: 'visible' });
  await modeMenu.getByRole('menuitem', { name: /Write/ }).click();
  await page.locator('.mode-menu').waitFor({ state: 'detached' });

  // --- Bug 5: Responsive checks at 1040px, 780px, 740px, and 390px ---
  for (const vp of [
    { width: 1040, height: 800 },
    { width: 780, height: 760 },
    { width: 740, height: 680 },
  ]) {
    await page.setViewportSize(vp);
    const metrics = await page.evaluate(() => {
      const nav = document.querySelector('.op-nav');
      const innerNav = nav?.querySelector('nav');
      const brand = nav?.querySelector('.op-brand');
      const logoSvg = brand?.querySelector('svg');
      const connect = document.querySelector('.rail [data-connect-apps]');
      const navRect = nav?.getBoundingClientRect();
      const logoRect = logoSvg?.getBoundingClientRect();
      const connectRect = connect?.getBoundingClientRect();
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        navHeight: navRect ? Math.round(navRect.height) : 0,
        navOverflow: innerNav ? innerNav.scrollWidth - innerNav.clientWidth : 0,
        logoVisible: Boolean(logoSvg && getComputedStyle(logoSvg).display !== 'none' && logoRect && logoRect.width >= 18 && logoRect.height >= 18),
        connectVisible: Boolean(connectRect && connectRect.height >= 32 && connectRect.bottom <= window.innerHeight + 1),
        connectBottom: connectRect ? Math.round(connectRect.bottom) : null,
      };
    });
    assert.ok(metrics.logoVisible, `Navbar logo SVG must stay visible at ${vp.width}x${vp.height}`);
    assert.ok(metrics.navHeight <= 56, `Navbar must stay single-line at ${vp.width}px (got height=${metrics.navHeight})`);
    assert.equal(metrics.navOverflow, 0, `Navbar must not horizontally clip links at ${vp.width}px`);
    assert.ok(metrics.scrollWidth <= metrics.innerWidth, `No horizontal overflow at ${vp.width}px (${metrics.scrollWidth} > ${metrics.innerWidth})`);
    assert.ok(metrics.connectVisible, `Connect apps must not be clipped at sidebar bottom at ${vp.width}x${vp.height} (bottom=${metrics.connectBottom}, vh=${metrics.innerHeight})`);
  }

  // Mobile 390px check
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileMetrics = await page.evaluate(() => {
    const nav = document.querySelector('.op-nav');
    const innerNav = nav?.querySelector('nav');
    const logoSvg = nav?.querySelector('.op-brand svg');
    const logoRect = logoSvg?.getBoundingClientRect();
    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      navOverflow: innerNav ? innerNav.scrollWidth - innerNav.clientWidth : 0,
      logoVisible: Boolean(logoSvg && getComputedStyle(logoSvg).display !== 'none' && logoRect && logoRect.width >= 18),
    };
  });
  assert.ok(mobileMetrics.logoVisible, 'Navbar logo SVG must stay visible on mobile 390px');
  assert.equal(mobileMetrics.navOverflow, 0, 'Navbar must not clip links on mobile 390px');
  assert.ok(mobileMetrics.scrollWidth <= mobileMetrics.innerWidth, 'No horizontal overflow on mobile 390px');

  // Click Channels and integrations from Write-mode dropdown -> navigates to /connectors
  await page.setViewportSize({ width: 1440, height: 900 });
  await railModeTrigger.click();
  await modeMenu.waitFor({ state: 'visible' });
  await modeMenu.locator('[data-mode-link="channels"]').click();
  await page.waitForURL('**/connectors');
  assert.equal(new URL(page.url()).pathname, '/connectors', 'Clicking Channels and integrations must navigate to /connectors');

  assert.equal(consoleErrors.length, 0, `Unexpected page errors: ${consoleErrors.join('; ')}`);
  console.log('PASS check-sidebar-navbar-e2e: all 6 Issue #164 bugfixes verified in Chromium.');
} finally {
  await browser.close();
}
