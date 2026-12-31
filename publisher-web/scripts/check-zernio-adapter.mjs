import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';

const {
  ZERNIO_CHANNEL_PLATFORMS,
  ZERNIO_CHANNELS,
  snapchatContentType,
  zernioChannelFor,
  zernioPlatformFor,
} = await tsImport('../lib/server/zernio/platforms.ts', import.meta.url);
const {
  isZernioEnvVar,
  usesNativeSchedule,
  zernioEnvVarName,
  zernioRegistration,
} = await tsImport('../lib/server/zernio/register.ts', import.meta.url);
const { mapZernioWebhookEvent } = await tsImport(
  '../lib/server/zernio/events.ts',
  import.meta.url,
);
const { mapZernioHttpError } = await tsImport(
  '../lib/server/zernio/errors.ts',
  import.meta.url,
);
const { zernioMockResponse } = await tsImport(
  '../lib/server/zernio/mock.ts',
  import.meta.url,
);

assert.equal(zernioRegistration.provider, 'zernio');
assert.equal(zernioRegistration.credentialBase, 'ZERNIO_API_KEY');
assert.equal(zernioRegistration.apiBase, 'https://api.zernio.com/v2');
assert.equal(usesNativeSchedule('zernio'), true);
assert.equal(usesNativeSchedule('postly'), false);
assert.equal(isZernioEnvVar('ZERNIO_API_KEY'), true);
assert.equal(isZernioEnvVar('ZERNIO_API_KEY_2'), true);
assert.equal(isZernioEnvVar('ZERNIO_API_KEY_DISTILLEDBREW'), true);
assert.equal(isZernioEnvVar('POSTLY_API_KEY'), false);
assert.equal(zernioEnvVarName(1), 'ZERNIO_API_KEY');
assert.equal(zernioEnvVarName(2), 'ZERNIO_API_KEY_2');
assert.equal(zernioEnvVarName(3), 'ZERNIO_API_KEY_3');

assert.equal(zernioPlatformFor('Snapchat'), 'snapchat');
assert.equal(zernioPlatformFor('X'), 'twitter');
assert.equal(zernioChannelFor('snapchat'), 'Snapchat');
assert.equal(zernioChannelFor('twitter'), 'X');
assert.equal(zernioChannelFor('x'), 'X');
assert.equal(zernioChannelFor('googlebusiness'), 'GoogleBusinessProfile');
assert.equal(snapchatContentType('story'), 'story');
assert.equal(snapchatContentType('saved_story'), 'saved_story');
assert.equal(snapchatContentType('spotlight'), 'spotlight');
assert.equal(snapchatContentType(''), 'spotlight');
assert(ZERNIO_CHANNELS.includes('Snapchat'));
assert.equal(ZERNIO_CHANNEL_PLATFORMS.Discord, 'discord');

assert.equal(mapZernioWebhookEvent('post.published'), 'sent');
assert.equal(mapZernioWebhookEvent('post.failed'), 'failed');
assert.equal(mapZernioWebhookEvent('post.scheduled'), 'scheduled');
assert.equal(mapZernioWebhookEvent('post.partial'), 'unknown');
assert.equal(mapZernioWebhookEvent('post.cancelled'), 'canceled');
assert.equal(mapZernioWebhookEvent('account.updated'), null);

assert.match(
  mapZernioHttpError(403, { error: { code: 'platform_beta_restricted' } })
    .message,
  /not been approved/,
);
assert.match(
  mapZernioHttpError(409, { error: { code: 'account_disconnected' } }).message,
  /Reconnect/,
);
assert.equal(
  mapZernioHttpError(500, { message: 'boom' }).unknownOutcome,
  true,
);
assert.equal(mapZernioHttpError(422, { message: 'bad media' }).unknownOutcome, false);

const bindings = {};
const accounts = zernioMockResponse(
  'https://api.zernio.com/v2/accounts',
  { method: 'GET' },
  bindings,
);
assert.equal(accounts.status, 200);
const listed = await accounts.json();
assert(listed.data.some((row) => row.id === 'test-zernio-snapchat1'));

const invalid = zernioMockResponse(
  'https://api.zernio.com/v2/posts',
  {
    method: 'POST',
    body: JSON.stringify({
      content: 'hi',
      publishNow: true,
      platforms: [{ platform: 'snapchat', accountId: 'live-account' }],
    }),
  },
  bindings,
);
assert.equal(invalid.status, 400);

const bothTimes = zernioMockResponse(
  'https://api.zernio.com/v2/posts',
  {
    method: 'POST',
    body: JSON.stringify({
      content: 'hi',
      publishNow: true,
      scheduledFor: '2031-12-31T13:00:00.000Z',
      platforms: [{ platform: 'snapchat', accountId: 'test-zernio-snapchat1' }],
    }),
  },
  bindings,
);
assert.equal(bothTimes.status, 400);

const created = zernioMockResponse(
  'https://api.zernio.com/v2/posts',
  {
    method: 'POST',
    body: JSON.stringify({
      content: 'hi',
      publishNow: true,
      platforms: [{ platform: 'snapchat', accountId: 'test-zernio-snapchat1' }],
    }),
  },
  bindings,
);
assert.equal(created.status, 200);
assert.equal((await created.json()).id, 'test-zernio-post');

const scheduled = zernioMockResponse(
  'https://api.zernio.com/v2/posts',
  {
    method: 'POST',
    body: JSON.stringify({
      content: 'hi',
      scheduledFor: '2031-12-31T13:00:00.000Z',
      platforms: [{ platform: 'snapchat', accountId: 'test-zernio-snapchat1' }],
    }),
  },
  bindings,
);
assert.equal((await scheduled.json()).status, 'scheduled');

const upload = zernioMockResponse(
  'https://api.zernio.com/v2/media/uploads',
  { method: 'POST', body: JSON.stringify({ filename: 'a.png', contentType: 'image/png', size: 1 }) },
  bindings,
);
assert.equal((await upload.json()).uploadUrl, 'https://test.r2.cloudflarestorage.com/zernio');

const put = zernioMockResponse(
  'https://test.r2.cloudflarestorage.com/zernio',
  { method: 'PUT' },
  bindings,
);
assert.equal(put.status, 204);

assert.equal(
  zernioMockResponse('https://api.typefully.com/v2/social-sets', { method: 'GET' }, bindings),
  null,
);

const { getProviderAdapter } = await tsImport(
  '../lib/orchestration/index.ts',
  import.meta.url,
);
const live = getProviderAdapter('zernio');
assert.equal(live.id, 'zernio');
assert.equal(live.implementation, 'existing');
assert.equal(live.envBase, 'ZERNIO_API_KEY');
assert.equal(live.fallbackRank, 30);
assert(live.supportedChannels.includes('Snapchat'));
assert(live.supportedChannels.includes('X'));
assert.equal(live.scheduling, true);
assert.equal(live.quota.channelLimit, 2);
const mocked = live.discoverChannels({
  accountId: 'a',
  envVarName: 'ZERNIO_API_KEY',
  mock: true,
});
assert.equal(mocked[0].id, 'X');
assert.equal(mocked[1].id, 'Instagram');

console.log(
  'PASS Zernio adapter: platforms, Snapchat formats, env keys, webhook map, error map, mocked HTTP only.',
);
