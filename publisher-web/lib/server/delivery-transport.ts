import { env } from 'cloudflare:workers';
import { vaultOverlay } from './credential-overlay';
import { mapZernioHttpError } from './zernio/errors';
import { zernioMockResponse } from './zernio/mock';

const bindings = env as unknown as Record<string, unknown>;
export const mockProviders = bindings.OPEN_PUBLISHER_PROVIDER_MOCK === '1';

export function setting(name: string, required = true): string {
  const fromVault = vaultOverlay()[name];
  if (typeof fromVault === 'string' && fromVault.trim()) return fromVault.trim();
  const value = mockProviders
    ? required &&
      bindings.OPEN_PUBLISHER_MOCK_KEYS === '1' &&
      bindings.OPEN_PUBLISHER_MOCK_MISSING !== name
      ? name.startsWith('MASTODON_BASE_URL')
        ? 'https://mastodon.example.invalid'
        : 'test-' + name
      : ''
    : bindings[name];
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (required) throw new DeliveryError('Missing key: ' + name);
  return '';
}

export class DeliveryError extends Error {
  constructor(
    message: string,
    readonly unknownOutcome = false,
  ) {
    super(message);
  }
}

export const typefully = 'https://api.typefully.com/v2/social-sets';
export const postly = 'https://openapi.postly.ai/v1';

type Json = Record<string, unknown>;
export function record(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Json)
    : {};
}

export function identifier(value: unknown) {
  return (typeof value === 'string' || typeof value === 'number') &&
    /^[\w:-]{1,200}$/.test(String(value))
    ? String(value)
    : '';
}

function mockBufferChannels(multiple: boolean, orgId = 'org1') {
  const prefix = String(orgId).replace(/[^\w-]/g, '') + '-';
  const services = [
    ['twitter', 'X'],
    ['instagram', 'Instagram'],
    ['facebook', 'Facebook'],
    ['linkedin', 'LinkedIn'],
    ['threads', 'Threads'],
    ['tiktok', 'TikTok'],
    ['youtube', 'YouTube'],
    ['pinterest', 'Pinterest'],
    ['googlebusiness', 'Google Business'],
    ['mastodon', 'Mastodon'],
    ['bluesky', 'Bluesky'],
    ['substack', 'Substack'],
  ] as const;
  return services.flatMap(([service, name]) =>
    (multiple ? [1, 2] : [1]).map((i) => ({
      id: prefix + service + i,
      name: 'Test ' + name + (multiple ? ' ' + i : ''),
      service,
      type: service === 'instagram' ? 'business' : 'page',
      hasActiveMemberDevice: true,
    })),
  );
}

function mockMetricoolBrands(multiple: boolean) {
  const network = {
    twitterData: '@test',
    instagramData: 'test',
    facebookData: 'test-page',
    linkedinData: 'test-co',
    tiktokData: 'test',
    pinterestData: 'test',
    youtubeData: 'test',
    gbpData: 'test-gbp',
    threadsData: 'test',
    blueskyData: 'test.bsky.social',
  };
  return (multiple ? [1, 2] : [1]).map((i) => ({
    id: i,
    label: 'Test Brand ' + i,
    networksData: network,
  }));
}

function mockResponse(url: string, init: RequestInit): Response {
  const zernio = zernioMockResponse(url, init, bindings);
  if (zernio) return zernio;
  const parsed = new URL(url);
  const path = parsed.pathname;
  const host = parsed.hostname;
  const multiple = bindings.OPEN_PUBLISHER_MOCK_MULTIPLE === '1';
  if (init.method === 'GET') {
    if (path.endsWith('/social-sets'))
      return Response.json({
        results: multiple ? [{ id: 1 }, { id: 2 }] : [{ id: 1 }],
      });
    if (path.endsWith('/socials')) {
      const rows = [
        'x',
        'instagram',
        'linkedin',
        'youtube',
        'facebook',
        'tiktok',
        'threads',
        'pinterest',
        'bluesky',
        'telegram',
        'googleMyBusiness',
        'whatsapp',
        'blogger',
        'wordpress',
        'ghost',
        'hashnode',
        'devTo',
      ].flatMap((target) =>
        (multiple ? [1, 2] : [1]).map((i) => ({
          id: 'test-' + target + i,
          target,
          name: 'Test ' + target,
          connected: true,
        })),
      );
      return Response.json({ data: rows });
    }
    if (path.endsWith('/integrations'))
      return Response.json(
        [
          'lemmy',
          'x',
          'linkedin',
          'facebook',
          'discord',
          'reddit',
          'slack',
          'mastodon',
          'bluesky',
          'threads',
          'telegram',
        ].map((identifier) => ({
          identifier,
          id: 'test-' + identifier,
          disabled: false,
        })),
      );
    if (host === 'backend.composio.dev' && (path.endsWith('/connected_accounts') || path.endsWith('/connectedAccounts'))) {
      return Response.json({
        items: [
          { id: 'ca-mock-linkedin', toolkit: { slug: 'linkedin' }, status: 'ACTIVE', user_id: 'mock-user', name: 'Demo LinkedIn' },
          { id: 'ca-mock-reddit', toolkit: { slug: 'reddit' }, status: 'ACTIVE', user_id: 'mock-user', name: 'u/demo_reddit' },
          { id: 'ca-mock-telegram', toolkit: { slug: 'telegram' }, status: 'ACTIVE', user_id: 'mock-user', name: '@demo_telegram' },
          { id: 'ca-mock-discord', toolkit: { slug: 'discord' }, status: 'ACTIVE', user_id: 'mock-user', name: 'Demo Server' },
        ],
      });
    }
    if (host === 'app.metricool.com') {
      if (path.endsWith('/brands') || path.endsWith('/simpleProfiles'))
        return Response.json({ data: mockMetricoolBrands(multiple) });
      const post = path.match(/\/v2\/scheduler\/posts\/([^/]+)$/);
      if (post)
        return Response.json({
          data: {
            id: Number(post[1]) || 99,
            status: 'PUBLISHED',
            publicUrl: 'https://x.com/test/status/1',
          },
        });
    }
    return new Response(null, { status: 404 });
  }
  if (bindings.OPEN_PUBLISHER_MOCK_FAILURE === 'ambiguous')
    throw new Error('Lost provider response');
  if (bindings.OPEN_PUBLISHER_MOCK_FAILURE === 'rejected')
    return new Response(null, { status: 422 });
  if (init.method === 'PUT') {
    if (
      url.includes('typefully') &&
      new Headers(init.headers).keys().next().value
    )
      return new Response(null, { status: 403 });
    return new Response(null, { status: 204 });
  }
  if (typeof init.body !== 'string') return new Response(null, { status: 400 });
  const body = JSON.parse(init.body) as Json;
  if (host === 'api.buffer.com') {
    const query = typeof body.query === 'string' ? body.query : '';
    const organizationId = record(body.variables).organizationId;
    if (query.includes('organizations'))
      return Response.json({
        data: {
          account: {
            organizations: multiple
              ? [
                  { id: 'org1', name: 'Test Org 1' },
                  { id: 'org2', name: 'Test Org 2' },
                ]
              : [{ id: 'org1', name: 'Test Org' }],
          },
        },
      });
    if (query.includes('channels('))
      return Response.json({
        data: {
          channels: mockBufferChannels(
            multiple,
            typeof organizationId === 'string' ? organizationId : 'org1',
          ),
        },
      });
    if (query.includes('createPost')) {
      const input = record(record(body.variables).input);
      if (typeof input.text !== 'string' || typeof input.channelId !== 'string')
        return new Response(null, { status: 400 });
      const scheduled = input.mode === 'customScheduled';
      return Response.json({
        data: {
          createPost: {
            post: {
              id: 'test-buffer-post',
              status: scheduled ? 'Scheduled' : 'Sent',
              dueAt: input.dueAt ?? null,
              channelId: input.channelId,
            },
          },
        },
      });
    }
    if (query.includes('post(') || query.includes('BufferPost'))
      return Response.json({
        data: {
          post: {
            id: record(body.variables).id ?? 'test-buffer-post',
            status: 'Sent',
          },
        },
      });
    return Response.json({ data: {} });
  }
  if (host === 'app.metricool.com' && path.includes('/v2/scheduler/posts')) {
    const providers = Array.isArray(body.providers) ? body.providers : [];
    if (!providers.length || typeof body.text !== 'string')
      return new Response(null, { status: 400 });
    return Response.json({
      data: {
        id: 99,
        status: 'PENDING',
        uuid: 'test-metricool',
      },
    });
  }
  if (path.endsWith('/media/upload'))
    return Response.json({
      media_id: 'test-media',
      upload_url: 'https://test.s3.amazonaws.com/typefully',
    });
  if (path.endsWith('/upload-session'))
    return Response.json({
      data: {
        upload_url: 'https://storage.googleapis.com/test',
        file_path: 'test',
        type: body.type,
        size: body.size,
      },
    });
  if (path.endsWith('/upload-session/complete'))
    return Response.json({
      data: { url: 'https://cdn.example.invalid/test', type: 'image/png' },
    });
  if (url === postly + '/posts') {
    if (
      typeof body.target_platforms !== 'string' ||
      !body.target_platforms.startsWith('test-') ||
      body.publishing_mode !== 'publish_now'
    )
      return new Response(null, { status: 400 });
    return Response.json({ data: { _id: 'test-post' } });
  }
  if (path.endsWith('/drafts') && body.publish_at !== 'now')
    return new Response(null, { status: 400 });
  if (path.endsWith('/gql-ext'))
    return Response.json({
      data: { createEvent: { event: { id: 'test-meetup' } } },
    });
  if (path.endsWith('/publish/')) return Response.json({ published: true });
  if (path.endsWith('/posts') && url.includes('postiz'))
    return Response.json([{ postId: 'test-postiz' }]);
  if (path.includes('/tools/execute/'))
    return Response.json({ successful: true, data: { id: 'test-reddit' } });
  return Response.json({
    id: 'test-receipt',
    result: { message_id: 123 },
    data: { id: 'test-receipt' },
  });
}

// This is the only transport used by delivery, including discovery and signed uploads.
// The test branch handles every URL, even when a provider has no fixture.
async function request(url: string, init: RequestInit) {
  const write = init.method !== 'GET';
  let response: Response;
  try {
    response = mockProviders
      ? mockResponse(url, init)
      : await fetch(url, {
          ...init,
          redirect: 'error',
          signal: AbortSignal.timeout(init.method === 'PUT' ? 300000 : 30000),
        });
  } catch {
    throw new DeliveryError(
      write
        ? 'Provider response lost. Check the account before taking further action.'
        : 'Account lookup failed.',
      write,
    );
  }
  if (!response.ok) {
    if (new URL(url).hostname === 'api.zernio.com') {
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      const mapped = mapZernioHttpError(response.status, payload);
      throw new DeliveryError(mapped.message, mapped.unknownOutcome);
    }
    const uncertain =
      write &&
      (response.status >= 500 ||
        response.status < 400 ||
        [408, 409].includes(response.status));
    throw new DeliveryError(
      'Provider returned HTTP ' +
        response.status +
        (uncertain ? '. Check the account.' : '.'),
      uncertain,
    );
  }
  return response;
}

export async function jsonRequest(
  url: string,
  headers: Record<string, string>,
  body?: unknown,
): Promise<unknown> {
  const response = await request(
    url,
    body === undefined
      ? { method: 'GET', headers }
      : {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  );
  try {
    return await response.json();
  } catch {
    throw new DeliveryError(
      'Unreadable provider response. Check the account.',
      body !== undefined,
    );
  }
}

export async function uploadBytes(
  value: unknown,
  body: BodyInit,
  postlyMime?: string,
) {
  let url: URL;
  try {
    url = new URL(String(value));
  } catch {
    throw new DeliveryError('Missing media upload URL.', true);
  }
  const allowedHost =
    url.hostname === 'storage.googleapis.com' ||
    url.hostname.endsWith('.amazonaws.com') ||
    url.hostname.endsWith('.r2.cloudflarestorage.com');
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    !allowedHost
  )
    throw new DeliveryError('Unexpected media upload destination.', true);
  await request(url.href, {
    method: 'PUT',
    body,
    ...(postlyMime ? { headers: { 'Content-Type': postlyMime } } : {}),
  });
}
