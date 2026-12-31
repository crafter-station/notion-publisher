import assert from 'node:assert/strict';

// Subscription AI actions with a mocked local agent and mocked publishing.
const base = process.env.OPEN_PUBLISHER_TEST_URL || 'http://localhost:3000';

async function signIn() {
  const res = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
  const cookie = res.headers.get('set-cookie').split(';')[0];
  return cookie;
}

const cookie = await signIn();

// Refine uses the mocked local subscription agent and never publishes.
const refineCall = (body, extra = {}) => fetch(base + '/api/v1/ai/actions', {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie, origin: new URL(base).origin, ...extra },
  body: JSON.stringify(body),
});
const statusResponse = await fetch(base + '/api/v1/ai/actions', { headers: { cookie } });
assert.equal(statusResponse.status, 200);
const agentStatus = await statusResponse.json();
assert.equal(agentStatus.runtime, 'mock', 'Refine checks must use the mocked agent CLI');
const refined = await refineCall({ agent: 'auto', action: { kind: 'refine', channelId: 'X', current: 'one two three four five six seven eight nine ten', instruction: 'Condense', preset: 'condense' } });
assert.equal(refined.status, 200);
const refinedData = await refined.json();
assert.equal(refinedData.mock, true);
assert.equal(refinedData.agent, 'claude');
assert.equal(refinedData.text, 'one two three four five six seven eight');
const emptyRefine = await refineCall({ agent: 'auto', action: { kind: 'refine', channelId: 'X', current: '', instruction: 'Condense' } });
assert.equal(emptyRefine.status, 400);
const badAgent = await refineCall({ agent: 'unknown', action: { kind: 'refine', channelId: 'X', current: 'Text', instruction: 'Condense' } });
assert.equal(badAgent.status, 400);
console.log('Refine check passed: mocked local agent, validation, no publishing.');
