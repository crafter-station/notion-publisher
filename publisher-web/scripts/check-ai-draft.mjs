import assert from 'node:assert/strict';

// AI draft endpoints. Uses the mock provider or the local deterministic adapter.
// Never calls a real AI provider: if a real provider is active, generation is skipped.
const base = process.env.OPEN_PUBLISHER_TEST_URL || 'http://localhost:3000';

async function signIn() {
  const res = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
  const cookie = res.headers.get('set-cookie').split(';')[0];
  return cookie;
}

const cookie = await signIn();
const headers = { 'content-type': 'application/json', cookie, 'x-open-publisher-ai-mock': '1' };

const health = await fetch(base + '/api/v1/ai/health', { headers });
assert.equal(health.status, 200);
const status = await health.json();
const serialized = JSON.stringify(status);
assert.ok(!/sk-|Bearer /.test(serialized), 'health must not expose key values');
assert.ok(status.providers.some((p) => p.envName === 'AI_GATEWAY_API_KEY'));
assert.ok(status.providers.some((p) => p.envName === 'OPENAI_API_KEY'));
assert.ok(status.providers.some((p) => p.envName === 'ANTHROPIC_API_KEY'));

if (status.active.kind === 'ai') {
  console.log('AI draft check passed: real provider configured, generation skipped to avoid external calls. Active: ' + status.active.id);
  process.exit(0);
}

const inputs = { topic: 'Dry-run drafts', angle: 'one draft many channels', links: '', tone: 'direct', audience: 'builders', cta: 'Try it' };
const gen = await fetch(base + '/api/v1/ai/draft', { method: 'POST', headers, body: JSON.stringify({ mode: 'generate', inputs, current: '', channel: 'X' }) });
assert.equal(gen.status, 200);
const generated = await gen.json();
assert.equal(generated.externalCallsMade, 0);
assert.equal(generated.liveAllowed, undefined);
assert.ok(generated.text.includes('Dry-run drafts'));
assert.equal(status.active.kind, 'mock', 'tests must run against the mock provider');
assert.ok(generated.text.startsWith('[mock generate]'));

const iter = await fetch(base + '/api/v1/ai/draft', { method: 'POST', headers, body: JSON.stringify({ mode: 'iterate', inputs, current: generated.text, instruction: 'shorter', channel: 'X' }) });
assert.equal(iter.status, 200);
const iterated = await iter.json();
assert.equal(iterated.externalCallsMade, 0);
assert.ok(iterated.text.includes('shorter'));

const expand = await fetch(base + '/api/v1/ai/expand', { method: 'POST', headers, body: JSON.stringify({ title: 'Dry-run drafts', body: iterated.text, contentType: 'social' }) });
assert.equal(expand.status, 200);
const expanded = await expand.json();
assert.equal(expanded.externalCallsMade, 0);
assert.ok(expanded.proposals.length > 1);
assert.ok(expanded.proposals.every((p) => p.variant.startsWith('[mock expand]')));

const missing = await fetch(base + '/api/v1/ai/draft', { method: 'POST', headers, body: JSON.stringify({ mode: 'generate', inputs: {}, current: '' }) });
assert.equal(missing.status, 400);

console.log('AI draft check passed: provider ' + status.active.id + ', generate, iterate, expand, no external calls, no key values.');
