import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { api, draftInput } from './dispatch-fixture.mjs';

const session = await api('session');
assert.equal(session.role, 'administrator');
assert.equal(session.email, 'seedy@sites.test');

const email = `slice21-${randomUUID()}@local-test.invalid`;

try {
  const listed = await api('team');
  assert.ok(Array.isArray(listed.members));
  assert.ok(Array.isArray(listed.invitations));
  assert.ok(
    listed.members.some(
      (member) =>
        member.email.toLowerCase() === session.email &&
        member.role === 'administrator',
    ),
  );

  const invited = await api('team', 'POST', { email, role: 'editor' }, 201);
  assert.equal(invited.email, email);
  assert.equal(invited.role, 'editor');
  assert.equal(invited.status, 'authorized');
  assert.equal(invited.emailSent, false);

  let team = await api('team');
  assert.equal(
    team.invitations.find((invitation) => invitation.email === email)?.role,
    'editor',
  );

  const updated = await api('team', 'POST', { email, role: 'approver' }, 201);
  assert.equal(updated.role, 'approver');
  assert.equal(updated.emailSent, false);
  team = await api('team');
  assert.equal(
    team.invitations.find((invitation) => invitation.email === email)?.role,
    'approver',
  );
  const changedMember = team.members.find(
    (member) => member.email.toLowerCase() === email,
  );
  if (changedMember) assert.equal(changedMember.role, 'approver');

  const blocked = await api('team', 'DELETE', { email: session.email }, 403);
  assert.equal(blocked.error.code, 'administrator_protected');
  team = await api('team');
  assert.ok(
    team.members.some(
      (member) =>
        member.email.toLowerCase() === session.email &&
        member.role === 'administrator',
    ),
  );

  const removed = await api('team', 'DELETE', { email });
  assert.equal(removed.email, email);
  assert.equal(removed.removed, true);
  team = await api('team');
  assert.equal(
    team.invitations.some((invitation) => invitation.email === email),
    false,
  );
  assert.equal(
    team.members.some((member) => member.email.toLowerCase() === email),
    false,
  );

  const draft = await api(
    'drafts',
    'POST',
    { ...draftInput, title: 'Slice 21 A3 ' + email.slice(0, 24) },
    201,
  );
  assert.equal(draft.revision, 1);
  const created = await api(
    'approvals',
    'POST',
    {
      draftId: draft.id,
      campaignLabel: 'Slice 21 A3',
      channelId: 'X',
      accountLabel: 'slice21',
      status: 'pending',
    },
    201,
  );
  assert.equal(created.status, 'pending');
  assert.equal(created.liveAllowed, undefined);
  assert.equal(created.stale, false);

  const approved = await api('approvals/' + created.id, 'PATCH', {
    status: 'approved_once',
    note: 'Slice 21 approve note',
  });
  assert.equal(approved.status, 'approved_once');
  assert.equal(approved.note, 'Slice 21 approve note');
  assert.equal(approved.usable, true);
  assert.equal(approved.liveAllowed, undefined);
  assert.equal(approved.stale, false);

  const revoked = await api('approvals/' + created.id, 'PATCH', {
    status: 'revoked',
    note: 'Slice 21 revoke note',
  });
  assert.equal(revoked.status, 'revoked');
  assert.equal(revoked.note, 'Slice 21 revoke note');
  assert.equal(revoked.usable, false);
  assert.equal(revoked.liveAllowed, undefined);

  const revokedList = await api(
    'approvals?draftId=' + draft.id + '&channelId=X&status=revoked',
  );
  const revokedRow = revokedList.items.find((item) => item.id === created.id);
  assert.equal(revokedRow?.note, 'Slice 21 revoke note');
  assert.equal(revokedRow?.liveAllowed, undefined);

  const threads = await api(
    'approvals',
    'POST',
    {
      draftId: draft.id,
      campaignLabel: 'Slice 21 stale',
      channelId: 'Threads',
      accountLabel: 'slice21',
    },
    201,
  );
  assert.equal(threads.status, 'pending');
  assert.equal(threads.draftRevision, 1);
  assert.equal(threads.liveAllowed, undefined);

  const bumped = await api('drafts/' + draft.id, 'PATCH', {
    ...draftInput,
    title: 'Slice 21 A3 ' + email.slice(0, 24),
    revision: 1,
    versions: { ...draftInput.versions, X: 'Revised after approval' },
  });
  assert.equal(bumped.revision, 2);

  const staleList = await api(
    'approvals?draftId=' +
      draft.id +
      '&channelId=Threads&status=pending',
  );
  const stale = staleList.items.find((item) => item.id === threads.id);
  assert.equal(stale?.stale, true);
  assert.equal(stale?.usable, false);
  assert.equal(stale?.draftRevision, 1);
  assert.equal(stale?.currentRevision, 2);
  assert.equal(stale?.liveAllowed, undefined);

  const conflict = await api(
    'approvals/' + threads.id,
    'PATCH',
    { status: 'approved_once', note: 'must not apply' },
    409,
  );
  assert.equal(conflict.error.code, 'approval_conflict');
} finally {
  await api('team', 'DELETE', { email }).catch(() => {});
}
