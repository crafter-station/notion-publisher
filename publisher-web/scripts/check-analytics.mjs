import assert from 'node:assert/strict';
import {
  aggregatePublisherAnalytics,
  analyticsToCsv,
  toLimaDateKey,
} from '../lib/analytics-core.ts';
import { api, draftInput } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

// 1. Unit tests: America/Lima (UTC-5) bucketing, range filtering, metrics, and RFC 4180 CSV
const fixedNow = new Date('2026-12-28T16:00:00.000Z'); // 2026-12-28 11:00 America/Lima
assert.equal(toLimaDateKey('2026-12-28T03:30:00.000Z'), '2026-12-27');
assert.equal(toLimaDateKey('2026-12-28T05:00:00.000Z'), '2026-12-28');

const sampleConnectors = [
  {
    id: 'typefully',
    layer: 'social',
    channels: ['X', 'LinkedIn', 'Threads'],
    configured: true,
    primaryChannels: ['X'],
  },
  {
    id: 'postly',
    layer: 'social',
    channels: ['X', 'Threads', 'Instagram'],
    configured: false,
    primaryChannels: ['Threads', 'Instagram'],
  },
  {
    id: 'postiz',
    layer: 'social',
    channels: ['Threads', 'LinkedIn'],
    configured: true,
    primaryChannels: [],
  },
  {
    id: 'gumroad',
    layer: 'products',
    channels: ['GumroadStorefront'],
    configured: false,
    primaryChannels: ['GumroadStorefront'],
  },
];

const sampleRuns = [
  // Inside 7d: 2026-12-28T03:30:00.000Z -> 2026-12-27 22:30 Lima
  {
    id: 'run-1',
    draftId: 'draft-a',
    status: 'dry_run_verified',
    scheduledAt: null,
    createdAt: '2026-12-28T03:30:00.000Z',
  },
  // Inside 7d: 2026-12-28T14:00:00.000Z -> 2026-12-28 09:00 Lima (duplicate X target for draft-a + fallback postiz on Threads)
  {
    id: 'run-2',
    draftId: 'draft-a',
    status: 'queued',
    scheduledAt: '2026-12-30T14:00:00.000Z',
    createdAt: '2026-12-28T14:00:00.000Z',
  },
  // Inside 30d but outside 7d: 2026-12-10T15:00:00.000Z -> 2026-12-10 10:00 Lima
  {
    id: 'run-3',
    draftId: 'draft-b',
    status: 'blocked_by_gate',
    scheduledAt: null,
    createdAt: '2026-12-10T15:00:00.000Z',
  },
  // Outside 30d: 2026-10-01T15:00:00.000Z -> 2026-10-01 10:00 Lima
  {
    id: 'run-4',
    draftId: 'draft-c',
    status: 'canceled',
    scheduledAt: '2026-10-02T15:00:00.000Z',
    createdAt: '2026-10-01T15:00:00.000Z',
  },
];

const sampleItems = [
  {
    id: 'item-1',
    runId: 'run-1',
    channelId: 'X',
    connectorId: 'typefully',
    accountLabel: 'typefully · 1:x',
    status: 'dry_run_ready',
    scheduledAt: null,
    diagnosticsJson: JSON.stringify({
      mediaPreflight: { status: 'ok' },
      captionValidation: { valid: true, warnings: [] },
    }),
    createdAt: '2026-12-28T03:30:00.000Z',
  },
  {
    id: 'item-2',
    runId: 'run-2',
    channelId: 'X',
    connectorId: 'typefully',
    accountLabel: 'typefully · 1:x',
    status: 'dry_run_ready',
    scheduledAt: '2026-12-30T14:00:00.000Z',
    diagnosticsJson: JSON.stringify({
      mediaPreflight: { status: 'auto_selected_variant' },
      captionValidation: { valid: true, warnings: ['Minor warning'] },
    }),
    createdAt: '2026-12-28T14:00:00.000Z',
  },
  {
    id: 'item-3',
    runId: 'run-2',
    channelId: 'Threads',
    connectorId: 'postiz', // fallback because primary for Threads is postly
    accountLabel: null,
    status: 'missing_config',
    scheduledAt: '2026-12-30T14:15:00.000Z',
    diagnosticsJson: JSON.stringify({
      mediaPreflight: { status: 'warning' },
      captionValidation: { valid: false, warnings: [] },
    }),
    createdAt: '2026-12-28T14:00:00.000Z',
  },
  {
    id: 'item-4',
    runId: 'run-3',
    channelId: 'GumroadStorefront',
    connectorId: 'gumroad',
    accountLabel: null,
    status: 'error',
    scheduledAt: null,
    diagnosticsJson: JSON.stringify({
      mediaPreflight: { status: 'blocked' },
      captionValidation: { valid: false, warnings: [] },
    }),
    createdAt: '2026-12-10T15:00:00.000Z',
  },
  {
    id: 'item-5',
    runId: 'run-4',
    channelId: 'X',
    connectorId: 'postly',
    accountLabel: 'canceled-acct',
    status: 'missing_config',
    scheduledAt: '2026-10-02T15:00:00.000Z',
    diagnosticsJson: null,
    createdAt: '2026-10-01T15:00:00.000Z',
  },
];

const sampleApprovals = [
  {
    id: 'a3-1',
    status: 'pending',
    expiresAt: '2027-01-05T00:00:00.000Z',
    createdAt: '2026-12-28T10:00:00.000Z',
  },
  {
    id: 'a3-2',
    status: 'approved_once',
    expiresAt: '2027-01-05T00:00:00.000Z',
    createdAt: '2026-12-27T10:00:00.000Z',
  },
  {
    id: 'a3-3',
    status: 'revoked',
    expiresAt: null,
    createdAt: '2026-12-26T10:00:00.000Z',
  },
  {
    id: 'a3-4',
    status: 'approved_once',
    expiresAt: '2026-12-25T00:00:00.000Z', // expired before fixedNow
    createdAt: '2026-12-24T10:00:00.000Z',
  },
  {
    id: 'a3-5',
    status: 'consumed',
    expiresAt: null,
    createdAt: '2026-12-05T10:00:00.000Z', // inside 30d, outside 7d
  },
];

const report7d = aggregatePublisherAnalytics({
  range: '7d',
  now: fixedNow,
  runs: sampleRuns,
  items: sampleItems,
  approvals: sampleApprovals,
  draftCount: 5,
  presetCount: 2,
  customRoutingRules: 1,
  connectors: sampleConnectors,
  totalDestinations: 48,
});

assert.equal(report7d.liveAllowed, undefined);
assert.equal(report7d.dryRunOnly, undefined);
assert.equal(report7d.timezone, 'America/Lima');
assert.equal(report7d.summary.totalRuns, 2);
assert.equal(report7d.summary.totalItems, 3);
assert.equal(report7d.summary.uniqueTargets, 2); // (X, typefully·1:x) and (Threads, '')
assert.equal(report7d.summary.dedupWarnings, 2); // item-1 and item-2 collide on (draft-a, X, typefully·1:x)
assert.equal(report7d.summary.readyItems, 2);
assert.equal(report7d.summary.blockedItems, 1);
assert.equal(report7d.summary.scheduledItems, 2);
assert.equal(report7d.summary.draftCount, 5);
assert.equal(report7d.summary.presetCount, 2);
assert.equal(report7d.summary.customRoutingRules, 1);

assert.deepEqual(report7d.a3Funnel, {
  pending: 1,
  approved: 1,
  rejected: 1,
  expired: 1,
  total: 4,
});

assert.deepEqual(report7d.preflight, {
  mediaReady: 2,
  mediaWarnings: 1,
  mediaBlocked: 0,
  captionValid: 1,
  captionWarnings: 1,
  captionBlocked: 1,
});

assert.deepEqual(report7d.byChannel, [
  {
    channel: 'X',
    total: 2,
    ready: 2,
    blocked: 0,
    scheduled: 1,
    dedupWarnings: 2,
  },
  {
    channel: 'Threads',
    total: 1,
    ready: 0,
    blocked: 1,
    scheduled: 1,
    dedupWarnings: 0,
  },
]);

assert.deepEqual(report7d.byConnector, [
  { connector: 'typefully', total: 2, fallbackUsed: 0, configured: true },
  { connector: 'postiz', total: 1, fallbackUsed: 1, configured: true },
]);

assert.deepEqual(report7d.byStatus, [
  { status: 'dry_run_ready', count: 2 },
  { status: 'missing_config', count: 1 },
]);

// Verify 7d America/Lima daily series bucketing
assert.equal(report7d.dailySeries.length, 7);
assert.equal(report7d.dailySeries[0].date, '2026-12-22');
assert.equal(report7d.dailySeries[6].date, '2026-12-28');
assert.deepEqual(report7d.dailySeries[5], {
  date: '2026-12-27',
  runs: 1,
  items: 1,
  ready: 1,
  blocked: 0,
});
assert.deepEqual(report7d.dailySeries[6], {
  date: '2026-12-28',
  runs: 1,
  items: 2,
  ready: 1,
  blocked: 1,
});

// Verify coverage
assert.equal(report7d.coverage.totalConnectors, 4);
assert.equal(report7d.coverage.configuredConnectors, 2);
assert.equal(report7d.coverage.totalDestinations, 48);
assert.deepEqual(report7d.coverage.layers, [
  { layer: 'social', connectors: 3, destinations: 4 },
  { layer: 'products', connectors: 1, destinations: 1 },
]);

// Verify 30d includes run-3 and a3-5, excludes run-4
const report30d = aggregatePublisherAnalytics({
  range: '30d',
  now: fixedNow,
  runs: sampleRuns,
  items: sampleItems,
  approvals: sampleApprovals,
  draftCount: 5,
  presetCount: 2,
  customRoutingRules: 1,
  connectors: sampleConnectors,
  totalDestinations: 48,
});
assert.equal(report30d.summary.totalRuns, 3);
assert.equal(report30d.summary.totalItems, 4);
assert.equal(report30d.preflight.mediaBlocked, 1);
assert.equal(report30d.a3Funnel.approved, 2);
assert.equal(report30d.dailySeries.length, 30);

// Verify 'all' includes run-4 (canceled run does NOT count as scheduled!)
const reportAll = aggregatePublisherAnalytics({
  range: 'all',
  now: fixedNow,
  runs: sampleRuns,
  items: sampleItems,
  approvals: sampleApprovals,
  draftCount: 5,
  presetCount: 2,
  customRoutingRules: 1,
  connectors: sampleConnectors,
  totalDestinations: 48,
});
assert.equal(reportAll.summary.totalRuns, 4);
assert.equal(reportAll.summary.totalItems, 5);
assert.equal(reportAll.summary.scheduledItems, 2);
assert.deepEqual(
  reportAll.dailySeries.map((d) => d.date),
  ['2026-10-01', '2026-12-10', '2026-12-27', '2026-12-28'],
);

// Verify RFC 4180 CSV export
const csv = analyticsToCsv(report7d);
assert(csv.endsWith('\r\n'), 'CSV must end with CRLF');
const csvLines = csv.slice(0, -2).split('\r\n');
assert.equal(
  csvLines[0],
  'section,key,runs,total,ready,blocked,scheduled,dedup_warnings,fallback_used,configured',
);
assert(csvLines.includes('channel,X,,2,2,0,1,2,,'));
assert(csvLines.includes('connector,postiz,,1,,,,,1,true'));
assert(csvLines.includes('daily,2026-12-27,1,1,1,0,,,,'));
assert(csvLines.includes('daily,2026-12-28,1,2,1,1,,,,'));

// RFC 4180 escaping check for values containing commas/quotes
const quotedCsv = analyticsToCsv({
  ...report7d,
  byChannel: [
    {
      channel: 'Custom, "Quoted" Channel',
      total: 1,
      ready: 1,
      blocked: 0,
      scheduled: 0,
      dedupWarnings: 0,
    },
  ],
});
assert(
  quotedCsv.includes('channel,"Custom, ""Quoted"" Channel",,1,1,0,0,0,,'),
  'CSV serializer must RFC 4180 escape commas and double quotes',
);

// 2. End-to-end API checks against local GET /api/v1/analytics
const draft = await api(
  'drafts',
  'POST',
  {
    ...draftInput,
    title: 'Analytics E2E ' + Date.now().toString(36),
    versions: {
      ...draftInput.versions,
      Threads: 'Threads analytics verification copy',
    },
  },
  201,
);

const runA = await api(
  'drafts/' + draft.id + '/orchestrate',
  'POST',
  {
    channels: ['X', 'Threads'],
    preferredConnectors: { Threads: 'postiz' },
  },
  201,
);
const runB = await api(
  'drafts/' + draft.id + '/orchestrate',
  'POST',
  {
    channels: ['X'],
  },
  201,
);

try {
  const api7d = await api('analytics?range=7d&format=json');
  assert.equal(api7d.range, '7d');
  assert.equal(api7d.timezone, 'America/Lima');
  assert.equal(api7d.liveAllowed, undefined);
  assert.equal(api7d.dryRunOnly, undefined);
  assert(api7d.summary.totalRuns >= 2);
  assert(api7d.summary.totalItems >= 3);
  assert(api7d.summary.dedupWarnings >= 2);
  assert.equal(api7d.dailySeries.length, 7);
  assert.equal(api7d.coverage.totalConnectors, 33);
  assert.equal(api7d.coverage.totalDestinations, 66);
  assert(api7d.byChannel.some((c) => c.channel === 'X' && c.total >= 2));
  assert(
    api7d.byConnector.some(
      (c) => c.connector === 'postiz' && c.fallbackUsed >= 1,
    ),
  );

  const api30d = await api('analytics?range=30d');
  assert.equal(api30d.dailySeries.length, 30);

  const apiAll = await api('analytics?range=all');
  assert(apiAll.summary.totalRuns >= api30d.summary.totalRuns);

  // Invalid query must return 400
  const badQuery = await api('analytics?range=99d', 'GET', undefined, 400);
  assert.equal(badQuery.error.code, 'invalid_analytics_query');

  // Verify CSV HTTP response headers & body
  const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
    redirect: 'manual',
  });
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  assert(cookie, 'Local sign-in required for CSV check');
  const csvRes = await fetch(base + '/api/v1/analytics?range=7d&format=csv', {
    headers: { cookie, connection: 'close' },
  });
  assert.equal(csvRes.status, 200);
  assert.equal(
    csvRes.headers.get('content-type'),
    'text/csv; charset=utf-8',
  );
  assert.equal(
    csvRes.headers.get('content-disposition'),
    'attachment; filename="open-publisher-analytics.csv"',
  );
  const csvBody = await csvRes.text();
  assert(
    csvBody.startsWith(
      'section,key,runs,total,ready,blocked,scheduled,dedup_warnings,fallback_used,configured\r\n',
    ),
  );
  assert(csvBody.includes('channel,X,'));
  assert(csvBody.includes('connector,postiz,'));
  assert(csvBody.includes('daily,'));
} finally {
  await api('queue/' + runA.run.id, 'PATCH', { status: 'canceled' });
  await api('queue/' + runB.run.id, 'PATCH', { status: 'canceled' });
}

console.log(
  'Analytics unit checks (range filtering, America/Lima bucketing, A3 funnel, preflight, RFC 4180 CSV) and GET /api/v1/analytics JSON/CSV checks passed.',
);
