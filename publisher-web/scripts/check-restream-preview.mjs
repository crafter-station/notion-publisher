// Restream dry-run requests follow the official Events API.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const cache = new Map();
async function load(url) {
  if (cache.has(url.href)) return cache.get(url.href);
  const source = await readFile(url, 'utf8');
  let js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const match of js.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const dep = await load(new URL(match[1] + '.ts', url));
    js = js.replace(match[0], 'from ' + JSON.stringify(dep));
  }
  const data = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
  cache.set(url.href, data);
  return data;
}
const root = new URL('../lib/', import.meta.url);
const { buildProviderDryRun } = await import(await load(new URL('provider-dry-run.ts', root)));
const { restreamPreview } = await import(await load(new URL('restream-preview.ts', root)));
const d = { channel: 'Twitch', format: 'live' };
const draft = (settings = {}) => ({ title: 'Draft title', bodyFor: () => 'Stream description', settings });
const p = buildProviderDryRun(d, 'Restream', draft({ stream_title: 'Live title', stream_start: '2027-01-14T19:00:00-05:00' }), [], 'studio');
assert.equal(p.request.url, 'https://api.restream.io/v2/user/events/new');
assert.equal(p.request.method, 'POST');
assert.deepEqual(p.request.body, { streamType: 'studio', title: 'Live title', description: 'Stream description', scheduledFor: '2027-01-15T00:00:00.000Z' });
assert.equal(p.dryRunOnly, undefined);
assert.equal(p.liveAllowed, undefined);
assert.equal(p.sent, false);
assert.equal(buildProviderDryRun(d, 'Livepush', draft()).request, undefined);
assert.equal(buildProviderDryRun(d, null, draft()).request, undefined);
const unscheduled = restreamPreview({ title: 'Title', description: '', settings: {} });
assert.deepEqual(unscheduled.body, { streamType: 'encoder', title: 'Title' });
assert.equal(restreamPreview({ title: 'Title', description: '', settings: { event_start: '2027-01-14T19:00:00Z' } }).body.scheduledFor, '2027-01-14T19:00:00.000Z');
for (const start of ['2027-01-14 19:00', '2027-01-14T19:00:00', '2027-02-30T19:00:00Z', '2027-01-14T24:00:00Z', 'tomorrow']) {
  const bad = buildProviderDryRun(d, 'Restream', draft({ stream_start: start }));
  assert.equal(bad.status, 'needs review', start);
  assert.equal(bad.request.body.scheduledFor, undefined, start);
}
const attached = buildProviderDryRun(d, 'Restream', draft(), [{ id: 'local', mime: 'image/png', bytes: 10 }]);
assert.equal(attached.request.body.streamType, 'encoder');
assert.equal(attached.request.mediaSteps[0].role, 'thumbnail');
assert.deepEqual(Object.keys(attached.request.body).sort(), ['description', 'streamType', 'title']);
assert.deepEqual(attached.request.mediaSteps[0].steps.map((step) => [step.method, step.url]), [
  ['POST', 'https://api.restream.io/v2/user/events-thumbnails'],
  ['GET', 'https://api.restream.io/v2/user/events-thumbnails/{thumbnailId}'],
  ['PUT', 'https://api.restream.io/v2/user/events/{eventId}/thumbnail'],
]);
assert.equal(attached.request.mediaSteps[0].steps[0].headers['Content-Type'], 'image/png');
assert.deepEqual(attached.request.mediaSteps[0].steps[0].body, { localMediaId: 'local', sendAs: 'raw file bytes' });

const video = { id: 'local-video', fileName: 'replay.mp4', mime: 'video/mp4', bytes: 1000 };
const cover = { id: 'cover', fileName: 'cover.png', mime: 'image/png', bytes: 1000 };
const storageId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const liveVideo = buildProviderDryRun(d, 'Restream', draft(), [video], 'encoder');
assert.equal(liveVideo.request.body.streamType, 'encoder');
assert.equal(liveVideo.request.mediaSteps[0].role, 'unused');
assert.equal(liveVideo.status, 'needs review');

const pendingVideo = buildProviderDryRun(d, 'Restream', draft(), [video, cover], 'file');
assert.equal(pendingVideo.request.body.streamType, 'file');
assert.equal(pendingVideo.request.body.fileId, '<Restream Video Storage file UUID>');
assert.deepEqual(pendingVideo.request.mediaSteps.map((m) => m.role), ['video', 'thumbnail']);
assert.equal(pendingVideo.status, 'needs review');

const readyVideo = buildProviderDryRun(d, 'Restream', draft(), [video, cover], 'file', storageId);
assert.deepEqual(readyVideo.request.body, { streamType: 'file', fileId: storageId, title: 'Draft title', description: 'Stream description' });
assert.deepEqual(readyVideo.missing, []);
assert.equal(readyVideo.liveAllowed, undefined);
assert.equal(readyVideo.sent, false);
assert.equal(readyVideo.request.body.loopsCount, undefined);

for (const [files, id] of [
  [[video, { ...video, id: 'second' }], storageId],
  [[], ''],
  [[video], 'local-video'],
  [[{ ...cover, bytes: 21 * 1024 * 1024 }], ''],
  [[cover, { ...cover, id: 'second-cover' }], ''],
  [[{ id: 'audio', mime: 'audio/mpeg', bytes: 10 }], ''],
]) {
  const source = files.some((file) => file.mime.startsWith('video/')) || !files.length ? 'file' : 'encoder';
  const result = buildProviderDryRun(d, 'Restream', draft(), files, source, id);
  assert.equal(result.status, 'needs review', JSON.stringify(files));
  assert.ok(result.missing.length, JSON.stringify(files));
}
const boundary = buildProviderDryRun(d, 'Restream', draft(), [{ ...cover, bytes: 20 * 1000 * 1000 }], 'studio');
assert.deepEqual(boundary.missing, []);
const near = buildProviderDryRun(d, 'Restream', draft(), [{ ...cover, bytes: 20 * 1000 * 1000 + 1 }], 'studio');
assert.equal(near.status, 'needs review');
const { parseChannelSettings } = await import(await load(new URL('channel-settings.ts', root)));
const { contentTypeById } = await import(await load(new URL('content-types.ts', root)));
const savedVideo = parseChannelSettings({ content_type: 'stream', restream_file_id: storageId });
assert.equal(savedVideo.restream_file_id, storageId);
assert.deepEqual(parseChannelSettings({ restream_file_id: '' }), {});
assert.throws(() => parseChannelSettings({ restream_file_id: 123 }));
assert.throws(() => parseChannelSettings({ restream_file_id: 'x'.repeat(101) }));
assert.ok(contentTypeById('stream').fields.some((field) => field.key === 'restream_file_id'));
const savedPreview = buildProviderDryRun(d, 'Restream', draft(savedVideo), [video], 'file', savedVideo.restream_file_id);
assert.equal(savedPreview.request.body.fileId, storageId);
assert.equal(savedPreview.liveAllowed, undefined);
console.log('Restream dry-run request tests passed.');
