import { tsImport } from 'tsx/esm/api';
import assert from 'node:assert/strict';
import { api, draftInput } from './dispatch-fixture.mjs';
const { selectMediaVariantsForChannel: select } = await tsImport(
  '../lib/media-preflight.ts',
  import.meta.url,
);
const variants = [4, 9, 16, 57].map((n) => ({
  id: String(n),
  variantGroup: 'cover',
  bytes: n * 1048576,
  mime: 'image/jpeg',
}));
assert.deepEqual(select(variants, 'Telegram', 'native_telegram').selectedIds, [
  '9',
]);
assert.deepEqual(
  select(
    variants.map((m) => ({ ...m, mime: 'video/mp4' })),
    'Telegram',
    'native_telegram',
  ).selectedIds,
  ['16'],
);
assert.deepEqual(select(variants, 'Instagram', 'postly').selectedIds, ['4']);
const preferredConnectors = {
  X: 'native_x',
  Telegram: 'native_telegram',
  Bluesky: 'native_bluesky',
  Mastodon: 'native_mastodon',
  Devto: 'native_devto',
  Email: 'resend_email',
};
const expandedNativeConnectors = {
  Hashnode: 'native_hashnode',
  Medium: 'native_medium',
  Ghost: 'native_ghost',
  Substack: 'native_substack',
  ProductHunt: 'native_producthunt',
  HackerNews: 'native_hackernews',
};
const channels = Object.keys(preferredConnectors);
const catalog = await api('connectors'),
  health = await api('accounts/health');
for (const list of [catalog, health]) {
  assert.equal(list.items.length, 33);
  for (const id of [
    ...Object.values(preferredConnectors),
    ...Object.values(expandedNativeConnectors),
  ]) {
    const c = list.items.find((c) => c.id === id);
    assert(c, `Missing native connector ${id}`);
    assert.equal(c.capabilityMode, ['native_x','native_telegram','native_mastodon','native_devto'].includes(id) ? 'publish' : 'manual');
    assert.equal(c.liveAllowed, undefined);
    if (c.capabilityMode === 'publish') assert.notEqual(c.status, 'stub_only');
  }
}
const input = {
  ...draftInput,
  title: 'Crafter',
  body: 'Hello',
  versions: { X: 'Testing', Devto: '# Hello' },
  channelSettings: {
    devto_tags: 'web,design',
    mastodon_visibility: 'unlisted',
  },
};
const draft = await api('drafts', 'POST', input, 201);
const path = 'drafts/' + draft.id;
const options = {
  channels,
  preferredConnectors,
  accountLabels: { Telegram: 't.me/distilledbrew', X: '@distilledbrew' },
};
const { run, items } = await api(path + '/orchestrate', 'POST', options, 201);
assert.equal(run.mode, 'dry_run');
assert.equal(items.length, 6);
for (const item of items) {
  assert.equal(item.connectorId, preferredConnectors[item.channelId]);
  assert(
    !('liveAllowed' in item) && !item.gateReasons.includes('global_live_gate_off'),
  );
  assert(!item.gateReasons.includes('stub_only'));
  assert.equal(item.externalRef, null);
  assert(item.fallbackConnectors.length);
}
const [x, telegram, bsky, masto, dev, email] = items.map(
  (i) => i.payloadPreview,
);
assert.equal(x.endpoint, '/2/tweets');
assert.equal(x.text, 'Testing');
assert.equal(telegram.endpoint, 'sendMessage');
assert.equal(telegram.chat_id, '@distilledbrew');
assert.equal(bsky.record.$type, 'app.bsky.feed.post');
assert.equal(bsky.record.text, 'Hello');
assert.equal(masto.endpoint, '/api/v1/statuses');
assert.equal(masto.visibility, 'unlisted');
assert.equal(dev.article.body_markdown, '# Hello');
assert.equal(dev.article.published, false);
assert.deepEqual(dev.article.tags, ['web', 'design']);
assert.equal(email.endpoint, '/emails');
assert.equal(email.subject, 'Crafter');
assert.deepEqual(email.to, ['{{SUBSCRIBER_EMAIL}}']);
await api('queue/' + run.id, 'PATCH', { status: 'canceled' });
const inspect = async () =>
  (await api(path + '/preflight', 'POST', options)).items;
const upload = async (declaredType, size) => {
  const file = await api(
    'media',
    'POST',
    {
      draftId: draft.id,
      idempotencyKey: crypto.randomUUID(),
      declaredType,
      fileName: 'asset',
      size,
    },
    201,
  );
  await api('media/' + file.id + '?part=1', 'PUT', new Uint8Array(size));
  await api('media/' + file.id, 'POST', {});
  return file.id;
};
const video = await upload('video/mp4', 32),
  photo = await upload('image/jpeg', 16);
await api(path, 'PATCH', {
  ...input,
  revision: 1,
  mediaIds: [video],
  versions: { Bluesky: 'b'.repeat(301), Mastodon: 'm'.repeat(501) },
});
const blocked = await inspect();
assert.equal(blocked[1].payloadPreview.endpoint, 'sendVideo');
assert(
  !blocked[2].captionValidation.valid && !blocked[3].captionValidation.valid,
);
assert.equal(blocked[4].mediaPreflight.status, 'blocked');
assert(blocked[4].gateReasons.includes('media_blocked'));
const update = {
  ...input,
  revision: 2,
  mediaIds: [photo, video],
  variantGroups: { [video]: 'clip', [photo]: 'clip' },
};
await api(
  path,
  'PATCH',
  { ...update, variantGroups: { [photo]: 'bad group' } },
  400,
);
await api(path, 'PATCH', { ...update, variantGroups: { other: 'wrong' } }, 400);
await api(path, 'PATCH', update);
assert.equal((await api('media/' + video)).variantGroup, 'clip');
await api(
  path,
  'PATCH',
  { ...update, variantGroups: { [video]: 'stale' } },
  409,
);
assert.equal((await api('media/' + video)).variantGroup, 'clip');
const selectedItems = await inspect();
assert.deepEqual(selectedItems[4].mediaPreflight.selectedIds, [photo]);
assert.deepEqual(selectedItems[1].mediaPreflight.selectedIds, [video]);
await api(path, 'PATCH', {
  ...input,
  revision: 3,
  mediaIds: [photo],
  variantGroups: { [photo]: '' },
});
assert.equal((await api('media/' + photo)).variantGroup, undefined);
assert.equal((await inspect())[1].payloadPreview.endpoint, 'sendPhoto');

// Verify the 6 new Slice 11 native preview connectors
const expandedDraft = await api(
  'drafts',
  'POST',
  {
    ...draftInput,
    title: 'Show HN: Open Publisher local dry-run router',
    body: '# Launch notes\n\nDeterministic local dry-run orchestration.',
    versions: {
      Hashnode: '# Hashnode draft\n\nTechnical write-up.',
      Medium: '# Medium draft\n\nEngineering post.',
      Ghost: '# Ghost draft\n\nRelease post.',
      Substack: 'Weekly newsletter draft in Markdown.',
      ProductHunt:
        'Open-source local-first multichannel publishing workbench with strict dry-run gates.',
      HackerNews: '',
    },
    channelSettings: {
      hashnode_publication: 'pub_123',
      hashnode_tags: 'typescript, cloudflare, nextjs',
      medium_subtitle: 'Clean-room local dry-run',
      medium_tags: 'engineering, typescript, oss',
      ghost_tags: 'release, changelog',
      substack_subtitle: 'Issue #11 · Dry-Run Edition',
      producthunt_tagline: 'Local-first multichannel dry-run publisher',
      producthunt_topics: 'Developer Tools, Open Source, Productivity',
      producthunt_maker_comment: 'Hi Product Hunt! Built for safe dry-run launches.',
      hn_url: 'https://github.com/TheVeller/open-publisher',
    },
  },
  201,
);
const expandedPath = 'drafts/' + expandedDraft.id;
const expandedRun = await api(
  expandedPath + '/orchestrate',
  'POST',
  {
    channels: Object.keys(expandedNativeConnectors),
    preferredConnectors: expandedNativeConnectors,
  },
  201,
);
assert.equal(expandedRun.run.mode, 'dry_run');
assert.equal(expandedRun.items.length, 6);
for (const item of expandedRun.items) {
  assert.equal(item.connectorId, expandedNativeConnectors[item.channelId]);
  assert.equal(item.liveAllowed, undefined);
  assert(!item.gateReasons.includes('global_live_gate_off'));
  assert(!item.gateReasons.includes('stub_only'));
  assert.equal(item.externalRef, null);
  assert.equal(item.captionValidation.valid, true);
}
const [hashnode, medium, ghost, substack, producthunt, hackernews] =
  expandedRun.items.map((i) => i.payloadPreview);
assert.equal(hashnode.operation, 'publishPost');
assert.equal(hashnode.variables.input.draft, true);
assert.equal(hashnode.variables.input.publicationId, 'pub_123');
assert.equal(hashnode.variables.input.tags.length, 3);
assert.equal(medium.endpoint, '/v1/users/{{MEDIUM_AUTHOR_ID}}/posts');
assert.equal(medium.publishStatus, 'draft');
assert.deepEqual(medium.tags, ['engineering', 'typescript', 'oss']);
assert.equal(ghost.endpoint, '/ghost/api/admin/posts/');
assert.equal(ghost.posts[0].status, 'draft');
assert.equal(ghost.posts[0].tags.length, 2);
assert.equal(substack.draft, true);
assert.equal(substack.subject, 'Show HN: Open Publisher local dry-run router');
assert.equal(substack.subtitle, 'Issue #11 · Dry-Run Edition');
assert.equal(producthunt.draft, true);
assert.equal(producthunt.tagline, 'Local-first multichannel dry-run publisher');
assert.equal(producthunt.topics.length, 3);
assert.equal(
  producthunt.maker_comment,
  'Hi Product Hunt! Built for safe dry-run launches.',
);
assert.equal(hackernews.endpoint, '/submit');
assert.equal(hackernews.submission_type, 'url');
assert.equal(hackernews.is_show_hn, true);
assert.equal(hackernews.manual, true);
await api('queue/' + expandedRun.run.id, 'PATCH', { status: 'canceled' });

// Verify validation gates on the 6 new native adapters
const invalidDraft = await api(
  'drafts',
  'POST',
  {
    ...draftInput,
    title:
      'INSANE MIND-BLOWING TOOL THAT WILL CHANGE YOUR LIFE FOREVER RIGHT NOW IN 2026 TODAY!!!',
    body: 'x'.repeat(270),
    versions: {
      ProductHunt: 'x'.repeat(270),
      HackerNews: 'Extra text body alongside URL',
    },
    channelSettings: {
      hashnode_tags: 'a,b,c,d,e,f',
      medium_tags: 'a,b,c,d,e,f',
      producthunt_tagline: 't'.repeat(65),
      producthunt_topics: 't1,t2,t3,t4',
      hn_url: 'https://example.com/demo',
    },
  },
  201,
);
const invalidPreflight = await api(
  'drafts/' + invalidDraft.id + '/preflight',
  'POST',
  {
    channels: ['Hashnode', 'Medium', 'ProductHunt', 'HackerNews'],
    preferredConnectors: {
      Hashnode: 'native_hashnode',
      Medium: 'native_medium',
      ProductHunt: 'native_producthunt',
      HackerNews: 'native_hackernews',
    },
  },
);
assert(invalidPreflight.items[0].gateReasons.includes('invalid_tags'));
assert(invalidPreflight.items[1].gateReasons.includes('invalid_tags'));
assert(invalidPreflight.items[2].gateReasons.includes('tagline_too_long'));
assert(invalidPreflight.items[2].gateReasons.includes('description_too_long'));
assert(invalidPreflight.items[2].gateReasons.includes('too_many_topics'));
assert(invalidPreflight.items[3].gateReasons.includes('hn_title_too_long'));
assert(invalidPreflight.items[3].gateReasons.includes('hn_exclamation_mark'));
assert(invalidPreflight.items[3].gateReasons.includes('hn_excessive_caps'));
assert(invalidPreflight.items[3].gateReasons.includes('hn_clickbait_title'));
assert(
  invalidPreflight.items[3].gateReasons.includes('hn_url_and_text_conflict'),
);
// Hacker News rejects media attachments
assert.equal(select(variants, 'HackerNews', 'native_hackernews').status, 'blocked');
// Blog/newsletter native routes accept images and reject videos
assert.equal(
  select(
    variants.map((m) => ({ ...m, mime: 'video/mp4' })),
    'Hashnode',
    'native_hashnode',
  ).status,
  'blocked',
);
assert.deepEqual(select(variants, 'Substack', 'native_substack').selectedIds, [
  '9',
]);

console.log(
  '33 connectors, 14 gated native previews, 3 Telegram methods, text limits, video rejection and atomic media group edits passed.',
);
