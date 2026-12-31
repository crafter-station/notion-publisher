import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { groupCampaigns } from '../lib/campaigns.ts';
import { assetPreflight } from '../lib/media-preflight.ts';
import { api } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

for (const [key, limit] of [
  ['postly', 5242880],
  ['typefullyNonPro', 10485760],
]) {
  assert.equal(assetPreflight(limit, 'video/mp4')[key].compatible, true);
  assert.equal(assetPreflight(limit + 1, 'video/mp4')[key].compatible, false);
  assert.equal(assetPreflight(1024, 'audio/wav')[key].compatible, false);
}

const early = '2026-12-28T14:00:00.000Z';
const late = '2026-12-29T02:00:00.000Z';
const x = {
  channelId: 'X',
  connectorId: 'postly',
  a3Status: 'approved_once',
  status: 'dry_run_ready',
};
const threads = {
  channelId: 'Threads',
  connectorId: 'postiz',
  a3Status: 'pending',
  status: 'blocked_by_gate',
  scheduledAt: early,
  diagnostics: {
    mediaPreflight: { status: 'blocked' },
    captionValidation: { valid: false },
  },
};
const run = {
  draftId: 'a',
  draftTitle: 'Same title',
  status: 'queued',
  scheduledAt: late,
  items: [x, threads],
};
const runs = [
  run,
  { ...run, items: [x] },
  { ...run, status: 'canceled', scheduledAt: '2027-01-01T00:00:00Z' },
  { ...run, draftId: 'b', scheduledAt: null, items: [x] },
];
const campaigns = groupCampaigns(runs);
assert.equal(campaigns.length, 2);
const { runs: grouped, ...summary } = campaigns[0];
assert.equal(grouped.length, 3);
assert.deepEqual(summary, {
  draftId: 'a',
  draftTitle: 'Same title',
  channelCount: 2,
  itemCount: 3,
  ready: 2,
  blocked: 1,
  preflightIssues: 1,
  approved: 2,
  pending: 1,
  firstScheduledAt: early,
  lastScheduledAt: late,
});
assert.equal(campaigns[1].firstScheduledAt, null);
assert.equal(groupCampaigns(runs, 'postiz')[0].itemCount, 1);
assert.equal(groupCampaigns(runs, 'postiz').length, 1);
assert.equal(groupCampaigns([]).length, 0);

assert.equal((await fetch(base + '/api/v1/media')).status, 401);
await api('media?kind=audio', 'GET', undefined, 400);
const before = await api('media');
assert.equal(before.liveAllowed, undefined);
assert.equal(before.dryRunOnly, undefined);
const demo = await api('demo-seed');
const seed = await api('demo-seed', 'POST', {}, demo.seeded ? 200 : 201);
try {
  const after = (await api('media')).items;
  if (!before.items.length) {
    assert.equal(after.length, 3);
    assert(
      after.every(
        (asset) => asset.metadataOnly && asset.draftId === seed.ids.draftId,
      ),
    );
    await api('media/' + after[0].id + '?download=1', 'GET', undefined, 409);
  } else {
    assert.deepEqual(
      after.map((a) => a.id),
      before.items.map((a) => a.id),
    );
  }
  await api('demo-seed', 'POST', {});
  assert.equal((await api('media')).items.length, after.length);
} finally {
  if (seed.created) await api('demo-seed', 'DELETE');
}

const tag = 'library-' + crypto.randomUUID();
const content = {
  title: tag,
  body: 'Demo',
  versions: { X: 'X version', Threads: 'Threads version' },
};
const draft = await api('drafts', 'POST', content, 201);
async function upload(fileName, declaredType) {
  const claim = await api(
    'media',
    'POST',
    {
      draftId: draft.id,
      fileName,
      declaredType,
      size: 3,
      idempotencyKey: crypto.randomUUID(),
    },
    201,
  );
  const path = 'media/' + claim.id;
  await api(path + '?part=1', 'PUT', new Uint8Array([1, 2, 3]));
  await api(path, 'POST');
  return claim.id;
}
const image = await upload('Cover.png', 'image/png');
const video = await upload('Clip.mp4', 'video/mp4');
const library = async (kind) =>
  (await api('media?kind=' + kind + '&q=' + tag.toUpperCase())).items;
const clips = await library('video');
assert.equal(clips.length, 1);
assert.equal(clips[0].id, video);
assert.equal(clips[0].draftId, draft.id);
assert.equal(clips[0].preflight.devtoVideoWarning, true);
assert.equal(clips[0].preflight.typefullyXVideoRequiresPro, true);
assert.equal(clips[0].preflight.postly.maxBytes, 5242880);
assert.equal(clips[0].preflight.typefullyNonPro.maxBytes, 10485760);
assert.match(clips[0].preflight.tiktokNote, /one video or photos only/i);
assert.equal(clips[0].canDelete, true);
for (const key of [
  'uploadId',
  'etag',
  'idempotencyKey',
  'upload_id',
  'workspace_id',
])
  assert(!(key in clips[0]));
const patch = (revision, mediaIds, expected = 200) =>
  api(
    'drafts/' + draft.id,
    'PATCH',
    { ...content, revision, mediaIds },
    expected,
  );
await patch(draft.revision, [image]);
await api('media/' + image, 'DELETE', undefined, 409);
const simulation = await api(
  'drafts/' + draft.id + '/orchestrate',
  'POST',
  {
    channels: ['X', 'Threads'],
    preferredConnectors: { X: 'postly', Threads: 'postiz' },
  },
  201,
);
const [cover] = await library('image');
assert.equal(cover.id, image);
assert.equal(cover.attached, true);
assert.equal(cover.preflight.devtoVideoWarning, false);
assert.deepEqual(cover.channels, ['Threads', 'X']);
assert.equal(cover.canDelete, false);
const report = await api('queue/export?format=json&draftId=' + draft.id);
assert.equal(report.filters.draftId, draft.id);
assert.deepEqual(
  report.runs.map((row) => row.draftId),
  [draft.id],
);
await patch(draft.revision + 1, []);
await api('media/' + image, 'DELETE', undefined, 409);

const token = await api(
  'tokens',
  'POST',
  { name: 'Media library fixture', access: 'read' },
  201,
);
const client = new Client({ name: 'media-library-check', version: '1.0.0' });
try {
  const headers = { Authorization: 'Bearer ' + token.token };
  const endpoint = new URL(base + '/api/v1/mcp');
  await client.connect(
    new StreamableHTTPClientTransport(endpoint, { requestInit: { headers } }),
  );
  const { tools } = await client.listTools();
  assert.equal(tools.length, 42);
  assert.equal(tools[36].name, 'list_media_assets');
  assert.equal(tools[36].annotations.readOnlyHint, true);
  const result = await client.callTool({
    name: 'list_media_assets',
    arguments: { kind: 'video', q: tag },
  });
  assert(!result.isError);
  assert.deepEqual(result.structuredContent.items, [
    { ...clips[0], canDelete: false },
  ]);
  assert.equal(
    (
      await fetch(base + '/api/v1/media/' + video, {
        method: 'DELETE',
        headers,
      })
    ).status,
    403,
  );
} finally {
  await client.close();
  await api('tokens/' + token.id, 'DELETE');
}

await api('queue/' + simulation.run.id, 'PATCH', { status: 'canceled' });
for (const id of [image, video]) {
  const removed = await api('media/' + id, 'DELETE');
  assert.equal(removed.storageDeleted, false);
  await api('media/' + id, 'GET', undefined, 404);
}
assert.equal((await api('media?q=' + tag)).items.length, 0);
await patch(draft.revision + 2, [image], 409);
console.log(
  'Media library, safe removal, read-only MCP #37, campaign grouping and scoped export passed.',
);
