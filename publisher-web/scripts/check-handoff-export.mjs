import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  buildCampaignHandoff,
  computeHandoffDedupKey,
  extractUtmSummary,
  renderCampaignHandoffMarkdown,
  sanitizeHandoffText,
} from '../lib/campaign-handoff.ts';
import { base } from './local-test-url.mjs';

// 1. Unit tests for pure campaign-handoff helper
const fakeSecret = 'op_' + 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const fakeNotion = 'ntn_demo_secret_token_987654321';
const fakeBearer = 'Bearer super_secret_token_value_12345';
const sanitized = sanitizeHandoffText(
  `Check ${fakeSecret} and ${fakeNotion} and ${fakeBearer}`,
);
assert(!sanitized.includes(fakeSecret), 'Must redact op_ tokens');
assert(!sanitized.includes(fakeNotion), 'Must redact ntn_ tokens');
assert(!sanitized.includes('super_secret_token_value_12345'), 'Must redact Bearer tokens');
assert(sanitized.includes('[REDACTED]'));

const dedupKey = computeHandoffDedupKey(
  'draft-123',
  3,
  'X',
  'typefully · 101:x',
);
assert.equal(dedupKey, 'dedup:draft-123:v3:X:typefully-101-x');

const utm = extractUtmSummary(
  'Launch guide: https://crafterstation.com/launch?utm_source=x&utm_medium=social&utm_campaign=slice-18-demo.',
  'Full notes: https://crafterstation.com/notes?utm_source=x&utm_medium=social&utm_campaign=slice-18-demo&utm_content=reply',
);
assert.equal(utm.totalUrls, 2);
assert.equal(utm.taggedUrls, 2);
assert.deepEqual(utm.campaigns, ['slice-18-demo']);
assert.deepEqual(utm.sources, ['x']);
assert.deepEqual(utm.mediums, ['social']);
assert.deepEqual(utm.contents, ['reply']);

const unitReport = buildCampaignHandoff({
  workspaceId: 'ws-unit-handoff',
  generatedAt: '2026-12-28T15:00:00.000Z',
  runs: [
    {
      id: 'run-unit-1',
      draftId: 'draft-unit-1',
      draftRevision: 2,
      draftTitle: 'Slice 18 Unit Campaign',
      mode: 'dry_run',
      status: 'queued',
      scheduledAt: '2026-12-29T14:00:00.000Z',
      createdAt: '2026-12-28T14:30:00.000Z',
      notionWritebackStatus: 'preview_only',
      items: [
        {
          id: 'item-1',
          channelId: 'X',
          connectorId: 'typefully',
          accountLabel: 'typefully · 42:x',
          status: 'dry_run_ready',
          scheduledAt: '2026-12-29T14:00:00.000Z',
          a3Status: 'pending',
          duplicateWarning: null,
          gateReasons: ['global_live_gate_off', 'a3_pending'],
          fallbackConnectors: ['native_x', 'postiz'],
          payloadPreview: {
            text: `Shipping dry-run handoff with ${fakeSecret} https://crafterstation.com/demo?utm_source=x&utm_medium=social&utm_campaign=unit-launch`,
            firstComment: 'Auto-plug checklist link https://crafterstation.com/checklist',
          },
        },
      ],
    },
  ],
});

assert.equal(unitReport.dryRunOnly, undefined);
assert.equal(unitReport.liveGate, undefined);
assert.equal(unitReport.liveAllowed, undefined);
assert.equal(unitReport.timezone, 'America/Lima');
assert.equal(unitReport.generatedAtLimaIso, '2026-12-28T10:00:00-05:00');
assert.equal(unitReport.runs[0].items[0].scheduledAtLimaIso, '2026-12-29T09:00:00-05:00');
assert.equal(unitReport.runs[0].items[0].dedupKey, 'dedup:draft-unit-1:v2:X:typefully-42-x');
assert(!unitReport.runs[0].items[0].copyExcerpt.includes(fakeSecret));

const unitMd = renderCampaignHandoffMarkdown(unitReport);
assert(unitMd.includes('# Open Publisher - Campaign Preview Handoff Checklist'));
assert(unitMd.includes('Campaign Preview Handoff Checklist'));
assert(unitMd.includes('liveGate: off') === false);
assert(unitMd.includes('liveAllowed: false') === false);
assert(unitMd.includes('America/Lima'));
assert(unitMd.includes('2026-12-29T09:00:00-05:00'));
assert(unitMd.includes('dedup:draft-unit-1:v2:X:typefully-42-x'));
assert(unitMd.includes('campaign=unit-launch'));
assert(unitMd.includes('Auto-plug checklist link'));
assert(!unitMd.includes(fakeSecret), 'Rendered Markdown must never leak token');
assert(!unitMd.includes('—'), 'Rendered Markdown must not contain em dashes');

// 2. HTTP API verification: GET /api/v1/queue/export?format=markdown|json
assert.equal(
  (
    await fetch(base + '/api/v1/queue/export?format=markdown', {
      headers: { Connection: 'close' },
    })
  ).status,
  401,
  'Unauthenticated /api/v1/queue/export must return 401',
);

const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
  redirect: 'manual',
});
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert(cookie, 'Local sign-in cookie required');
const sessionHeaders = {
  cookie,
  origin: base,
  'Content-Type': 'application/json',
  Connection: 'close',
};

const badFormat = await fetch(base + '/api/v1/queue/export?format=xml', {
  headers: sessionHeaders,
});
assert.equal(badFormat.status, 400);
assert.equal((await badFormat.json()).error.code, 'invalid_export_filter');

// Create a dry-run draft + staggered 2-channel run (X + Threads strictly separate)
const uniqueTag = 'HandoffCheck-' + Date.now().toString(36).toUpperCase();
const createDraftRes = await fetch(base + '/api/v1/drafts', {
  method: 'POST',
  headers: sessionHeaders,
  body: JSON.stringify({
    title: `${uniqueTag} Campaign`,
    body: `Dry-run launch post: https://crafterstation.com/open-publisher?utm_source=x&utm_medium=social&utm_campaign=handoff-check`,
    channelSettings: {
      first_comment_X: 'First comment auto-plug: https://crafterstation.com/docs?utm_source=x&utm_medium=social&utm_campaign=handoff-check&utm_content=reply',
    },
    versions: {
      X: `X copy for ${uniqueTag}: https://crafterstation.com/open-publisher?utm_source=x&utm_medium=social&utm_campaign=handoff-check`,
      Threads: `Threads copy for ${uniqueTag} kept strictly separate from X: https://crafterstation.com/open-publisher?utm_source=threads&utm_medium=social&utm_campaign=handoff-check`,
    },
  }),
});
assert.equal(createDraftRes.status, 201);
const draft = await createDraftRes.json();

const futureIso = new Date(Date.now() + 48 * 3600_000).toISOString();
const orchRes = await fetch(base + `/api/v1/drafts/${draft.id}/orchestrate`, {
  method: 'POST',
  headers: sessionHeaders,
  body: JSON.stringify({
    channels: ['X', 'Threads'],
    preferredConnectors: { Threads: 'postiz' },
    scheduledAt: futureIso,
    staggerMode: 'stagger_15m',
  }),
});
assert.equal(orchRes.status, 201);
const { run } = await orchRes.json();
assert.equal(run.mode, 'dry_run');

const envSecretValues = Object.entries(process.env)
  .filter(([key, val]) => /(KEY|TOKEN|SECRET|PASSWORD)/i.test(key) && val)
  .map(([, val]) => val);

function assertNoSecrets(text, extraSecrets = []) {
  assert(!/\bop_[a-fA-F0-9]{16,}\b/.test(text), 'Must not leak op_ token');
  for (const val of [...envSecretValues, ...extraSecrets]) {
    if (val && val.length >= 6) {
      assert(!text.includes(val), 'Detected potential secret leak in handoff output');
    }
  }
}

let issuedToken = null;
try {
  // Markdown export via session
  const mdRes = await fetch(
    base + `/api/v1/queue/export?format=markdown&runId=${encodeURIComponent(run.id)}`,
    { headers: sessionHeaders },
  );
  assert.equal(mdRes.status, 200);
  assert(
    mdRes.headers.get('content-type')?.includes('text/markdown'),
    'Markdown export must return text/markdown content-type',
  );
  assert(
    mdRes.headers.get('content-disposition')?.includes('.md'),
    'Markdown export must include .md attachment filename',
  );
  const mdBody = await mdRes.text();
  assert(mdBody.includes('# Open Publisher - Campaign Preview Handoff Checklist'));
  assert(mdBody.includes('Campaign Preview Handoff Checklist'));
  assert(mdBody.includes('liveGate: off') === false);
  assert(mdBody.includes('liveAllowed: false') === false);
  assert(mdBody.includes('America/Lima'));
  assert(mdBody.includes('-05:00'));
  assert(mdBody.includes(`${uniqueTag} Campaign`));
  assert(mdBody.includes(`dedup:${draft.id}:v${draft.revision}:X:`));
  assert(mdBody.includes(`dedup:${draft.id}:v${draft.revision}:Threads:`));
  assert(mdBody.includes('campaign=handoff-check'));
  assert(mdBody.includes('First comment auto-plug:'));
  assert(mdBody.includes('X Post and Twitter Post kept separate'));
  assertNoSecrets(mdBody);

  // JSON export via session
  const jsonRes = await fetch(
    base + `/api/v1/queue/export?format=json&runId=${encodeURIComponent(run.id)}`,
    { headers: sessionHeaders },
  );
  assert.equal(jsonRes.status, 200);
  const jsonBody = await jsonRes.json();
  assert.equal(jsonBody.format, 'json');
  assert.equal(jsonBody.dryRunOnly, undefined);
  assert.equal(jsonBody.liveGate, undefined);
  assert.equal(jsonBody.liveAllowed, undefined);
  assert.equal(jsonBody.timezone, 'America/Lima');
  assert.equal(jsonBody.summary.totalRuns, 1);
  assert.equal(jsonBody.summary.totalItems, 2);
  assert.equal(jsonBody.runs.length, 1);
  assert.equal(jsonBody.runs[0].items.length, 2);
  for (const item of jsonBody.runs[0].items) {
    assert(item.scheduledAtLimaIso?.endsWith('-05:00'));
    assert(item.dedupKey.startsWith(`dedup:${draft.id}:v${draft.revision}:`));
    assert.equal(item.liveAllowed, undefined);
    assert(item.utmSummary.taggedUrls >= 1);
  }
  const xItem = jsonBody.runs[0].items.find((i) => i.channelId === 'X');
  assert(xItem?.firstComment?.includes('First comment auto-plug'));
  assertNoSecrets(JSON.stringify(jsonBody));

  // Read-only Bearer token + MCP export_campaign_handoff verification
  const tokenRes = await fetch(base + '/api/v1/tokens', {
    method: 'POST',
    headers: sessionHeaders,
    body: JSON.stringify({ name: 'Handoff export test token', access: 'read' }),
  });
  assert.equal(tokenRes.status, 201);
  issuedToken = await tokenRes.json();

  const bearerMd = await fetch(
    base + `/api/v1/queue/export?format=markdown&runId=${encodeURIComponent(run.id)}`,
    {
      headers: {
        Authorization: 'Bearer ' + issuedToken.token,
        Connection: 'close',
      },
    },
  );
  assert.equal(bearerMd.status, 200);
  const bearerText = await bearerMd.text();
  assert(bearerText.includes(`${uniqueTag} Campaign`));
  assertNoSecrets(bearerText, [issuedToken.token]);

  const client = new Client({
    name: 'open-publisher-handoff-test',
    version: '1.0.0',
  });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(base + '/api/v1/mcp'), {
        requestInit: {
          headers: { Authorization: 'Bearer ' + issuedToken.token },
        },
      }),
    );
    const tools = await client.listTools();
    assert.equal(tools.tools.length, 42);
    const tool = tools.tools.find((t) => t.name === 'export_campaign_handoff');
    assert(tool, 'export_campaign_handoff MCP tool must be registered');
    assert.equal(tool.annotations.readOnlyHint, true);

    const mcpRes = await client.callTool({
      name: 'export_campaign_handoff',
      arguments: { format: 'markdown', runId: run.id },
    });
    assert(!mcpRes.isError, 'export_campaign_handoff MCP call must succeed');
    const sc = mcpRes.structuredContent;
    assert.equal(sc.format, 'markdown');
    assert.equal(sc.dryRunOnly, undefined);
    assert.equal(sc.liveGate, undefined);
    assert.equal(sc.liveAllowed, undefined);
    assert.equal(sc.timezone, 'America/Lima');
    assert.equal(sc.summary.totalRuns, 1);
    assert(sc.markdown.includes(`${uniqueTag} Campaign`));
    assert(sc.markdown.includes('-05:00'));
    assertNoSecrets(JSON.stringify(sc), [issuedToken.token]);
  } finally {
    await client.close();
  }
} finally {
  // Clean up test dispatch run and token
  await fetch(base + `/api/v1/queue/${run.id}`, {
    method: 'PATCH',
    headers: sessionHeaders,
    body: JSON.stringify({ status: 'canceled' }),
  });
  if (issuedToken) {
    const cleanup = await fetch(base + '/api/v1/tokens/' + issuedToken.id, {
      method: 'DELETE',
      headers: sessionHeaders,
    });
    assert.equal(cleanup.status, 200);
  }
}

console.log(
  'Campaign handoff export checks passed (unit, Markdown & JSON REST API, America/Lima, zero-secret-leak, and 42-tool MCP).',
);
