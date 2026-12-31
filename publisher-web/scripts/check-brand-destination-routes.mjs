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
        body: 'Brand route consistency check, dry-run only.',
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
          assert(text.startsWith('Route: ' + mapped.providerLabel + ' · '), channel + ': ' + text);
          assert.equal((await chip.innerText()).trim(), expectedChip);
          assert.equal(await detail.getAttribute('data-route-provider'), mapped.providerLabel);
          if (channel === 'LinkedIn' && mapped.providerLabel === 'Postly') {
            assert(text.includes('Postly supports LinkedIn post'), channel + ': ' + text);
          }
          if (channel === 'dailydev' && mapped.providerLabel === 'Postly') {
            assert(text.includes('Unverified'), channel + ': ' + text);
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
      for (const channel of channels) {
        const quick = page.locator('[data-destination-chip="' + channel + '"]');
        if (await quick.count()) {
          if ((await quick.getAttribute('aria-pressed')) !== 'true') await quick.click();
        } else if (!(await page.locator('[data-destination-row="' + channel + '"]').count())) {
          await page.locator('[data-destination-more]').selectOption(channel);
        }
        await page.locator('[data-destination-row="' + channel + '"]').waitFor();
      }
      results[name] = {};
      for (const channel of channels) {
        results[name][channel] = await check(brand, channel);
        const fits = await page.locator('[data-destination-row="' + channel + '"]').evaluate((row) => {
          const picker = row.closest('[data-destination-picker]').getBoundingClientRect();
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
        const panel = page.locator('[data-simulation-panel="true"]');
        await panel.getByRole('button', { name: 'Multi-channel batch', exact: true }).click();
        const choices = panel.locator('.op-choices').first();
        for (const [channel, label] of [['X', 'X / Twitter'], ['LinkedIn', 'LinkedIn'], ['Facebook', 'Facebook']]) {
          const checkbox = choices.getByLabel(label, { exact: true });
          await checkbox.waitFor();
          const mapped = Boolean(brand.routes.find((route) => route.channel === channel));
          assert.equal(await checkbox.isChecked(), mapped, name + ': batch selection for ' + channel);
        }
        await panel.getByRole('button', { name: 'Active channel', exact: true }).click();
        if (!wasOpen) await tools.locator(':scope > summary').click();
      }

      if (shots) {
        // Keep the two reported destinations in view for readable evidence.
        for (const channel of channels) {
          if (channel !== 'LinkedIn' && channel !== 'X') {
            await page.locator('[data-destination-row="' + channel + '"]').evaluate((el) => { el.style.display = 'none'; });
          }
        }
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
  const browser = await chromium.launch();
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
