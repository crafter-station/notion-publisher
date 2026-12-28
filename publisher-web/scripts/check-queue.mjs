import assert from 'node:assert/strict';
import { api, draftInput } from './dispatch-fixture.mjs';
const draft = await api('drafts', 'POST', draftInput, 201);
const path = 'drafts/' + draft.id + '/orchestrate';
const future = new Date(Date.now() + 3600000).toISOString();
await api(
  path,
  'POST',
  { channels: ['X'], scheduledAt: '2000-01-01T00:00:00Z' },
  400,
);
const { run } = await api(
  path,
  'POST',
  { channels: ['Reddit', 'Skool'], scheduledAt: future },
  201,
);
assert.equal(run.status, 'queued');
const endpoint = 'queue/' + run.id;
const patch = (body, status = 200) => api(endpoint, 'PATCH', body, status);
const queue = await api('queue?status=queued&connector=skool');
const stored = queue.items.find((i) => i.id === run.id);
assert.equal(stored.draftTitle, draftInput.title);
assert.equal(stored.scheduledAt, future);
assert.equal(stored.items.length, 2);
const saved = await api(endpoint);
assert.equal(saved.items[0].payloadPreview.text, draftInput.versions.Reddit);
assert.equal(saved.notionWritebackPlan.notionWritten,false);
assert.equal(stored.items.find(i=>i.channelId==='Reddit').diagnostics.captionValidation.valid,true);
assert(
  stored.items
    .find((i) => i.connectorId === 'skool')
    .gateReasons.includes('discover_only'),
);
assert(
  !(await api('queue?connector=postiz')).items.some((i) => i.id === run.id),
);
await api('queue?status=published', 'GET', undefined, 400);
await patch({ status: 'published' }, 400);
await patch({ action: 'reverify', status: 'canceled' }, 400);
await patch({ scheduledAt: 'invalid' }, 400);
const later = new Date(Date.now() + 7200000).toISOString();
assert.equal((await patch({ scheduledAt: later })).run.scheduledAt, later);
await api('drafts/' + draft.id, 'PATCH', {
  ...draftInput,
  revision: 1,
  versions: { Reddit: 'Changed' },
});
const verified = await patch({ action: 'reverify' });
assert.equal(verified.run.draftRevision, 2);
assert.equal(verified.run.scheduledAt, later);
assert.equal(verified.items[0].payloadPreview.text, 'Changed');
assert.equal((await patch({ scheduledAt: null })).run.status, 'partial_stub');
assert.equal((await patch({ status: 'canceled' })).run.status, 'canceled');
await patch({ action: 'reverify' }, 409);
await patch({ scheduledAt: later }, 409);
assert.equal(
  (await api('queue?status=canceled')).items.find((i) => i.id === run.id).items
    .length,
  2,
);
console.log(
  'Queue persistence, filters, rescheduling, revision refresh and terminal cancellation passed.',
);
