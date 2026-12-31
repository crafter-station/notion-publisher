import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { inspectPostizDryRun } from '../lib/postiz-dry-run-inspector.ts';
import { readPostizIntegrations } from '../lib/server/postiz-adapter.ts';
import { base } from './local-test-url.mjs';

const VALID_PROBE_STATUSES = new Set([
  'ready-dry-run',
  'env-missing',
  'configured-gated',
]);

// ---------------------------------------------------------------------------
// 1. Pure unit tests: Clean-Room Postiz Dry-Run Compiler & Validator
// ---------------------------------------------------------------------------
const originalFetch = globalThis.fetch;
let unitFetchCalls = 0;
try {
  globalThis.fetch = async () => {
    unitFetchCalls++;
    throw new Error('inspectPostizDryRun must never perform network calls');
  };

  // America/Lima wall-clock -> ISO UTC conversion (UTC-5)
  const devtoRes = inspectPostizDryRun({
    variantId: 'devto',
    integrationId: 'acct-devto-1',
    title: 'Open Publisher Dry-Run',
    text: '# Clean-Room Guide\n\nNo AGPL code copied.',
    settings: { devto_tags: 'web, typescript' },
    scheduleLima: '2026-12-29T09:00',
  });
  assert.equal(devtoRes.ok, true);
  assert.equal(devtoRes.data.dryRun, true);
  assert.equal(devtoRes.data.liveAllowed, undefined);
  assert.equal(devtoRes.data.httpPostSent, false);
  assert.equal(devtoRes.data.agplCleanRoom, true);
  assert.equal(devtoRes.data.endpoint, '/api/public/v1/posts');
  assert.equal(devtoRes.data.channelId, 'Devto');
  assert.equal(devtoRes.data.variantId, 'devto');
  assert.equal(devtoRes.data.postizType, 'devto');
  assert.equal(devtoRes.data.schedule.valid, true);
  assert.equal(devtoRes.data.schedule.utcIso, '2026-12-29T14:00:00.000Z');
  assert.equal(devtoRes.data.schedule.limaIso, '2026-12-29T09:00:00-05:00');
  assert.equal(devtoRes.data.validation.valid, true);
  assert.deepEqual(devtoRes.data.validation.issues, []);
  assert.equal(devtoRes.data.payload.type, 'draft');
  assert.equal(devtoRes.data.payload.date, '2026-12-29T14:00:00.000Z');
  assert(
    devtoRes.data.curlPreview.includes(
      "Authorization: <POSTIZ_API_KEY>",
    ),
    'curl preview must use <POSTIZ_API_KEY> placeholder',
  );
  assert(
    devtoRes.data.curlPreview.includes('/api/public/v1/posts'),
    'curl preview must target /api/public/v1/posts',
  );
  assert(
    devtoRes.data.curlPreview.includes('"type":"draft"'),
    'curl preview payload must enforce type: draft',
  );

  // Farcaster wrapcast -> warpcast __type mapping
  const farcasterRes = inspectPostizDryRun({
    variantId: 'wrapcast',
    integrationId: 'acct-fc-1',
    title: 'Warpcast check',
    text: 'Shipping clean-room Postiz dry-run inspector.',
    scheduleLima: '2026-12-29T18:30',
  });
  assert.equal(farcasterRes.ok, true);
  assert.equal(farcasterRes.data.postizType, 'warpcast');
  assert.equal(farcasterRes.data.schedule.utcIso, '2026-12-29T23:30:00.000Z');
  assert.equal(farcasterRes.data.validation.valid, true);

  // Invalid calendar date rejected cleanly via validation issue
  const badDateRes = inspectPostizDryRun({
    variantId: 'x',
    integrationId: 'acct-x-1',
    title: 'Bad date test',
    text: 'Check invalid calendar day',
    scheduleLima: '2026-02-31T09:00',
  });
  assert.equal(badDateRes.ok, true);
  assert.equal(badDateRes.data.schedule.valid, false);
  assert(badDateRes.data.validation.issues.includes('invalid_schedule'));

  // Missing required TikTok settings + media validation
  const tiktokBad = inspectPostizDryRun({
    variantId: 'tiktok',
    integrationId: 'acct-tt-1',
    title: 'Clip',
    text: 'Missing media and settings',
    scheduleLima: '2026-12-29T12:00',
  });
  assert.equal(tiktokBad.ok, true);
  assert.equal(tiktokBad.data.validation.valid, false);
  assert(tiktokBad.data.validation.issues.includes('posting_method_required'));
  assert(tiktokBad.data.validation.issues.includes('privacy_required'));
  assert(
    tiktokBad.data.validation.issues.includes(
      'single_video_or_photos_required',
    ),
  );

  // Unknown variant rejected
  const unknownVariant = inspectPostizDryRun({
    variantId: 'nonexistent-provider',
    title: 'Nope',
    text: 'Nope',
  });
  assert.equal(unknownVariant.ok, false);
  assert.equal(unknownVariant.code, 'unknown_postiz_variant');

  // Mismatched variant + channel rejected
  const mismatch = inspectPostizDryRun({
    channelId: 'Threads',
    variantId: 'devto',
    title: 'Mismatch',
    text: 'Mismatch',
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.code, 'variant_channel_mismatch');

  assert.equal(
    unitFetchCalls,
    0,
    'inspectPostizDryRun must never call fetch',
  );
} finally {
  globalThis.fetch = originalFetch;
}

// ---------------------------------------------------------------------------
// 2. Unit test: readPostizIntegrations stays strictly GET-only and scrubs keys
// ---------------------------------------------------------------------------
let postizGetCalls = 0;
try {
  globalThis.fetch = async (url, init) => {
    postizGetCalls++;
    assert.equal(url, 'http://localhost:4007/api/public/v1/integrations');
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'manual');
    assert.equal(init.headers.Authorization, 'dummy-secret-token-value');
    return Response.json([
      {
        id: 'int-1',
        name: 'Crafter X',
        identifier: 'x',
        disabled: false,
      },
    ]);
  };

  assert.deepEqual(await readPostizIntegrations({}), { configured: false });
  const discovered = await readPostizIntegrations({
    POSTIZ_API_KEY: 'dummy-secret-token-value',
    POSTIZ_BASE_URL: 'http://localhost:4007',
  });
  assert.equal(discovered.configured, true);
  assert.equal(discovered.accounts.length, 1);
  assert(!JSON.stringify(discovered).includes('dummy-secret-token-value'));
  assert.equal(postizGetCalls, 1);
} finally {
  globalThis.fetch = originalFetch;
}

// ---------------------------------------------------------------------------
// 3. HTTP API tests: POST /api/v1/connectors/probe & POST /api/v1/postiz/dry-run
// ---------------------------------------------------------------------------
for (const path of ['/api/v1/connectors/probe', '/api/v1/postiz/dry-run']) {
  const unauth = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Connection: 'close' },
    body: '{}',
  });
  assert.equal(
    unauth.status,
    401,
    `Unauthenticated ${path} must return 401`,
  );
}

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

const envSecretValues = Object.entries(process.env)
  .filter(([key, val]) => /(KEY|TOKEN|SECRET|PASSWORD)/i.test(key) && val)
  .map(([, val]) => val);

function assertNoSecrets(payload, extraSecrets = []) {
  const serialized = JSON.stringify(payload);
  assert(!serialized.includes('op_'), 'API bearer token must never leak');
  for (const secretVal of [...envSecretValues, ...extraSecrets]) {
    if (secretVal && secretVal.length >= 6) {
      assert(
        !serialized.includes(secretVal),
        'Detected potential secret value leaked in probe/inspector payload',
      );
    }
  }
}

function assertProbeReport(report, expectedCount, extraSecrets = []) {
  assert.equal(report.liveGate, undefined);
  assert.equal(report.liveAllowed, undefined);
  assert.equal(report.dryRunEnforced, undefined);
  assert.equal(report.externalMutationsPerformed, false);
  assert.equal(report.items.length, expectedCount);
  assert.equal(report.summary.total, expectedCount);
  assert.equal(
    report.summary['ready-dry-run'] +
      report.summary['configured-gated'] +
      report.summary['env-missing'],
    expectedCount,
  );
  for (const item of report.items) {
    assert(VALID_PROBE_STATUSES.has(item.status), `Invalid status: ${item.status}`);
    assert.equal(item.liveGate, undefined);
    assert.equal(item.liveAllowed, undefined);
    assert(Array.isArray(item.requiredEnvVars));
    assert(Array.isArray(item.missingEnvVars));
    for (const envName of [...item.requiredEnvVars, ...item.missingEnvVars]) {
      assert.match(
        envName,
        /^[A-Z0-9_]+$/,
        `Env var must be an uppercase NAME only, got: ${envName}`,
      );
    }
    assert(typeof item.fallbackRoute?.note === 'string');
    assert(Array.isArray(item.fallbackRoute?.alternatives));
    assert(typeof item.rateLimitGuidance?.limitSummary === 'string');
    assert(typeof item.rateLimitGuidance?.retryPolicy === 'string');
    assert.equal(typeof item.rateLimitGuidance?.maxRetries, 'number');
  }
  assertNoSecrets(report, extraSecrets);
}

// 3a. Probe all 27 connectors via session cookie
const probeAllRes = await fetch(base + '/api/v1/connectors/probe', {
  method: 'POST',
  headers: sessionHeaders,
  body: '{}',
});
assert.equal(probeAllRes.status, 200);
const probeAll = await probeAllRes.json();
assertProbeReport(probeAll, 31);
assert.equal(probeAll.scope, 'all');

const restreamItem = probeAll.items.find((i) => i.connectorId === 'restream');
assert(restreamItem);
assert.equal(restreamItem.status, 'env-missing');

const postizItem = probeAll.items.find((i) => i.connectorId === 'postiz');
assert(postizItem);
assert(postizItem.postizDiscovery);
assert.equal(postizItem.postizDiscovery.method, 'GET');
assert.equal(postizItem.postizDiscovery.endpoint, '/api/public/v1/integrations');
assert(postizItem.fallbackRoute.alternatives.length > 0);

// 3b. Single connector probe + invalid connector rejection
const probeSingleRes = await fetch(base + '/api/v1/connectors/probe', {
  method: 'POST',
  headers: sessionHeaders,
  body: JSON.stringify({ connectorId: 'postiz' }),
});
assert.equal(probeSingleRes.status, 200);
const probeSingle = await probeSingleRes.json();
assertProbeReport(probeSingle, 1);
assert.equal(probeSingle.scope, 'postiz');
assert.equal(probeSingle.items[0].connectorId, 'postiz');

const probeBadRes = await fetch(base + '/api/v1/connectors/probe', {
  method: 'POST',
  headers: sessionHeaders,
  body: JSON.stringify({ connectorId: 'nonexistent_connector' }),
});
assert.equal(probeBadRes.status, 400);

// 3c. Clean-room Postiz dry-run HTTP route
const postizApiRes = await fetch(base + '/api/v1/postiz/dry-run', {
  method: 'POST',
  headers: sessionHeaders,
  body: JSON.stringify({
    variantId: 'hashnode',
    integrationId: 'local-hn-acct',
    title: 'Slice 16 Postiz Inspector',
    text: 'Compiled locally with zero live HTTP POST calls.',
    settings: {
      hashnode_publication: 'pub-crafter',
      hashnode_tags: 'tag-1:webdev',
    },
    scheduleLima: '2026-12-29T09:00',
  }),
});
assert.equal(postizApiRes.status, 200);
const postizApiData = await postizApiRes.json();
assert.equal(postizApiData.dryRun, true);
assert.equal(postizApiData.liveAllowed, undefined);
assert.equal(postizApiData.httpPostSent, false);
assert.equal(postizApiData.postizType, 'hashnode');
assert.equal(postizApiData.schedule.utcIso, '2026-12-29T14:00:00.000Z');
assert.equal(postizApiData.schedule.limaIso, '2026-12-29T09:00:00-05:00');
assert.equal(postizApiData.validation.valid, true);
assert.equal(postizApiData.payload.type, 'draft');
assert(postizApiData.curlPreview.includes('Authorization: <POSTIZ_API_KEY>'));
assertNoSecrets(postizApiData);

const postizBadRes = await fetch(base + '/api/v1/postiz/dry-run', {
  method: 'POST',
  headers: sessionHeaders,
  body: JSON.stringify({
    variantId: 'does_not_exist',
    title: 'Bad',
    text: 'Bad',
  }),
});
assert.equal(postizBadRes.status, 400);

// ---------------------------------------------------------------------------
// 4. Read-only Bearer token + MCP probe_connector_health verification
// ---------------------------------------------------------------------------
const tokenRes = await fetch(base + '/api/v1/tokens', {
  method: 'POST',
  headers: sessionHeaders,
  body: JSON.stringify({ name: 'Connector probe read token', access: 'read' }),
});
assert.equal(tokenRes.status, 201);
const issuedToken = await tokenRes.json();

try {
  const bearerHeaders = {
    Authorization: 'Bearer ' + issuedToken.token,
    'Content-Type': 'application/json',
    Connection: 'close',
  };

  const bearerProbeRes = await fetch(base + '/api/v1/connectors/probe', {
    method: 'POST',
    headers: bearerHeaders,
    body: JSON.stringify({ connectorId: 'native_x' }),
  });
  assert.equal(bearerProbeRes.status, 200);
  const bearerProbe = await bearerProbeRes.json();
  assertProbeReport(bearerProbe, 1, [issuedToken.token]);

  const bearerPostizRes = await fetch(base + '/api/v1/postiz/dry-run', {
    method: 'POST',
    headers: bearerHeaders,
    body: JSON.stringify({
      variantId: 'x',
      integrationId: 'acct-x',
      title: 'Bearer dry-run',
      text: 'Hello from read-only token',
      scheduleLima: '2026-12-29T10:15',
    }),
  });
  assert.equal(bearerPostizRes.status, 200);
  const bearerPostiz = await bearerPostizRes.json();
  assert.equal(bearerPostiz.schedule.utcIso, '2026-12-29T15:15:00.000Z');
  assert(bearerPostiz.curlPreview.includes('<POSTIZ_API_KEY>'));
  assertNoSecrets(bearerPostiz, [issuedToken.token]);

  const client = new Client({
    name: 'open-publisher-probe-test',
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
    const probeTool = tools.tools.find(
      (t) => t.name === 'probe_connector_health',
    );
    assert(probeTool, 'probe_connector_health MCP tool must be registered');
    assert.equal(probeTool.annotations.readOnlyHint, true);

    const mcpAll = await client.callTool({
      name: 'probe_connector_health',
      arguments: {},
    });
    assert(!mcpAll.isError, 'probe_connector_health (all) must succeed');
    assertProbeReport(mcpAll.structuredContent, 31, [issuedToken.token]);

    const mcpPostiz = await client.callTool({
      name: 'probe_connector_health',
      arguments: { connectorId: 'postiz' },
    });
    assert(!mcpPostiz.isError, 'probe_connector_health (postiz) must succeed');
    assertProbeReport(mcpPostiz.structuredContent, 1, [issuedToken.token]);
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
  'Connector probe & clean-room Postiz dry-run checks passed (unit, REST API, zero-secret-leak, America/Lima->UTC, safe curl, and 42-tool MCP).',
);
