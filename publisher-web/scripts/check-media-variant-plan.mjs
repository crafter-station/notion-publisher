import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  buildMediaVariantPlan,
  POSTLY_MAX_BYTES,
  sanitizeMediaFileName,
} from '../lib/media-variant-planner.ts';
import { api, draftInput } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

const dirtyName = 'slice27 weird;$(rm).mp4';
const safeName = sanitizeMediaFileName(dirtyName);
assert.equal(safeName.includes(';'), false);
assert.equal(safeName.includes('$'), false);
assert.equal(safeName.includes(' '), false);
assert.equal(safeName.includes('('), false);
assert.equal(safeName.includes('..'), false);

const oversized = buildMediaVariantPlan({
  fileName: '../secret name;rm.png',
  declaredType: 'image/png',
  size: POSTLY_MAX_BYTES + 1,
  width: 2000,
  height: 2000,
});
assert.equal(oversized.length, 8);
const oversizedX = oversized.find((entry) => entry.channel === 'x');
const oversizedThreads = oversized.find((entry) => entry.channel === 'threads');
assert.equal(oversizedX.status, 'needs_variant');
assert.equal(oversizedThreads.status, 'needs_variant');
assert.notEqual(oversizedX, oversizedThreads);
assert.match(oversizedX.reasons.join(' '), /5242880-byte Postly cap/);
assert.match(oversizedX.localCommand, /^magick '/);
assert.equal(oversizedX.localCommand.includes('secret name'), false);
assert.equal(oversizedX.localCommand.includes(';'), false);
assert.equal(oversizedX.localCommand.includes('$'), false);
assert.match(oversizedX.localCommand, /secret_name_rm-x\.jpg/);
assert.match(oversizedThreads.localCommand, /secret_name_rm-threads\.jpg/);
assert.equal(oversized.find((entry) => entry.channel === 'youtube').status, 'unsupported');

const vertical = buildMediaVariantPlan(
  {
    fileName: dirtyName,
    declaredType: 'video/mp4',
    size: 3,
    width: 1080,
    height: 1920,
    durationSec: 18,
  },
  ['x', 'threads', 'tiktok', 'devto', 'twitter', 'x_post'],
);
const byChannel = Object.fromEntries(vertical.map((entry) => [entry.channel, entry]));
assert.equal(byChannel.x.status, 'ready');
assert.match(byChannel.x.reasons.join(' '), /Typefully non-Pro/);
assert.equal(byChannel.x.reasons.some((reason) => reason.includes('Threads')), true);
assert.equal(byChannel.threads.status, 'needs_variant');
assert.equal(byChannel.threads.reasons.some((reason) => reason.includes('Typefully')), false);
assert.equal(byChannel.tiktok.status, 'ready');
assert.equal(byChannel.tiktok.targetAspect, '9:16');
assert.equal(byChannel.devto.status, 'unsupported');
assert.match(byChannel.devto.reasons.join(' '), /Dev\.to rejects video/);
assert.equal(byChannel.twitter.status, 'unsupported');
assert.equal(byChannel.x_post.status, 'unsupported');
assert.notEqual(byChannel.x.targetAspect, byChannel.threads.targetAspect);
assert.match(byChannel.threads.localCommand, /^ffmpeg -y -i '/);
assert.match(byChannel.threads.localCommand, new RegExp(safeName.replace('.', '\\.')));
assert.equal(byChannel.threads.localCommand.includes(dirtyName), false);
assert.equal(byChannel.x.localCommand, '');
assert.equal(byChannel.devto.localCommand, '');

const missing = await api('media/missing-media-id/variant-plan', 'GET', undefined, 404);
assert.equal(missing.error.code, 'media_not_found');

const draft = await api('drafts', 'POST', draftInput, 201);
const claim = await api(
  'media',
  'POST',
  {
    draftId: draft.id,
    idempotencyKey: crypto.randomUUID(),
    fileName: dirtyName,
    declaredType: 'video/mp4',
    size: 3,
    width: 1080,
    height: 1920,
    durationSec: 18,
  },
  201,
);
await api('media/' + claim.id + '?part=1', 'PUT', Uint8Array.from([1, 2, 3]));
await api('media/' + claim.id, 'POST');

const plan = await api(
  'media/' + claim.id + '/variant-plan?channels=x,threads,tiktok,devto',
);
assert.equal(plan.dryRunOnly, undefined);
assert.equal(plan.liveAllowed, undefined);
assert.equal(plan.serverTranscode, false);
assert.deepEqual(
  plan.channels.map((entry) => entry.channel),
  ['x', 'threads', 'tiktok', 'devto'],
);
assert.equal(plan.channels[0].status, 'ready');
assert.equal(plan.channels[1].status, 'needs_variant');
assert.equal(plan.channels[2].status, 'ready');
assert.equal(plan.channels[3].status, 'unsupported');
assert.equal(plan.channels[1].localCommand.includes(dirtyName), false);
assert.match(plan.channels[1].localCommand, /^ffmpeg /);

const token = await api('tokens', 'POST', { name: 'Slice 27 fixture', access: 'read' }, 201);
const client = new Client({ name: 'media-variant-plan-check', version: '1.0.0' });
try {
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + '/api/v1/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + token.token } },
    }),
  );
  const listed = await client.listTools();
  assert.equal(listed.tools.length, 42);
  const tool = listed.tools.find((entry) => entry.name === 'plan_media_variants');
  assert.equal(listed.tools[41].name, 'plan_media_variants');
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.equal(tool.annotations.destructiveHint, false);
  const result = await client.callTool({
    name: 'plan_media_variants',
    arguments: {
      id: claim.id,
      channels: ['x', 'threads', 'tiktok', 'devto'],
    },
  });
  assert.equal(Boolean(result.isError), false);
  assert.equal(result.structuredContent.serverTranscode, false);
  assert.equal(result.structuredContent.dryRunOnly, undefined);
  assert.equal(result.structuredContent.channels[0].channel, 'x');
  assert.equal(result.structuredContent.channels[1].channel, 'threads');
  assert.notEqual(
    result.structuredContent.channels[0].status,
    result.structuredContent.channels[1].status,
  );
  const absent = await client.callTool({
    name: 'plan_media_variants',
    arguments: { id: 'missing-media-id' },
  });
  assert.equal(absent.isError, true);
  assert.equal(JSON.parse(absent.content[0].text).error.code, 'media_not_found');
} finally {
  await client.close();
}

console.log('Media variant plan passed: Postly cap, TikTok vs Dev.to, separate X and Threads, sanitized commands, 404, and read-only MCP.');
