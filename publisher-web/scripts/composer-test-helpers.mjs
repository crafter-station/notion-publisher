async function pickChannelAccount(page, channel) {
  const account = page.locator('[data-account-option][data-account-channel="' + channel + '"]:not([disabled])').first();
  if (await account.count()) {
    await account.click();
    return;
  }
  const catalog = page.locator('[data-catalog-channel="' + channel + '"]').first();
  if (await catalog.count()) await catalog.click();
}

export async function chooseComposerChannels(page, channels) {
  const chips = await page.locator('[data-destination-chip]').evaluateAll((els) => els.map((el) => el.getAttribute('data-destination-chip')));
  for (const channel of channels) {
    const chip = page.locator('[data-destination-chip="' + channel + '"]');
    if ((await chip.count()) && (await chip.getAttribute('aria-pressed')) === 'true') continue;
    if (await chip.count()) {
      await chip.click();
      await pickChannelAccount(page, channel);
      await page.locator('[data-destination-chip="' + channel + '"][aria-pressed="true"]').waitFor();
      continue;
    }
    await page.locator('[data-channel-add]').click();
    const item = page.locator('[data-directory-channel="' + channel + '"]').first();
    if ((await item.getAttribute('aria-pressed')) !== 'true') await item.click();
    await page.locator('[data-channel-add]').click();
  }
  return chips;
}

export async function openComposerPresets(page) {
  await page.locator('[data-presets-panel="true"]').evaluate((el) => {
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS') parent.open = true;
    }
  });
}

// Development servers can keep connections open after the document has loaded.
// Subsequent test steps still wait for the elements and data they verify.
export function installLoadedNavigation(page) {
  for (const method of ['goto', 'reload']) {
    const original = page[method].bind(page);
    page[method] = async (...args) => {
      const index = method === 'goto' ? 1 : 0;
      const options = args[index];
      if (options?.waitUntil !== 'networkidle') return original(...args);
      args[index] = { ...options, waitUntil: 'load' };
      const response = await original(...args);
      try {
        await page.waitForLoadState('networkidle', { timeout: 5000 });
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
      }
      return response;
    };
  }
}

// #184: the selected channels in the topbar are the copy tabs (they replaced
// the #182 copy menu). Clicking a selected channel shows its version; clicking
// it again does not remove it. 'original' means the primary channel's tab.
export async function selectComposerCopy(page, channel) {
  const tab = channel === 'original'
    ? page.locator('[data-composer-tab][data-sync-state="primary"]')
    : page.locator('[data-composer-tab="' + channel + '"]');
  await tab.click();
  if (channel !== 'original') await page.locator('[data-composer-tab="' + channel + '"][data-active-channel="true"]').waitFor();
}

// Removes a selected channel through the remove control on its active tab.
export async function removeComposerChannel(page, channel) {
  const chip = page.locator('[data-destination-chip="' + channel + '"]');
  if ((await chip.getAttribute('aria-pressed')) !== 'true') return;
  await selectComposerCopy(page, channel);
  await page.locator('[data-channel-remove="' + channel + '"]').click();
  await page.locator('[data-destination-chip="' + channel + '"][aria-pressed="false"]').waitFor();
}
