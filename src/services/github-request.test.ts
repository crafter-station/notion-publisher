import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { GithubGuardError, githubBackoffMs, githubFetch, setGithubRequestRuntimeForTests } from './github-request';
import { GithubService } from './github.service';

const originalFetch = globalThis.fetch;
let clock = 1_800_000_000_000;
let sleeps: number[] = [];

beforeEach(() => {
  clock = 1_800_000_000_000;
  sleeps = [];
  setGithubRequestRuntimeForTests({
    now: () => clock,
    sleep: async ms => { sleeps.push(ms); clock += ms; },
    random: () => 1,
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  setGithubRequestRuntimeForTests();
});

const auth = { Authorization: 'Bearer test-token-a' };
const url = 'https://api.github.com/repos/example/demo';
function json(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

test('GitHub writes are serialized per credential and spaced by three seconds', async () => {
  let active = 0;
  let maxActive = 0;
  const starts: number[] = [];
  globalThis.fetch = async () => {
    active++;
    maxActive = Math.max(maxActive, active);
    starts.push(clock);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return json(200);
  };
  await Promise.all([1, 2, 3].map(() => githubFetch(url, { method: 'PATCH', headers: auth })));
  assert.equal(maxActive, 1);
  assert.deepEqual(starts.map(t => t - starts[0]), [0, 3000, 6000]);
});

test('a failed write releases the write queue and is not retried', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) throw new Error('connection lost');
    return json(201);
  };
  await assert.rejects(githubFetch(url, { method: 'POST', headers: auth }), /connection lost/);
  assert.equal(calls, 1);
  assert.equal((await githubFetch(url, { method: 'POST', headers: auth })).status, 201);
  assert.equal(calls, 2);
});

test('reads honor Retry-After and retry without shortening the server delay', async () => {
  let calls = 0;
  globalThis.fetch = async () => ++calls === 1 ? json(429, { message: 'slow down' }, { 'Retry-After': '7' }) : json(200, { ok: true });
  const response = await githubFetch(url, { headers: auth });
  assert.equal(response.status, 200);
  assert.deepEqual(sleeps, [7000]);
});

test('secondary limits without Retry-After wait at least one minute', async () => {
  let calls = 0;
  globalThis.fetch = async () => ++calls === 1
    ? json(403, { message: 'You have exceeded a secondary rate limit.' })
    : json(200);
  assert.equal((await githubFetch(url, { headers: auth })).status, 200);
  assert.deepEqual(sleeps, [60000]);
});

test('transient read failures stop after five retries with capped backoff', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json(503); };
  assert.equal((await githubFetch(url, { headers: auth })).status, 503);
  assert.equal(calls, 6);
  assert.deepEqual(sleeps, [1000, 2000, 4000, 8000, 16000]);
  assert.equal(githubBackoffMs(10, 1), 60000);
  assert.equal(githubBackoffMs(10, 0), 30000);
});

test('low remaining quota pauses further requests until reset and preserves successful response', async () => {
  let calls = 0;
  const reset = Math.floor(clock / 1000) + 300;
  globalThis.fetch = async () => {
    calls++;
    return json(200, { ok: true }, {
      'X-RateLimit-Limit': '5000',
      'X-RateLimit-Remaining': '499',
      'X-RateLimit-Reset': String(reset),
      'X-RateLimit-Resource': 'core',
    });
  };
  const first = await githubFetch(url, { headers: auth });
  assert.deepEqual(await first.json(), { ok: true });
  await assert.rejects(githubFetch(url, { headers: auth }), GithubGuardError);
  await assert.rejects(githubFetch(url, { method: 'POST', headers: auth }), GithubGuardError);
  assert.equal(calls, 1);
  clock = (reset + 1) * 1000;
  await githubFetch(url, { headers: auth });
  assert.equal(calls, 2);
});

test('ordinary 403 permission errors are returned without retrying', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json(403, { message: 'Resource not accessible by integration' }); };
  assert.equal((await githubFetch(url, { headers: auth })).status, 403);
  assert.equal(calls, 1);
});

test('GithubService does not create a repository or file after a rate-limited lookup', async () => {
  const methods: string[] = [];
  globalThis.fetch = async (_input, init) => {
    methods.push(init?.method || 'GET');
    return json(429, { message: 'rate limit' }, { 'Retry-After': '600' });
  };
  const service = new GithubService('test-token-a');
  await assert.rejects(service.ensureRepo('TheVeller', 'demo'), /429/);
  await assert.rejects(service.putFile({ owner: 'TheVeller', repo: 'demo', path: 'README.md', content: 'x', message: 'docs: test' }), GithubGuardError);
  assert.deepEqual(methods, ['GET']);
});

test('GithubService creates a repository only when the lookup returns 404', async () => {
  const methods: string[] = [];
  globalThis.fetch = async (input, init) => {
    methods.push(init?.method || 'GET');
    if ((init?.method || 'GET') === 'GET') return json(404, { message: 'Not Found' });
    assert.equal(String(input), 'https://api.github.com/user/repos');
    return json(201, { full_name: 'TheVeller/demo', owner: { login: 'TheVeller' }, name: 'demo' });
  };
  const repo = await new GithubService('test-token-a').ensureRepo('TheVeller', 'demo');
  assert.equal(repo.full_name, 'TheVeller/demo');
  assert.deepEqual(methods, ['GET', 'POST']);
});

test('repository creation is capped at three per 24 hours', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json(201); };
  for (let i = 0; i < 3; i++) {
    await githubFetch('https://api.github.com/user/repos', { method: 'POST', headers: auth });
  }
  await assert.rejects(githubFetch('https://api.github.com/user/repos', { method: 'POST', headers: auth }), /maximum 3/);
  assert.equal(calls, 3);
});
