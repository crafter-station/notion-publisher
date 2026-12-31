import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';
import { api, draftInput } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';
const {
  compilePostizDryRunPayload: compile,
  readPostizIntegrations: discover,
} = await tsImport('../lib/server/postiz-adapter.ts', import.meta.url);
const { postizIntegrations } = await tsImport(
  '../lib/postiz-integrations.ts',
  import.meta.url,
);
const { publisherDiff } = await tsImport(
  '../lib/notion-write-plan.ts',
  import.meta.url,
);
const original = globalThis.fetch;
let reads = 0;
try {
  globalThis.fetch = async (url, options) => {
    reads++;
    assert.equal(url, 'http://localhost:4007/api/public/v1/integrations');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.Authorization, 'fixture');
    return Response.json([
      {
        id: 'id',
        identifier: 'x',
        name: 'local',
        disabled: false,
        extra: 'fixture',
      },
    ]);
  };
  assert.deepEqual(await discover({}), { configured: false });
  const result = await discover({
    POSTIZ_API_KEY: 'fixture',
    POSTIZ_BASE_URL: 'http://localhost:4007',
  });
  assert.equal(result.accounts.length, 1);
  assert(!JSON.stringify(result).includes('fixture'));
  const info = { title: 'Photo walk', text: 'A draft', integrationId: 'local' };
  assert.equal(postizIntegrations.length, 34);
  for (const { id, channelId } of postizIntegrations) {
    const { payload, issues } = compile({
      ...info,
      channelId,
      settings: { ['postiz_variant_' + channelId]: id },
    });
    assert.equal(payload.type, 'draft');
    if (channelId === 'Skool') {
      assert(issues.includes('discover_only'));
      assert(!payload.posts.length);
      continue;
    }
    assert.equal(
      payload.posts[0].settings.__type,
      id === 'wrapcast' ? 'warpcast' : id,
    );
  }
  const video = { id: 'video', mime: 'video/mp4', bytes: 1200 },
    photo = { id: 'photo', mime: 'image/jpeg', bytes: 900 };
  const tiktok = (media) =>
    compile({
      ...info,
      channelId: 'TikTok',
      media,
      settings: { tiktok_method: 'DIRECT_POST', tiktok_privacy: 'SELF_ONLY' },
    });
  assert.equal(tiktok([video]).payload.posts[0].settings.title, undefined);
  assert.equal(
    tiktok([photo, photo]).payload.posts[0].settings.title,
    info.title,
  );
  assert(
    tiktok([photo, video]).issues.includes('single_video_or_photos_required'),
  );
  assert(
    compile({ ...info, channelId: 'TikTok', media: [video] }).issues.includes(
      'posting_method_required',
    ),
  );
  assert(
    compile({
      ...info,
      channelId: 'TikTok',
      media: [video],
      settings: { tiktok_method: 'DIRECT_POST' },
    }).issues.includes('privacy_required'),
  );
  assert(
    compile({ ...info, channelId: 'Devto' }).issues.includes('invalid_tags'),
  );
  assert.deepEqual(
    compile({
      ...info,
      channelId: 'Devto',
      settings: { devto_tags: 'web, css' },
    }).payload.posts[0].settings.tags,
    [
      { value: 'web', label: 'web' },
      { value: 'css', label: 'css' },
    ],
  );
  assert.equal(
    compile({ ...info, channelId: 'Threads', text: 'First\n\n\n\nSecond' })
      .payload.posts[0].value.length,
    2,
  );
  assert.equal(reads, 1);
} finally {
  globalThis.fetch = original;
}
// Isolate the Worker bindings to verify both parent identifiers without network access.
const source = (
  await readFile(new URL('../lib/server/notion.ts', import.meta.url), 'utf8')
)
  .replace(
    "import { env } from 'cloudflare:workers';",
    "const env={NOTION_DATABASE_ID:'db',NOTION_TOKEN:'fixture'};",
  )
  .replace(
    "import { providerFetch } from './provider-fetch';",
    'const providerFetch=(input,init)=>globalThis.fetch(input,init);',
  )
  .replace(
    "import { ApiError } from './context';",
    'class ApiError extends Error {}',
  );
const js = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { readNotionPage } = await import(
  'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
);
try {
  const parent = { database_id: 'db', data_source_id: 'source' };
  globalThis.fetch = async (url, init) => {
    assert.equal(init.method, 'GET');
    assert.equal(init.headers['Notion-Version'], '2025-09-03');
    return Response.json({
      parent,
      properties: { Status: { status: { name: 'Draft' } } },
    });
  };
  const verified = await readNotionPage('page', 'source');
  assert.equal(
    publisherDiff(verified.properties).diff.find(
      (row) => row.field === 'Status',
    ).after,
    'Draft',
  );
  await assert.rejects(readNotionPage('page', 'other'));
  parent.database_id = 'other';
  await assert.rejects(readNotionPage('page', 'source'));
} finally {
  globalThis.fetch = original;
}
const snapshot = publisherDiff({
  'Post ID': {
    rich_text: [{ plain_text: 'x: old\n' }, { plain_text: 'threads: prev' }],
  },
  'Por aprobar': { checkbox: false },
  Vence: { date: { start: '2030-01-01' } },
});
assert.equal(
  snapshot.diff.find((d) => d.field === 'Post ID').after,
  'x: old\nthreads: prev',
);
assert.equal(
  snapshot.diff.find((d) => d.field === 'Por aprobar').before,
  false,
);
assert.equal(
  snapshot.diff.find((d) => d.field === 'Vence').before.start,
  '2030-01-01',
);
for (const path of ['accounts/health', 'notion/writeback-preview'])
  assert.equal((await fetch(base + '/api/v1/' + path)).status, 401);
const health = await api('accounts/health');
assert.equal(health.items.length, 33);
assert.equal(
  Object.values(health.summary).reduce((a, b) => a + b, 0),
  33,
);
assert(health.items.every((c) => !c.liveAllowed));
{
  const skoolHealth = health.items.find((c) => c.id === 'skool');
  assert.equal(
    skoolHealth.status,
    skoolHealth.configured ? 'read_only' : 'missing_config',
    'MySkool health must report read_only when configured',
  );
}
assert.equal(health.summary.stub_only, health.items.filter(c => c.capabilityMode === 'manual').length);
for (const [id, pattern] of [
  ['postly', /5 MB/],
  ['typefully', /10 MB/],
  ['composio_linkedin', /plain text/],
])
  assert.match(
    health.items.find((c) => c.id === id).caveats.join(' '),
    pattern,
  );
assert.match(health.warnings.join(' '), /OAuth/);
const draft = await api('drafts', 'POST', draftInput, 201);
const channels = ['X', 'Threads', 'Farcaster', 'Skool', 'Instagram'];
// Threads defaults to primary providers (Typefully -> Postly), with Postiz as compatibility fallback.
const result = await api(
  'drafts/' + draft.id + '/orchestrate',
  'POST',
  { channels, preferredConnectors: { Farcaster: 'postiz' } },
  201,
);
assert.equal(result.run.mode, 'dry_run');
const saved = await api('queue/' + result.run.id);
assert.deepEqual(
  saved.items.map((i) => i.channelId),
  channels,
);
assert.equal(saved.items[0].connectorId, 'typefully');
assert.equal(saved.items[1].connectorId, 'typefully');
assert.notEqual(saved.items[1].connectorId, 'postiz');
assert.equal(saved.items[1].payloadPreview.platforms.threads.enabled, true);
assert.equal(saved.items[2].connectorId, 'postiz');
assert.equal(
  saved.items[2].payloadPreview.posts[0].settings.__type,
  'warpcast',
);
assert.equal(saved.items[4].connectorId, 'postly');
const bridge = await api('notion/writeback-preview?runId=' + result.run.id);
assert(
  !bridge.notionWritten && bridge.previewOnly && bridge.requiresConfirmation,
);
assert.deepEqual(bridge.invariants, {
  'X Post': true,
  'Twitter Post': true,
  'Postly Plan': true,
});
assert.equal(bridge.source, 'unlinked');
assert(
  bridge.diff.length === 6 &&
    bridge.diff.every(
      (d) => !d.changed && d.before === d.after && !d.available,
    ),
);
assert.equal(bridge.postIdMerge.onReadFailure, 'abort');
assert.deepEqual(bridge.properties, {});
await api(
  'notion/writeback-preview?runId=' + crypto.randomUUID(),
  'GET',
  undefined,
  404,
);
await api('queue/' + result.run.id, 'PATCH', { status: 'canceled' });
console.log(
  'Passed: 34 Postiz variants, GET-only discovery, 27 health records, 5 persisted channels, 6 unchanged fields and 3 protected properties.',
);
