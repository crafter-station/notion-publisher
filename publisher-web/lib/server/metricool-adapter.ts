// Metricool REST publishing adapter (official public API, checked 2026-12-31).
// Source: https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh
// Base URL: https://app.metricool.com/api  Auth: X-Mc-Auth + userId (+ blogId).
// OpenAPI: https://app.metricool.com/api/swagger.json
// Webhooks: inbound provider webhooks only (TikTok/Stripe/Apple). No outbound
// publishing webhooks. Status is polled via GET /v2/scheduler/posts/{id}.
// Plan: Free and Starter have no API. Advanced and Custom only
// (help updated 2026-11-20). Per-network posting limits:
// https://help.metricool.com/api-limitations-per-social-network-n7zlr
// Media: public non-expiring HTTPS URLs with saveExternalMediaFiles, or
// GET /actions/normalize/image/url then media.mediaId. Private R2 cannot be uploaded.

import {
  SocialAdapterError,
  type AdapterDiscovery,
  type AdapterPublishInput,
  type AdapterPublishResult,
  type AdapterRemoteStatus,
  type AdapterStatusResult,
  type DiscoveredChannel,
  type JsonClient,
  type RegisteredSocialAdapter,
} from '../social-adapter-contract';

export const METRICOOL_API = 'https://app.metricool.com/api';
export const METRICOOL_DOCS = {
  label: 'Metricool',
  apiKind: 'rest' as const,
  sourceUrl: 'https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh',
  checked: '2026-12-31',
  extraSources: [
    'https://help.metricool.com/api-limitations-per-social-network-n7zlr',
    'https://app.metricool.com/api/swagger.json',
  ],
  webhooks: false as const,
  planNotes:
    'The API is available on Advanced and Custom plans only (Free/Starter have no API; help.metricool.com article updated 2026-11-20). publicationDate must be a future local datetime plus timezone. Instagram and TikTok need autoPublish=true for unattended posting; otherwise Metricool sends a phone notification. TikTok may stay AWAITING_CONFIRMATION.',
};

export const METRICOOL_CHANNELS = [
  'Facebook',
  'Instagram',
  'X',
  'LinkedIn',
  'TikTok',
  'Pinterest',
  'YouTube',
  'GoogleBusinessProfile',
  'Threads',
  'Bluesky',
] as const;

const NETWORK_TO_CHANNEL: Record<string, (typeof METRICOOL_CHANNELS)[number]> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  twitter: 'X',
  x: 'X',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  pinterest: 'Pinterest',
  youtube: 'YouTube',
  gmb: 'GoogleBusinessProfile',
  gbp: 'GoogleBusinessProfile',
  threads: 'Threads',
  bluesky: 'Bluesky',
};

const CHANNEL_TO_NETWORK: Record<(typeof METRICOOL_CHANNELS)[number], string> = {
  Facebook: 'facebook',
  Instagram: 'instagram',
  X: 'twitter',
  LinkedIn: 'linkedin',
  TikTok: 'tiktok',
  Pinterest: 'pinterest',
  YouTube: 'youtube',
  GoogleBusinessProfile: 'gmb',
  Threads: 'threads',
  Bluesky: 'bluesky',
};

const NETWORK_FIELDS: Record<string, string> = {
  facebook: 'facebookData',
  instagram: 'instagramData',
  twitter: 'twitterData',
  linkedin: 'linkedinData',
  tiktok: 'tiktokData',
  pinterest: 'pinterestData',
  youtube: 'youtubeData',
  gmb: 'gbpData',
  threads: 'threadsData',
  bluesky: 'blueskyData',
};

export function mapMetricoolNetwork(network: unknown): string | null {
  if (typeof network !== 'string' || !network.trim()) return null;
  const key = network.trim().toLowerCase();
  return NETWORK_TO_CHANNEL[key] ?? null;
}

export function metricoolNetworkFor(channel: string): string | null {
  return CHANNEL_TO_NETWORK[channel as (typeof METRICOOL_CHANNELS)[number]] ?? null;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function envString(env: Record<string, unknown>, name: string) {
  const value = env[name];
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

function credentials(env: Record<string, unknown>, suffix: string) {
  return {
    token:
      envString(env, 'METRICOOL_API_TOKEN' + suffix) ||
      envString(env, 'METRICOOL_API_KEY' + suffix),
    userId: envString(env, 'METRICOOL_USER_ID' + suffix),
    blogId: envString(env, 'METRICOOL_BLOG_ID' + suffix),
  };
}

function authHeaders(token: string) {
  return {
    'X-Mc-Auth': token,
    Accept: 'application/json',
  };
}

function withQuery(path: string, params: Record<string, string>) {
  const url = new URL(path.startsWith('http') ? path : METRICOOL_API + path);
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value);
  }
  return url.href;
}

export function mapMetricoolHttpError(status: number, body?: string): SocialAdapterError {
  const snippet = body?.trim() ? ' ' + body.trim().slice(0, 180) : '';
  if (status === 401 || status === 403) {
    if (/FREE_PLAN/i.test(body ?? ''))
      return new SocialAdapterError(
        'Metricool rejected this brand as a Free plan brand. The API requires Advanced or Custom.' + snippet,
        false,
        'plan',
      );
    return new SocialAdapterError(
      'Metricool rejected the API token or userId. Check METRICOOL_API_TOKEN and METRICOOL_USER_ID.' + snippet,
      false,
      'auth',
    );
  }
  if (status === 429)
    return new SocialAdapterError(
      'Metricool rate-limited the request. Wait and retry with jitter.',
      false,
      'rate_limit',
    );
  if (status >= 500)
    return new SocialAdapterError(
      'Metricool returned HTTP ' + status + '. Check the account before retrying.',
      true,
      'unknown',
    );
  return new SocialAdapterError(
    'Metricool returned HTTP ' + status + '.' + snippet,
    false,
    'validation',
  );
}

function unwrap(payload: unknown): unknown {
  const row = record(payload);
  if ('data' in row) return row.data;
  return payload;
}

function connectedNetwork(networks: Record<string, unknown>, network: string) {
  const field = NETWORK_FIELDS[network];
  if (!field) return false;
  const value = networks[field];
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value);
}

function brandChannels(brand: Record<string, unknown>): DiscoveredChannel[] {
  const blogId = brand.id;
  const id = typeof blogId === 'number' || typeof blogId === 'string' ? String(blogId) : '';
  if (!id) return [];
  const label =
    (typeof brand.label === 'string' && brand.label.trim()) ||
    (typeof brand.title === 'string' && brand.title.trim()) ||
    'Brand ' + id;
  const networks = record(brand.networksData);
  const rows: DiscoveredChannel[] = [];
  for (const [network, field] of Object.entries(NETWORK_FIELDS)) {
    const channel = mapMetricoolNetwork(network);
    if (!channel) continue;
    const handle = networks[field] ?? brand[network] ?? brand[field.replace(/Data$/, '')];
    const connected =
      connectedNetwork(networks, network) ||
      (typeof handle === 'string' && handle.trim().length > 0);
    if (!connected) continue;
    const name = typeof handle === 'string' && handle.trim() ? handle.trim() : channel;
    rows.push({
      id: id + ':' + network,
      name: label + ' · ' + name,
      channel,
      service: network,
      type: 'brand',
      disabled: false,
    });
  }
  return rows;
}

export function parseMetricoolAccountId(accountId: string) {
  const match = accountId.trim().match(/^(\d+):([a-z]+)$/i);
  if (!match) return null;
  return { blogId: match[1], network: match[2].toLowerCase() };
}

export async function discoverMetricool(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix: string,
): Promise<AdapterDiscovery> {
  const { token, userId, blogId } = credentials(env, suffix);
  if (!token || !userId) return { configured: false };
  try {
    const payload = unwrap(
      await client(
        withQuery('/v2/settings/brands', { userId, ...(blogId ? { blogId } : {}) }),
        authHeaders(token),
      ),
    );
    const brands = Array.isArray(payload)
      ? payload
      : Array.isArray(record(payload).data)
        ? (record(payload).data as unknown[])
        : [];
    const accounts = brands.flatMap((row) => brandChannels(record(row)));
    const filtered = blogId
      ? accounts.filter((account) => account.id.startsWith(blogId + ':'))
      : accounts;
    return { configured: true, accounts: filtered };
  } catch (error) {
    if (error instanceof SocialAdapterError && error.code === 'auth')
      return { configured: true, accounts: [], failed: 401 };
    return { configured: true, accounts: [], failed: 502 };
  }
}

function publicHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function metricoolPublicationDate(scheduledAt?: string | null) {
  const due =
    scheduledAt && Date.parse(scheduledAt) > Date.now() + 15_000
      ? new Date(scheduledAt)
      : new Date(Date.now() + 90_000);
  return {
    dateTime: due.toISOString().slice(0, 19),
    timezone: 'UTC',
  };
}

export function mapMetricoolStatus(value: unknown): AdapterRemoteStatus {
  const status = (typeof value === 'string' ? value : '').toUpperCase();
  if (status === 'PUBLISHED' || status === 'SENT') return 'sent';
  if (status === 'PENDING' || status === 'SCHEDULED') return 'scheduled';
  if (status === 'PUBLISHING' || status === 'AWAITING_CONFIRMATION') return 'pending';
  if (status === 'ERROR' || status === 'FAILED') return 'failed';
  return 'unknown';
}

function postId(raw: unknown) {
  const row = record(raw);
  if (typeof row.id === 'number' && Number.isSafeInteger(row.id)) return String(row.id);
  if (typeof row.id === 'string' && /^\d+$/.test(row.id)) return row.id;
  if (typeof row.uuid === 'string' && row.uuid.trim()) return row.uuid.trim();
  return '';
}

export async function publishMetricool(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix: string,
  input: AdapterPublishInput,
): Promise<AdapterPublishResult> {
  const { token, userId, blogId: pinnedBlog } = credentials(env, suffix);
  if (!token)
    throw new SocialAdapterError('Missing key: METRICOOL_API_TOKEN' + suffix, false, 'auth');
  if (!userId)
    throw new SocialAdapterError('Missing key: METRICOOL_USER_ID' + suffix, false, 'auth');
  const parsed = parseMetricoolAccountId(input.accountId);
  const network = parsed?.network ?? metricoolNetworkFor(input.channel);
  const blogId = parsed?.blogId ?? pinnedBlog;
  if (!network || !blogId)
    throw new SocialAdapterError(
      'Select a Metricool brand and connected network from discovery.',
      false,
      'validation',
    );
  if (!input.text.trim() && !(input.media ?? []).length)
    throw new SocialAdapterError('Add post text or a public media URL.', false, 'validation');
  const media = [];
  for (const item of input.media ?? []) {
    const url = publicHttpsUrl(item.url);
    if (!url)
      throw new SocialAdapterError(
        'Metricool media must be a public, non-expiring HTTPS URL. Private library files cannot be uploaded.',
        false,
        'media',
      );
    media.push({ url });
  }
  const autoPublish = network === 'instagram' || network === 'tiktok' ? true : undefined;
  const body: Record<string, unknown> = {
    text: input.text,
    publicationDate: metricoolPublicationDate(input.scheduledAt),
    providers: [{ network }],
    ...(autoPublish ? { autoPublish: true } : {}),
    ...(media.length
      ? { media, saveExternalMediaFiles: true }
      : {}),
    ...(input.firstComment ? { firstCommentText: input.firstComment } : {}),
  };
  const payload = unwrap(
    await client(
      withQuery('/v2/scheduler/posts', { userId, blogId }),
      authHeaders(token),
      body,
    ),
  );
  const id = postId(payload);
  if (!id)
    throw new SocialAdapterError(
      'Metricool did not return a post id. Check the account before posting again.',
      true,
      'unknown',
    );
  const scheduled =
    input.scheduledAt && Date.parse(input.scheduledAt) > Date.now() + 15_000;
  return {
    id,
    status: scheduled ? 'scheduled' : 'pending',
    scheduledAt: scheduled ? input.scheduledAt : null,
  };
}

export async function readMetricoolStatus(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix: string,
  id: string,
): Promise<AdapterStatusResult> {
  const { token, userId, blogId } = credentials(env, suffix);
  if (!token || !userId)
    throw new SocialAdapterError('Metricool is not configured.', false, 'auth');
  const payload = unwrap(
    await client(
      withQuery('/v2/scheduler/posts/' + encodeURIComponent(id), {
        userId,
        ...(blogId ? { blogId } : {}),
      }),
      authHeaders(token),
    ),
  );
  const row = record(payload);
  const status = mapMetricoolStatus(row.status ?? row.detailedStatus);
  const publicUrl = typeof row.publicUrl === 'string' ? row.publicUrl : undefined;
  return {
    id: postId(row) || id,
    status,
    publicUrl,
    detail: typeof row.detailedStatus === 'string' ? row.detailedStatus : undefined,
  };
}

export const metricoolAdapter: RegisteredSocialAdapter = {
  id: 'metricool',
  docs: {
    label: METRICOOL_DOCS.label,
    apiKind: METRICOOL_DOCS.apiKind,
    sourceUrl: METRICOOL_DOCS.sourceUrl,
    checked: METRICOOL_DOCS.checked,
    channels: [...METRICOOL_CHANNELS],
    webhooks: false,
    planNotes: METRICOOL_DOCS.planNotes,
  },
  envBase: 'METRICOOL_API_TOKEN',
  extraEnvBases: ['METRICOOL_USER_ID', 'METRICOOL_BLOG_ID'],
  channels: [...METRICOOL_CHANNELS],
  definition: [
    'social',
    [...METRICOOL_CHANNELS],
    ['METRICOOL_API_TOKEN', 'METRICOOL_USER_ID'],
  ],
  discover: discoverMetricool,
  publish: publishMetricool,
  status: readMetricoolStatus,
};
