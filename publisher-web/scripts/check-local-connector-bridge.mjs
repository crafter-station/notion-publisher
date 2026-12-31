// Unit: connector detection and the loopback bridge, against a fake HOME. No provider HTTP.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import { tsImport } from 'tsx/esm/api';
import { FAKE, assertNoSecrets, fakeHome, startBridge } from './local-connectors-fixture.mjs';

const { openBridgePayload } = await tsImport('../lib/bridge-seal.ts', import.meta.url);
const { decryptSecret, parseMasterKey } = await tsImport('../lib/credential-crypto.ts', import.meta.url);

const port = Number(process.env.LOCAL_CONNECTORS_BRIDGE_PORT || 3127);
const masterKey = randomBytes(32).toString('hex');
const fixture = fakeHome();
const bridge = await startBridge({ port, home: fixture.home, masterKey });

// node:http, because fetch cannot set Host or Sec-Fetch-Site.
const send = (path, { method = 'GET', headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => resolve({ status: res.statusCode, text, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body);
  });

try {
  const listed = await send('/local-connectors');
  assert.equal(listed.status, 200, listed.text);
  assertNoSecrets(listed.text, 'the bridge listing');
  assert.doesNotMatch(listed.text, /fake-user|redactedHint|••/);
  const items = Object.fromEntries(JSON.parse(listed.text).items.map((item) => [item.detectionId, item]));
  assert.equal(items['composio::claude_code_mcp'].importable, true);
  assert.equal(items['composio::cursor_mcp'].importable, true);
  assert.equal(items['typefully::cursor_mcp'].importable, true);
  assert.equal(items['buffer::local_config'].importable, true);
  assert.equal(items['notion::claude_code_mcp'].importable, false);
  assert.equal(Object.keys(items).some((id) => id.startsWith('luma::')), false, '~/.claude/settings.json was read');

  const nonce = randomBytes(16).toString('hex');
  const detectionId = 'composio::claude_code_mcp';
  const extract = (body, headers = {}) =>
    send('/local-connectors/extract', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const extracted = await extract({ detectionId, nonce });
  assert.equal(extracted.status, 200, extracted.text);
  assertNoSecrets(extracted.text, 'the bridge extract reply');
  const { sealed } = JSON.parse(extracted.text);
  assert.deepEqual(Object.keys(sealed).sort(), ['ciphertext', 'iv']);
  const key = parseMasterKey(masterKey);
  // Two accounts in one source are never mixed: no user id from the second one.
  assert.deepEqual(await openBridgePayload(sealed, key, { nonce, detectionId }), { COMPOSIO_API_KEY: FAKE.composio });
  await assert.rejects(openBridgePayload(sealed, key, { nonce: 'replayed', detectionId }));
  await assert.rejects(openBridgePayload(sealed, new Uint8Array(randomBytes(32)), { nonce, detectionId }));
  await assert.rejects(decryptSecret({ ...sealed, hint: '' }, key), 'bridge messages are not vault rows');

  assert.equal((await extract({ detectionId: 'notion::claude_code_mcp', nonce })).status, 409);
  assert.equal((await extract({ detectionId: 'nothing::cli', nonce })).status, 404);
  assert.equal((await extract({ detectionId })).status, 400);

  for (const path of ['/agents', '/local-connectors']) {
    assert.equal((await send(path, { headers: { origin: 'https://evil.example' } })).status, 403);
    assert.equal((await send(path, { headers: { origin: 'http://localhost:3000' } })).status, 403);
    assert.equal((await send(path, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
    assert.equal((await send(path, { headers: { host: 'evil.example:' + port } })).status, 403);
  }
  assert.equal((await extract({ detectionId, nonce }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await send('/run', { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' })).status, 403);
  const preflight = await send('/local-connectors/extract', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } });
  assert.equal(preflight.status, 403);
  assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  assertNoSecrets(bridge.output(), 'the bridge log');
} finally {
  await bridge.stop();
  fixture.remove();
}
console.log('PASS local connector bridge: names only, sealed credentials, web pages rejected.');
