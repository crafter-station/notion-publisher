import assert from 'node:assert/strict';
import { api } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

const COLLECTION_ID = 'collection://23bda243-5b46-81f8-9470-000b99ae1182';

// 1. Endpoint requires authentication.
const unauth = await fetch(base + '/api/v1/notion/bridge');
assert.equal(unauth.status, 401);

// 2. Default bridge preview returns collection metadata, invariants, and 2 local fixtures.
const bridge = await api('notion/bridge');
assert.equal(bridge.collection, COLLECTION_ID);
assert.equal(bridge.previewOnly, true);
assert.equal(bridge.notionWritten, false);
assert.equal(bridge.requiresConfirmation, true);
assert.equal(bridge.liveAllowed, undefined);
assert.equal(bridge.schemaMutationsAllowed, false);
assert.deepEqual(bridge.invariants, {
  'X Post': true,
  'Twitter Post': true,
  'Postly Plan': true,
});
assert.deepEqual(bridge.untouched, ['X Post', 'Twitter Post', 'Postly Plan']);
assert.equal(bridge.protectedInvariants.xPostSeparateFromTwitterPost, true);
assert.equal(bridge.protectedInvariants.zeroSchemaChanges, true);
assert.equal(bridge.protectedInvariants.noLiveNotionWrites, true);
assert.equal(bridge.protectedInvariants.postIdMergePolicy, 'read_merge_write');
assert.equal(bridge.protectedInvariants.postlyErrorPolicy, 'clear_on_success');
assert.equal(bridge.postIdMerge.freshReadRequired, true);
assert.equal(bridge.postIdMerge.onReadFailure, 'abort');
assert.equal(bridge.fixtures.length, 2);

const expectedPolicies = {
  Status: 'preserve',
  'URL publicada': 'delivery_record',
  'Post ID': 'read_merge_write',
  'Postly Error': 'clear_on_success',
  'Por aprobar': 'read_only',
  Vence: 'read_only',
};

for (const row of bridge.fixtures) {
  assert(row.xPost.length > 0, `Fixture ${row.id} should include X Post`);
  assert(
    row.twitterPost.length > 0,
    `Fixture ${row.id} should include Twitter Post`,
  );
  assert.notEqual(
    row.xPost,
    row.twitterPost,
    `Fixture ${row.id} must keep X Post and Twitter Post strictly separate`,
  );
  assert.equal(
    row.draftPayload.versions.X,
    row.xPost,
    'Local draft X version must come strictly from X Post',
  );
  assert(
    !row.draftPayload.versions.X.includes(row.twitterPost),
    'Local draft X version must never merge Twitter Post',
  );
  assert.equal(row.diff.collection, COLLECTION_ID);
  assert.equal(row.diff.notionWritten, false);
  assert.equal(row.diff.previewOnly, true);
  assert.equal(row.diff.liveAllowed, undefined);
  assert.deepEqual(row.diff.properties, {});
  assert.equal(row.diff.diff.length, 6);

  for (const [field, policy] of Object.entries(expectedPolicies)) {
    const entry = row.diff.diff.find((item) => item.field === field);
    assert(entry, `Missing diff entry for ${field}`);
    assert.equal(entry.policy, policy, `Unexpected policy for ${field}`);
    assert.equal(entry.changed, false, `${field} must remain unchanged in preview`);
    assert.deepEqual(entry.after, entry.before);
  }
}

// 3. Explicit fixtureId selection works and unknown fixtureId returns 404.
const second = await api('notion/bridge?fixtureId=fixture-release-digest');
assert.equal(second.selectedId, 'fixture-release-digest');
assert.equal(second.selected.id, 'fixture-release-digest');
assert.equal(second.selected.porAprobar, false);
assert.equal(second.selected.vence, '2027-01-05');
assert.equal(
  second.selected.urlPublicada,
  'https://www.threads.net/@openpublisher/post/C9demoDigest01',
);
assert.equal(second.notionWritten, false);

await api(
  'notion/bridge?fixtureId=nonexistent-bridge-fixture',
  'GET',
  undefined,
  404,
);

// 4. One-click local draft import creates a local draft without writing to Notion.
const selected = bridge.selected;
const created = await api('drafts', 'POST', selected.draftPayload, 201);
assert(created.id);
const persisted = await api('drafts/' + created.id);
assert.equal(persisted.title, selected.draftPayload.title);
assert.equal(persisted.body, selected.draftPayload.body);
assert.equal(persisted.versions.X, selected.xPost);
assert.notEqual(persisted.versions.X, selected.twitterPost);

// Confirm local dry-run draft is NOT linked to Notion and performs zero Notion writes.
await api('drafts/' + created.id + '/notion', 'GET', undefined, 404);

console.log(
  'Notion bridge checks passed: 2 local fixtures, 6 field policies, X Post/Twitter Post separation, notionWritten=false, and local draft import.',
);
