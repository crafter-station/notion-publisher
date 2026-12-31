// Journey for connectors detected on this machine. Run through run-local-connectors-e2e.mjs.
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright';
import { FAKE, assertNoSecrets } from './local-connectors-fixture.mjs';

const TABLES = ['credential_vault', 'provider_instances', 'brands', 'brand_routes', 'drafts'];

export async function runJourney({ base, dataDir, appLogs, startBridge, bridgePort }) {
  const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
  const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
  const call = async (method, path, body) => {
    const response = await fetch(base + '/api/v1/' + path, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    assertNoSecrets(text, method + ' ' + path);
    return { status: response.status, data: JSON.parse(text) };
  };
  const dbFiles = () =>
    readdirSync(join(dataDir, '.wrangler'), { recursive: true })
      .map((name) => join(dataDir, '.wrangler', String(name)))
      .filter((name) => /\.sqlite(-wal)?$/.test(name));
  const snapshot = () => {
    for (const file of dbFiles().filter((name) => name.endsWith('.sqlite'))) {
      const db = new DatabaseSync(file, { readOnly: true });
      try {
        const names = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name));
        if (!names.has('drafts')) continue;
        return Object.fromEntries(
          TABLES.map((table) => [table, names.has(table) ? db.prepare('SELECT * FROM ' + table).all().map((row) => JSON.stringify(row)).sort() : []]),
        );
      } finally {
        db.close();
      }
    }
    throw new Error('Test database not found');
  };
  const assertEncryptedAtRest = () => {
    for (const file of dbFiles()) {
      const bytes = readFileSync(file);
      for (const value of Object.values(FAKE)) assert.equal(bytes.includes(value), false, 'plaintext credential in ' + file);
    }
  };
  const list = async () => {
    const { status, data } = await call('GET', 'local-connectors');
    assert.equal(status, 200);
    return { bridge: data.bridge, items: Object.fromEntries(data.items.map((item) => [item.detectionId, item])) };
  };

  // Data that exists before any import: an account with a key, its brand, a route and a draft.
  const brand = await call('POST', 'brands', { name: 'Existing brand', handle: '@existing' });
  const brandId = brand.data.createdId;
  const own = await call('POST', 'provider-instances', { provider: 'buffer', label: 'My Buffer', brandId });
  await fetch(base + '/api/v1/provider-instances/' + own.data.createdId + '/connect', {
    method: 'POST', headers, body: JSON.stringify({ fields: { BUFFER_API_KEY: 'users-own-buffer-key' } }),
  });
  assert.equal((await call('POST', 'drafts', { title: 'Existing draft', body: 'Keep me', versions: {} })).status, 201);

  // No bridge, then one that predates this feature, then the real one.
  assert.deepEqual(await list(), { bridge: 'offline', items: {} });
  const offline = await call('POST', 'local-connectors/import', { detectionId: 'buffer::local_config' });
  assert.deepEqual([offline.status, offline.data.error.code], [503, 'bridge_offline']);
  const old = http.createServer((_request, response) => {
    response.statusCode = 404;
    response.end(JSON.stringify({ error: 'not found' }));
  });
  await new Promise((done) => old.listen(bridgePort, '127.0.0.1', done));
  assert.equal((await list()).bridge, 'outdated');
  await new Promise((done) => { old.close(done); old.closeAllConnections(); });

  const bridge = await startBridge();
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
  try {
    const before = snapshot();
    assert.ok(before.credential_vault.length === 1 && before.brand_routes.length > 0);

    // Listing and reading channels store nothing.
    const { bridge: state, items } = await list();
    assert.equal(state, 'ready');
    assert.equal(items['buffer::local_config'].importState, 'available');
    assert.equal(items['notion::claude_code_mcp'].importState, 'no_credential');
    assert.equal(items['github::cli'].importState, 'not_supported');
    assert.deepEqual(items['buffer::local_config'].discoveredChannels, [], 'supported channels are not presented as found');
    assert.ok(items['buffer::local_config'].supportedChannels.length > 0);
    assert.deepEqual(items['github::cli'].supportedChannels, ['GitHubReleases']);
    assert.deepEqual(items['notion::claude_code_mcp'].supportedChannels, []);
    const peek = await call('POST', 'local-connectors/channels', { detectionId: 'composio::claude_code_mcp' });
    assert.equal(peek.data.state, 'verified');
    assert.deepEqual(peek.data.channels.map((item) => item.id).sort(), ['Discord', 'LinkedIn', 'Reddit', 'Telegram']);
    assert.deepEqual(snapshot(), before, 'listing or lookup changed stored data');

    // Only a same-origin user session can import.
    const foreign = await fetch(base + '/api/v1/local-connectors/import', {
      method: 'POST', headers: { ...headers, origin: 'https://evil.example' }, body: JSON.stringify({ detectionId: 'buffer::local_config' }),
    });
    assert.equal(foreign.status, 403);
    const anonymous = await fetch(base + '/api/v1/local-connectors');
    assert.equal(anonymous.status, 401);
    for (const [detectionId, status] of [['notion::claude_code_mcp', 400], ['github::cli', 400], ['zernio::cli', 404], ['nonsense', 400]])
      assert.equal((await call('POST', 'local-connectors/import', { detectionId })).status, status, detectionId);
    assert.deepEqual(snapshot(), before);

    // Import beside an existing account, twice at once and then again.
    const importBuffer = () => call('POST', 'local-connectors/import', { detectionId: 'buffer::local_config' });
    const pair = await Promise.all([importBuffer(), importBuffer()]);
    assert.deepEqual(pair.map((reply) => reply.status).sort((a, b) => a - b), [200, 201]);
    const instanceId = pair[0].data.instanceId;
    assert.equal(pair[1].data.instanceId, instanceId);
    const again = await importBuffer();
    assert.deepEqual([again.status, again.data.outcome, again.data.instanceId], [200, 'already_imported', instanceId]);
    const added = snapshot();
    const vaultRows = added.credential_vault.map((row) => JSON.parse(row));
    assert.deepEqual(vaultRows.map((row) => row.env_var_name).sort((a, b) => a.localeCompare(b)), ['BUFFER_API_KEY', 'BUFFER_API_KEY_2']);
    assert.equal(vaultRows.find((row) => row.env_var_name === 'BUFFER_API_KEY_2').hint, '');
    assert.equal(added.provider_instances.length, before.provider_instances.length + 1);
    for (const table of TABLES)
      for (const row of before[table]) assert.ok(added[table].includes(row), 'import changed an existing row in ' + table);
    assertEncryptedAtRest();
    const accounts = await call('GET', 'provider-instances');
    assert.equal(accounts.data.instances.find((item) => item.id === instanceId).status, 'connected');

    // Channels found on an imported account persist and stay separate from supported ones.
    assert.equal((await call('POST', 'local-connectors/channels', { detectionId: 'buffer::local_config' })).data.state, 'verified');
    assert.ok((await list()).items['buffer::local_config'].discoveredChannels.length > 0);

    // The same key found in another tool does not create a second account.
    const first = await call('POST', 'local-connectors/import', { detectionId: 'composio::claude_code_mcp' });
    assert.equal(first.status, 201);
    const twin = await call('POST', 'local-connectors/import', { detectionId: 'composio::cursor_mcp' });
    assert.deepEqual([twin.data.outcome, twin.data.instanceId], ['already_connected', first.data.instanceId]);
    // An incomplete account says what is missing.
    const partial = await call('POST', 'local-connectors/import', { detectionId: 'postly::claude_code_mcp' });
    assert.deepEqual(partial.data.missingEnvVars, ['POSTLY_WORKSPACE_ID_2'], 'the seeded Postly account keeps its own names');

    // Undo refuses accounts it did not create, and restores the exact previous state.
    assert.equal((await call('DELETE', 'local-connectors/import/' + own.data.createdId)).status, 404);
    for (const id of [instanceId, first.data.instanceId, partial.data.instanceId])
      assert.equal((await call('DELETE', 'local-connectors/import/' + id)).status, 200);
    assert.equal((await call('DELETE', 'local-connectors/import/' + instanceId)).status, 404);
    assert.deepEqual(snapshot(), before, 'undo did not restore the previous data');

    // Same flow in the page.
    const shots = join(dataDir, 'screens');
    mkdirSync(shots, { recursive: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    await page.goto(base + '/signin-with-chatgpt?return_to=/connectors');
    await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
    const panel = page.locator('[data-detected-connectors="import"]');
    await panel.getByRole('heading', { name: 'Detected on this machine' }).waitFor();
    assert.equal(await page.locator('h1').count(), 1);
    assert.equal(await page.locator('[data-connectors-page] button.op-primary').count(), 1);
    assert.equal(await panel.locator('[data-import-detection]').count(), await panel.locator('[data-detection]').count());
    const row = panel.locator('[data-detection="typefully::cursor_mcp"]');
    assert.equal(await panel.locator('[data-detection="notion::claude_code_mcp"] [data-import-detection]').isDisabled(), true);
    assert.deepEqual(snapshot(), before, 'opening the page imported something');
    await row.locator('[data-import-detection]').click();
    await row.locator('[data-undo-import]').waitFor();
    assert.match(await row.innerText(), /has not been tested/);
    assert.equal(snapshot().provider_instances.length, before.provider_instances.length + 1);
    await panel.locator('[data-detection="composio::claude_code_mcp"] [data-check-channels]').click();
    await panel.locator('[data-detection="composio::claude_code_mcp"] [data-discovered-channels="4"]').waitFor();
    // Provider HTTP is disabled in tests, so answer as the Gumroad lookup does.
    await page.route('**/api/v1/local-connectors/channels', (route) =>
      route.fulfill({ json: { detectionId: 'gumroad::local_config', state: 'verified', channels: [{ id: 'GumroadStorefront', name: 'TheVeller' }] } }),
    );
    await panel.locator('[data-detection="gumroad::local_config"] [data-check-channels]').click();
    const chip = panel.locator('[data-detection="gumroad::local_config"] [data-channel]');
    await chip.waitFor();
    assert.equal((await chip.innerText()).trim(), 'Gumroad Storefront · TheVeller');
    await page.unroute('**/api/v1/local-connectors/channels');
    // Rows that cannot be imported still show what is known about their channels.
    await panel.locator('.op-detected-rest > summary').click();
    const github = panel.locator('[data-detection="github::cli"]');
    await github.locator('[data-supported-channels="1"] summary').click();
    assert.match(await github.innerText(), /GitHub Releases/);
    await panel.locator('[data-detection="notion::claude_code_mcp"] [data-content-only]').waitFor();
    await page.screenshot({ path: join(shots, 'connectors.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'mobile overflow');
    await page.screenshot({ path: join(shots, 'connectors-mobile.png') });
    await page.setViewportSize({ width: 1280, height: 1000 });
    assertNoSecrets(await page.content(), 'the connectors page');

    await page.goto(base + '/sources', { waitUntil: 'networkidle' });
    const sources = page.locator('[data-detected-connectors="sources"]');
    await sources.waitFor();
    assert.equal(await sources.locator('[data-import-detection], [data-undo-import]').count(), 0);
    const shown = await sources.locator('[data-detection]').evaluateAll((rows) => rows.map((item) => item.dataset.detection));
    assert.deepEqual(shown, ['notion::claude_code_mcp'], 'Sources lists content inputs only');
    await sources.screenshot({ path: join(shots, 'sources.png') });

    await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
    await row.locator('[data-undo-import]').click();
    await row.locator('[data-import-detection]').waitFor();
    assert.deepEqual(snapshot(), before);

    await context.addCookies([{ name: 'op-locale', value: 'es', url: base }]);
    await page.evaluate(() => localStorage.setItem('op-locale', 'es'));
    await page.goto(base + '/connectors', { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Detectado en este equipo' }).waitFor();
    assertNoSecrets(appLogs() + bridge.output(), 'process logs');
    if (process.env.LOCAL_CONNECTORS_SCREENS) {
      const { cpSync } = await import('node:fs');
      cpSync(shots, process.env.LOCAL_CONNECTORS_SCREENS, { recursive: true });
    }
  } finally {
    await browser.close();
    await bridge.stop();
  }
  assert.equal((await list()).bridge, 'offline');
  console.log('PASS local connectors: listing stores nothing, import is encrypted and idempotent, undo restores the previous state.');
}
