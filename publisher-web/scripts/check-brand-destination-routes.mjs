import { selectComposerCopy } from './composer-test-helpers.mjs';
// Run 33 browser regression: every destination detail matches its brand route chip.
import assert from 'node:assert/strict';

export async function checkBrandDestinationRoutes({ browser, base, shots = '', baseUrlSuffix = '' }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const created = [];
  try {
    await page.goto(base + '/signin-with-chatgpt?return_to=/');
    const call = async (method, path, body) => {
      const res = await page.request.fetch(base + '/api/v1/' + path, {
        method,
        headers: { origin: base },
        ...(body === undefined ? {} : { data: body }),
      });
      return { status: res.status(), data: await res.json() };
    };
    const brands = (await call('GET', 'brands')).data.brands;
    const results = {};
    for (const name of ['TheVeller', 'DistilledBrew']) {
      const brand = brands.find((b) => b.name === name);
      assert(brand, name + ' exists');
      const made = await call('POST', 'drafts', {
        title: name + ' route consistency ' + Date.now().toString(36),
        body: 'Brand route consistency check.',
        versions: {},
      });
      assert([200, 201].includes(made.status));
      const draftId = made.data.draft?.id || made.data.id;
      created.push(draftId);
      assert.equal((await call('PUT', 'drafts/' + draftId + '/brand', { brandId: brand.id })).status, 200);
      await page.goto(base + '/?draft=' + draftId, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        (id) => document.querySelector('[data-draft-brand-select]')?.value === id,
        brand.id,
      );
      await page.waitForTimeout(1500);

      const check = async (expectedBrand, channel) => {
        await selectComposerCopy(page, '' + channel + '');
        await page.locator('[data-destination-row="' + channel + '"] .uc-route-details').evaluate((el) => { el.open = true; });
        const mapped = expectedBrand.routes.find((r) => r.channel === channel);
        const detail = page.locator('[data-destination-route="' + channel + '"]');
        const chip = page.locator('[data-destination-instance-route="' + channel + '"]');
        await detail.waitFor();
        if (mapped) {
          const expectedChip = 'via ' + mapped.providerLabel + ' · ' + expectedBrand.name;
          await page.waitForFunction(
            ({ channel, expectedChip }) => document.querySelector('[data-destination-instance-route="' + channel + '"]')?.textContent?.trim() === expectedChip,
            { channel, expectedChip },
          );
          const text = await detail.innerText();
          assert(text === expectedChip, channel + ': ' + text);
          const routeDetails = await page.locator('[data-destination-row="' + channel + '"] .uc-route-details > div').innerText();
          assert.equal((await chip.innerText()).trim(), expectedChip);
          assert.equal(await detail.getAttribute('data-route-provider'), mapped.providerLabel);
          if (channel === 'LinkedIn' && mapped.providerLabel === 'Postly') {
            assert(routeDetails.includes('Postly supports LinkedIn post'), channel + ': ' + routeDetails);
          }
          if (channel === 'dailydev' && mapped.providerLabel === 'Postly') {
            assert(routeDetails.includes('Unverified'), channel + ': ' + routeDetails);
          }
          if (mapped.providerLabel !== 'Postiz') assert(!text.includes('Postiz'), channel + ': ' + text);
          return { detail: text, chip: await chip.innerText() };
        }
        await page.waitForFunction(
          (channel) => document.querySelector('[data-destination-route="' + channel + '"]')?.textContent?.startsWith('Manual handoff'),
          channel,
        );
        assert.equal(await chip.count(), 0, 'unmapped channel must not show another account');
        return { detail: await detail.innerText(), chip: null };
      };

      const channels = [...new Set(['LinkedIn', 'X', ...brand.routes.map((r) => r.channel), 'HackerNews'])];
      await page.locator('[data-channel-add]').click();
      for (const channel of channels) {
        const option = page.locator('[data-directory-channel="' + channel + '"]').first();
        if ((await option.getAttribute('aria-pressed')) !== 'true') await option.click();
        await page.locator('[data-composer-tab="' + channel + '"]').waitFor({ state: 'attached' });
      }
      await page.locator('[data-channel-add]').click();

      results[name] = {};
      for (const channel of channels) {
        results[name][channel] = await check(brand, channel);
        const fits = await page.locator('[data-destination-row="' + channel + '"]').evaluate((row) => {
          const picker = row.closest('.writing-area').getBoundingClientRect();
          return [...row.querySelectorAll('[data-destination-route], [data-destination-instance-route]')].every((item) => {
            const box = item.getBoundingClientRect();
            return box.left >= picker.left - 1 && box.right <= picker.right + 1;
          });
        });
        assert(fits, channel + ' route details and chip must fit inside the destination picker');
      }

      {
        const tools = page.locator('[data-inspector-tools="true"]');
        const wasOpen = await tools.evaluate((el) => el.open);
        if (!wasOpen) await tools.locator(':scope > summary').click();
        const panel = page.locator('[data-publication-panel="true"]');
        const targets = await panel.locator('[data-publish-targets]').innerText();
        const published = targets.replace(/^Publishing to\s*/, '').split(', ').map((label) => label.trim());
        for (const [channel, label] of [['X', 'X / Twitter'], ['LinkedIn', 'LinkedIn'], ['Facebook', 'Facebook']]) {
          assert.equal(published.includes(label), channels.includes(channel), name + ': publishing target ' + label + ' matches the selected channels: ' + targets);
        }
        if (!wasOpen) await tools.locator(':scope > summary').click();
      }

      if (shots) {
        const picker = page.locator('[data-destination-picker]');
        await picker.scrollIntoViewIfNeeded();
        await picker.screenshot({ path: shots + '/brand-routes-' + name.toLowerCase() + baseUrlSuffix + '.png' });
        for (const channel of channels) {
          await page.locator('[data-destination-row="' + channel + '"]').evaluate((el) => { el.style.display = ''; });
        }
      }

      const other = brands.find((b) => b.name === (name === 'TheVeller' ? 'DistilledBrew' : 'TheVeller'));
      await page.locator('[data-draft-brand-select]').selectOption(other.id);
      for (const channel of channels) {
        // Channels mapped only on the other brand are still checked against the new brand.
        await check(other, channel);
      }
    }
    await page.waitForTimeout(300);
    assert.deepEqual(errors, []);
    console.log('Brand destination route details match chips:', JSON.stringify(results));
    return results;
  } finally {
    await context.close();
  }
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
  try {
    await checkBrandDestinationRoutes({
      browser,
      base: process.env.OPEN_PUBLISHER_TEST_URL || process.env.TEST_BASE_URL || 'http://localhost:3000',
      shots: process.argv[2] || '',
      baseUrlSuffix: process.argv[3] || '-3000',
    });
  } finally {
    await browser.close();
  }
}
