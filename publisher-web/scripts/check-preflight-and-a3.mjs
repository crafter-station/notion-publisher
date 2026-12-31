import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { api, draftInput } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

async function load(name) {
  const source = await readFile(
    new URL('../lib/' + name + '.ts', import.meta.url),
    'utf8',
  );
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return import(
    'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
  );
}
const { selectMediaVariantsForChannel: select } = await load('media-preflight');
const counterSource = await readFile(new URL('../lib/platform-text.ts', import.meta.url), 'utf8');
const counterJs = ts.transpileModule(counterSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const counterUrl = 'data:text/javascript;base64,' + Buffer.from(counterJs).toString('base64');
const captionSource = await readFile(new URL('../lib/caption-validator.ts', import.meta.url), 'utf8');
const captionJs = ts.transpileModule(captionSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText.replace("'./platform-text'", JSON.stringify(counterUrl));
const { validateChannelCaption: validate } = await import(
  'data:text/javascript;base64,' + Buffer.from(captionJs).toString('base64')
);
const video = (id, bytes) => ({ id, bytes, mime: 'video/mp4' });
const image = { id: 'photo', bytes: 200, mime: 'image/jpeg' };
const clips = [
  video('full', 57000000),
  video('mid', 16000000),
  video('small', 4100000),
].map((item) => ({ ...item, variantGroup: 'clip' }));
const choice = select(clips, 'Instagram', 'postly');
assert.equal(choice.status, 'auto_selected_variant');
assert.deepEqual(choice.selectedIds, ['small']);
assert.equal(choice.rejected.length, 2);
assert.equal(select([clips[2]], 'Devto', 'postly').status, 'blocked');
assert.equal(
  select([video('limit', 5242880)], 'Instagram', 'postly').status,
  'ok',
);
assert.equal(
  select([video('over', 5242881)], 'Instagram', 'postly').status,
  'blocked',
);
for (const channel of ['Bluesky', 'Mastodon']) {
  assert.equal(
    select([video('limit', 10485760)], channel, 'typefully').status,
    'ok',
  );
  assert.equal(
    select([video('over', 10485761)], channel, 'typefully').status,
    'blocked',
  );
}
const x = select([clips[2]], 'X', 'typefully');
assert(x.warnings.includes('requires_pro'));
assert.equal(x.recommendedFallbackConnector, 'postly');
for (const files of [
  [],
  [image, clips[2]],
  [video('one', 500), video('two', 600)],
])
  assert.equal(select(files, 'TikTok', 'postiz').status, 'blocked');
for (const files of [[image, { ...image, id: 'photo2' }], [clips[2]]])
  assert.equal(select(files, 'TikTok', 'postiz').status, 'ok');
for (const value of [
  '[embed video]',
  '[TODO]',
  '[TBD]',
  '[link]',
  '{{name}}',
  'x'.repeat(281),
])
  assert(!validate('X', value).valid);
assert(validate('X', '😀'.repeat(140)).valid);
assert(!validate('X', '😀'.repeat(141)).valid);
assert(!validate('Devto', '# Title', { tags: [] }).valid);
assert(validate('Devto', '# Title', { tags: ['css'] }).valid);
assert(
  !validate('Reddit', 'Body', { title: 'x'.repeat(301), subreddit: 'example' })
    .valid,
);
assert(!validate('Reddit', 'Body', { title: 'Title' }).valid);
assert.equal((await fetch(base + '/api/v1/approvals')).status, 401);
const connectors = (await api('connectors')).items;
assert.equal(connectors.length, 31);
for (const [id, mode] of Object.entries({
  once: 'stub_only',
  restream: 'dry_run_only',
  skool: 'dry_run_only',
})) {
  const c = connectors.find((item) => item.id === id);
  assert.equal(c.capabilityMode, mode);
  assert.equal(c.liveAllowed, undefined);
}
const { id } = await api('drafts', 'POST', draftInput, 201);
const input = {
  draftId: id,
  campaignLabel: 'Local A3 fixture',
  channelId: 'X',
  accountLabel: 'demo',
};
const created = await api('approvals', 'POST', input, 201);
assert.equal(created.status, 'pending');
await api('approvals', 'POST', input, 409);
const modify = (body, expected = 200) =>
  api('approvals/' + created.id, 'PATCH', body, expected);
await modify({ status: 'consumed' }, 409);
const approved = await modify({
  status: 'approved_once',
  note: 'Local test only',
});
assert(approved.approvedBy && approved.approvedAt && approved.usable);
assert.equal(approved.note, 'Local test only');
const listed = await api(
  'approvals?draftId=' + id + '&channelId=X&status=approved_once',
);
assert.equal(listed.items.length, 1);
const path = 'drafts/' + id + '/';
const options = { channels: ['X'], accountLabels: { X: 'demo' } };
const inspect = async () =>
  (await api(path + 'preflight', 'POST', options)).items[0];
const first = await inspect();
assert.equal(first.a3Status, 'approved_once');
assert.equal(first.liveAllowed, undefined);
assert.deepEqual(first.fallbackConnectors, ['postly', 'native_x', 'postiz']);
assert.equal(first.duplicateWarning, null);
const run = await api(path + 'orchestrate', 'POST', options, 201);
assert.equal(run.items[0].duplicateWarning, null);
assert.equal(run.items[0].a3Status, 'approved_once');
assert(run.items[0].captionValidation.valid);
assert.equal(run.items[0].mediaPreflight.status, 'ok');
const other = await api(path + 'preflight', 'POST', {
  channels: ['X'],
  accountLabels: { X: 'another' },
});
assert.equal(other.items[0].a3Status, 'pending');
assert.equal(other.items[0].duplicateWarning, null);
const second = await api(
  path + 'orchestrate',
  'POST',
  { ...options, preferredConnectors: { X: 'postly' } },
  201,
);
assert(second.items[0].duplicateWarning);
const queued = async () =>
  (await api('queue?connector=typefully')).items.find(
    (item) => item.id === run.run.id,
  ).items[0];
assert((await queued()).duplicateWarning);
await api('queue/' + second.run.id, 'PATCH', { status: 'canceled' });
assert.equal((await queued()).duplicateWarning, null);
assert.equal((await modify({ status: 'consumed' })).status, 'consumed');
await modify({ status: 'consumed' }, 409);
await modify({ status: 'approved_once' }, 409);
assert.equal((await inspect()).a3Status, 'consumed');
const next = await api(
  'approvals',
  'POST',
  { ...input, status: 'approved_once' },
  201,
);
await api('approvals/' + next.id, 'PATCH', { status: 'revoked' });
assert.equal((await inspect()).a3Status, 'revoked');
await api(
  'approvals',
  'POST',
  { ...input, expiresAt: '2001-01-01T00:00:00Z' },
  400,
);
const stale = await api(
  'approvals',
  'POST',
  { ...input, status: 'approved_once' },
  201,
);
await api('drafts/' + id, 'PATCH', {
  ...draftInput,
  revision: 1,
  versions: { X: '[embed video]' },
});
assert.equal((await inspect()).a3Status, 'pending');
assert(!(await inspect()).captionValidation.valid);
await api('approvals/' + stale.id, 'PATCH', { status: 'consumed' }, 409);
const extra = await api(path + 'preflight', 'POST', {
  channels: [
    'LinkedIn',
    'Discord',
    'Telegram',
    'YouTube',
    'Spotify',
    'Skool',
    'Restream',
  ],
});
assert.deepEqual(
  extra.items.map((i) => i.connectorId),
  [
    'composio_linkedin',
    'composio_discord',
    'composio_telegram',
    'composio_youtube',
    'once',
    'skool',
    'restream',
  ],
);
assert(
  extra.items[0].captionValidation.warnings.some((w) =>
    w.includes('plain text'),
  ),
);
assert(
  extra.items
    .slice(-3)
    .every((i) => i.status === 'stub_only' && i.externalRef === null),
);
assert.equal(extra.persisted, false);
// Exercise the actual upload metadata path through local R2 and D1.
const mediaDraft = await api('drafts', 'POST', draftInput, 201);
const mediaIds = [];
for (const size of [16, 32]) {
  const file = await api(
    'media',
    'POST',
    {
      draftId: mediaDraft.id,
      variantGroup: 'same-video',
      idempotencyKey: crypto.randomUUID(),
      size,
      fileName: 'clip.mp4',
      declaredType: 'video/mp4',
    },
    201,
  );
  assert.equal(file.variantGroup, 'same-video');
  await api('media/' + file.id + '?part=1', 'PUT', new Uint8Array(size));
  await api('media/' + file.id, 'POST', {});
  mediaIds.push(file.id);
}
await api('drafts/' + mediaDraft.id, 'PATCH', {
  ...draftInput,
  revision: 1,
  mediaIds,
});
const attached = await api('drafts/' + mediaDraft.id + '/preflight', 'POST', {
  channels: ['Instagram', 'X'],
});
assert.deepEqual(attached.items[0].payloadPreview.mediaIds, [mediaIds[1]]);
assert.equal(attached.items[0].mediaPreflight.status, 'auto_selected_variant');
assert(attached.items[1].gateReasons.includes('requires_pro'));
console.log(
  'Media variants, captions, 27 connectors, scoped one-time approvals, revision safety and cross-provider duplicates passed.',
);
