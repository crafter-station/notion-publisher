import assert from 'node:assert/strict';
import { base } from './local-test-url.mjs';
import { api, draftInput } from './dispatch-fixture.mjs';
assert.equal((await fetch(base + '/api/v1/connectors')).status, 401);
const { items } = await api('connectors');
assert.equal(items.length, 33);
assert(
  items.every(
    (c) =>
      !c.liveAllowed &&
      c.gateReasons.includes('global_live_gate_off') &&
      typeof c.configured === 'boolean',
  ),
);
assert.equal(
  items.find((c) => c.id === 'skool').capabilityMode,
  'dry_run_only',
);
assert.equal(
  items.find((c) => c.id === 'restream').capabilityMode,
  'dry_run_only',
);
const draft = await api('drafts', 'POST', draftInput, 201);
const path = 'drafts/' + draft.id + '/orchestrate';
const channels = [
  'X',
  'Instagram',
  'Reddit',
  'Gumroad',
  'GitHub',
  'Luma',
  'Eventbrite',
  'Skool',
  'Restream',
  'Discord',
];
const result = await api(path, 'POST', { channels }, 201);
assert.equal(result.run.mode, 'dry_run');
assert.equal(result.run.status, 'partial_stub');
assert.equal(result.items.length, 10);
assert.deepEqual(
  result.items.map((item) => item.connectorId),
  [
    'typefully',
    'postly',
    'composio_reddit',
    'gumroad',
    'github',
    'luma',
    'composio_eventbrite',
    'skool',
    'restream',
    'composio_discord',
  ],
);
assert(
  result.items.every(
    (i) =>
      i.externalRef === null &&
      !i.liveAllowed &&
      i.gateReasons.includes('global_live_gate_off'),
  ),
);
for (const i of result.items.slice(7, 9)) {
  assert.equal(i.status, 'stub_only');
  assert(i.gateReasons.includes(i.capabilityMode));
}
assert.equal(result.items[0].payloadPreview.platforms.x.posts.length, 2);
assert.equal(result.items[2].payloadPreview.text, 'Community copy');
assert.equal(result.items[3].payloadPreview.priceCents, 500);
assert.equal(result.items[4].payloadPreview.repo, 'TheVeller/example');
assert.equal(result.items[5].payloadPreview.location, 'Lima');
const restreamPayload = result.items[8].payloadPreview;
assert.equal(restreamPayload.endpoint, '/v2/user/events/new');
assert.equal(restreamPayload.method, 'POST');
assert.equal(restreamPayload.body.streamType, 'encoder');
assert.equal(restreamPayload.liveAllowed, undefined);
for (const field of ['scheduled_for', 'cover_media_id', 'is_record_only'])
  assert.equal(field in restreamPayload, false);
assert.equal(result.notionWritebackPlan.notionWritten, false);
assert(result.notionWritebackPlan.untouched.includes('Postly Plan'));
assert(!result.notionWritebackPlan.fields.includes('Postly Plan'));
assert(result.notionWritebackPlan.deferredUntilReceipt.includes('Gumroad URL'));
const override = await api(
  path,
  'POST',
  { channels: ['X'], preferredConnectors: { X: 'postiz' } },
  201,
);
assert.equal(
  override.items[0].payloadPreview.posts[0].value[0].content,
  'Postiz override',
);
for (const input of [
  { channels: ['Skool'], preferredConnectors: { Skool: 'postiz' } },
  { channels: ['X', 'X'] },
  { channels: ['unknown'] },
  { channels: ['X'], mode: 'live' },
])
  await api(path, 'POST', input, 400);
const set = await api(
  'sets',
  'POST',
  {
    id: crypto.randomUUID(),
    name: 'Test accounts',
    accounts: [
      { provider: 'typefully', accountId: '123:x' },
      { provider: 'typefully', accountId: '456:x' },
    ],
  },
  201,
);
const fromSet = await api(path, 'POST', { publicationSetId: set.id }, 201);
assert.deepEqual(
  fromSet.items.map((i) => i.payloadPreview.social_set_id),
  [123, 456],
);
await api(
  path,
  'POST',
  { publicationSetId: set.id, channels: ['Instagram'] },
  400,
);
const rules = await api('routing-rules');
for (const [channelId, expected] of Object.entries({
  Hashnode: 'native_hashnode',
  Medium: 'native_medium',
  Ghost: 'native_ghost',
  Substack: 'native_substack',
  ProductHunt: 'native_producthunt',
  HackerNews: 'native_hackernews',
})) {
  assert(
    Array.isArray(rules.defaults[channelId]) &&
      rules.defaults[channelId].includes(expected),
    `defaultRoutingMap must include ${expected} for ${channelId}`,
  );
}
console.log(
  '27 gated connectors, validated previews, account routing, stubs and Notion plan passed.',
);
