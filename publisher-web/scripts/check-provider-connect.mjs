// API: connect / test / disconnect from the app. Secrets never returned. Mocked providers only.
import assert from 'node:assert/strict';

const base = process.env.TEST_BASE_URL || process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = await res.json();
  return { status: res.status, data };
};
const dump = (value) => JSON.stringify(value);
const secret = 'zernio-ui-secret-ABCD';
const tag = Date.now().toString(36);

const created = await call('POST', 'provider-instances', { provider: 'zernio', label: 'Zernio Connect ' + tag });
assert.equal(created.status, 201, dump(created.data.error));
const id = created.data.createdId;
assert(id);
assert.equal(dump(created.data).includes(secret), false);

const connected = await call('POST', 'provider-instances/' + id + '/connect', { fields: { ZERNIO_API_KEY: secret } });
assert.equal(connected.status, 200, dump(connected.data.error));
assert.equal(dump(connected.data).includes(secret), false);
assert.equal(dump(connected.data).toLowerCase().includes('ciphertext'), false);
const row = connected.data.instances.find((i) => i.id === id);
assert.equal(row.status, 'connected');
assert.equal(row.credentialHints.find((h) => h.envVarName === 'ZERNIO_API_KEY').hint, 'ABCD');
assert(row.discoveredChannels?.length >= 1, 'test connection discovers channels');
assert(row.lastTestedAt);

const listed = await call('GET', 'provider-instances');
assert.equal(dump(listed.data).includes(secret), false);
assert.equal(listed.data.instances.find((i) => i.id === id).credentialHints[0].hint, 'ABCD');
assert(listed.data.adapters.some((a) => a.id === 'zernio' && a.authBadge === 'API key' && a.fields));

const invalid = await call('POST', 'provider-instances', { provider: 'zernio', label: 'Zernio Invalid ' + tag });
const invalidId = invalid.data.createdId;
const bad = await call('POST', 'provider-instances/' + invalidId + '/connect', { fields: { ZERNIO_API_KEY: 'invalid-key' } });
assert.equal(bad.status, 200, dump(bad.data.error));
assert.equal(bad.data.instances.find((i) => i.id === invalidId).status, 'invalid_key');
assert.equal(dump(bad.data).includes('invalid-key'), false);

const tested = await call('POST', 'provider-instances/' + id + '/test');
assert.equal(tested.status, 200);
assert.equal(tested.data.instances.find((i) => i.id === id).status, 'connected');

const disconnected = await call('POST', 'provider-instances/' + id + '/disconnect');
assert.equal(disconnected.status, 200);
const after = disconnected.data.instances.find((i) => i.id === id);
assert.equal(after.status, 'disconnected');
assert.equal(after.credentialHints.find((h) => h.envVarName === 'ZERNIO_API_KEY').source, 'missing');
assert.equal(dump(disconnected.data).includes(secret), false);

console.log('PASS provider connect API: vault hints only, no secret in responses, invalid_key and disconnect. Dry-run only.');
