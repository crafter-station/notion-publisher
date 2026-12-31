import assert from 'node:assert/strict';
import {
  computeStaggeredSchedule,
  formatLimaIso,
  getLimaParts,
  limaDateTimeToUtcIso,
  quickLimaReschedule,
} from '../lib/schedule-stagger.ts';
import { api, draftInput } from './dispatch-fixture.mjs';

// 1. Unit assertions: computeStaggeredSchedule across same, stagger_15m/30m/60m, and lima_windows
const baseMorning = '2026-12-29T10:00:00-05:00'; // 15:00:00Z
const channels = ['X', 'LinkedIn', 'Threads'];

const sameSlots = computeStaggeredSchedule(channels, baseMorning, 'same');
assert.equal(sameSlots.length, 3);
for (const slot of sameSlots) {
  assert.equal(slot.scheduledAt, '2026-12-29T15:00:00.000Z');
  assert.equal(slot.limaIso, '2026-12-29T10:00:00-05:00');
  assert.equal(slot.limaDate, '2026-12-29');
  assert.equal(slot.limaTime, '10:00');
  assert.equal(slot.offsetMinutes, 0);
}

const stagger15 = computeStaggeredSchedule(channels, baseMorning, 'stagger_15m');
assert.deepEqual(
  stagger15.map((s) => s.limaIso),
  [
    '2026-12-29T10:00:00-05:00',
    '2026-12-29T10:15:00-05:00',
    '2026-12-29T10:30:00-05:00',
  ],
);
assert.deepEqual(
  stagger15.map((s) => s.offsetMinutes),
  [0, 15, 30],
);

const stagger30 = computeStaggeredSchedule(channels, baseMorning, 'stagger_30m');
assert.deepEqual(
  stagger30.map((s) => s.limaTime),
  ['10:00', '10:30', '11:00'],
);

const stagger60 = computeStaggeredSchedule(channels, baseMorning, 'stagger_60m');
assert.deepEqual(
  stagger60.map((s) => s.limaTime),
  ['10:00', '11:00', '12:00'],
);

// lima_windows starting at 10:00 -05:00 -> 13:00, 18:30, next day 09:00, next day 13:00
const limaWindows = computeStaggeredSchedule(
  ['X', 'LinkedIn', 'Threads', 'Bluesky'],
  baseMorning,
  'lima_windows',
);
assert.deepEqual(
  limaWindows.map((s) => s.limaIso),
  [
    '2026-12-29T13:00:00-05:00',
    '2026-12-29T18:30:00-05:00',
    '2026-12-30T09:00:00-05:00',
    '2026-12-30T13:00:00-05:00',
  ],
);

// lima_windows starting exactly on 09:00 -05:00 includes 09:00, 13:00, 18:30
const exactWindow = computeStaggeredSchedule(
  channels,
  '2026-12-29T09:00:00-05:00',
  'lima_windows',
);
assert.deepEqual(
  exactWindow.map((s) => s.limaIso),
  [
    '2026-12-29T09:00:00-05:00',
    '2026-12-29T13:00:00-05:00',
    '2026-12-29T18:30:00-05:00',
  ],
);

// lima_windows after 18:30 rolls over to tomorrow 09:00
const lateEvening = computeStaggeredSchedule(
  ['X', 'Threads'],
  '2026-12-29T19:15:00-05:00',
  'lima_windows',
);
assert.deepEqual(
  lateEvening.map((s) => s.limaIso),
  ['2026-12-30T09:00:00-05:00', '2026-12-30T13:00:00-05:00'],
);

// Quick reschedule presets in America/Lima
const fixedNow = new Date('2026-12-29T15:00:00.000Z'); // 10:00 Lima
assert.equal(
  formatLimaIso(quickLimaReschedule('tomorrow_0900', null, fixedNow)),
  '2026-12-30T09:00:00-05:00',
);
assert.equal(
  formatLimaIso(quickLimaReschedule('tomorrow_1830', null, fixedNow)),
  '2026-12-30T18:30:00-05:00',
);
assert.equal(
  formatLimaIso(
    quickLimaReschedule('plus_1h', '2026-12-29T18:00:00.000Z', fixedNow),
  ),
  '2026-12-29T14:00:00-05:00',
);

// 2. End-to-end local API check: POST /api/v1/drafts/[id]/orchestrate + stagger_15m + GET /api/v1/queue + PATCH /api/v1/queue/[id]
const draft = await api(
  'drafts',
  'POST',
  {
    ...draftInput,
    title: 'Stagger E2E ' + Date.now().toString(36),
    versions: {
      ...draftInput.versions,
      LinkedIn: 'LinkedIn update for Slice 8',
      Threads: 'Threads update for Slice 8',
    },
  },
  201,
);

const futureBaseMs = Date.now() + 3 * 60 * 60 * 1000;
const futureBaseIso = new Date(
  Math.ceil(futureBaseMs / 60_000) * 60_000,
).toISOString();

const orchestrated = await api(
  'drafts/' + draft.id + '/orchestrate',
  'POST',
  {
    channels: ['X', 'LinkedIn', 'Threads'],
    scheduledAt: futureBaseIso,
    staggerMode: 'stagger_15m',
  },
  201,
);
assert.equal(orchestrated.run.mode, 'dry_run');
assert.equal(orchestrated.run.liveAllowed, undefined);
assert.equal(orchestrated.run.status, 'queued');
assert.equal(orchestrated.items.length, 3);
assert(orchestrated.items.every((item) => item.liveAllowed === undefined));

// Verify GET /api/v1/queue returns 3 distinct scheduledAt timestamps 15 minutes apart
const queueRes = await api('queue?status=queued');
const storedRun = queueRes.items.find((r) => r.id === orchestrated.run.id);
assert(storedRun, 'Staggered run must appear in GET /api/v1/queue');
assert.equal(storedRun.items.length, 3);

const queuedTimestamps = storedRun.items.map((item) => item.scheduledAt);
assert.equal(
  new Set(queuedTimestamps).size,
  3,
  'Expected 3 distinct scheduledAt timestamps in GET /api/v1/queue',
);
const parsedMs = queuedTimestamps.map((ts) => Date.parse(ts));
assert.equal(parsedMs[0], Date.parse(futureBaseIso));
assert.equal(parsedMs[1] - parsedMs[0], 15 * 60_000);
assert.equal(parsedMs[2] - parsedMs[1], 15 * 60_000);

// Reschedule ONLY the second item via PATCH /api/v1/queue/[id]
const targetItem = storedRun.items[1];
assert(targetItem.id, 'Queue item must expose its dispatch item id');
const movedIso = new Date(parsedMs[1] + 2 * 60 * 60_000).toISOString();

const patched = await api('queue/' + storedRun.id, 'PATCH', {
  itemId: targetItem.id,
  scheduledAt: movedIso,
});
assert.equal(patched.run.status, 'queued');
assert.equal(patched.run.liveAllowed, undefined);
const patchedTarget = patched.items.find((i) => i.id === targetItem.id);
assert.equal(patchedTarget.scheduledAt, movedIso);

// Confirm persistence in GET /api/v1/queue and that the other 2 items stayed unchanged
const afterPatchQueue = await api('queue?status=queued');
const updatedRun = afterPatchQueue.items.find((r) => r.id === storedRun.id);
assert(updatedRun);
assert.equal(
  updatedRun.items.find((i) => i.id === storedRun.items[0].id).scheduledAt,
  queuedTimestamps[0],
);
assert.equal(
  updatedRun.items.find((i) => i.id === targetItem.id).scheduledAt,
  movedIso,
);
assert.equal(
  updatedRun.items.find((i) => i.id === storedRun.items[2].id).scheduledAt,
  queuedTimestamps[2],
);

// Reverify preserves per-item schedules
const reverified = await api('queue/' + storedRun.id, 'PATCH', {
  action: 'reverify',
});
assert.equal(
  reverified.items.find((i) => i.channelId === targetItem.channelId).scheduledAt,
  movedIso,
);

// Verify lima_windows over API
const tomorrowLimaDate = getLimaParts(
  new Date(Date.now() + 24 * 60 * 60_000),
).dateKey;
const tomorrowMorningLimaUtc = limaDateTimeToUtcIso(tomorrowLimaDate, '08:30');
const limaRun = await api(
  'drafts/' + draft.id + '/orchestrate',
  'POST',
  {
    channels: ['X', 'LinkedIn', 'Threads'],
    scheduledAt: tomorrowMorningLimaUtc,
    staggerMode: 'lima_windows',
  },
  201,
);
assert.deepEqual(
  limaRun.items.map((i) => getLimaParts(i.scheduledAt).timeLabel),
  ['09:00', '13:00', '18:30'],
);

// Cancel test runs so local calendar stays tidy
await api('queue/' + storedRun.id, 'PATCH', { status: 'canceled' });
await api('queue/' + limaRun.run.id, 'PATCH', { status: 'canceled' });

console.log(
  'Schedule stagger unit checks (same, stagger_15m/30m/60m, lima_windows) and E2E queue API reschedule passed.',
);
