import assert from 'node:assert/strict';
import { base } from './local-test-url.mjs';

const DEMO_TAG = '[DEMO]';
const EXPECTED_CHANNELS = [
  'X',
  'Threads',
  'LinkedIn',
  'Bluesky',
  'Devto',
  'Hashnode',
];

// 1. Unauthenticated requests must be rejected with 401
for (const method of ['GET', 'POST', 'DELETE']) {
  const unauth = await fetch(base + '/api/v1/demo-seed', {
    method,
    headers: { Connection: 'close' },
  });
  assert.equal(
    unauth.status,
    401,
    `Unauthenticated ${method} /api/v1/demo-seed must return 401`,
  );
}

// 2. Sign in locally
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
  redirect: 'manual',
});
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert(cookie, 'Local sign-in cookie required');
const headers = {
  cookie,
  origin: base,
  'Content-Type': 'application/json',
  Connection: 'close',
};

// 3. Create non-demo sentinel records so we verify DELETE only removes demo records
const sentinelTag = 'Sentinel-' + Date.now().toString(36);
const sentinelDraftRes = await fetch(base + '/api/v1/drafts', {
  method: 'POST',
  headers,
  body: JSON.stringify({
    title: `${sentinelTag} Draft`,
    body: 'User-owned non-demo draft content.',
    versions: { X: 'Non-demo X copy' },
  }),
});
assert.equal(sentinelDraftRes.status, 201);
const sentinelDraft = await sentinelDraftRes.json();

const sentinelSnippetRes = await fetch(base + '/api/v1/snippets', {
  method: 'POST',
  headers,
  body: JSON.stringify({
    name: `${sentinelTag} Snippet`,
    category: 'cta',
    content: 'Non-demo reusable CTA.',
  }),
});
assert.equal(sentinelSnippetRes.status, 201);
const sentinelSnippet = await sentinelSnippetRes.json();

const sentinelPresetRes = await fetch(base + '/api/v1/presets', {
  method: 'POST',
  headers,
  body: JSON.stringify({
    name: `${sentinelTag} Preset`,
    description: 'Non-demo preset',
    channels: ['X', 'LinkedIn'],
    staggerMode: 'same',
  }),
});
assert.equal(sentinelPresetRes.status, 201);
const sentinelPreset = await sentinelPresetRes.json();

// Issue a read-only token to verify scope enforcement
const readTokenRes = await fetch(base + '/api/v1/tokens', {
  method: 'POST',
  headers,
  body: JSON.stringify({ name: 'Demo seed read-only check', access: 'read' }),
});
assert.equal(readTokenRes.status, 201);
const readToken = await readTokenRes.json();

try {
  // Read-only token can inspect status, cannot mutate
  assert.equal(
    (
      await fetch(base + '/api/v1/demo-seed', {
        headers: {
          Authorization: 'Bearer ' + readToken.token,
          Connection: 'close',
        },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(base + '/api/v1/demo-seed', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + readToken.token,
          Connection: 'close',
        },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(base + '/api/v1/demo-seed', {
        method: 'DELETE',
        headers: {
          Authorization: 'Bearer ' + readToken.token,
          Connection: 'close',
        },
      })
    ).status,
    403,
  );

  // 4. Clean start via DELETE (idempotent even if nothing seeded)
  const initialClear = await fetch(base + '/api/v1/demo-seed', {
    method: 'DELETE',
    headers,
  });
  assert.equal(initialClear.status, 200);

  // 5. First POST /api/v1/demo-seed creates full demo dataset locally
  const firstSeedRes = await fetch(base + '/api/v1/demo-seed', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(firstSeedRes.status, 201);
  const firstSeed = await firstSeedRes.json();

  assert.equal(firstSeed.seeded, true);
  assert.equal(firstSeed.created, true);
  assert.equal(firstSeed.alreadySeeded, false);
  assert.equal(firstSeed.dryRunOnly, undefined);
  assert.equal(firstSeed.liveAllowed, undefined);
  assert.equal(firstSeed.externalCallsMade, 0);
  assert.equal(firstSeed.demoTag, DEMO_TAG);
  assert.equal(firstSeed.timezone, 'America/Lima');
  assert.equal(firstSeed.staggerMode, 'lima_windows');
  assert.equal(firstSeed.xAndThreadsSeparate, true);
  assert.deepEqual(firstSeed.summary.channels, EXPECTED_CHANNELS);
  assert.equal(firstSeed.summary.scheduledSlots.length, 6);

  // Verify staggered America/Lima slots are strictly increasing and future
  const slotTimestamps = firstSeed.summary.scheduledSlots.map((slot) => {
    assert(
      typeof slot.limaIso === 'string' && slot.limaIso.endsWith('-05:00'),
      `Expected America/Lima -05:00 offset, got ${slot.limaIso}`,
    );
    const ms = Date.parse(slot.scheduledAt);
    assert(Number.isFinite(ms) && ms > Date.now(), 'Demo slot must be future');
    return ms;
  });
  for (let i = 1; i < slotTimestamps.length; i += 1) {
    assert(
      slotTimestamps[i] > slotTimestamps[i - 1],
      'Demo schedule slots must be strictly staggered',
    );
  }

  // 6. Inspect persisted records in D1 via REST APIs
  const draftRes = await fetch(
    base + '/api/v1/drafts/' + firstSeed.ids.draftId,
    { headers },
  );
  assert.equal(draftRes.status, 200);
  const draft = await draftRes.json();
  assert(draft.title.startsWith(DEMO_TAG));
  assert.equal(draft.status, 'in_review');
  assert(
    draft.versions.X &&
      draft.versions.Threads &&
      draft.versions.X !== draft.versions.Threads,
    'X and Threads demo copy must remain strictly separate',
  );

  const runRes = await fetch(base + '/api/v1/queue/' + firstSeed.ids.runId, {
    headers,
  });
  assert.equal(runRes.status, 200);
  const runDetail = await runRes.json();
  assert.equal(runDetail.run.mode, 'dry_run');
  assert.equal(runDetail.run.liveAllowed, undefined);
  assert.equal(runDetail.run.notionWritebackStatus, 'preview_only');
  assert.equal(runDetail.items.length, 6);
  for (const item of runDetail.items) {
    assert(item.scheduledAt, 'Each demo dispatch item must have scheduledAt');
    assert(
      !item.gateReasons.includes('global_live_gate_off'),
      'Preview must not carry obsolete gate reasons',
    );
  }

  const snippetsRes = await fetch(base + '/api/v1/snippets', { headers });
  assert.equal(snippetsRes.status, 200);
  const snippets = (await snippetsRes.json()).items;
  assert(
    snippets.some(
      (s) => s.id === firstSeed.ids.snippetId && s.name.startsWith(DEMO_TAG),
    ),
    'Demo snippet must be present and tagged',
  );

  const presetsRes = await fetch(base + '/api/v1/presets', { headers });
  assert.equal(presetsRes.status, 200);
  const presets = (await presetsRes.json()).items;
  assert(
    presets.some(
      (p) =>
        p.id === firstSeed.ids.presetId &&
        p.name.startsWith(DEMO_TAG) &&
        p.staggerMode === 'lima_windows',
    ),
    'Demo preset must be present and tagged',
  );

  const approvalsRes = await fetch(
    base + '/api/v1/approvals?draftId=' + firstSeed.ids.draftId,
    { headers },
  );
  assert.equal(approvalsRes.status, 200);
  const approvals = (await approvalsRes.json()).items;
  assert.equal(approvals.length, 1);
  assert.equal(approvals[0].id, firstSeed.ids.approvalId);
  assert.equal(approvals[0].status, 'pending');
  assert.equal(approvals[0].liveAllowed, undefined);
  assert(approvals[0].campaignLabel.startsWith(DEMO_TAG));

  // 7. Second POST /api/v1/demo-seed must be strictly idempotent (no duplicates)
  const secondSeedRes = await fetch(base + '/api/v1/demo-seed', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(secondSeedRes.status, 200);
  const secondSeed = await secondSeedRes.json();
  assert.equal(secondSeed.seeded, true);
  assert.equal(secondSeed.alreadySeeded, true);
  assert.equal(secondSeed.created, false);
  assert.equal(secondSeed.externalCallsMade, 0);
  assert.deepEqual(secondSeed.ids, firstSeed.ids);

  const snippetsAfterSecond = (
    await (await fetch(base + '/api/v1/snippets', { headers })).json()
  ).items.filter((s) => s.name.startsWith(DEMO_TAG));
  assert.equal(
    snippetsAfterSecond.length,
    1,
    'Calling POST /api/v1/demo-seed twice must not duplicate demo snippets',
  );

  const presetsAfterSecond = (
    await (await fetch(base + '/api/v1/presets', { headers })).json()
  ).items.filter((p) => p.name.startsWith(DEMO_TAG));
  assert.equal(
    presetsAfterSecond.length,
    1,
    'Calling POST /api/v1/demo-seed twice must not duplicate demo presets',
  );

  const approvalsAfterSecond = (
    await (
      await fetch(
        base + '/api/v1/approvals?draftId=' + firstSeed.ids.draftId,
        { headers },
      )
    ).json()
  ).items;
  assert.equal(
    approvalsAfterSecond.length,
    1,
    'Calling POST /api/v1/demo-seed twice must not duplicate demo approvals',
  );

  // 8. Safety audit must confirm zero live-publish side effects
  const auditRes = await fetch(base + '/api/v1/safety-audit', { headers });
  assert.equal(auditRes.status, 200);
  const audit = await auditRes.json();
  assert.equal(audit.dryRunEnforced, undefined);
  assert.equal(audit.globalLiveGate, undefined);
  assert.equal(audit.livePublishAllowed, undefined);

  // 9. DELETE /api/v1/demo-seed cleanly removes only demo-tagged records
  const deleteRes = await fetch(base + '/api/v1/demo-seed', {
    method: 'DELETE',
    headers,
  });
  assert.equal(deleteRes.status, 200);
  const deleted = await deleteRes.json();
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.dryRunOnly, undefined);
  assert.equal(deleted.liveAllowed, undefined);
  assert.equal(deleted.externalCallsMade, 0);
  assert.equal(deleted.removed.drafts, 1);
  assert.equal(deleted.removed.dispatchRuns, 1);
  assert.equal(deleted.removed.dispatchItems, 6);
  assert.equal(deleted.removed.approvals, 1);
  assert.equal(deleted.removed.presets, 1);
  assert.equal(deleted.removed.snippets, 1);

  assert.equal(
    (
      await fetch(base + '/api/v1/drafts/' + firstSeed.ids.draftId, { headers })
    ).status,
    404,
    'Demo draft must be removed after DELETE',
  );
  assert.equal(
    (await fetch(base + '/api/v1/queue/' + firstSeed.ids.runId, { headers }))
      .status,
    404,
    'Demo dispatch run must be removed after DELETE',
  );

  // Sentinel non-demo records MUST remain untouched
  assert.equal(
    (await fetch(base + '/api/v1/drafts/' + sentinelDraft.id, { headers }))
      .status,
    200,
    'Non-demo user draft must never be deleted by DELETE /api/v1/demo-seed',
  );
  const remainingSnippets = (
    await (await fetch(base + '/api/v1/snippets', { headers })).json()
  ).items;
  assert(
    remainingSnippets.some((s) => s.id === sentinelSnippet.id),
    'Non-demo snippet must remain intact',
  );
  assert(
    !remainingSnippets.some((s) => s.name.startsWith(DEMO_TAG)),
    'Demo snippet must be deleted',
  );

  const remainingPresets = (
    await (await fetch(base + '/api/v1/presets', { headers })).json()
  ).items;
  assert(
    remainingPresets.some((p) => p.id === sentinelPreset.id),
    'Non-demo preset must remain intact',
  );
  assert(
    !remainingPresets.some((p) => p.name.startsWith(DEMO_TAG)),
    'Demo preset must be deleted',
  );

  // 10. Second DELETE is idempotent with 0 removed
  const secondDeleteRes = await fetch(base + '/api/v1/demo-seed', {
    method: 'DELETE',
    headers,
  });
  assert.equal(secondDeleteRes.status, 200);
  const secondDeleted = await secondDeleteRes.json();
  assert.equal(secondDeleted.removed.drafts, 0);
  assert.equal(secondDeleted.removed.dispatchRuns, 0);
  assert.equal(secondDeleted.removed.approvals, 0);
} finally {
  // Clean up test fixtures cleanly
  await fetch(base + '/api/v1/snippets/' + sentinelSnippet.id, {
    method: 'DELETE',
    headers,
  }).catch(() => {});
  await fetch(base + '/api/v1/presets/' + sentinelPreset.id, {
    method: 'DELETE',
    headers,
  }).catch(() => {});
  await fetch(base + '/api/v1/tokens/' + readToken.id, {
    method: 'DELETE',
    headers,
  }).catch(() => {});
}

console.log(
  'Demo seeder checks passed (idempotent POST + DELETE, [DEMO] tagging, X/Threads separation, sentinel preservation, zero live-publish side effects).',
);
