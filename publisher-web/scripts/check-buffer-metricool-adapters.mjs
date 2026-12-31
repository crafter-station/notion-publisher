// Mocked HTTP only. Never calls api.buffer.com or app.metricool.com.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const cache = new Map();
async function load(url) {
  if (cache.has(url.href)) return cache.get(url.href);
  const source = await readFile(url, 'utf8');
  let js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const match of js.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const dep = await load(new URL(match[1] + (match[1].endsWith('.ts') ? '' : '.ts'), url));
    js = js.replace(match[0], 'from ' + JSON.stringify(dep));
  }
  const data = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
  cache.set(url.href, data);
  return data;
}

const root = new URL('../lib/server/', import.meta.url);
const bufferMod = await import(await load(new URL('buffer-adapter.ts', root)));
const metricoolMod = await import(await load(new URL('metricool-adapter.ts', root)));
const registryMod = await import(await load(new URL('social-adapter-registry.ts', root)));

assert.equal(bufferMod.BUFFER_CHANNELS.length, 12);
assert.equal(metricoolMod.METRICOOL_CHANNELS.length, 10);
assert.equal(bufferMod.BUFFER_DOCS.checked, '2026-12-31');
assert.equal(metricoolMod.METRICOOL_DOCS.checked, '2026-12-31');
assert.equal(bufferMod.BUFFER_DOCS.webhooks, false);
assert.equal(metricoolMod.METRICOOL_DOCS.webhooks, false);
assert.equal(bufferMod.mapBufferService('twitter'), 'X');
assert.equal(bufferMod.mapBufferService('googlebusiness'), 'GoogleBusinessProfile');
assert.equal(metricoolMod.mapMetricoolNetwork('twitter'), 'X');
assert.equal(metricoolMod.metricoolNetworkFor('GoogleBusinessProfile'), 'gmb');
assert.equal(metricoolMod.parseMetricoolAccountId('12:twitter')?.blogId, '12');
assert.ok(bufferMod.bufferNotificationOnly('instagram', 'profile'));
assert.equal(bufferMod.bufferNotificationOnly('instagram', 'business'), false);
assert.equal(bufferMod.mapBufferPostStatus('Sent'), 'sent');
assert.equal(metricoolMod.mapMetricoolStatus('AWAITING_CONFIRMATION'), 'pending');
assert.equal(bufferMod.mapBufferHttpError(401).code, 'auth');
assert.equal(bufferMod.mapBufferHttpError(429).code, 'rate_limit');
assert.equal(metricoolMod.mapMetricoolHttpError(403, 'FREE_PLAN').code, 'plan');

const future = new Date(Date.now() + 3600_000).toISOString();
const shareNow = bufferMod.buildBufferPostInput({
  text: 'Hello',
  channel: 'X',
  accountId: 'ch1',
});
assert.equal(shareNow.mode, 'shareNow');
assert.equal(shareNow.schedulingType, 'automatic');
const scheduled = bufferMod.buildBufferPostInput({
  text: 'Later',
  channel: 'X',
  accountId: 'ch1',
  scheduledAt: future,
});
assert.equal(scheduled.mode, 'customScheduled');
assert.equal(scheduled.dueAt, new Date(future).toISOString());
const pubDate = metricoolMod.metricoolPublicationDate(future);
assert.equal(pubDate.timezone, 'UTC');
assert.ok(pubDate.dateTime.startsWith(future.slice(0, 16)));

let network = 0;
function bufferClient(url, headers, body) {
  network++;
  assert.equal(url, 'https://api.buffer.com');
  assert.match(headers.Authorization, /^Bearer test-key/);
  const query = String(body.query);
  if (query.includes('organizations')) {
    return {
      data: { account: { organizations: [{ id: 'org1', name: 'Org' }] } },
    };
  }
  if (query.includes('channels(')) {
    return {
      data: {
        channels: [
          { id: 'ch-x', name: 'X account', service: 'twitter', type: 'profile' },
          { id: 'ch-ig', name: 'IG', service: 'instagram', type: 'business' },
        ],
      },
    };
  }
  if (query.includes('createPost')) {
    const input = body.variables.input;
    assert.equal(input.channelId, 'ch-x');
    assert.equal(typeof input.text, 'string');
    return {
      data: {
        createPost: {
          post: { id: 'post-1', status: input.mode === 'customScheduled' ? 'Scheduled' : 'Sent', dueAt: input.dueAt ?? null },
        },
      },
    };
  }
  if (query.includes('BufferPost') || query.includes('post(')) {
    return { data: { post: { id: body.variables.id, status: 'Sent' } } };
  }
  throw new Error('Unexpected Buffer query: ' + query);
}

const env = { BUFFER_API_KEY: 'test-key' };
const discovered = await bufferMod.discoverBuffer(bufferClient, env, '');
assert.equal(discovered.configured, true);
assert.deepEqual(
  discovered.accounts.map((a) => a.channel),
  ['X', 'Instagram'],
);
const published = await bufferMod.publishBuffer(bufferClient, env, '', {
  text: 'Now',
  channel: 'X',
  accountId: 'ch-x',
});
assert.equal(published.id, 'post-1');
assert.equal(published.status, 'sent');
const queued = await bufferMod.publishBuffer(bufferClient, env, '', {
  text: 'Later',
  channel: 'X',
  accountId: 'ch-x',
  scheduledAt: future,
});
assert.equal(queued.status, 'scheduled');
const status = await bufferMod.readBufferStatus(bufferClient, env, '', 'post-1');
assert.equal(status.status, 'sent');

const second = await bufferMod.discoverBuffer(bufferClient, { BUFFER_API_KEY_2: 'test-key' }, '_2');
assert.equal(second.configured, true);

function metricoolClient(url, headers, body) {
  network++;
  assert.match(headers['X-Mc-Auth'], /^test-token/);
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://app.metricool.com');
  if (parsed.pathname.endsWith('/v2/settings/brands')) {
    return {
      data: [
        {
          id: 7,
          label: 'Brand',
          networksData: { twitterData: '@demo', instagramData: 'demo', facebookData: '' },
        },
      ],
    };
  }
  if (parsed.pathname.endsWith('/v2/scheduler/posts') && body) {
    assert.equal(parsed.searchParams.get('userId'), 'user-1');
    assert.equal(parsed.searchParams.get('blogId'), '7');
    assert.equal(body.providers[0].network, 'twitter');
    assert.ok(body.publicationDate?.dateTime);
    return { data: { id: 99, status: 'PENDING', uuid: 'mc-99' } };
  }
  if (parsed.pathname.includes('/v2/scheduler/posts/')) {
    return { data: { id: 99, status: 'PUBLISHED', publicUrl: 'https://x.com/demo/1' } };
  }
  throw new Error('Unexpected Metricool URL: ' + url);
}

const mcEnv = { METRICOOL_API_TOKEN: 'test-token', METRICOOL_USER_ID: 'user-1' };
const brands = await metricoolMod.discoverMetricool(metricoolClient, mcEnv, '');
assert.equal(brands.configured, true);
assert.deepEqual(
  new Set(brands.accounts.map((a) => a.id)),
  new Set(['7:twitter', '7:instagram']),
);
const mcPost = await metricoolMod.publishMetricool(metricoolClient, mcEnv, '', {
  text: 'Hello',
  channel: 'X',
  accountId: '7:twitter',
});
assert.equal(mcPost.id, '99');
const mcStatus = await metricoolMod.readMetricoolStatus(metricoolClient, mcEnv, '', '99');
assert.equal(mcStatus.status, 'sent');

assert.equal(registryMod.socialAdapter('buffer')?.id, 'buffer');
assert.equal(registryMod.socialAdapter('metricool')?.id, 'metricool');
assert.equal(registryMod.isSocialAdapterId('zernio'), false);

assert.ok(network > 0);
assert.equal(typeof fetch, 'function');
console.log(
  'PASS Buffer + Metricool adapters: discovery, publish, schedule, status, error mapping, multi-account suffix, zero live HTTP.',
);
