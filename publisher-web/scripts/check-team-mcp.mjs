import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { base } from './local-test-url.mjs';

const workspace = 'crafter-station';

function run(sql) {
  execFileSync(
    process.execPath,
    [
      'node_modules/wrangler/bin/wrangler.js',
      'd1',
      'execute',
      'DB',
      '--local',
      '--config',
      'wrangler.local.json',
      '--command',
      sql,
    ],
    { stdio: 'pipe', cwd: process.env.OPEN_PUBLISHER_TEST_DIR },
  );
}

function person(label) {
  return {
    id: randomUUID(),
    email: `slice26-${label}-${randomUUID()}@example.com`,
    tokenId: randomUUID(),
    token: 'op_' + randomBytes(32).toString('hex'),
  };
}

function insertPerson(member, role) {
  const hash = createHash('sha256').update(member.token).digest('hex');
  const now = new Date().toISOString();
  const expires = new Date(Date.now() + 3_600_000).toISOString();
  run(
    `INSERT INTO members VALUES ('${workspace}','${member.id}','${member.email}','${role}'); INSERT INTO api_tokens (id,token_hash,workspace_id,user_id,name,access,created_at,expires_at) VALUES ('${member.tokenId}','${hash}','${workspace}','${member.id}','Slice 26 fixture','write','${now}','${expires}');`,
  );
}

function deletePerson(member) {
  run(
    `DELETE FROM api_tokens WHERE id='${member.tokenId}'; DELETE FROM members WHERE workspace_id='${workspace}' AND user_id='${member.id}'; DELETE FROM invitations WHERE workspace_id='${workspace}' AND email='${member.email}';`,
  );
}

async function connect(token) {
  const client = new Client({
    name: 'open-publisher-team-mcp',
    version: '1.0.0',
  });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + '/api/v1/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + token } },
    }),
  );
  return client;
}

function payload(result) {
  if (result.structuredContent) return result.structuredContent;
  return JSON.parse(result.content[0].text);
}

function errorCode(result) {
  assert.equal(result.isError, true);
  return JSON.parse(result.content[0].text).error.code;
}

const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
  redirect: 'manual',
});
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert(cookie, 'Local sign-in cookie missing');
const sessionHeaders = {
  cookie,
  origin: base,
  'Content-Type': 'application/json',
};
const sessionRes = await fetch(base + '/api/v1/session', {
  headers: sessionHeaders,
});
assert.equal(sessionRes.status, 200);
const session = await sessionRes.json();
assert.equal(session.role, 'administrator');

const outsider = person('outsider');
const member = person('member');
insertPerson(outsider, 'editor');
insertPerson(member, 'editor');

const issued = [];
try {
  const outsiderClient = await connect(outsider.token);
  try {
    for (const name of [
      'list_team_members',
      'invite_team_member',
      'remove_team_member',
    ]) {
      const denied = await outsiderClient.callTool({
        name,
        arguments:
          name === 'list_team_members'
            ? {}
            : name === 'invite_team_member'
              ? { email: member.email, role: 'editor' }
              : { email: member.email },
      });
      assert.equal(errorCode(denied), 'administrator_required', name);
    }
  } finally {
    await outsiderClient.close();
  }

  let writeSecret = '';
  for (const access of ['read', 'write']) {
    const issuedRes = await fetch(base + '/api/v1/tokens', {
      method: 'POST',
      headers: sessionHeaders,
      body: JSON.stringify({ name: 'Slice 26 ' + access, access }),
    });
    assert.equal(issuedRes.status, 201);
    const token = await issuedRes.json();
    issued.push(token);
    if (access === 'write') writeSecret = token.token;
    const client = await connect(token.token);
    try {
      const listedTools = await client.listTools();
      assert.equal(listedTools.tools.length, 42);
      const listTool = listedTools.tools.find(
        (tool) => tool.name === 'list_team_members',
      );
      const inviteTool = listedTools.tools.find(
        (tool) => tool.name === 'invite_team_member',
      );
      const removeTool = listedTools.tools.find(
        (tool) => tool.name === 'remove_team_member',
      );
      assert(listTool && inviteTool && removeTool);
      assert.equal(listedTools.tools[38].name, 'list_team_members');
      assert.equal(listedTools.tools[39].name, 'invite_team_member');
      assert.equal(listedTools.tools[40].name, 'remove_team_member');
      assert.equal(listTool.annotations.readOnlyHint, true);
      assert.equal(listTool.annotations.destructiveHint, false);
      assert.equal(inviteTool.annotations.readOnlyHint, false);
      assert.equal(inviteTool.annotations.destructiveHint, false);
      assert.equal(removeTool.annotations.readOnlyHint, false);
      assert.equal(removeTool.annotations.destructiveHint, true);
      assert.equal(
        listedTools.tools.filter(
          (tool) =>
            tool.name.includes('approval') &&
            tool.annotations.readOnlyHint !== true,
        ).length,
        0,
      );

      const listed = await client.callTool({
        name: 'list_team_members',
        arguments: {},
      });
      assert.ok(!listed.isError);
      const team = payload(listed);
      assert.ok(Array.isArray(team.members));
      assert.ok(Array.isArray(team.invitations));
      assert.ok(
        team.members.some(
          (row) =>
            row.email.toLowerCase() === session.email.toLowerCase() &&
            row.role === 'administrator',
        ),
      );

      if (access === 'read') {
        const invite = await client.callTool({
          name: 'invite_team_member',
          arguments: { email: member.email, role: 'approver' },
        });
        assert.equal(errorCode(invite), 'token_read_only');
        const removed = await client.callTool({
          name: 'remove_team_member',
          arguments: { email: member.email },
        });
        assert.equal(errorCode(removed), 'token_read_only');
        continue;
      }

      const blockedRole = await client.callTool({
        name: 'invite_team_member',
        arguments: { email: member.email, role: 'administrator' },
      });
      assert.equal(blockedRole.isError, true);

      for (const email of ['invalid', 'a'.repeat(243) + '@example.com']) {
        const invitation = await client.callTool({
          name: 'invite_team_member',
          arguments: { email, role: 'editor' },
        });
        assert.equal(invitation.isError, true);
        const removal = await client.callTool({
          name: 'remove_team_member',
          arguments: { email },
        });
        assert.equal(removal.isError, true);
      }

      const invited = await client.callTool({
        name: 'invite_team_member',
        arguments: { email: member.email, role: 'editor' },
      });
      assert.ok(!invited.isError);
      assert.equal(payload(invited).email, member.email);
      assert.equal(payload(invited).role, 'editor');
      assert.equal(payload(invited).status, 'authorized');
      assert.equal(payload(invited).emailSent, false);

      const afterInvite = payload(
        await client.callTool({ name: 'list_team_members', arguments: {} }),
      );
      assert.equal(
        afterInvite.invitations.find((row) => row.email === member.email)?.role,
        'editor',
      );

      const updated = await client.callTool({
        name: 'invite_team_member',
        arguments: { email: member.email, role: 'approver' },
      });
      assert.ok(!updated.isError);
      assert.equal(payload(updated).role, 'approver');
      assert.equal(payload(updated).emailSent, false);

      const afterUpdate = payload(
        await client.callTool({ name: 'list_team_members', arguments: {} }),
      );
      assert.equal(
        afterUpdate.invitations.find((row) => row.email === member.email)?.role,
        'approver',
      );
      assert.equal(
        afterUpdate.members.find(
          (row) => row.email.toLowerCase() === member.email,
        )?.role,
        'approver',
      );

      const beforeRemoval = await fetch(base + '/api/v1/session', {
        headers: { Authorization: 'Bearer ' + member.token },
      });
      assert.equal(beforeRemoval.status, 200);

      const removed = await client.callTool({
        name: 'remove_team_member',
        arguments: { email: member.email },
      });
      assert.ok(!removed.isError);
      assert.equal(payload(removed).email, member.email);
      assert.equal(payload(removed).removed, true);

      const afterRemoval = payload(
        await client.callTool({ name: 'list_team_members', arguments: {} }),
      );
      assert.equal(
        afterRemoval.invitations.some((row) => row.email === member.email),
        false,
      );
      assert.equal(
        afterRemoval.members.some(
          (row) => row.email.toLowerCase() === member.email,
        ),
        false,
      );
      const revoked = await fetch(base + '/api/v1/session', {
        headers: { Authorization: 'Bearer ' + member.token },
      });
      assert.equal(revoked.status, 401);

      const pending = await client.callTool({
        name: 'invite_team_member',
        arguments: { email: member.email, role: 'editor' },
      });
      assert.equal(payload(pending).emailSent, false);
      const pendingTeam = payload(
        await client.callTool({ name: 'list_team_members', arguments: {} }),
      );
      assert.equal(
        pendingTeam.members.some((row) => row.email === member.email),
        false,
      );
      assert.equal(
        pendingTeam.invitations.some((row) => row.email === member.email),
        true,
      );
      const canceled = await client.callTool({
        name: 'remove_team_member',
        arguments: { email: member.email },
      });
      assert.equal(payload(canceled).removed, true);
      const afterCancel = payload(
        await client.callTool({ name: 'list_team_members', arguments: {} }),
      );
      assert.equal(
        afterCancel.invitations.some((row) => row.email === member.email),
        false,
      );

      run(
        `INSERT INTO members VALUES ('${workspace}','${member.id}','${member.email}','editor');`,
      );
      const restored = await fetch(base + '/api/v1/session', {
        headers: { Authorization: 'Bearer ' + member.token },
      });
      assert.equal(
        restored.status,
        401,
        'Restoring membership must not reactivate old tokens',
      );

      const protectedAdmin = await client.callTool({
        name: 'remove_team_member',
        arguments: { email: session.email },
      });
      assert.equal(errorCode(protectedAdmin), 'administrator_protected');
      const stillThere = payload(
        await client.callTool({ name: 'list_team_members', arguments: {} }),
      );
      assert.ok(
        stillThere.members.some(
          (row) =>
            row.email.toLowerCase() === session.email.toLowerCase() &&
            row.role === 'administrator',
        ),
      );
    } finally {
      await client.close();
    }
  }

  const approval = await fetch(base + '/api/v1/approvals', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + writeSecret,
      'Content-Type': 'application/json',
      Connection: 'close',
    },
    body: JSON.stringify({
      draftId: randomUUID(),
      channelId: 'X',
      campaignLabel: 'Slice 26',
      status: 'approved_once',
    }),
  });
  assert.equal(approval.status, 403);
  assert.equal((await approval.json()).error.code, 'human_approver_required');

  console.log(
    'Team MCP checks passed: read/write administrator tokens, invite, role update, list, remove, token revocation, administrator protection, non-admin rejection, and human-only A3.',
  );
} finally {
  for (const token of issued) {
    const cleanup = await fetch(base + '/api/v1/tokens/' + token.id, {
      method: 'DELETE',
      headers: { cookie, origin: base },
    });
    assert.equal(cleanup.status, 200);
  }
  deletePerson(member);
  deletePerson(outsider);
}
