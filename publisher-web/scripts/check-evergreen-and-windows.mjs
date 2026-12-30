import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  DEFAULT_SCHEDULING_WINDOWS,
  EvergreenWindowError,
  nextValidSlotLima,
  normalizeChannels,
  simulateEvergreenSchedule,
} from '../lib/evergreen-windows.ts';
import { api } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

const START = '2026-12-28T07:00:00.000Z';
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const TUE_THU = [2, 4];

const EXPECTED_DEFAULTS = {
  X: { allowedDays: ALL_DAYS, startHour: 8, endHour: 21, maxPerDay: 3 },
  Threads: { allowedDays: ALL_DAYS, startHour: 9, endHour: 20, maxPerDay: 3 },
  LinkedIn: { allowedDays: WEEKDAYS, startHour: 8, endHour: 18, maxPerDay: 1 },
  Bluesky: { allowedDays: ALL_DAYS, startHour: 9, endHour: 19, maxPerDay: 2 },
  Instagram: { allowedDays: ALL_DAYS, startHour: 11, endHour: 22, maxPerDay: 2 },
  Devto: { allowedDays: WEEKDAYS, startHour: 9, endHour: 17, maxPerDay: 1 },
  Hashnode: { allowedDays: WEEKDAYS, startHour: 9, endHour: 17, maxPerDay: 1 },
  YouTube: { allowedDays: ALL_DAYS, startHour: 12, endHour: 21, maxPerDay: 1 },
  Substack: { allowedDays: TUE_THU, startHour: 8, endHour: 12, maxPerDay: 1 },
  Newsletter: { allowedDays: TUE_THU, startHour: 7, endHour: 11, maxPerDay: 1 },
};

function windowOf(channel) {
  const found = DEFAULT_SCHEDULING_WINDOWS.find((item) => item.channel === channel);
  assert(found, channel);
  return found;
}

function assertWindowShape(window, expected) {
  assert.equal(window.timezone, 'America/Lima');
  assert.deepEqual(window.allowedDays, expected.allowedDays);
  assert.equal(window.startHour, expected.startHour);
  assert.equal(window.endHour, expected.endHour);
  assert.equal(window.maxPerDay, expected.maxPerDay);
}

function assertFlags(value) {
  assert.equal(value.dryRunOnly, true);
  assert.equal(value.liveAllowed, false);
  assert.equal(value.externalCallsMade, 0);
}

function slotOf(simulation, channel, occurrenceIndex) {
  const slot = simulation.slots.find(
    (item) => item.channel === channel && item.occurrenceIndex === occurrenceIndex,
  );
  assert(slot, `${channel} occurrence ${occurrenceIndex}`);
  return slot;
}

function assertSeparated(simulation, ruleId, xIso, threadsIso, xShifted) {
  assertFlags(simulation);
  assert.equal(simulation.requiresA3Approval, true);
  assert.equal(simulation.timezone, 'America/Lima');
  assert.deepEqual(simulation.channels, ['X', 'Threads']);
  assert.equal(simulation.slots.length, 4);
  const x0 = slotOf(simulation, 'X', 0);
  const threads0 = slotOf(simulation, 'Threads', 0);
  const x1 = slotOf(simulation, 'X', 1);
  const threads1 = slotOf(simulation, 'Threads', 1);
  assert.equal(x0.isoUtc, xIso);
  assert.equal(x0.limaTime, xIso === '2026-12-28T13:00:00.000Z' ? '08:00' : '10:00');
  assert.equal(x0.shiftedByWindow, xShifted);
  assert.equal(x0.dedupKey, `evergreen:${ruleId}:0:X`);
  assert.equal(threads0.isoUtc, threadsIso);
  assert.equal(threads0.limaTime, '09:00');
  assert.equal(threads0.shiftedByWindow, true);
  assert.equal(threads0.dedupKey, `evergreen:${ruleId}:0:Threads`);
  assert.equal(x1.limaDate, '2026-12-29');
  assert.equal(threads1.limaDate, '2026-12-29');
  assert.notEqual(x0.isoUtc, threads0.isoUtc);
  assert.notEqual(x0.dedupKey, threads0.dedupKey);
  const keys = new Set(simulation.slots.map((item) => item.dedupKey));
  assert.equal(keys.size, simulation.slots.length);
  for (const slot of simulation.slots) {
    assert.equal(slot.dryRunOnly, true);
    assert.equal(slot.liveAllowed, false);
    assert.equal(slot.requiresA3Approval, true);
    assert.equal(slot.channel === 'X' || slot.channel === 'Threads', true);
    assert.equal(slot.channel.includes('/'), false);
  }
}

function flags(extra = {}) {
  return { dryRunOnly: true, liveAllowed: false, ...extra };
}

async function putWindow(fields) {
  return api('scheduling-windows', 'PUT', flags(fields));
}

async function bearer(path, method, body, token, expected) {
  const response = await fetch(base + '/api/v1/' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      origin: base,
      'Content-Type': 'application/json',
      connection: 'close',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const value = await response.json();
  assert.equal(
    response.status,
    expected,
    method + ' ' + path + ' ' + response.status + ' ' + (value.error?.code ?? ''),
  );
  return value;
}

assert.equal(DEFAULT_SCHEDULING_WINDOWS.length, 10);
for (const [channel, expected] of Object.entries(EXPECTED_DEFAULTS)) {
  assertWindowShape(windowOf(channel), expected);
}
assert.notDeepEqual(windowOf('X'), windowOf('Threads'));
assert.notEqual(windowOf('X').startHour, windowOf('Threads').startHour);

const shiftedX = nextValidSlotLima(START, windowOf('X'));
assert.equal(shiftedX.shiftedByWindow, true);
assert.equal(shiftedX.limaTime, '08:00');
assert.equal(shiftedX.isoUtc, '2026-12-28T13:00:00.000Z');
assert.equal(shiftedX.limaIso, '2026-12-28T08:00:00-05:00');

const unit = simulateEvergreenSchedule({
  ruleId: 'slice20',
  title: 'Unit evergreen',
  cadence: 'daily',
  channels: ['X', 'Threads'],
  maxRepeats: 2,
  cooldownDays: 1,
  preferredHourLima: 8,
  startIsoUtc: START,
});
assertSeparated(unit, 'slice20', '2026-12-28T13:00:00.000Z', '2026-12-28T14:00:00.000Z', false);
assert.equal(slotOf(unit, 'X', 0).limaIso, '2026-12-28T08:00:00-05:00');
assert.deepEqual(normalizeChannels(['Twitter', 'X']), ['X']);
assert.throws(
  () => normalizeChannels(['X/Threads']),
  (error) => error instanceof EvergreenWindowError && error.message.includes('separate channels'),
);

assert.equal((await fetch(base + '/api/v1/scheduling-windows')).status, 401);
assert.equal((await fetch(base + '/api/v1/evergreen')).status, 401);

const xDefault = {
  channel: 'X',
  timezone: 'America/Lima',
  allowedDays: ALL_DAYS,
  startHour: 8,
  endHour: 21,
  maxPerDay: 3,
};
const threadsDefault = {
  channel: 'Threads',
  timezone: 'America/Lima',
  allowedDays: ALL_DAYS,
  startHour: 9,
  endHour: 20,
  maxPerDay: 3,
};

let ruleId = null;
let tokenId = null;
let tokenSecret = null;

try {
  const initial = await api('scheduling-windows');
  assertFlags(initial);
  assert.equal(initial.timezone, 'America/Lima');
  const newsletter = initial.windows.find((item) => item.channel === 'Newsletter');
  assert(newsletter);
  assertWindowShape(newsletter, EXPECTED_DEFAULTS.Newsletter);

  const badHours = await api(
    'scheduling-windows',
    'PUT',
    flags({
      channel: 'X',
      allowedDays: WEEKDAYS,
      startHour: 18,
      endHour: 10,
      maxPerDay: 1,
    }),
    400,
  );
  assert.equal(badHours.error.code, 'invalid_scheduling_window');

  const badZone = await api(
    'scheduling-windows',
    'PUT',
    flags({ ...xDefault, timezone: 'UTC' }),
    400,
  );
  assert.equal(badZone.error.code, 'invalid_scheduling_window');

  const badDry = await api(
    'scheduling-windows',
    'PUT',
    { ...xDefault, dryRunOnly: false, liveAllowed: false },
    400,
  );
  assert.equal(badDry.error.code, 'invalid_scheduling_window');

  const badLive = await api(
    'scheduling-windows',
    'PUT',
    { ...xDefault, dryRunOnly: true, liveAllowed: true },
    400,
  );
  assert.equal(badLive.error.code, 'invalid_scheduling_window');

  const separated = await api(
    'evergreen',
    'POST',
    flags({
      title: 'Separated channels only',
      cadence: 'daily',
      channels: ['X/Threads'],
      maxRepeats: 1,
      cooldownDays: 1,
      preferredHourLima: 8,
    }),
    400,
  );
  assert.equal(separated.error.code, 'channel_separation');

  const ruleDry = await api(
    'evergreen',
    'POST',
    {
      title: 'Reject live evergreen',
      cadence: 'weekly',
      channels: ['X'],
      maxRepeats: 1,
      cooldownDays: 1,
      preferredHourLima: 8,
      dryRunOnly: false,
    },
    400,
  );
  assert.equal(ruleDry.error.code, 'invalid_evergreen_rule');

  const ruleLive = await api(
    'evergreen/preview',
    'POST',
    {
      cadence: 'daily',
      channels: ['X', 'Threads'],
      maxRepeats: 1,
      cooldownDays: 1,
      preferredHourLima: 8,
      liveAllowed: true,
    },
    400,
  );
  assert.equal(ruleLive.error.code, 'invalid_evergreen_preview');

  await putWindow(threadsDefault);
  const overridden = await putWindow({
    channel: 'X',
    timezone: 'America/Lima',
    allowedDays: WEEKDAYS,
    startHour: 10,
    endHour: 16,
    maxPerDay: 2,
  });
  assert.equal(overridden.window.source, 'saved');
  assert.equal(overridden.window.startHour, 10);
  assert.equal(overridden.window.endHour, 16);
  assert.equal(overridden.window.maxPerDay, 2);
  assert.equal(overridden.window.quietHoursNote, 'Custom X window in America/Lima.');
  assertFlags(overridden);

  const afterPut = await api('scheduling-windows');
  const savedX = afterPut.windows.find((item) => item.channel === 'X');
  const stillNewsletter = afterPut.windows.find((item) => item.channel === 'Newsletter');
  assertWindowShape(savedX, {
    allowedDays: WEEKDAYS,
    startHour: 10,
    endHour: 16,
    maxPerDay: 2,
  });
  assert.equal(savedX.source, 'saved');
  assertWindowShape(stillNewsletter, EXPECTED_DEFAULTS.Newsletter);

  const inline = await api(
    'evergreen/preview',
    'POST',
    flags({
      title: 'Inline override',
      cadence: 'daily',
      channels: ['X', 'Threads'],
      maxRepeats: 2,
      cooldownDays: 1,
      preferredHourLima: 8,
      startIsoUtc: START,
    }),
  );
  assert.equal(inline.ruleId, 'inline');
  assertSeparated(inline, 'inline', '2026-12-28T15:00:00.000Z', '2026-12-28T14:00:00.000Z', true);

  const title = 'Evergreen slice 20 ' + Date.now();
  const created = await api(
    'evergreen',
    'POST',
    flags({
      title,
      cadence: 'daily',
      channels: ['Twitter', 'Threads'],
      maxRepeats: 2,
      cooldownDays: 1,
      preferredHourLima: 8,
      active: true,
    }),
    201,
  );
  ruleId = created.rule.id;
  assert.equal(created.rule.dryRunOnly, true);
  assert.equal(created.rule.active, true);
  assert.deepEqual(created.rule.channels, ['X', 'Threads']);
  assertFlags(created);

  const listed = await api('evergreen');
  assertFlags(listed);
  assert(listed.rules.some((rule) => rule.id === ruleId && rule.title === title));

  const paused = await api('evergreen/' + encodeURIComponent(ruleId), 'PATCH', flags({ active: false }));
  assert.equal(paused.rule.active, false);
  assert.equal(paused.rule.dryRunOnly, true);

  const pausedPreview = await api(
    'evergreen/preview',
    'POST',
    flags({ ruleId, startIsoUtc: START }),
  );
  assert.equal(pausedPreview.ruleId, ruleId);
  assertSeparated(
    pausedPreview,
    ruleId,
    '2026-12-28T15:00:00.000Z',
    '2026-12-28T14:00:00.000Z',
    true,
  );

  const restoredX = await putWindow(xDefault);
  assert.equal(restoredX.window.startHour, 8);
  assert.equal(restoredX.window.endHour, 21);
  const restoredThreads = await putWindow(threadsDefault);
  assert.equal(restoredThreads.window.startHour, 9);

  const canonical = await api(
    'evergreen/preview',
    'POST',
    flags({ ruleId, startIsoUtc: START }),
  );
  assertSeparated(
    canonical,
    ruleId,
    '2026-12-28T13:00:00.000Z',
    '2026-12-28T14:00:00.000Z',
    false,
  );

  const issued = await api(
    'tokens',
    'POST',
    { name: 'Evergreen slice 20 read', access: 'read' },
    201,
  );
  tokenId = issued.id;
  tokenSecret = issued.token;

  const readWindows = await bearer('scheduling-windows', 'GET', undefined, tokenSecret, 200);
  assertFlags(readWindows);
  assert(readWindows.windows.some((item) => item.channel === 'X' && item.startHour === 8));

  const readPreview = await bearer(
    'evergreen/preview',
    'POST',
    flags({ ruleId, startIsoUtc: START }),
    tokenSecret,
    200,
  );
  assertSeparated(
    readPreview,
    ruleId,
    '2026-12-28T13:00:00.000Z',
    '2026-12-28T14:00:00.000Z',
    false,
  );

  const readCreate = await bearer(
    'evergreen',
    'POST',
    flags({
      title: 'Read token must not create',
      cadence: 'weekly',
      channels: ['LinkedIn'],
      maxRepeats: 1,
      cooldownDays: 7,
      preferredHourLima: 9,
    }),
    tokenSecret,
    403,
  );
  assert.equal(readCreate.error.code, 'token_read_only');

  const client = new Client({ name: 'open-publisher-evergreen-test', version: '1.0.0' });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(base + '/api/v1/mcp'), {
        requestInit: { headers: { Authorization: 'Bearer ' + tokenSecret } },
      }),
    );
    const tools = await client.listTools();
    assert.equal(tools.tools.length, 42);
    for (const name of ['list_evergreen_and_windows', 'simulate_evergreen_schedule']) {
      const tool = tools.tools.find((item) => item.name === name);
      assert(tool, name);
      assert.equal(tool.annotations.readOnlyHint, true);
    }
    const listedTools = await client.callTool({
      name: 'list_evergreen_and_windows',
      arguments: {},
    });
    assert.notEqual(listedTools.isError, true);
    assert.equal(listedTools.structuredContent.timezone, 'America/Lima');
    assertFlags(listedTools.structuredContent);
    assert(listedTools.structuredContent.windows.length >= 10);
    assert(
      listedTools.structuredContent.rules.some((rule) => rule.id === ruleId && rule.active === false),
    );
    const simulated = await client.callTool({
      name: 'simulate_evergreen_schedule',
      arguments: { ruleId, startIsoUtc: START },
    });
    assert.notEqual(simulated.isError, true);
    assertSeparated(
      simulated.structuredContent,
      ruleId,
      '2026-12-28T13:00:00.000Z',
      '2026-12-28T14:00:00.000Z',
      false,
    );
  } finally {
    await client.close();
  }

  const deleted = await api('evergreen/' + encodeURIComponent(ruleId), 'DELETE');
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.id, ruleId);
  assertFlags(deleted);
  ruleId = null;

  const revoked = await api('tokens/' + tokenId, 'DELETE');
  assert.equal(revoked.revoked, true);
  tokenId = null;
} finally {
  if (ruleId) {
    try {
      await api('evergreen/' + encodeURIComponent(ruleId), 'DELETE');
    } catch {
      /* The success path already deleted the rule. */
    }
  }
  try {
    await putWindow(xDefault);
  } catch {
    /* Best-effort restore of the X window. */
  }
  try {
    await putWindow(threadsDefault);
  } catch {
    /* Best-effort restore of the Threads window. */
  }
  if (tokenId) {
    try {
      await api('tokens/' + tokenId, 'DELETE');
    } catch {
      /* The success path already revoked the probe token. */
    }
  }
}

console.log(
  'Evergreen queue and America/Lima windows checks passed (defaults, quiet-hour shift, CRUD, X/Threads separation, dry-run only, and MCP tools 35-36).',
);
