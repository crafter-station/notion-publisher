export async function chooseComposerChannels(page, channels) {
  const chips = await page.locator('[data-destination-chip]').evaluateAll((els) => els.map((el) => el.getAttribute('data-destination-chip')));
  for (const channel of channels) {
    const chip = page.locator('[data-destination-chip="' + channel + '"]');
    if (!(await chip.count())) {
      await page.locator('[data-channel-add]').click();
      const item = page.locator('[data-directory-channel="' + channel + '"]');
      if ((await item.getAttribute('aria-pressed')) !== 'true') await item.click();
      await page.locator('[data-channel-add]').click();
    } else if ((await chip.getAttribute('aria-pressed')) !== 'true') {
      await chip.click();
    }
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

// #182: per-channel copy tabs live in a compact menu in the first post's brand
// header. Items stay mounted (hidden) while it is closed; open it when needed.
export async function openComposerCopyMenu(page) {
  const trigger = page.locator('[data-composer-copy-menu="true"]');
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
}

export async function selectComposerCopy(page, channel) {
  await openComposerCopyMenu(page);
  await page.locator('[data-composer-tab="' + channel + '"]').click();
}
