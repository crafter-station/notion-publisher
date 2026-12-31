// Unit: names and ids of channels read from a detected account. No network.
import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';

const { channelLabel, distinctAccountName, mergeChannels, safeAccountName } = await tsImport(
  '../lib/local-connector-channels.ts',
  import.meta.url,
);

// Gumroad and Luma report the provider id, which must become the catalog channel.
const [gumroad] = mergeChannels([{ channel: 'gumroad', name: 'TheVeller' }]);
assert.deepEqual(gumroad, { id: 'GumroadStorefront', name: 'TheVeller' });
assert.equal(channelLabel(gumroad.id), 'Gumroad Storefront');
assert.equal(channelLabel('gumroad'), 'Gumroad Storefront');
assert.equal(distinctAccountName(gumroad, 'Gumroad'), 'TheVeller');
assert.equal(mergeChannels([{ channel: 'luma', name: 'Host' }])[0].id, 'LumaEventPage');
assert.equal(channelLabel('some_app'), 'Some app');

// A name that only repeats the channel or provider adds nothing.
for (const name of ['gumroad', 'Gumroad', 'Gumroad Storefront', undefined])
  assert.equal(distinctAccountName({ id: 'GumroadStorefront', name }, 'Gumroad'), undefined);
assert.equal(distinctAccountName({ id: 'X', name: '日本' }, 'Buffer'), '日本');

// Names that could expose a credential or an email address are dropped.
const key = 'fake-gumroad-credential-Q8Z2';
for (const name of ['key ' + key, 'Q8Z2', 'person@example.com', 'Me (person@example.com)', 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4', '', ' ', 7])
  assert.equal(safeAccountName(name, [key]), undefined, String(name));
assert.equal(safeAccountName('@maker@mastodon.social', [key]), '@maker@mastodon.social');
assert.equal(safeAccountName('Line\none\u202e', [key]), 'Line one');
assert.equal(safeAccountName('word '.repeat(40)).length, 60);

assert.deepEqual(
  mergeChannels([{ channel: 'twitter', name: 'One' }, { channel: 'x', name: 'Two' }, { channel: 'linkedin', name: 'a@b.co' }]),
  [{ id: 'X', name: 'One +1' }, { id: 'LinkedIn' }],
);
console.log('PASS local connector channels: catalog ids, readable labels, safe account names.');
