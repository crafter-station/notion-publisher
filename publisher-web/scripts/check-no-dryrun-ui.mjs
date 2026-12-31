// Issue #135 regression check: no dry-run / simulation controls, toggles, badges,
// or preview-only banners may appear anywhere in the Open Publisher UI.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { base } from './local-test-url.mjs';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptsDir, '..');

// 1) Static audit of UI source files (app/ excluding app/api/ and components/)
assert.equal(
  existsSync(join(projectDir, 'components/provider-dry-run.tsx')),
  false,
  'components/provider-dry-run.tsx must stay removed',
);

const FORBIDDEN_SOURCE_PATTERNS = [
  /data-topbar-preview=/,
  /data-provider-dry-runs=/,
  /data-postiz-inspector=/,
  /data-dry-run-payload-inspector=/,
  /data-run-display-status="simulated_keys_missing"/,
  /\bPreview payload\b/,
  /\bPreview batch\b/,
  /\bPreview history\b/,
  /\bPreview calendar\b/,
  /\bPreview schedule\b/,
  /\bPreview mode\b/,
  /\bpreview only\b/i,
  /\bNo request sent\b/i,
  /\bNothing is sent\b/i,
  /\bLocal Postiz request preview\b/,
];

async function collectUiFiles(dir, out = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (relative(projectDir, full) === 'app/api') continue;
      await collectUiFiles(full, out);
    } else if (/\.(tsx|ts)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const uiFiles = [
  ...(await collectUiFiles(join(projectDir, 'app'))),
  ...(await collectUiFiles(join(projectDir, 'components'))),
];
const sourceViolations = [];
for (const file of uiFiles) {
  const text = await readFile(file, 'utf8');
  const rel = relative(projectDir, file);
  for (const pattern of FORBIDDEN_SOURCE_PATTERNS) {
    if (pattern.test(text)) {
      sourceViolations.push(`${rel} matched ${pattern}`);
    }
  }
}
assert.deepEqual(
  sourceViolations,
  [],
  'Dry-run/simulation UI patterns found in source:\n' + sourceViolations.join('\n'),
);

// 2) Live rendered UI regression check across Composer and all main screens
const FORBIDDEN_VISIBLE_TEXT =
  /\b(dry[- ]?run|simulat(e|ed|es|ing|ion)|sandbox|preview\s+(only|payload|batch|mode|history|calendar|schedule|adapter)|planned\s+preview|preview\s+(ready|verified)|no\s+request\s+sent|nothing\s+is\s+sent|would\s+call)\b/i;

const FORBIDDEN_SELECTORS = [
  '[data-topbar-preview="true"]',
  '[data-provider-dry-runs="true"]',
  '[data-postiz-inspector="true"]',
  '[data-dry-run-payload-inspector="true"]',
  '[data-run-display-status="simulated_keys_missing"]',
  '.op-panel button.op-schedule',
];

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(60000);

  const unexpectedPublishRequests = [];
  await page.route('**/*', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base) return route.abort();
    if (url.pathname === '/api/v1/publications' && req.method() === 'POST') {
      unexpectedPublishRequests.push(req.postData());
    }
    return route.continue();
  });

  async function assertCleanScreen(label) {
    for (const selector of FORBIDDEN_SELECTORS) {
      const count = await page.locator(selector).count();
      assert.equal(count, 0, `${label}: forbidden selector ${selector} must not exist`);
    }
    const visibleText = await page.evaluate(() => {
      const target = document.querySelector('main') || document.body;
      return (target?.innerText || '').replace(/\s+/g, ' ').trim();
    });
    const match = visibleText.match(FORBIDDEN_VISIBLE_TEXT);
    assert.equal(
      match,
      null,
      `${label}: forbidden dry-run/simulation text rendered: "${match?.[0]}"`,
    );
  }

  // Sign in to local studio and inspect Composer
  const entry = await page.goto(base + '/signin-with-chatgpt?return_to=/', {
    waitUntil: 'networkidle',
  });
  assert.equal(entry?.status(), 200);
  await page.locator('#post-0').waitFor();

  // Open secondary Composer drawers to verify no hidden dry-run controls remain inside them
  const tools = page.locator('[data-inspector-tools="true"]');
  if (await tools.count()) {
    await tools.evaluate((el) => {
      el.open = true;
    });
  }
  const secondary = page.locator('details.uc-secondary');
  const secondaryCount = await secondary.count();
  for (let i = 0; i < secondaryCount; i++) {
    await secondary.nth(i).evaluate((el) => {
      el.open = true;
    });
  }
  await assertCleanScreen('Composer (/)');
  assert(
    (await page.locator('[data-topbar-publish="true"], [data-topbar-schedule="true"]').count()) >= 1,
    'Composer must keep real Publish / Schedule controls',
  );

  // Inspect all main routes
  const routes = [
    '/queue',
    '/calendar',
    '/connectors',
    '/sources',
    '/reviews',
    '/settings',
    '/events',
    '/onboarding',
    '/channels',
    '/media',
    '/analytics',
  ];

  for (const routePath of routes) {
    const res = await page.goto(base + routePath, { waitUntil: 'networkidle' });
    assert.equal(res?.status(), 200, `${routePath} must return 200`);
    await assertCleanScreen(routePath);

    if (routePath === '/connectors') {
      const connectorsTab = page.getByRole('button', { name: /^Connectors/ });
      if (await connectorsTab.count()) {
        await connectorsTab.first().click();
        await page.locator('[data-setup-wizard="true"]').waitFor();
        await assertCleanScreen('/connectors (Connectors tab)');
      }
    }
  }

  // A3 safety: browsing all screens must never trigger real publishing automatically
  assert.deepEqual(
    unexpectedPublishRequests,
    [],
    'Browsing UI must never auto-trigger POST /api/v1/publications',
  );

  console.log(
    '[check-no-dryrun-ui] PASS - zero dry-run/simulation controls or copy across Composer and 11 screens; A3 publish safety preserved.',
  );
} finally {
  await browser.close();
}
