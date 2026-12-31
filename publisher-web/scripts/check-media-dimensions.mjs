import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  evaluateDimensionHints,
  formatAspectRatio,
  sniffImageDimensions,
} from '../lib/media-dimensions.ts';
import { applyMediaDimensionColumns } from '../lib/server/ensure-media-dimensions.ts';
import { api, draftInput } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

function bytes(values) {
  return Uint8Array.from(values);
}

function fourcc(text) {
  return [...text].map((char) => char.charCodeAt(0));
}

function png(width, height) {
  return bytes([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    (width >>> 24) & 255, (width >>> 16) & 255, (width >>> 8) & 255, width & 255,
    (height >>> 24) & 255, (height >>> 16) & 255, (height >>> 8) & 255, height & 255,
  ]);
}

function gif(label, width, height) {
  return bytes([
    ...fourcc(label),
    width & 255, (width >> 8) & 255,
    height & 255, (height >> 8) & 255,
  ]);
}

function jpeg(marker, width, height) {
  return bytes([
    0xff, 0xd8, 0xff, marker, 0x00, 0x08, 0x08,
    (height >> 8) & 255, height & 255,
    (width >> 8) & 255, width & 255,
    0x01,
  ]);
}

function webp(tag, payload) {
  const chunk = [
    ...fourcc(tag),
    payload.length & 255,
    (payload.length >> 8) & 255,
    (payload.length >> 16) & 255,
    (payload.length >> 24) & 255,
    ...payload,
  ];
  if (payload.length & 1) chunk.push(0);
  const riffSize = 4 + chunk.length;
  return bytes([
    ...fourcc('RIFF'),
    riffSize & 255, (riffSize >> 8) & 255, (riffSize >> 16) & 255, (riffSize >> 24) & 255,
    ...fourcc('WEBP'),
    ...chunk,
  ]);
}

const wide = png(640, 360);
assert.deepEqual(sniffImageDimensions(wide, 'image/png'), { width: 640, height: 360 });
assert.equal(sniffImageDimensions(wide, 'image/jpeg'), null);
assert.equal(sniffImageDimensions(wide.subarray(0, 8), 'image/png'), null);
assert.deepEqual(sniffImageDimensions(gif('GIF87a', 32, 32)), { width: 32, height: 32 });
assert.deepEqual(sniffImageDimensions(gif('GIF89a', 16, 9), 'image/gif'), { width: 16, height: 9 });
assert.deepEqual(sniffImageDimensions(jpeg(0xc0, 640, 360), 'image/jpeg'), { width: 640, height: 360 });
assert.deepEqual(sniffImageDimensions(jpeg(0xc2, 80, 80), 'image/jpg'), { width: 80, height: 80 });
assert.deepEqual(
  sniffImageDimensions(webp('VP8X', [0, 0, 0, 0, 0x7f, 0x02, 0x00, 0x67, 0x01, 0x00]), 'image/webp'),
  { width: 640, height: 360 },
);
assert.deepEqual(
  sniffImageDimensions(webp('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 0x80, 0x02, 0x68, 0x01])),
  { width: 640, height: 360 },
);
const vp8lBits = 639 | (359 << 14);
assert.deepEqual(
  sniffImageDimensions(webp('VP8L', [
    0x2f,
    vp8lBits & 255,
    (vp8lBits >> 8) & 255,
    (vp8lBits >> 16) & 255,
    (vp8lBits >> 24) & 255,
  ])),
  { width: 640, height: 360 },
);
assert.deepEqual(formatAspectRatio(640, 360), { label: '16:9', orientation: 'landscape' });
assert.deepEqual(formatAspectRatio(1080, 1920), { label: '9:16', orientation: 'portrait' });
assert.deepEqual(formatAspectRatio(500, 500), { label: '1:1', orientation: 'square' });

const vertical = evaluateDimensionHints({ kind: 'video', width: 1080, height: 1920, durationSec: 18 });
const xHints = vertical.filter((hint) => hint.channel === 'X');
const threadHints = vertical.filter((hint) => hint.channel === 'Threads');
assert.equal(xHints[0].level, 'ready');
assert.equal(xHints[0].message, 'Aspect ratio within 1:2 to 2:1.');
assert.equal(threadHints[0].level, 'warn');
assert.equal(threadHints[0].message, 'Aspect ratio outside 4:5 to 1.91:1.');
assert.notEqual(xHints[0], threadHints[0]);
assert.deepEqual(
  vertical.map((hint) => hint.channel).filter((channel, index, all) => all.indexOf(channel) === index),
  ['X', 'Threads', 'TikTok', 'YouTube'],
);
assert.equal(vertical.some((hint) => ['Twitter', 'X Post', 'Twitter Post'].includes(hint.channel)), false);
assert.equal(evaluateDimensionHints({ kind: 'audio', width: 1, height: 1 }).length, 0);

const sqlite = new DatabaseSync(':memory:');
sqlite.exec(`
  CREATE TABLE media_uploads (id TEXT PRIMARY KEY);
  CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT UNIQUE);
`);
function adapter(db) {
  function wrap(statement, args) {
    return {
      all: async () => ({ results: args ? statement.all(...args) : statement.all() }),
      first: async () => (args ? statement.get(...args) : statement.get()) ?? null,
      run: async () => {
        if (args) statement.run(...args);
        else statement.run();
        return {};
      },
      bind(...values) {
        return wrap(statement, values);
      },
    };
  }
  return { prepare: (query) => wrap(db.prepare(query)) };
}
const db = adapter(sqlite);
await applyMediaDimensionColumns(db);
await applyMediaDimensionColumns(db);
const columns = sqlite.prepare('PRAGMA table_info(media_uploads)').all().map((row) => row.name);
assert.deepEqual(columns.filter((name) => ['width', 'height', 'duration_sec'].includes(name)), [
  'width', 'height', 'duration_sec',
]);
assert.equal(
  sqlite.prepare("SELECT COUNT(*) AS n FROM d1_migrations WHERE name='0018_media_dimensions'").get().n,
  1,
);
sqlite.close();

const draft = await api('drafts', 'POST', draftInput, 201);
async function upload(fields, file) {
  const claim = await api(
    'media',
    'POST',
    {
      draftId: draft.id,
      idempotencyKey: crypto.randomUUID(),
      size: file.byteLength,
      ...fields,
    },
    201,
  );
  await api('media/' + claim.id + '?part=1', 'PUT', file);
  await api('media/' + claim.id, 'POST');
  return claim.id;
}

const imageId = await upload(
  { fileName: 'slice25-wide.png', declaredType: 'image/png' },
  wide,
);
const keptId = await upload(
  { fileName: 'slice25-kept.png', declaredType: 'image/png', width: 100, height: 200 },
  wide,
);
const videoMarker = 'slice25-vertical-' + crypto.randomUUID();
const videoId = await upload(
  {
    fileName: videoMarker + '.mp4',
    declaredType: 'video/mp4',
    width: 1080,
    height: 1920,
    durationSec: 18,
  },
  bytes([1, 2, 3]),
);
const rejected = await api(
  'media',
  'POST',
  {
    draftId: draft.id,
    idempotencyKey: crypto.randomUUID(),
    fileName: 'slice25-bad.png',
    declaredType: 'image/png',
    size: wide.byteLength,
    width: 0,
    height: 10,
  },
  400,
);
assert.equal(rejected.error.code, 'invalid_media');

const library = await api('media');
assert.equal(library.dryRunOnly, undefined);
assert.equal(library.liveAllowed, undefined);
const image = library.items.find((item) => item.id === imageId);
const kept = library.items.find((item) => item.id === keptId);
const video = library.items.find((item) => item.id === videoId);
assert.equal(image.width, 640);
assert.equal(image.height, 360);
assert.equal(image.durationSec, null);
assert.equal(image.aspectRatio, '16:9');
assert.equal(image.orientation, 'landscape');
assert.equal(image.dimensionHints.find((hint) => hint.channel === 'X').level, 'ready');
assert.equal(image.dimensionHints.find((hint) => hint.channel === 'Threads').level, 'ready');
assert.equal(kept.width, 100);
assert.equal(kept.height, 200);
assert.equal(video.width, 1080);
assert.equal(video.height, 1920);
assert.equal(video.durationSec, 18);
assert.equal(video.aspectRatio, '9:16');
assert.equal(video.orientation, 'portrait');
assert.equal(video.dimensionHints.find((hint) => hint.channel === 'X').level, 'ready');
assert.equal(video.dimensionHints.find((hint) => hint.channel === 'Threads').level, 'warn');
assert.equal(
  video.dimensionHints.some((hint) => ['Twitter', 'X Post', 'Twitter Post'].includes(hint.channel)),
  false,
);

const listed = (await api('media?kind=video&q=' + encodeURIComponent(videoMarker))).items;
assert.equal(listed.length, 1);
assert.equal(listed[0].id, videoId);
const token = await api('tokens', 'POST', { name: 'Slice 25 fixture', access: 'read' }, 201);
const client = new Client({ name: 'media-dimensions-check', version: '1.0.0' });
try {
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + '/api/v1/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + token.token } },
    }),
  );
  const result = await client.callTool({
    name: 'list_media_assets',
    arguments: { kind: 'video', q: videoMarker },
  });
  assert.equal(Boolean(result.isError), false);
  assert.equal(result.structuredContent.dryRunOnly, undefined);
  assert.equal(result.structuredContent.liveAllowed, undefined);
  assert.equal(result.structuredContent.items.length, 1);
  const mcpItem = result.structuredContent.items[0];
  assert.equal(mcpItem.canDelete, false);
  assert.equal(mcpItem.width, listed[0].width);
  assert.equal(mcpItem.height, listed[0].height);
  assert.equal(mcpItem.durationSec, listed[0].durationSec);
  assert.equal(mcpItem.aspectRatio, listed[0].aspectRatio);
  assert.equal(mcpItem.orientation, listed[0].orientation);
  assert.deepEqual(mcpItem.dimensionHints, listed[0].dimensionHints);
} finally {
  await client.close();
}

console.log('Media dimensions passed: sniffers, idempotent columns, declared values, library and MCP hints.');
