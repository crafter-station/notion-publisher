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

// Channel suggestions and whole-cascade adaptation through the same mocked agent.
const launch = await refineCall({ agent: 'auto', action: { kind: 'suggest_channels', body: 'Today we launch our open source editor on Product Hunt.', family: 'social' } });
assert.equal(launch.status, 200);
const launchData = await launch.json();
assert.equal(launchData.mock, true);
const suggested = launchData.suggestions.map((s) => s.channelId);
assert.ok(suggested.includes('ProductHunt'));
assert.ok(suggested.includes('GitHubReleases'));
assert.ok(!suggested.includes('Restream') && !suggested.includes('Spotify'));

const cascade = await refineCall({ agent: 'auto', action: { kind: 'cascade', primaryChannelId: 'X', body: 'A weekly update for our readers.', targets: ['X', 'LinkedIn', 'Threads'] } });
assert.equal(cascade.status, 200);
const cascadeData = await cascade.json();
assert.deepEqual(cascadeData.variants.map((v) => v.channelId), ['X', 'LinkedIn', 'Threads']);
assert.ok(cascadeData.variants.every((v) => v.text.startsWith('A weekly update for our readers.')));
const perChannel = await refineCall({ agent: 'auto', action: {
  kind: 'cascade', primaryChannelId: 'X', body: 'Original', targets: ['X', 'LinkedIn'],
  fromCurrent: true, current: { LinkedIn: 'Custom LinkedIn copy' }, instruction: 'Condense',
} });
assert.equal(perChannel.status, 200);
assert.ok((await perChannel.json()).variants[1].text.startsWith('Custom LinkedIn copy'));
for (const action of [
  { kind: 'suggest_channels', body: '', family: 'social' },
  { kind: 'cascade', primaryChannelId: 'X', body: '', targets: ['X'] },
  { kind: 'cascade', primaryChannelId: 'X', body: 'Text', targets: [] },
  { kind: 'cascade', primaryChannelId: 'X', body: 'Text', targets: ['Unknown'] },
]) assert.equal((await refineCall({ agent: 'auto', action })).status, 400);
console.log('Cascade check passed: mocked channel suggestions, channel versions, validation.');

// Draft-scoped chat: generate a reply, persist it, isolate drafts, and clear it.
const chatResponse = await refineCall({ agent: 'auto', action: {
  kind: 'chat', messages: [{ role: 'user', content: 'Shorten this' }], applyTo: 'original',
  title: 'Chat test', original: 'one two three four five six', current: '', channelId: '', channels: ['X', 'Bluesky'],
} });
assert.equal(chatResponse.status, 200);
const chatData = await chatResponse.json();
assert.equal(chatData.mock, true);
assert.equal(chatData.text, 'one two three');
const invalidChat = await refineCall({ agent: 'auto', action: { kind: 'chat', messages: [], applyTo: 'original' } });
assert.equal(invalidChat.status, 400);

const authHeaders = { 'content-type': 'application/json', cookie, origin: new URL(base).origin };
const createDraft = async (title) => {
  const res = await fetch(base + '/api/v1/drafts', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ title, body: 'one two three four five six', versions: {} }),
  });
  assert.equal(res.status, 201);
  return (await res.json()).id;
};
const draftA = await createDraft('Chat isolation A');
const draftB = await createDraft('Chat isolation B');
const savedMessages = [
  { role: 'user', content: 'Shorten this', createdAt: new Date().toISOString() },
  { role: 'assistant', content: chatData.text, source: 'Mock', createdAt: new Date().toISOString() },
];
const saveChat = await fetch(base + '/api/v1/ai/chats', {
  method: 'PUT',
  headers: authHeaders,
  body: JSON.stringify({ draftId: draftA, messages: savedMessages }),
});
assert.equal(saveChat.status, 200);
const loadedA = await (await fetch(base + '/api/v1/ai/chats?draftId=' + encodeURIComponent(draftA), { headers: { cookie } })).json();
assert.equal(loadedA.messages.length, 2);
assert.equal(loadedA.messages[1].content, 'one two three');
const loadedB = await (await fetch(base + '/api/v1/ai/chats?draftId=' + encodeURIComponent(draftB), { headers: { cookie } })).json();
assert.deepEqual(loadedB.messages, []);
const clearChat = await fetch(base + '/api/v1/ai/chats', {
  method: 'PUT',
  headers: authHeaders,
  body: JSON.stringify({ draftId: draftA, messages: [] }),
});
assert.equal(clearChat.status, 200);
const clearedA = await (await fetch(base + '/api/v1/ai/chats?draftId=' + encodeURIComponent(draftA), { headers: { cookie } })).json();
assert.deepEqual(clearedA.messages, []);
console.log('Chat check passed: mocked reply, persistence, draft isolation, clear.');
