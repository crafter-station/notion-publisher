import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createPublisherRequestListener } from './create-server';
import { WEBHOOK_TOKEN_MIN_LENGTH } from './webhook-auth';

const TOKEN = 'w'.repeat(WEBHOOK_TOKEN_MIN_LENGTH);
const PAGE = { data: { id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' } };

const WEBHOOKS = [
  '/webhooks/publish',
  '/webhooks/publish-gumroad',
  '/webhooks/unpublish-gumroad',
  '/webhooks/publish-postly',
  '/webhooks/publish-luma',
  '/webhooks/publish-github',
  '/webhooks/publish-composio',
  '/webhooks/publish-postiz',
  '/webhooks/publish-typefully',
  '/webhooks/draft-typefully',
  '/webhooks/publish-restream',
] as const;

const CONFIRMATION_REQUIRED = [
  '/webhooks/publish',
  '/webhooks/publish-composio',
  '/webhooks/publish-postiz',
  '/webhooks/publish-typefully',
  '/webhooks/publish-restream',
  '/webhooks/publish-postly',
  '/webhooks/publish-luma',
  '/webhooks/publish-github',
  '/webhooks/publish-gumroad',
  '/webhooks/unpublish-gumroad',
] as const;

const originalFetch = globalThis.fetch;
let fetchCalls = 0;
let server: http.Server;
let base = '';

function post(
  path: string,
  opts: { token?: string; body?: unknown } = {}
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, base);
    const payload = JSON.stringify(opts.body ?? PAGE);
    const headers: http.OutgoingHttpHeaders = {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(payload),
    };
    if (opts.token) headers.authorization = `Bearer ${opts.token}`;
    const req = http.request(url, { method: 'POST', headers }, res => {
      const chunks: Buffer[] = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let json: Record<string, unknown> = {};
        try {
          json = JSON.parse(raw || '{}');
        } catch {
          json = { raw };
        }
        resolve({ status: res.statusCode || 0, json });
      });
    });
    req.on('error', reject);
    req.end(payload);
  });
}

before(async () => {
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error('provider fetch must not run');
  }) as typeof fetch;
  server = http.createServer(createPublisherRequestListener(TOKEN));
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  base = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) => {
    server.close(err => (err ? reject(err) : resolve()));
  });
});

for (const path of WEBHOOKS) {
  test(`${path} returns 401 without a token`, async () => {
    const res = await post(path, { body: PAGE });
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'unauthorized');
  });

  test(`${path} returns 401 with a bad token`, async () => {
    const res = await post(path, { token: 'b'.repeat(32), body: PAGE });
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'unauthorized');
  });
}

for (const path of CONFIRMATION_REQUIRED) {
  test(`${path} requires confirmation and does not call a provider`, async () => {
    const beforeCalls = fetchCalls;
    const res = await post(path, { token: TOKEN, body: PAGE });
    assert.equal(res.status, 202);
    assert.equal(res.json.dry_run, true);
    assert.equal(res.json.called_publish, false);
    assert.equal(res.json.notion_page_id, PAGE.data.id);
    assert.equal(typeof res.json.reason, 'string');
    assert.notEqual(res.json.reason, 'live');
    assert.equal(fetchCalls, beforeCalls);
  });
}

test('GET /capabilities does not require WEBHOOK_TOKEN', async () => {
  const res = await new Promise<{ status: number }>((resolve, reject) => {
    http
      .get(`${base}/capabilities`, response => {
        response.resume();
        response.on('end', () => resolve({ status: response.statusCode || 0 }));
      })
      .on('error', reject);
  });
  assert.equal(res.status, 200);
});

test('the shared Typefully draft webhook makes no writes for an unrelated action', async () => {
  const beforeCalls = fetchCalls;
  const res = await post('/webhooks/draft-typefully?live=true', { token: TOKEN });
  assert.equal(res.status, 200);
  assert.equal(res.json.dry_run, true);
  assert.equal(res.json.called_publish, false);
  assert.equal(fetchCalls, beforeCalls);
});

test('a confirmed Typefully webhook sends only selected channels and fails closed for unmapped brands', async () => {
  const previous = globalThis.fetch;
  let sent = 0;
  let branded = false;
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://api.notion.com/v1/pages/')) {
      if (options?.method === 'PATCH') return Response.json({});
      return Response.json({ properties: {
        Brand: branded ? { select: { name: 'Some brand' } } : {},
        Channels: { multi_select: [{ name: 'Threads' }] },
        Caption: { rich_text: [{ plain_text: 'Selected text' }] },
        'Typefully Account': { rich_text: [{ plain_text: '321' }] },
      } });
    }
    sent++;
    assert.equal(url, 'https://api.typefully.com/v2/social-sets/321/drafts');
    const body = JSON.parse(String(options?.body));
    assert.deepEqual(Object.keys(body.platforms), ['threads']);
    assert.equal(body.publish_at, 'now');
    return Response.json({ id: 11 });
  };
  try {
    const path = '/webhooks/publish-typefully?live=true';
    const result = await post(path, { token: TOKEN });
    assert.equal(result.status, 202);
    assert.equal(result.json.called_publish, true);
    branded = true;
    const blocked = await post(path, { token: TOKEN });
    assert.equal(blocked.status, 400);
    assert.match(String(blocked.json.error), /mapped account/);
    assert.equal(sent, 1);
  } finally {
    globalThis.fetch = previous;
  }
});
