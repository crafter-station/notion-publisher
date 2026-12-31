import assert from 'node:assert/strict';
import {
  CHANNEL_POPULARITY_ORDER,
  channelPopularityRank,
  compareChannelsByPopularity,
  sortChannelIdsByPopularity,
  sortChannelsByPopularity,
} from '../lib/channel-order.ts';
import { channelCatalog } from '../lib/channels.ts';
import { formatPreviewRouteLabel } from '../lib/destination-route.ts';

// 1. Exact ranked popularity order (Priori Data Oct 2026 & DataReportal Digital 2026)
assert.deepEqual(
  [...CHANNEL_POPULARITY_ORDER],
  [
    'Facebook',
    'WhatsApp',
    'Instagram',
    'YouTube',
    'TikTok',
    'LinkedIn',
    'Telegram',
    'Snapchat',
    'Pinterest',
    'Reddit',
    'X',
    'Threads',
  ],
  'CHANNEL_POPULARITY_ORDER must match published global MAU ranking',
);

// 2. Popularity ordering + alphabetical fallback for unranked platforms
const mixed = [
  'Substack',
  'Threads',
  'Bluesky',
  'X',
  'Mastodon',
  'TikTok',
  'Discord',
  'Facebook',
  'LinkedIn',
  'Instagram',
  'YouTube',
  'Reddit',
  'Pinterest',
  'Snapchat',
  'Telegram',
  'WhatsApp',
];
const originalCopy = [...mixed];
const sorted = sortChannelIdsByPopularity(mixed);

assert.deepEqual(mixed, originalCopy, 'sortChannelIdsByPopularity must not mutate its input');
assert.deepEqual(
  sorted,
  [
    'Facebook',
    'WhatsApp',
    'Instagram',
    'YouTube',
    'TikTok',
    'LinkedIn',
    'Telegram',
    'Snapchat',
    'Pinterest',
    'Reddit',
    'X',
    'Threads',
    // Unranked platforms sorted alphabetically at the end
    'Bluesky',
    'Discord',
    'Mastodon',
    'Substack',
  ],
  'Ranked platforms must come first by MAU, followed by unranked platforms alphabetically',
);

// 3. Object sorting with custom display labels for unranked platforms
const objects = [
  { id: 'dailydev', name: 'daily.dev' },
  { id: 'Bluesky', name: 'Bluesky' },
  { id: 'X', name: 'X / Twitter' },
  { id: 'GumroadStorefront', name: 'Gumroad Storefront' },
  { id: 'Facebook', name: 'Facebook' },
  { id: 'AppleMusic', name: 'Apple Music' },
];
assert.deepEqual(
  sortChannelsByPopularity(objects, (o) => o.id, (o) => o.name).map((o) => o.id),
  ['Facebook', 'X', 'AppleMusic', 'Bluesky', 'dailydev', 'GumroadStorefront'],
  'sortChannelsByPopularity must sort ranked first then unranked alphabetically by display label',
);

// 4. Case-insensitive lookup and Twitter alias
assert.equal(channelPopularityRank('facebook'), 0);
assert.equal(channelPopularityRank('Twitter'), channelPopularityRank('X'));
assert.equal(channelPopularityRank('Bluesky'), Number.POSITIVE_INFINITY);
assert.ok(compareChannelsByPopularity('Facebook', 'Instagram') < 0);
assert.ok(compareChannelsByPopularity('Threads', 'Bluesky') < 0);
assert.ok(compareChannelsByPopularity('Bluesky', 'Substack') < 0);

// 5. channelCatalog itself starts with the 12 ranked platforms in popularity order
assert.deepEqual(
  channelCatalog.slice(0, CHANNEL_POPULARITY_ORDER.length).map((c) => c.id),
  [...CHANNEL_POPULARITY_ORDER],
  'channelCatalog must start with the 12 ranked platforms in popularity order',
);
const unrankedCatalog = channelCatalog.slice(CHANNEL_POPULARITY_ORDER.length);
const expectedUnrankedNames = [...unrankedCatalog]
  .map((c) => c.name)
  .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
assert.deepEqual(
  unrankedCatalog.map((c) => c.name),
  expectedUnrankedNames,
  'Unranked channelCatalog entries must be sorted alphabetically',
);

// 6. Non-redundant composer preview route formatting
assert.equal(
  formatPreviewRouteLabel('Typefully', 'via Typefully · distilledbrew'),
  'Typefully · distilledbrew',
);
assert.equal(
  formatPreviewRouteLabel('Postly', 'via Postly · TheVeller'),
  'Postly · TheVeller',
);
assert.equal(formatPreviewRouteLabel('Typefully', null), 'Typefully');
assert.equal(
  formatPreviewRouteLabel('Postiz', 'via Typefully · brand'),
  'Postiz · Typefully · brand',
);

console.log(
  'Channel popularity order passed: ' +
    CHANNEL_POPULARITY_ORDER.length +
    ' ranked platforms + ' +
    unrankedCatalog.length +
    ' alphabetical fallback platforms + non-redundant route labels.',
);
