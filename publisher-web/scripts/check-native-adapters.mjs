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
const channels = Object.keys(preferredConnectors);
const catalog = await api('connectors'),
  health = await api('accounts/health');
for (const list of [catalog, health]) {
  assert.equal(list.items.length, 21);
  for (const id of Object.values(preferredConnectors)) {
    const c = list.items.find((c) => c.id === id);
    assert.equal(c.capabilityMode, 'live_gated');
    assert.equal(c.liveAllowed, false);
    assert.notEqual(c.status, 'stub_only');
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
    !item.liveAllowed && item.gateReasons.includes('global_live_gate_off'),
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
console.log(
  '21 connectors, 6 gated native previews, 3 Telegram methods, text limits, video rejection and atomic media group edits passed.',
);
