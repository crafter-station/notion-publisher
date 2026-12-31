import assert from 'node:assert/strict';
import { base } from './local-test-url.mjs';
import { api, draftInput } from './dispatch-fixture.mjs';

// 1. Auth guards on new endpoints
assert.equal((await fetch(base + '/api/v1/routing-rules')).status, 401);
assert.equal(
  (
    await fetch(base + '/api/v1/drafts/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', connection: 'close' },
      body: JSON.stringify({ items: [] }),
    })
  ).status,
  401,
);

// 2. Custom routing rules (D1 + orchestrator priority + explicit override + reset)
const initialRules = await api('routing-rules');
assert.equal(initialRules.liveAllowed, undefined);
assert.equal(initialRules.defaults.Telegram[0], 'composio_telegram');

const draft = await api('drafts', 'POST', draftInput, 201);
const orchestratePath = 'drafts/' + draft.id + '/orchestrate';

try {
  // Ensure clean default for Telegram first
  await api('routing-rules', 'PUT', { channelId: 'Telegram', reset: true });
  const defaultRun = await api(
    orchestratePath,
    'POST',
    { channels: ['Telegram'] },
    201,
  );
  assert.equal(defaultRun.items[0].connectorId, 'composio_telegram');
  assert.equal(defaultRun.run.mode, 'dry_run');

  // Validation rejects incompatible or duplicate connectors
  await api(
    'routing-rules',
    'PUT',
    { channelId: 'Telegram', connectorOrder: ['gumroad'] },
    400,
  );
  await api(
    'routing-rules',
    'PUT',
    {
      channelId: 'Telegram',
      connectorOrder: ['native_telegram', 'native_telegram'],
    },
    400,
  );
  await api(
    'routing-rules',
    'PUT',
    { channelId: 'UnknownChannel', connectorOrder: ['postly'] },
    400,
  );

  // Save custom priority order for Telegram
  const saved = await api('routing-rules', 'PUT', {
    channelId: 'Telegram',
    connectorOrder: ['native_telegram', 'composio_telegram', 'postly'],
  });
  assert.equal(saved.channelId, 'Telegram');
  assert.deepEqual(saved.connectorOrder, [
    'native_telegram',
    'composio_telegram',
    'postly',
  ]);
  assert.equal(saved.liveAllowed, undefined);

  const afterSave = await api('routing-rules');
  const rule = afterSave.items.find((r) => r.channelId === 'Telegram');
  assert(rule, 'Saved Telegram rule must be listed');
  assert.equal(rule.effectiveOrder[0], 'native_telegram');

  const catalogAfterSave = await api('connectors');
  assert(
    catalogAfterSave.items
      .find((c) => c.id === 'native_telegram')
      .primaryChannels.includes('Telegram'),
  );

  // Orchestrate now picks native_telegram automatically
  const customRun = await api(
    orchestratePath,
    'POST',
    { channels: ['Telegram'] },
    201,
  );
  assert.equal(customRun.run.mode, 'dry_run');
  assert.equal(customRun.items[0].connectorId, 'native_telegram');
  assert.equal(customRun.items[0].liveAllowed, undefined);

  // Per-request preferredConnectors still wins over workspace rule
  const explicitOverride = await api(
    orchestratePath,
    'POST',
    {
      channels: ['Telegram'],
      preferredConnectors: { Telegram: 'postly' },
    },
    201,
  );
  assert.equal(explicitOverride.items[0].connectorId, 'postly');
} finally {
  // Always restore default Telegram routing rule
  await api('routing-rules', 'PUT', { channelId: 'Telegram', reset: true });
}

const restoredRun = await api(
  orchestratePath,
  'POST',
  { channels: ['Telegram'] },
  201,
);
assert.equal(restoredRun.items[0].connectorId, 'composio_telegram');

// 3. Batch JSON import (2 campaign items + dry-run orchestration)
const jsonBatch = await api(
  'drafts/import',
  'POST',
  {
    orchestrateDryRun: true,
    items: [
      {
        title: 'Campaign Batch JSON 1',
        body: 'Launching Slice 7 routing and previews.',
        channels: ['X', 'LinkedIn'],
        versions: { X: 'Short X post for Slice 7' },
      },
      {
        title: 'Campaign Batch JSON 2',
        body: '# Deep dive\nMarkdown article body.',
        channels: ['Devto'],
        channelSettings: { devto_tags: 'web, typescript' },
      },
    ],
  },
  201,
);
assert.equal(jsonBatch.format, 'json');
assert.equal(jsonBatch.importedCount, 2);
assert.equal(jsonBatch.orchestratedCount, 2);
assert.equal(jsonBatch.liveAllowed, undefined);
assert.equal(jsonBatch.items.length, 2);
assert.deepEqual(jsonBatch.items[0].channels, ['X', 'LinkedIn']);
assert.equal(jsonBatch.items[0].mode, 'dry_run');
assert(jsonBatch.items[0].runId);
assert(jsonBatch.items[1].runId);

const fetchedDraft = await api('drafts/' + jsonBatch.items[0].draftId);
assert.equal(fetchedDraft.title, 'Campaign Batch JSON 1');
const inspectedRun = await api('queue/' + jsonBatch.items[0].runId);
assert.equal(inspectedRun.run.mode, 'dry_run');
assert.equal(inspectedRun.run.liveAllowed, undefined);

// Reject live mode or invalid payload
await api(
  'drafts/import',
  'POST',
  {
    mode: 'live',
    items: [{ title: 'Blocked', body: 'Never live' }],
  },
  400,
);

// 4. Batch CSV import (2 campaign items + dry-run orchestration)
const csvText = [
  'title,body,channels,orchestrateDryRun,devto_tags',
  '"Campaign Batch CSV 1","Hello, world from CSV!","Bluesky|Threads",true,',
  '"Campaign Batch CSV 2","Newsletter preview body.","Email",true,',
].join('\n');
const csvBatch = await api(
  'drafts/import',
  'POST',
  {
    format: 'csv',
    csv: csvText,
  },
  201,
);
assert.equal(csvBatch.format, 'csv');
assert.equal(csvBatch.importedCount, 2);
assert.equal(csvBatch.orchestratedCount, 2);
assert.equal(csvBatch.liveAllowed, undefined);
assert.deepEqual(csvBatch.items[0].channels, ['Bluesky', 'Threads']);
assert.deepEqual(csvBatch.items[1].channels, ['Email']);
assert.equal(csvBatch.items[0].mode, 'dry_run');
assert.equal(csvBatch.items[1].mode, 'dry_run');

const csvDraft = await api('drafts/' + csvBatch.items[0].draftId);
assert.equal(csvDraft.body, 'Hello, world from CSV!');

console.log(
  'Routing rules (D1 + orchestrator override + reset) and JSON/CSV batch dry-run import passed.',
);
