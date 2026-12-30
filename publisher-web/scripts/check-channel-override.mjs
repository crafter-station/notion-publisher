// Run 30: per-destination text override. One draft keeps shared copy; one channel can override it. Dry-run only.
import assert from 'node:assert/strict';

const base = process.env.TEST_BASE_URL || process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, data: await res.json() };
};
const title = 'Run 30 override ' + Date.now().toString(36);
const created = await call('POST', 'drafts', { title, body: 'Shared copy for every channel.', versions: {} });
assert([200, 201].includes(created.status), 'draft created');
const draft = created.data.draft || created.data;
const patched = await call('PATCH', 'drafts/' + draft.id, { revision: draft.revision, title, body: 'Shared copy for every channel.', versions: { LinkedIn: 'LinkedIn only override text.' } });
assert.equal(patched.status, 200, 'override saved ' + patched.status + ' ' + JSON.stringify(patched.data) + ' rev ' + draft.revision);
const read = await call('GET', 'drafts/' + draft.id);
const stored = read.data.draft || read.data;
assert.equal(stored.body, 'Shared copy for every channel.', 'shared copy unchanged');
assert.equal(stored.versions.LinkedIn, 'LinkedIn only override text.', 'LinkedIn override stored');
assert.equal(stored.versions.X, undefined, 'X keeps shared copy');
console.log('Per-destination override passed: LinkedIn override stored, shared copy and other channels unchanged. Dry-run only.');
