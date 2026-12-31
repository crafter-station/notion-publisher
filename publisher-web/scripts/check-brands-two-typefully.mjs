// Run 28 brand model B: two Typefully accounts, one per brand. Dry-run only, nothing live.
// TheVeller -> Typefully instance "default" (TYPEFULLY_API_KEY)
// DistilledBrew -> Typefully instance "distilledbrew" (TYPEFULLY_API_KEY_DISTILLEDBREW)
import assert from 'node:assert/strict';

const base = process.env.TEST_BASE_URL || process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const call = async (method, path, body) => {
  const res = await fetch(base + '/api/v1/' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, data: await res.json() };
};
const tag = Date.now().toString(36);

const accounts = await call('GET', 'provider-instances');
assert.equal(accounts.status, 200);
const typefully = accounts.data.instances.filter((i) => i.provider === 'typefully');
const tfDefault = typefully.find((i) => i.label === 'default');
const tfDistilled = typefully.find((i) => i.label === 'distilledbrew');
assert(tfDefault, 'Typefully instance "default" exists');
assert(tfDistilled, 'Typefully instance "distilledbrew" exists');
assert.equal(tfDefault.envVarName, 'TYPEFULLY_API_KEY');
assert.equal(tfDistilled.envVarName, 'TYPEFULLY_API_KEY_DISTILLEDBREW');
assert.notEqual(tfDefault.id, tfDistilled.id);

const brands = (await call('GET', 'brands')).data.brands;
const veller = brands.find((b) => b.name === 'TheVeller');
const distilled = brands.find((b) => b.name === 'DistilledBrew');
assert(veller && distilled, 'seeded brands');

async function draftFor(brand, title) {
  const d = await call('POST', 'drafts', { title, body: 'Two Typefully accounts dry-run test.', versions: {} });
  assert([200, 201].includes(d.status), 'draft created');
  const id = d.data.draft?.id || d.data.item?.id || d.data.id;
  assert.equal((await call('PUT', 'drafts/' + id + '/brand', { brandId: brand.id })).status, 200);
  return id;
}
const vellerDraft = await draftFor(veller, 'TheVeller two Typefully ' + tag);
const distilledDraft = await draftFor(distilled, 'DistilledBrew two Typefully ' + tag);

const rv = await call('POST', 'brands/resolve', { draftId: vellerDraft, channels: ['X', 'Threads', 'Bluesky', 'Mastodon'] });
assert.equal(rv.status, 200);
assert.equal(rv.data.liveAllowed, undefined);
for (const r of rv.data.resolutions) {
  assert.equal(r.resolved, true, 'TheVeller ' + r.channel);
  assert.equal(r.instanceId, tfDefault.id, 'TheVeller ' + r.channel + ' uses Typefully default');
  assert.equal(r.accountLabel, 'default');
  assert.equal(r.envVarName, 'TYPEFULLY_API_KEY');
  assert.equal(r.routeText, 'via Typefully · TheVeller');
}
const rd = await call('POST', 'brands/resolve', { draftId: distilledDraft, channels: ['X', 'Threads', 'Bluesky', 'Mastodon'] });
assert.equal(rd.status, 200);
for (const r of rd.data.resolutions) {
  assert.equal(r.resolved, true, 'DistilledBrew ' + r.channel);
  assert.equal(r.instanceId, tfDistilled.id, 'DistilledBrew ' + r.channel + ' uses Typefully distilledbrew');
  assert.equal(r.accountLabel, 'distilledbrew');
  assert.equal(r.envVarName, 'TYPEFULLY_API_KEY_DISTILLEDBREW');
  assert.equal(r.routeText, 'via Typefully · DistilledBrew');
}

// Publications record the resolved account, provider and instance, never the other brand's.
const recV = (await call('GET', 'brands/resolutions?draftId=' + vellerDraft)).data.items;
const recD = (await call('GET', 'brands/resolutions?draftId=' + distilledDraft)).data.items;
assert(recV.length >= 4 && recV.every((r) => r.instance_id === tfDefault.id && r.brand_id === veller.id && r.provider === 'typefully'));
assert(recD.length >= 4 && recD.every((r) => r.instance_id === tfDistilled.id && r.brand_id === distilled.id && r.provider === 'typefully'));

// Cross-brand guard: a mismatched route is rejected.
for (const [brand, foreign] of [[veller, tfDistilled], [distilled, tfDefault]]) {
  const steal = await call('PUT', 'brands/' + brand.id + '/routes', { channel: 'X', instanceId: foreign.id });
  assert.equal(steal.status, 409, brand.name + ' cannot map ' + foreign.label);
  assert.equal(steal.data.error.code, 'instance_belongs_to_other_brand');
}
// Routes unchanged after the rejected mismatch.
const after = (await call('GET', 'brands')).data.brands;
assert.equal(after.find((b) => b.name === 'TheVeller').routes.find((r) => r.channel === 'X').instanceId, tfDefault.id);
assert.equal(after.find((b) => b.name === 'DistilledBrew').routes.find((r) => r.channel === 'X').instanceId, tfDistilled.id);

console.log('Two Typefully accounts passed: TheVeller -> default (TYPEFULLY_API_KEY), DistilledBrew -> distilledbrew (TYPEFULLY_API_KEY_DISTILLEDBREW), mismatched routes rejected with 409, resolutions recorded per brand. Dry-run only.');

// New drafts can store their brand at creation.
const crafter = after.find((b) => b.name === 'Crafter Station');
assert(crafter, 'Crafter Station brand exists');
assert.equal(crafter.routes.length, 0, 'Crafter Station does not inherit another brand account');
const direct = await call('POST', 'drafts', { title: 'Direct brand ' + tag, body: 'Branded before saving.', versions: {}, brandId: veller.id });
assert.equal(direct.status, 201);
assert.equal((await call('GET', 'drafts/' + direct.data.id + '/brand')).data.brandId, veller.id);
const invalidTitle = 'Invalid brand ' + tag;
const invalid = await call('POST', 'drafts', { title: invalidTitle, body: 'Must not be stored.', versions: {}, brandId: 'missing-brand' });
assert.equal(invalid.status, 400);
assert(!(await call('GET', 'drafts')).data.items.some((d) => d.title === invalidTitle));
const library = await call('GET', 'brands/library');
assert.equal(library.status, 200);
assert.equal(library.data.assignments[direct.data.id], veller.id);
assert.equal(library.data.assignments[distilledDraft], distilled.id);
assert(Array.isArray(library.data.publications));
console.log('Brand selection at draft creation and library assignments passed.');
