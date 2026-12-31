import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { api, draftInput } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

const draft = await api('drafts', 'POST', draftInput, 201);
const path = 'drafts/' + draft.id;
const runs = new Set();
async function simulate(options = {}) {
  const result = await api(
    path + '/orchestrate',
    'POST',
    { channels: ['X'], ...options },
    201,
  );
  runs.add(result.run.id);
  return result;
}
async function cancel(id) {
  await api('queue/' + id, 'PATCH', { status: 'canceled' });
  runs.delete(id);
}
const strict = { dedupPolicy: 'block', preferredConnectors: { X: 'postly' } };
try {
  const first = await simulate();
  const blocked = await simulate({ ...strict, channels: ['X', 'Threads'] });
  const [x, threads] = blocked.items;
  assert.equal(x.status, 'blocked_by_gate');
  assert.equal(x.diagnostics.duplicateBlocked, true);
  assert.equal(x.diagnostics.existingRunId, first.run.id);
  assert.equal(x.diagnostics.existingConnectorId, first.items[0].connectorId);
  assert.equal(threads.duplicateWarning, null);
  assert.equal(
    (await simulate({ ...strict, accountLabels: { X: '@other' } })).items[0]
      .duplicateWarning,
    null,
  );
  for (const options of [{}, { dedupPolicy: 'warn' }]) {
    const warning = await simulate({
      ...options,
      preferredConnectors: strict.preferredConnectors,
    });
    assert.equal(warning.items[0].duplicateWarning, 'active_dispatch_exists');
    assert.notEqual(warning.items[0].status, 'blocked_by_gate');
    await cancel(warning.run.id);
  }
  await cancel(first.run.id);
  const retry = await api('queue/' + blocked.run.id, 'PATCH', {
    action: 'reverify',
  });
  assert.equal(retry.items[0].duplicateWarning, null);
  for (const id of runs) await cancel(id);
  const race = await Promise.all([simulate(strict), simulate(strict)]);
  assert.equal(
    race.filter((r) => r.items[0].diagnostics.duplicateBlocked).length,
    1,
  );
  for (const id of runs) await cancel(id);

  const claim = await api(
    'media',
    'POST',
    {
      draftId: draft.id,
      fileName: 'video.mp4',
      declaredType: 'video/mp4',
      size: 3,
      idempotencyKey: crypto.randomUUID(),
    },
    201,
  );
  const mediaPath = 'media/' + claim.id;
  await api(mediaPath + '?part=1', 'PUT', new Uint8Array([1, 2, 3]));
  await api(mediaPath, 'POST');
  const attach = (revision, mediaIds) =>
    api(path, 'PATCH', { ...draftInput, revision, mediaIds });
  await attach(draft.revision, [claim.id]);
  const primary = { preferredConnectors: { X: 'typefully' } };
  const plain = await simulate(primary);
  assert.equal(plain.items[0].connectorId, 'typefully');
  assert(plain.items[0].mediaPreflight.warnings.includes('requires_pro'));
  const switched = await simulate({ ...primary, autoFallback: true });
  const [item] = switched.items;
  assert.equal(item.connectorId, plain.items[0].fallbackConnectors[0]);
  assert.equal(item.diagnostics.fallbackApplied, true);
  assert.equal(item.diagnostics.originalConnectorId, 'typefully');
  assert.equal(item.diagnostics.fallbackReason, 'requires_pro');
  assert.equal(item.mediaPreflight.status, 'ok');
  assert.deepEqual(item.mediaPreflight.selectedIds, [claim.id]);
  assert.equal(item.liveAllowed, undefined);
  assert.deepEqual(
    (await api('queue/' + switched.run.id)).items[0].diagnostics,
    item.diagnostics,
  );
  const name = 'delete_unused_media_asset';
  for (const access of ['read', 'write']) {
    const token = await api(
      'tokens',
      'POST',
      { name: 'Slice 24 fixture', access },
      201,
    );
    const client = new Client({ name: 'slice-24', version: '1.0.0' });
    try {
      await client.connect(
        new StreamableHTTPClientTransport(new URL(base + '/api/v1/mcp'), {
          requestInit: { headers: { Authorization: 'Bearer ' + token.token } },
        }),
      );
      const tool = (await client.listTools()).tools[37];
      assert.equal(tool.name, name);
      assert.equal(tool.annotations.readOnlyHint, false);
      const remove = () =>
        client.callTool({ name, arguments: { id: claim.id } });
      assert.equal((await remove()).isError, true);
      if (access === 'write') {
        const mcp = await client.callTool({
          name: 'orchestrate_draft',
          arguments: {
            id: draft.id,
            channels: ['X'],
            ...primary,
            accountLabels: { X: '@mcp' },
            autoFallback: true,
            dedupPolicy: 'block',
          },
        });
        runs.add(mcp.structuredContent.run.id);
        assert.equal(
          mcp.structuredContent.items[0].diagnostics.fallbackApplied,
          true,
        );
        await attach(draft.revision + 1, []);
        assert.equal((await remove()).isError, true);
        for (const id of runs) await cancel(id);
        const removed = await remove();
        assert.equal(removed.structuredContent.storageDeleted, false);
        await api(mediaPath, 'GET', undefined, 404);
      }
    } finally {
      await client.close();
      await api('tokens/' + token.id, 'DELETE');
    }
  }
} finally {
  for (const id of runs) await cancel(id);
}
console.log(
  'Duplicate policies, concurrent dispatches, media fallback and MCP #38 passed.',
);
