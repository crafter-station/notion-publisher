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
