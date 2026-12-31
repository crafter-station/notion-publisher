import assert from 'node:assert/strict';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { installLoadedNavigation } from './composer-test-helpers.mjs';
import { verifyIsolation } from './test-server.mjs';
import { base } from './local-test-url.mjs';

await verifyIsolation(base, process.env);

const screenDir = join(process.env.OPEN_PUBLISHER_TEST_DIR || '/tmp', 'screens');
const artifactDir = existsSync('/opt/cursor') ? '/opt/cursor/artifacts' : screenDir;
await mkdir(screenDir, { recursive: true });
await mkdir(artifactDir, { recursive: true });

const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const scenarios = ['none', 'one', 'all'];

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const page = await browser.newPage({ viewport: desktop, timezoneId: 'America/Lima' });
  installLoadedNavigation(page);
  page.setDefaultTimeout(20000);
  await page.goto(base + '/signin-with-chatgpt?return_to=/agents', { waitUntil: 'domcontentloaded' });

  async function show(scenario) {
    await page.setExtraHTTPHeaders({ 'x-open-publisher-agent-cli-mock': scenario });
    await page.setViewportSize(desktop);
    await page.goto(base + '/agents', { waitUntil: 'networkidle' });
    await page.locator('[data-agents-page="true"]').waitFor();
    await page.locator('[data-agent-cli="claude"]').waitFor();
  }

  async function shoot(name) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const file = name + '.png';
    const path = join(screenDir, file);
    await page.screenshot({ path, fullPage: true, animations: 'disabled' });
    await copyFile(path, join(artifactDir, file));
  }

  for (const scenario of scenarios) {
    await show(scenario);
    const claude = page.locator('[data-agent-cli="claude"]');
    const gemini = page.locator('[data-agent-cli="gemini"]');
    if (scenario === 'none') {
      await page.locator('[data-agent-empty="true"]').waitFor();
      assert.equal(await claude.getAttribute('data-agent-installed'), 'false');
      assert.equal(await gemini.getAttribute('data-agent-installed'), 'false');
      await page.locator('[data-agent-command="claude"][data-agent-command-kind="install"]').waitFor();
    }
    if (scenario === 'one') {
      assert.equal(await claude.getAttribute('data-agent-login'), 'logged-in');
      assert.equal(await page.locator('[data-agent-cli="codex"]').getAttribute('data-agent-login'), 'logged-out');
      assert.equal(await gemini.getAttribute('data-agent-installed'), 'false');
      await page.locator('[data-agent-test="claude"]').click();
      const result = page.locator('[data-agent-test-result="claude"]');
      await result.waitFor();
      assert.equal(await result.getAttribute('data-agent-model'), 'claude-opus-4-5');
      assert.equal(await result.getAttribute('data-agent-latency'), '48');
    }
    if (scenario === 'all') {
      for (const id of ['claude', 'codex', 'gemini']) {
        const card = page.locator('[data-agent-cli="' + id + '"]');
        assert.equal(await card.getAttribute('data-agent-installed'), 'true');
        assert.equal(await card.getAttribute('data-agent-login'), 'logged-in');
      }
    }
    const body = await page.locator('[data-agents-page="true"]').innerText();
    assert.ok(!/dry-run|simulation|BYOK|API key|OPENAI_API_KEY|ANTHROPIC_API_KEY/i.test(body), scenario + ' page copy');
    assert.equal(await page.locator('input[type="password"]').count(), 0);
    await page.locator('[data-agent-feature="refine"][data-agent-feature-status="ready"]').waitFor();
    await page.locator('[data-agent-feature="cascade"][data-agent-feature-status="planned"]').waitFor();
    await page.locator('[data-agent-feature="chat"][data-agent-feature-status="planned"]').waitFor();
    await page.locator('[data-agent-access="mcp"][data-agent-access-status="ready"]').waitFor();
    await page.locator('[data-agent-access="mac"][data-agent-access-status="planned"]').waitFor();
    await page.locator('[data-agent-mcp="cursor"]').click();
    await page.locator('[data-agent-snippet="mcp"][data-agent-mcp-client="cursor"]').waitFor();
    await shoot('agents-' + scenario + '-desktop');
    await page.setViewportSize(mobile);
    await page.locator('[data-agents-page="true"]').waitFor();
    const metrics = await page.evaluate(() => ({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    assert.ok(
      metrics.scrollWidth <= metrics.innerWidth + 1,
      scenario + ' mobile overflow ' + metrics.scrollWidth + ' > ' + metrics.innerWidth,
    );
    await shoot('agents-' + scenario + '-mobile');
  }

  console.log('Agents page e2e passed: none/one/all, desktop and mobile screenshots.');
} finally {
  await browser.close();
}
