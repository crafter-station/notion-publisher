import assert from 'node:assert/strict';
import {
  buildCampaignHandoff,
  renderCampaignHandoffMarkdown,
} from '../lib/campaign-handoff.ts';
import {
  nextValidSlotLima,
  simulateEvergreenSchedule,
} from '../lib/evergreen-windows.ts';
import { suggestBestTimeSlotsForWindow } from '../lib/best-time-slots.ts';
import { base } from './local-test-url.mjs';

const generatedAt = '2026-12-28T14:00:00.000Z';
const empty = { workspaceId: 'local', generatedAt, runs: [] };
const emptyReport = buildCampaignHandoff(empty);
assert.equal(emptyReport.summary.totalRuns, 0);
assert.match(
  renderCampaignHandoffMarkdown(emptyReport),
  /No campaign previews/,
);

const report = buildCampaignHandoff({
  ...empty,
  runs: [
    {
      id: 'run',
      draftId: 'draft',
      draftRevision: 1,
      draftTitle: 'Unscheduled',
      mode: 'dry_run',
      status: 'queued',
      scheduledAt: null,
      createdAt: generatedAt,
      items: [
        {
          id: 'item',
          channelId: 'X',
          connectorId: 'typefully',
          accountLabel: null,
          status: 'dry_run_ready',
          scheduledAt: 'invalid',
          a3Status: 'pending',
          duplicateWarning: null,
          gateReasons: [],
          payloadPreview: {
            apiKey: 'excluded-field',
            nested: { accessToken: 'excluded-field' },
          },
        },
      ],
    },
  ],
});
const serialized = JSON.stringify(report);
const json = JSON.parse(serialized);
assert.equal(json.dryRunOnly, undefined);
assert.equal(json.liveGate, undefined);
assert.equal(json.liveAllowed, undefined);
assert.equal(json.notionWriteMode, 'preview_only');
assert.equal(json.summary.pendingA3Items, 1);
const [item] = json.runs[0].items;
assert.equal(item.scheduledAtLimaIso, null);
assert.equal(item.copyExcerpt, '(empty copy)');
assert.equal(item.dedupKey, 'dedup:draft:v1:X:unassigned');
const markdown = renderCampaignHandoffMarkdown(report);
assert.match(
  markdown,
  /^# Open Publisher - Campaign Preview Handoff Checklist/,
);
assert.match(markdown, /Campaign Preview Handoff Checklist/);
assert.match(markdown, /Unscheduled \(manual preview\)/);
assert.match(markdown, /### Human A3 Review Checklist/);
for (const output of [serialized, markdown]) {
  assert.doesNotMatch(
    output,
    /excluded-field|api[_-]?key|access[_-]?token|authorization|password|payloadPreview/i,
  );
}

const window = {
  channel: 'X',
  timezone: 'America/Lima',
  allowedDays: [1, 3, 5],
  startHour: 9,
  endHour: 13,
  maxPerDay: 1,
  quietHoursNote: 'Mornings only',
};
assert.equal(nextValidSlotLima(generatedAt, window).shiftedByWindow, false);
assert.equal(
  nextValidSlotLima('2027-01-01T18:00:00Z', window).limaIso,
  '2027-01-04T09:00:00-05:00',
);
const rule = {
  ruleId: 'local',
  channels: ['X'],
  cadence: 'daily',
  startIsoUtc: generatedAt,
  preferredHourLima: 9,
  cooldownDays: 3,
  maxRepeats: 3,
};
const simulation = simulateEvergreenSchedule(rule, [window]);
assert.deepEqual(simulation, simulateEvergreenSchedule(rule, [window]));
assert.deepEqual(
  simulation.slots.map((slot) => slot.limaDate),
  ['2026-12-28', '2027-01-01', '2027-01-04'],
);
for (const result of [simulation, ...simulation.slots]) {
  assert.equal(result.dryRunOnly, undefined);
  assert.equal(result.liveAllowed, undefined);
  assert.equal(result.requiresA3Approval, true);
}
assert.equal(simulation.externalCallsMade, 0);
assert.throws(
  () => simulateEvergreenSchedule({ ...rule, cooldownDays: 0 }),
  /cooldownDays/,
);
assert.throws(
  () => simulateEvergreenSchedule({ ...rule, maxRepeats: 13 }),
  /maxRepeats/,
);

const date = '2026-12-28';
const suggestions = suggestBestTimeSlotsForWindow(window, date);
assert.deepEqual(suggestions, suggestBestTimeSlotsForWindow(window, date));
assert.deepEqual(
  suggestions.map(({ time, fitsWindow, nextSlot }) => [
    time,
    fitsWindow,
    nextSlot.limaIso,
  ]),
  [
    ['09:00', true, '2026-12-28T09:00:00-05:00'],
    ['12:30', true, '2026-12-28T12:30:00-05:00'],
    ['18:30', false, '2026-12-30T09:00:00-05:00'],
  ],
);
const full = suggestBestTimeSlotsForWindow(window, date, {
  [date]: 1,
  '2026-12-30': 1,
});
assert.equal(full.length, 3);
for (const suggestion of full) {
  assert.equal(suggestion.fitsWindow, false);
  assert.equal(suggestion.nextSlot.limaIso, '2027-01-01T09:00:00-05:00');
}
assert.equal(suggestions[0].quietHoursNote, window.quietHoursNote);
assert.equal(suggestions[0].maxPerDay, window.maxPerDay);
assert.equal(suggestions[0].nextSlot.shiftedByWindow, false);
assert.equal(suggestions[2].nextSlot.shiftedByWindow, true);
assert.ok(suggestions[0].score > suggestions[2].score);
assert.ok(suggestions[1].score > suggestions[2].score);
for (const suggestion of suggestions) {
  assert.equal(typeof suggestion.score, 'number');
  assert.equal(JSON.stringify(suggestion).includes('PUBLISH_LIVE'), false);
}
const upcoming = suggestBestTimeSlotsForWindow(window, date, {}, generatedAt);
assert.equal(upcoming[0].nextSlot.limaIso, '2026-12-30T09:00:00-05:00');
assert.equal(upcoming[1].nextSlot.limaIso, '2026-12-28T12:30:00-05:00');

const { api } = await import('./dispatch-fixture.mjs');
const session = await api('session');
assert.equal(session.role, 'administrator');
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
  redirect: 'manual',
});
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert(cookie);
const routes = {
  '/': 'drafts',
  '/queue': 'queue',
  '/media': 'media',
  '/calendar': 'scheduling-windows',
  '/connectors': 'connectors',
  '/analytics': 'analytics?range=30d&format=json',
  '/reviews': 'approvals',
  '/sources': 'connections?provider=typefully',
  '/settings': 'safety-audit',
};

const before = await api('demo-seed');
const seed = await api('demo-seed', 'POST', {}, before.seeded ? 200 : 201);
try {
  assert.equal(seed.dryRunOnly, undefined);
  assert.equal(seed.liveAllowed, undefined);
  assert.equal(seed.externalCallsMade, 0);
  assert.equal(seed.summary.scheduledSlots.length, 6);
  assert.deepEqual((await api('demo-seed', 'POST', {})).ids, seed.ids);

  // Check each server-rendered layout contract. UI smoke measures actual pixel overflow.
  for (const [path, endpoint] of Object.entries(routes)) {
    const response = await fetch(base + path, {
      headers: { cookie },
      redirect: 'error',
    });
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(
      html,
      /<meta name="viewport" content="width=device-width/,
      path,
    );
    assert.match(html, /<header class="op-nav">/, path);
    assert.equal(html.match(/<main id="main-content"/g)?.length, 1, path);
    if (path === '/reviews') assert.match(html, /data-team-roles="true"/);
    await api(endpoint);
  }

  const approvalId = seed.created
    ? seed.ids.approvalId
    : (
        await api(
          'approvals',
          'POST',
          {
            draftId: seed.ids.draftId,
            campaignLabel: 'Local coverage',
            accountLabel: crypto.randomUUID(),
            channelId: 'X',
          },
          201,
        )
      ).id;
  const approval = 'approvals/' + approvalId;
  async function checkDecision(status, note) {
    const list = await api('approvals?draftId=' + seed.ids.draftId);
    const saved = list.items.find((row) => row.id === approvalId);
    assert.equal(saved.status, status);
    assert.equal(saved.note, note);
    assert.equal(saved.usable, status === 'approved_once');
    assert.equal(saved.liveAllowed, undefined);
  }
  const note = 'Reviewed locally, pending final decision';
  await api(approval, 'PATCH', { note });
  await checkDecision('pending', note);
  await api(approval, 'PATCH', { status: 'approved_once' });
  await checkDecision('approved_once', note);
  await api(approval, 'PATCH', { status: 'revoked', note: 'Withdrawn' });
  await checkDecision('revoked', 'Withdrawn');
  await api(
    approval,
    'PATCH',
    { status: 'approved_once', note: 'Invalid' },
    409,
  );
  await checkDecision('revoked', 'Withdrawn');
} finally {
  if (seed.created) await api('demo-seed', 'DELETE');
}

console.log(
  'Slices 18–21 passed with window-aware suggestions and nine route contracts.',
);
