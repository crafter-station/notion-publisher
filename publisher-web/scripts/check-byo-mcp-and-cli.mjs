import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// Bring your own MCP against a local mock MCP server, plus publisher-cli fanout and schedule.
// The mock records every JSON-RPC method. The test fails if tools/call is ever sent.

const run = promisify(execFile);
const base = process.env.OPEN_PUBLISHER_TEST_URL || 'http://localhost:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };

const calls = [];
const tools = [
  { name: 'start_launch', description: 'Start a launch', inputSchema: { type: 'object', properties: {} } },
  { name: 'schedule_launch', description: 'Schedule a launch', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_launch_context', description: 'Read launch context', inputSchema: { type: 'object', properties: {} } },
];
const mock = http.createServer((req, res) => {
  if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const msg = JSON.parse(body || '{}');
    calls.push(msg.method);
    if (msg.id === undefined) { res.writeHead(202); res.end(); return; }
    let result = {};
    if (msg.method === 'initialize') result = { protocolVersion: msg.params?.protocolVersion || '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'mock-mcp', version: '0.0.1' } };
    else if (msg.method === 'tools/list') result = { tools };
    else if (msg.method === 'tools/call') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: 'tools/call is not allowed' } }));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }));
  });
});
await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
const mockUrl = 'http://127.0.0.1:' + mock.address().port + '/mcp';

const post = (path, body, method = 'POST') => fetch(base + '/api/v1/' + path, method === 'DELETE' ? { method, headers } : { method, headers, body: JSON.stringify(body) });

let id;
try {
  const secret = await post('byo-mcp', { name: 'x', url: mockUrl, authValue: 'nope' });
  assert.equal(secret.status, 400, 'auth values in the request must be rejected');

  const created = await post('byo-mcp', { name: 'Mock MCP', url: mockUrl, authHeaderName: 'x-mock-auth', authEnvName: 'OPEN_PUBLISHER_MCP_TEST_AUTH' });
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  id = createdBody.item.id;
  assert(!JSON.stringify(createdBody).includes('mock-secret'));

  const listed = await post('byo-mcp/' + id + '/tools', {});
  assert.equal(listed.status, 200);
  const listedBody = await listed.json();
  assert.equal(listedBody.health.writeToolsCalled, false);
  assert.deepEqual(listedBody.item.tools.map((t) => t.name), ['start_launch', 'schedule_launch', 'get_launch_context']);

  const unknown = await post('byo-mcp/' + id + '/mapping', { channelId: 'ProductHunt', toolName: 'not_a_tool' });
  assert.equal(unknown.status, 400);
  const mapped = await post('byo-mcp/' + id + '/mapping', { channelId: 'ProductHunt', toolName: 'start_launch' });
  assert.equal(mapped.status, 200);
  const all = await (await fetch(base + '/api/v1/byo-mcp', { headers })).json();
  assert(all.mappedChannels.includes('ProductHunt'));
  assert(!calls.includes('tools/call'), 'write tool called: ' + calls.join(','));

  const cli = new URL('../../publisher-cli/publisher.mjs', import.meta.url).pathname;
  const cliRun = async (args) => {
    try {
      const { stdout } = await run(process.execPath, [cli, ...args, '--base', base, '--json']);
      return { code: 0, out: JSON.parse(stdout) };
    } catch (e) {
      return { code: e.code, out: JSON.parse(e.stdout || '{}') };
    }
  };
  const draft = await cliRun(['draft', 'create', '--title', 'CLI run 22', '--body', 'Open Publisher is live. Write once, preview every channel.']);
  assert.equal(draft.code, 0);
  const draftId = draft.out.draft.id;
  const fan = await cliRun(['fanout', '--draft', draftId, '--type', 'launch']);
  assert.equal(fan.code, 0);
  assert.equal(fan.out.contentType, 'launch');
  assert(fan.out.proposals.some((p) => p.channelId === 'ProductHunt'));
  const sched = await cliRun(['schedule', '--draft', draftId, '--channels', 'X,LinkedIn', '--at', '2027-01-10T15:00:00-05:00']);
  assert.equal(sched.code, 0);
  assert.equal(sched.out.run.mode, 'dry_run');
  assert.equal(sched.out.liveAllowed, undefined);
  // Run 23: a channel mapped to an MCP tool carries the tools/call request it would send.
  const sim = await cliRun(['simulate', '--draft', draftId, '--channels', 'ProductHunt,X']);
  assert.equal(sim.code, 0);
  const ph = sim.out.items.find((i) => i.channelId === 'ProductHunt');
  assert(ph?.payloadPreview?.byoMcp, 'mapped channel must include the would-call payload');
  assert.equal(ph.payloadPreview.byoMcp.label, 'would call');
  assert.equal(ph.payloadPreview.byoMcp.sent, false);
  assert.equal(ph.payloadPreview.byoMcp.request.method, 'tools/call');
  assert.equal(ph.payloadPreview.byoMcp.request.params.name, 'start_launch');
  assert.equal(ph.payloadPreview.byoMcp.request.params.arguments.channel, 'ProductHunt');
  assert.equal(ph.payloadPreview.byoMcp.server.id, id, 'newest mapping for the channel wins');
  assert.equal(ph.payloadPreview.byoMcp.authHeader.valueFromEnv, 'OPEN_PUBLISHER_MCP_TEST_AUTH');
  const x = sim.out.items.find((i) => i.channelId === 'X');
  assert(!x?.payloadPreview?.byoMcp, 'unmapped channel must not include an MCP call');
  const runId = sim.out.run.id;
  const inspected = await (await fetch(base + '/api/v1/queue/' + runId, { headers })).json();
  const stored = inspected.items.find((i) => i.channelId === 'ProductHunt');
  assert.equal(stored?.payloadPreview?.byoMcp?.request?.params?.name, 'start_launch', 'queue inspector keeps the would-call payload');
  assert(!calls.includes('tools/call'), 'write tool called: ' + calls.join(','));

  const bad = await cliRun(['schedule', '--draft', draftId, '--channels', 'X', '--at', 'tomorrow']);
  assert.equal(bad.code, 2);
  console.log('BYO MCP and CLI passed: tools listed read-only (' + calls.join(', ') + '), mapping stored, fanout and schedule dry-run ok, mapped tools/call payload built and never sent.');
} finally {
  if (id) await post('byo-mcp/' + id, undefined, 'DELETE');
  mock.close();
}
