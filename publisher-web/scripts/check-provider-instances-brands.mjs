// Run 28: multi-instance provider accounts and brands. Dry-run only.
import assert from 'node:assert/strict';

const base = process.env.TEST_BASE_URL || process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, data: await res.json() };
};
const tag = Date.now().toString(36);

// Instances: two accounts of the same provider get distinct env var names.
const a1 = await call('POST', 'provider-instances', { provider: 'zernio', label: 'Zernio A ' + tag });
assert.equal(a1.status, 201);
const a2 = await call('POST', 'provider-instances', { provider: 'zernio', label: 'Zernio B ' + tag });
assert.equal(a2.status, 201);
const zernio = a2.data.instances.filter((i) => i.provider === 'zernio');
assert(zernio.length >= 2, 'two Zernio accounts');
assert.equal(new Set(zernio.map((i) => i.envVarName)).size, zernio.length, 'env var names differ per instance');
assert(zernio.every((i) => /^ZERNIO_API_KEY(_\d+)?$/.test(i.envVarName)));
const idB = a2.data.createdId;

const bad = await call('POST', 'provider-instances', { provider: 'buffer', envVarName: 'not a name' });
assert.equal(bad.status, 400, 'env var values or invalid names rejected');
const unknown = await call('POST', 'provider-instances', { provider: 'nope' });
assert.equal(unknown.status, 400);

const renamed = await call('PATCH', 'provider-instances/' + idB, { label: 'Cuenta 2 ' + tag, channels: ['X', 'LinkedIn'] });
assert.equal(renamed.status, 200);
const renamedRow = renamed.data.instances.find((i) => i.id === idB);
assert.equal(renamedRow.label, 'Cuenta 2 ' + tag);
assert.deepEqual(renamedRow.channels, ['X', 'LinkedIn']);
const xMap = renamed.data.channelMap.find((e) => e.channel === 'X');
assert(xMap.routes.some((r) => r.instanceId === idB), 'aggregated channel map includes the instance');
assert(renamed.data.liveAllowed === undefined);

// Brands seeded.
const brands = await call('GET', 'brands');
assert.equal(brands.status, 200);
const distilled = brands.data.brands.find((b) => b.name === 'DistilledBrew');
const veller = brands.data.brands.find((b) => b.name === 'TheVeller');
assert(distilled && veller, 'seeded brands');
const route = (brand, channel) => brand.routes.find((r) => r.channel === channel);
for (const c of ['X', 'Threads', 'Bluesky', 'Mastodon']) {
  assert.equal(route(distilled, c).provider, 'typefully', c);
  assert.equal(route(distilled, c).envVarName, 'TYPEFULLY_API_KEY_DISTILLEDBREW');
  assert.equal(route(distilled, c).routeText, 'via Typefully · DistilledBrew');
}
for (const c of ['LinkedIn', 'TikTok', 'YouTube', 'Instagram']) assert.equal(route(distilled, c).provider, 'postly', c);
assert.equal(route(distilled, 'Lemmy').provider, 'postiz');
assert.match(route(distilled, 'dailydev').note, /Crafter Station/);

// Guard: cannot map another brand's account.
const steal = await call('PUT', 'brands/' + veller.id + '/routes', { channel: 'X', instanceId: route(distilled, 'X').instanceId });
assert.equal(steal.status, 409);
assert.equal(steal.data.error.code, 'instance_belongs_to_other_brand');

// Draft requires a brand, then resolves brand -> network -> instance -> provider and records it.
const draft = await call('POST', 'drafts', { title: 'Run 28 brand test ' + tag, body: 'Dry-run brand resolution test.', versions: {} });
assert([200, 201].includes(draft.status), 'draft created ' + draft.status);
const draftId = draft.data.draft?.id || draft.data.item?.id || draft.data.id;
assert(draftId, 'draft id');
const noBrand = await call('POST', 'brands/resolve', { draftId, channels: ['X'] });
assert.equal(noBrand.status, 409);
assert.equal(noBrand.data.error.code, 'brand_required');
const set = await call('PUT', 'drafts/' + draftId + '/brand', { brandId: distilled.id });
assert.equal(set.status, 200);
const resolved = await call('POST', 'brands/resolve', { draftId, channels: ['X', 'LinkedIn', 'Lemmy', 'Reddit'] });
assert.equal(resolved.status, 200);
const byChannel = Object.fromEntries(resolved.data.resolutions.map((r) => [r.channel, r]));
assert.equal(byChannel.X.routeText, 'via Typefully · DistilledBrew');
assert.equal(byChannel.LinkedIn.routeText, 'via Postly · DistilledBrew');
assert.equal(byChannel.Lemmy.routeText, 'via Postiz · DistilledBrew');
assert.equal(byChannel.Reddit.resolved, false);
assert(resolved.data.resolutions.filter((r) => r.resolved).every((r) => r.brand === 'DistilledBrew'));
const recorded = await call('GET', 'brands/resolutions?draftId=' + draftId);
assert(recorded.data.items.length >= 3, 'resolutions recorded');
assert(recorded.data.items.every((r) => r.brand_id === distilled.id && r.provider && r.instance_id && r.account_label));

const removed = await call('DELETE', 'provider-instances/' + idB);
assert.equal(removed.status, 200);
assert(!removed.data.instances.some((i) => i.id === idB));
const idA = a1.data.createdId;
await call('DELETE', 'provider-instances/' + idA);

console.log('Provider instances and brands passed: N accounts per provider, env var names only, aggregated channel map, seeded TheVeller and DistilledBrew, cross-brand guard, draft brand required, resolutions recorded. Dry-run only.');
