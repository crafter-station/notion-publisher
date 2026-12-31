import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  getBestTimeSlots,
  getUpcomingBestTimeSlotsLima,
  suggestNextBestSlotLima,
} from '../lib/best-time-slots.ts';
import { base } from './local-test-url.mjs';

// 1. Unit tests for Best-Time Slots in America/Lima (-05:00)
const majorChannels = [
  'X',
  'LinkedIn',
  'Instagram',
  'Threads',
  'Bluesky',
  'Mastodon',
  'YouTube',
  'TikTok',
  'Reddit',
  'Devto',
  'Hashnode',
  'Medium',
  'Ghost',
  'Substack',
  'Email',
  'ProductHunt',
  'HackerNews',
];

for (const channelId of majorChannels) {
  const slots = getBestTimeSlots(channelId);
  assert(slots.length >= 1, `Expected at least 1 slot for ${channelId}`);
  for (const slot of slots) {
    assert.match(slot.time, /^\d{2}:\d{2}$/, `Invalid HH:mm for ${channelId}`);
    assert(slot.label.length > 0 && !slot.label.includes('—'));
    assert(slot.rationale.length > 0 && !slot.rationale.includes('—'));
  }
}

// ProductHunt must be 02:01 Lima (= 00:01 PT)
const phSlots = getBestTimeSlots('ProductHunt');
assert.equal(phSlots[0].time, '02:01');
const phBefore = suggestNextBestSlotLima(
  'ProductHunt',
  '2026-12-29T01:30:00-05:00',
);
assert.equal(phBefore.iso, '2026-12-29T02:01:00-05:00');
assert(phBefore.iso.endsWith('-05:00'));
assert(phBefore.limaLabel.includes('America/Lima'));
assert(phBefore.rationale.includes('00:01 PT'));

const phAfter = suggestNextBestSlotLima(
  'ProductHunt',
  '2026-12-29T02:05:00-05:00',
);
assert.equal(phAfter.iso, '2026-12-30T02:01:00-05:00');

// HackerNews must be 09:00 Lima
const hnSlots = getBestTimeSlots('HackerNews');
assert.equal(hnSlots[0].time, '09:00');
const hnNext = suggestNextBestSlotLima(
  'HackerNews',
  '2026-12-29T08:00:00-05:00',
);
assert.equal(hnNext.iso, '2026-12-29T09:00:00-05:00');
assert(hnNext.iso.endsWith('-05:00'));

// X rolls through 09:00 -> 12:30 -> 18:30 -> next day 09:00
assert.equal(
  suggestNextBestSlotLima('X', '2026-12-29T09:00:00-05:00').iso,
  '2026-12-29T12:30:00-05:00',
);
assert.equal(
  suggestNextBestSlotLima('X', '2026-12-29T19:00:00-05:00').iso,
  '2026-12-30T09:00:00-05:00',
);

// Alias normalization and fallback
assert.deepEqual(getBestTimeSlots('Twitter'), getBestTimeSlots('X'));
assert.deepEqual(getBestTimeSlots('Dev.to'), getBestTimeSlots('Devto'));
assert.deepEqual(getBestTimeSlots('HN'), getBestTimeSlots('HackerNews'));
const fallbackSlots = getBestTimeSlots('UnknownFutureChannel');
assert.equal(fallbackSlots.length, 3);
assert.equal(
  suggestNextBestSlotLima('UnknownFutureChannel', '2026-12-29T08:00:00-05:00')
    .iso,
  '2026-12-29T09:00:00-05:00',
);

// Upcoming slots sorted chronologically with exact -05:00 offsets
const upcomingX = getUpcomingBestTimeSlotsLima(
  'X',
  '2026-12-29T10:00:00-05:00',
);
assert.deepEqual(
  upcomingX.map((s) => s.iso),
  [
    '2026-12-29T12:30:00-05:00',
    '2026-12-29T18:30:00-05:00',
    '2026-12-30T09:00:00-05:00',
  ],
);

// 2. HTTP API verification: GET /api/v1/safety-audit
assert.equal(
  (
    await fetch(base + '/api/v1/safety-audit', {
      headers: { Connection: 'close' },
    })
  ).status,
  401,
  'Unauthenticated /api/v1/safety-audit must return 401',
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

const apiRes = await fetch(base + '/api/v1/safety-audit', {
  headers: sessionHeaders,
});
assert.equal(apiRes.status, 200);
const audit = await apiRes.json();

function assertAuditShape(payload, knownSecretValues = []) {
  assert.equal(payload.dryRunEnforced, undefined);
  assert.equal(payload.globalLiveGate, undefined);
  assert.equal(payload.livePublishAllowed, undefined);
  assert.equal(payload.liveAllowed, undefined);

  assert.equal(payload.connectors.total, 34);
  assert.equal(
    payload.connectors.configured + payload.connectors.unconfigured,
    34,
  );
  assert.equal(payload.connectors.items.length, 34);
  for (const item of payload.connectors.items) {
    assert.equal(typeof item.id, 'string');
    assert.equal(typeof item.layer, 'string');
    assert.equal(typeof item.configured, 'boolean');
    assert(Array.isArray(item.missingEnvKeys));
    for (const keyName of item.missingEnvKeys) {
      assert.match(
        keyName,
        /^[A-Z0-9_]+$/,
        `Env key must be an uppercase env var NAME only, got: ${keyName}`,
      );
    }
    if (item.configured) {
      assert.equal(item.missingEnvKeys.length, 0);
    }
  }

  assert(payload.migrations.count >= 18);
  assert.equal(payload.migrations.latest, '0018_media_dimensions');

  assert.deepEqual(payload.notionInvariants, {
    collection: 'collection://23bda243-5b46-81f8-9470-000b99ae1182',
    presentationOnly: true,
    schemaChangesAllowed: false,
    xAndTwitterSeparate: true,
    untouchedFields: ['X Post', 'Twitter Post', 'Postly Plan'],
  });

  assert(Array.isArray(payload.webhookRoutes));
  assert.equal(payload.webhookRoutes.length, 12);
  assert(payload.webhookRoutes.includes('/api/v1/webhooks/zernio'));
  assert(payload.webhookRoutes.includes('/webhooks/publish'));
  assert(payload.webhookRoutes.includes('/webhooks/draft-typefully'));
  assert(payload.webhookRoutes.includes('/webhooks/publish-postiz'));

  assert.deepEqual(payload.mcp, {
    endpoint: '/api/v1/mcp',
    toolCount: 42,
    readOnlyDefault: true,
  });

  // Zero secret values leaked check
  const serialized = JSON.stringify(payload);
  assert(!serialized.includes('op_'), 'Bearer token must never leak in audit');
  assert(!serialized.includes('—'), 'No em dashes allowed in audit payload');
  for (const secretVal of knownSecretValues) {
    if (secretVal && secretVal.length >= 6) {
      assert(
        !serialized.includes(secretVal),
        'Detected potential secret value leaked in safety audit response',
      );
    }
  }
}

const envSecretValues = Object.entries(process.env)
  .filter(([key, val]) => /(KEY|TOKEN|SECRET|PASSWORD)/i.test(key) && val)
  .map(([, val]) => val);

assertAuditShape(audit, envSecretValues);

// 3. Bearer token + MCP get_safety_audit verification
const tokenRes = await fetch(base + '/api/v1/tokens', {
  method: 'POST',
  headers: sessionHeaders,
  body: JSON.stringify({ name: 'Safety audit test token', access: 'read' }),
});
assert.equal(tokenRes.status, 201);
const issuedToken = await tokenRes.json();

try {
  const bearerRes = await fetch(base + '/api/v1/safety-audit', {
    headers: {
      Authorization: 'Bearer ' + issuedToken.token,
      Connection: 'close',
    },
  });
  assert.equal(bearerRes.status, 200);
  const bearerAudit = await bearerRes.json();
  assertAuditShape(bearerAudit, [...envSecretValues, issuedToken.token]);

  const client = new Client({
    name: 'open-publisher-safety-test',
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
    assert.equal(tools.tools.length, bearerAudit.mcp.toolCount);
    assert.deepEqual(
      tools.tools.slice(38, 41).map((tool) => tool.name),
      ['list_team_members', 'invite_team_member', 'remove_team_member'],
    );
    const auditTool = tools.tools.find((t) => t.name === 'get_safety_audit');
    assert(auditTool, 'get_safety_audit MCP tool must be registered');
    assert.equal(auditTool.annotations.readOnlyHint, true);

    const mcpRes = await client.callTool({
      name: 'get_safety_audit',
      arguments: {},
    });
    assert(!mcpRes.isError, 'get_safety_audit MCP tool must succeed');
    assertAuditShape(mcpRes.structuredContent, [
      ...envSecretValues,
      issuedToken.token,
    ]);
  } finally {
    await client.close();
  }
} finally {
  const cleanup = await fetch(base + '/api/v1/tokens/' + issuedToken.id, {
    method: 'DELETE',
    headers: sessionHeaders,
  });
  assert.equal(cleanup.status, 200);
}

console.log(
  'Safety audit & America/Lima best-time slots checks passed (unit, REST API, zero-secret-leak, and 42-tool MCP).',
);
