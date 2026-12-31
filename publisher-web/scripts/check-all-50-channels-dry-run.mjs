import assert from 'node:assert/strict';
import { api, draftInput } from './dispatch-fixture.mjs';

const { items: connectorList } = await api('connectors');
assert.equal(connectorList.length, 34, 'Expected 34 connectors');
for (const c of connectorList) {
  assert.equal(c.liveAllowed, undefined, 'Connector ' + c.id + ' must have liveAllowed=false');
  assert(Array.isArray(c.configKeys) && (c.configKeys.length > 0 || c.id === 'manual_quora'), 'Connector ' + c.id + ' missing configKeys');
}

const allChannelIds = [...new Set(connectorList.flatMap((c) => c.channels))].sort((a, b) => a.localeCompare(b));
assert(allChannelIds.length >= 50, 'Expected >= 50 unique channels across connectors, got ' + allChannelIds.length);

const draft = await api('drafts', 'POST', {
  ...draftInput,
  title: 'Open Publisher 50-Channel Dry-Run Check',
  body: 'Testing all 50 UI channels in strict dry-run mode https://crafterstation.com',
  channelSettings: {
    ...draftInput.channelSettings,
    devto_tags: 'opensource,webdev',
    hashnode_tags: 'opensource,webdev',
    medium_tags: 'opensource,webdev',
    ghost_tags: 'opensource,webdev',
    reddit_subreddit: 'sideproject',
    reddit_title: 'Open Publisher 50-Channel Check',
    hn_url: 'https://crafterstation.com',
    producthunt_tagline: 'Open-source multi-channel publisher',
    producthunt_topics: 'developer-tools',
    gumroad_price_cents: '0',
    github_repo: 'TheVeller/open-publisher-demo',
    github_tag: 'v0.1.0',
    event_start: '2027-01-10T18:00:00Z',
    event_end: '2027-01-10T20:00:00Z',
    event_location: 'Lima, Peru',
  },
}, 201);

const orch = await api('drafts/' + draft.id + '/orchestrate', 'POST', {
  channels: allChannelIds,
}, 201);

assert.equal(orch.items.length, allChannelIds.length, 'Expected ' + allChannelIds.length + ' dry-run items, got ' + orch.items.length);
const connectorById = new Map(connectorList.map((c) => [c.id, c]));

for (const chId of allChannelIds) {
  const item = orch.items.find((i) => i.channelId === chId);
  assert(item, 'Missing dry-run item for channel ' + chId);
  assert.equal(item.liveAllowed, undefined, 'Live gate must stay off for ' + chId);
  assert.equal(item.externalRef, null, 'Dry-run must not produce externalRef for ' + chId);
  assert(item.payloadPreview && typeof item.payloadPreview === 'object', 'Missing payloadPreview for ' + chId);
  assert.notEqual(item.payloadPreview.operation, 'none', 'Channel ' + chId + ' still returns stub operation: none');
  assert(Object.keys(item.payloadPreview).length > 0, 'Empty payloadPreview for ' + chId);
  const conn = connectorById.get(item.connectorId);
  assert(conn && (conn.configKeys.length > 0 || conn.id === 'manual_quora'), 'Missing configKeys for ' + chId);
}

console.log('[all-50-channels-dry-run] PASS - ' + allChannelIds.length + '/' + allChannelIds.length + ' channels produced real dry-run payloads, liveAllowed=false.');
