import assert from 'node:assert/strict';

// Mocked local agent CLI detection and Test. Never calls a real CLI or asks for keys.
const base = process.env.OPEN_PUBLISHER_TEST_URL || 'http://localhost:3000';

async function signIn() {
  const res = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
  const cookie = res.headers.get('set-cookie').split(';')[0];
  return cookie;
}

const cookie = await signIn();
const headers = { cookie, origin: new URL(base).origin };

async function detect(scenario) {
  const response = await fetch(base + '/api/v1/ai/agents', {
    headers: { ...headers, 'x-open-publisher-agent-cli-mock': scenario },
  });
  assert.equal(response.status, 200, scenario + ' detect');
  return response.json();
}

async function testAgent(scenario, agent) {
  const response = await fetch(base + '/api/v1/ai/agents', {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'x-open-publisher-agent-cli-mock': scenario },
    body: JSON.stringify({ agent }),
  });
  return { status: response.status, data: await response.json() };
}

function assertNoSecrets(payload) {
  const serialized = JSON.stringify(payload);
  assert.ok(!/sk-|Bearer |api[_-]?key/i.test(serialized), 'payload must not expose keys');
  assert.equal(payload.dryRun, undefined);
  assert.equal(payload.liveAllowed, undefined);
}

const none = await detect('none');
assert.equal(none.runtime, 'mock');
assert.equal(none.externalCallsMade, 0);
assert.ok(none.agents.every((a) => a.installed === false));
assert.ok(none.agents.every((a) => a.installCommand.includes('npm install')));
assert.ok(none.features.some((f) => f.id === 'refine' && f.status === 'ready'));
assert.ok(none.features.some((f) => f.id === 'cascade' && f.status === 'planned'));
assert.ok(none.access.some((a) => a.id === 'mcp' && a.status === 'ready'));
assert.ok(none.access.some((a) => a.id === 'mac' && a.status === 'planned'));
assertNoSecrets(none);

const one = await detect('one');
assert.equal(one.agents.find((a) => a.id === 'claude').login, 'logged-in');
assert.equal(one.agents.find((a) => a.id === 'codex').login, 'logged-out');
assert.equal(one.agents.find((a) => a.id === 'gemini').installed, false);
assertNoSecrets(one);

const all = await detect('all');
assert.ok(all.agents.every((a) => a.installed && a.login === 'logged-in'));
assertNoSecrets(all);

const ready = await testAgent('one', 'claude');
assert.equal(ready.status, 200);
assert.equal(ready.data.ok, true);
assert.equal(ready.data.agent, 'claude');
assert.equal(ready.data.model, 'claude-opus-4-5');
assert.equal(ready.data.latencyMs, 48);
assert.equal(ready.data.dryRun, undefined);
assert.equal(ready.data.externalCallsMade, 0);
assertNoSecrets(ready.data);

const missing = await testAgent('none', 'claude');
assert.equal(missing.status, 502);
assert.equal(missing.data.ok, false);
assert.match(missing.data.message, /not installed/);
assert.equal(missing.data.dryRun, undefined);

const loggedOut = await testAgent('one', 'codex');
assert.equal(loggedOut.status, 502);
assert.match(loggedOut.data.message, /not logged in/);

const geminiReady = await testAgent('all', 'gemini');
assert.equal(geminiReady.status, 200);
assert.equal(geminiReady.data.model, 'gemini-3-pro');
assert.equal(geminiReady.data.latencyMs, 61);

const bad = await testAgent('one', 'unknown');
assert.equal(bad.status, 400);

console.log('Agent CLI check passed: mock none/one/all, Test latency and model, no keys, no dry-run field.');
