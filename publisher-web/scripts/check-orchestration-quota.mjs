// Two accounts of the same provider, one brand: channels discovered, router picks by remaining free quota.
// Dry-run / mocks only. Never publishes.
import assert from 'node:assert/strict';

const base = process.env.TEST_BASE_URL || process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, data: await res.json() };
};
const tag = Date.now().toString(36);

const brand = await call('POST', 'brands', { name: 'QuotaBrand ' + tag, handle: '@quota-' + tag });
assert.equal(brand.status, 201, 'brand created ' + brand.status + ' ' + JSON.stringify(brand.data?.error));
const brandId = brand.data.createdId;
assert(brandId);

const exhausted = await call('POST', 'provider-instances', {
  provider: 'zernio',
  label: 'Zernio Free A ' + tag,
  brandId,
  quota: { channelLimit: 2, postLimit: 10, period: 'plan', channelsUsed: 2, postsUsed: 10 },
});
assert.equal(exhausted.status, 201, 'account A ' + JSON.stringify(exhausted.data?.error));
const idA = exhausted.data.createdId;
const remaining = await call('POST', 'provider-instances', {
  provider: 'zernio',
  label: 'Zernio Free B ' + tag,
  brandId,
  quota: { channelLimit: 2, postLimit: 10, period: 'plan', channelsUsed: 2, postsUsed: 1 },
});
assert.equal(remaining.status, 201);
const idB = remaining.data.createdId;
assert.notEqual(idA, idB);

const rowA = exhausted.data.instances.find((i) => i.id === idA);
const rowB = remaining.data.instances.find((i) => i.id === idB);
assert.equal(rowA.brandId, brandId);
assert.equal(rowB.brandId, brandId);
assert.match(rowA.envVarName, /^ZERNIO_API_KEY(_\d+)?$/);
assert.match(rowB.envVarName, /^ZERNIO_API_KEY(_\d+)?$/);
assert.notEqual(rowA.envVarName, rowB.envVarName);
assert(rowA.discoveredChannels?.some((c) => c.id === 'X') || rowA.channels.includes('X'), 'account A discovered X');
assert(rowB.discoveredChannels?.some((c) => c.id === 'X') || rowB.channels.includes('X'), 'account B discovered X');
assert.equal(rowA.quota.postsUsed, 10);
assert.equal(rowB.quota.postsUsed, 1);

const discovered = await call('POST', 'provider-instances/' + idB + '/discover', {});
assert.equal(discovered.status, 200);
const afterB = discovered.data.instances.find((i) => i.id === idB);
assert(afterB.discoveredChannels.length >= 1, 'discover stores channels');
assert(afterB.discoveredChannels.every((c) => c.id && c.nativeId));
assert(discovered.data.liveAllowed === undefined);

const routed = await call('POST', 'orchestration/route', { brandId, channels: ['X', 'Instagram'] });
assert.equal(routed.status, 200, JSON.stringify(routed.data));
for (const r of routed.data.routes) {
  assert.equal(r.resolved, true, r.channel);
  assert.equal(r.accountId, idB, r.channel + ' must use remaining quota account');
  assert.equal(r.provider, 'zernio');
  assert.match(r.explanation, /Free B|no remaining free posts/);
  assert.equal(r.via, 'via Zernio \u00b7 Zernio Free B ' + tag);
}

const draft = await call('POST', 'drafts', { title: 'Quota route ' + tag, body: 'Mock quota routing, never live.', versions: {} });
const draftId = draft.data.draft?.id || draft.data.item?.id || draft.data.id;
assert.equal((await call('PUT', 'drafts/' + draftId + '/brand', { brandId })).status, 200);
const resolved = await call('POST', 'brands/resolve', { draftId, channels: ['X'] });
assert.equal(resolved.status, 200);
assert.equal(resolved.data.resolutions[0].instanceId, idB);
assert.equal(resolved.data.resolutions[0].routeText, 'via Zernio \u00b7 QuotaBrand ' + tag);
assert(resolved.data.resolutions[0].explanation);

const list = await call('GET', 'provider-instances');
assert(list.data.adapters.some((a) => a.id === 'zernio' && a.quota.channelLimit === 2));
assert(list.data.adapters.some((a) => a.id === 'typefully' && a.implementation === 'existing'));

console.log('Orchestration quota API passed: two Zernio accounts, channels discovered, router picked remaining quota. Dry-run only.');
