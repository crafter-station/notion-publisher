// Buffer GraphQL publishing adapter (official public API, checked 2026-12-31).
// Source: https://developers.buffer.com/guides/introduction.html
// Newer API is GraphQL at https://api.buffer.com with a Bearer token from
// https://publish.buffer.com/settings/api (not the legacy bufferapp.com REST API).
// Webhooks: none in the public GraphQL schema (status is polled via `post`).
// Plan: OrganizationLimits.scheduledPosts is per channel (Free = 10).
// Media: public HTTPS URLs only (assets[].image|video|document.url). Private R2
// files cannot be uploaded; there is no media-upload mutation.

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

export const BUFFER_API = 'https://api.buffer.com';
export const BUFFER_DOCS = {
  label: 'Buffer',
  apiKind: 'graphql' as const,
  sourceUrl: 'https://developers.buffer.com/guides/getting-started.html',
  checked: '2026-12-31',
  extraSources: [
    'https://developers.buffer.com/guides/introduction.html',
    'https://developers.buffer.com/guides/data-model.html',
    'https://developers.buffer.com/guides/posts-and-scheduling.html',
    'https://developers.buffer.com/examples/create-text-post.html',
    'https://developers.buffer.com/examples/create-scheduled-post.html',
    'https://developers.buffer.com/examples/create-image-post.html',
    'https://developers.buffer.com/examples/create-notification-post.html',
    'https://developers.buffer.com/guides/character-limits.html',
  ],
  webhooks: false as const,
  planNotes:
    'API keys are created per Buffer organization at publish.buffer.com/settings/api. Scheduled-post limits are per connected channel (Free plan = 10). Instagram personal profiles (type:profile) and Facebook Groups (type:group) are notification-only.',
};

export const BUFFER_CHANNELS = [
  'Facebook',
  'Instagram',
  'TikTok',
  'LinkedIn',
  'Threads',
  'Bluesky',
  'YouTube',
  'Pinterest',
  'GoogleBusinessProfile',
  'Mastodon',
  'X',
  'Substack',
] as const;

const SERVICE_TO_CHANNEL: Record<string, (typeof BUFFER_CHANNELS)[number]> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  twitter: 'X',
  x: 'X',
  linkedin: 'LinkedIn',
  threads: 'Threads',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  pinterest: 'Pinterest',
  mastodon: 'Mastodon',
  bluesky: 'Bluesky',
  substack: 'Substack',
  google: 'GoogleBusinessProfile',
  googlebusiness: 'GoogleBusinessProfile',
  google_business: 'GoogleBusinessProfile',
  gbp: 'GoogleBusinessProfile',
  googlemybusiness: 'GoogleBusinessProfile',
};

export function mapBufferService(service: unknown): string | null {
  if (typeof service !== 'string' || !service.trim()) return null;
  const key = service.trim().toLowerCase().replace(/[\s-]+/g, '');
  return SERVICE_TO_CHANNEL[key] ?? SERVICE_TO_CHANNEL[service.trim().toLowerCase()] ?? null;
}

export function bufferNotificationOnly(service: string, type?: string) {
  const channel = mapBufferService(service);
  const kind = (type ?? '').toLowerCase();
  return (
    (channel === 'Instagram' && kind === 'profile') ||
    (channel === 'Facebook' && kind === 'group')
  );
}

const ORGS_QUERY = `query BufferOrganizations { account { organizations { id name } } }`;
const CHANNELS_QUERY = `query BufferChannels($organizationId: ID!) {
  channels(organizationId: $organizationId) {
    id name service type hasActiveMemberDevice
    metadata { defaultToReminders }
  }
}`;
const CREATE_POST = `mutation CreatePost($input: CreatePostInput!) {
  createPost(input: $input) {
    ... on PostActionSuccess { post { id status dueAt sentAt channelId } }
    ... on MutationError { message }
  }
}`;
const POST_QUERY = `query BufferPost($id: ID!) {
  post(input: { id: $id }) { id text status dueAt sentAt channelId notificationStatus }
}`;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function envString(env: Record<string, unknown>, name: string) {
  const value = env[name];
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

function tokenFor(env: Record<string, unknown>, suffix: string) {
  return envString(env, 'BUFFER_API_KEY' + suffix);
}

function headers(token: string) {
  return {
    Authorization: 'Bearer ' + token,
    Accept: 'application/json',
  };
}

function graphqlError(payload: Record<string, unknown>) {
  const errors = payload.errors;
  if (!Array.isArray(errors) || !errors.length) return '';
  const first = record(errors[0]);
  return typeof first.message === 'string' ? first.message : 'GraphQL error';
}

export function mapBufferHttpError(status: number, body?: string): SocialAdapterError {
  if (status === 401 || status === 403)
    return new SocialAdapterError(
      'Buffer rejected the API key. Check BUFFER_API_KEY and organization access.',
      false,
      'auth',
    );
  if (status === 429)
    return new SocialAdapterError(
      'Buffer rate-limited the request. Wait and retry with jitter.',
      false,
      'rate_limit',
    );
  if (status >= 500)
    return new SocialAdapterError(
      'Buffer returned HTTP ' + status + '. Check the account before retrying.',
      true,
      'unknown',
    );
  const detail = body?.trim() ? ' ' + body.trim().slice(0, 180) : '';
  return new SocialAdapterError(
    'Buffer returned HTTP ' + status + '.' + detail,
    false,
    'validation',
  );
}

export function mapBufferMutationError(message: string): SocialAdapterError {
  const text = message.trim();
  const lower = text.toLowerCase();
  if (lower.includes('scheduled') && (lower.includes('limit') || lower.includes('10')))
    return new SocialAdapterError(
      'Buffer scheduled-post limit reached for this channel (Free plan = 10). ' + text,
      false,
      'plan',
    );
  if (lower.includes('notification') || lower.includes('reminders'))
    return new SocialAdapterError(
      'This Buffer channel is notification-only (Instagram personal or Facebook Group). ' + text,
      false,
      'validation',
    );
  if (lower.includes('asset') || lower.includes('media') || lower.includes('url'))
    return new SocialAdapterError(
      'Buffer could not use the media URL. Posts need a public HTTPS URL. ' + text,
      false,
      'media',
    );
  return new SocialAdapterError(text || 'Buffer rejected the post.', false, 'validation');
}

export function mapBufferPostStatus(status: unknown): AdapterRemoteStatus {
  const value = (typeof status === 'string' ? status : '').toLowerCase();
  if (value === 'sent' || value === 'published') return 'sent';
  if (value === 'scheduled' || value === 'pending') return 'scheduled';
  if (value === 'error' || value === 'failed') return 'failed';
  return 'unknown';
}

async function graphql(
  client: JsonClient,
  token: string,
  query: string,
  variables?: Record<string, unknown>,
) {
  const payload = record(
    await client(BUFFER_API, headers(token), {
      query,
      ...(variables ? { variables } : {}),
    }),
  );
  const message = graphqlError(payload);
  if (message) {
    const lower = message.toLowerCase();
    if (lower.includes('unauth') || lower.includes('forbidden'))
      throw mapBufferHttpError(401, message);
    throw mapBufferMutationError(message);
  }
  return record(payload.data);
}

function channelRow(raw: unknown): DiscoveredChannel | null {
  const row = record(raw);
  const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : '';
  const service = typeof row.service === 'string' ? row.service : '';
  const channel = mapBufferService(service);
  if (!id || !channel) return null;
  const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : channel;
  const type = typeof row.type === 'string' ? row.type : undefined;
  return {
    id,
    name,
    channel,
    service,
    type,
    disabled: false,
  };
}

export async function discoverBuffer(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix: string,
): Promise<AdapterDiscovery> {
  const token = tokenFor(env, suffix);
  if (!token) return { configured: false };
  try {
    const account = record(await graphql(client, token, ORGS_QUERY));
    const orgs = Array.isArray(record(account.account).organizations)
      ? (record(account.account).organizations as unknown[])
      : [];
    const accounts: DiscoveredChannel[] = [];
    for (const org of orgs) {
      const organizationId = record(org).id;
      if (typeof organizationId !== 'string' || !organizationId.trim()) continue;
      const data = await graphql(client, token, CHANNELS_QUERY, { organizationId });
      const rows = Array.isArray(data.channels) ? data.channels : [];
      for (const row of rows) {
        const mapped = channelRow(row);
        if (mapped) accounts.push(mapped);
      }
    }
    return { configured: true, accounts };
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

function assetsFor(input: AdapterPublishInput) {
  const assets = [];
  for (const item of input.media ?? []) {
    const url = publicHttpsUrl(item.url);
    if (!url)
      throw new SocialAdapterError(
        'Buffer media must be a public HTTPS URL. Private library files cannot be uploaded.',
        false,
        'media',
      );
    const mime = item.mime.toLowerCase();
    if (mime.startsWith('video/')) assets.push({ video: { url } });
    else if (mime === 'application/pdf') assets.push({ document: { url } });
    else assets.push({ image: { url } });
  }
  return assets;
}

export function buildBufferPostInput(
  input: AdapterPublishInput,
): Record<string, unknown> {
  const notification = bufferNotificationOnly(input.channel, input.variant);
  const due = input.scheduledAt && Date.parse(input.scheduledAt) > Date.now()
    ? new Date(input.scheduledAt).toISOString()
    : '';
  const mode = due ? 'customScheduled' : 'shareNow';
  const assets = assetsFor(input);
  return {
    text: input.text,
    channelId: input.accountId,
    schedulingType: notification ? 'notification' : 'automatic',
    mode,
    ...(due ? { dueAt: due } : {}),
    ...(assets.length ? { assets } : {}),
  };
}

export async function publishBuffer(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix: string,
  input: AdapterPublishInput,
): Promise<AdapterPublishResult> {
  const token = tokenFor(env, suffix);
  if (!token)
    throw new SocialAdapterError('Missing key: BUFFER_API_KEY' + suffix, false, 'auth');
  if (!input.accountId.trim())
    throw new SocialAdapterError('Select a Buffer channel from discovery.', false, 'validation');
  if (!input.text.trim() && !(input.media ?? []).length)
    throw new SocialAdapterError('Add post text or a public media URL.', false, 'validation');
  const variables = { input: buildBufferPostInput(input) };
  const data = await graphql(client, token, CREATE_POST, variables);
  const created = record(data.createPost);
  if (typeof created.message === 'string' && created.message.trim())
    throw mapBufferMutationError(created.message);
  const post = record(created.post);
  const id = typeof post.id === 'string' ? post.id.trim() : '';
  if (!id)
    throw new SocialAdapterError(
      'Buffer did not return a post id. Check the account before posting again.',
      true,
      'unknown',
    );
  return {
    id,
    status: mapBufferPostStatus(post.status) || (variables.input.mode === 'customScheduled' ? 'scheduled' : 'sent'),
    scheduledAt: typeof post.dueAt === 'string' ? post.dueAt : input.scheduledAt ?? null,
  };
}

export async function readBufferStatus(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix: string,
  id: string,
): Promise<AdapterStatusResult> {
  const token = tokenFor(env, suffix);
  if (!token)
    throw new SocialAdapterError('Missing key: BUFFER_API_KEY' + suffix, false, 'auth');
  const data = await graphql(client, token, POST_QUERY, { id });
  const post = record(data.post);
  const postId = typeof post.id === 'string' ? post.id : id;
  if (!postId)
    throw new SocialAdapterError('Buffer post was not found.', false, 'not_found');
  return {
    id: postId,
    status: mapBufferPostStatus(post.status),
    detail: typeof post.notificationStatus === 'string' ? post.notificationStatus : undefined,
  };
}

export const bufferAdapter: RegisteredSocialAdapter = {
  id: 'buffer',
  docs: {
    label: BUFFER_DOCS.label,
    apiKind: BUFFER_DOCS.apiKind,
    sourceUrl: BUFFER_DOCS.sourceUrl,
    checked: BUFFER_DOCS.checked,
    channels: [...BUFFER_CHANNELS],
    webhooks: false,
    planNotes: BUFFER_DOCS.planNotes,
  },
  envBase: 'BUFFER_API_KEY',
  extraEnvBases: [],
  channels: [...BUFFER_CHANNELS],
  definition: ['social', [...BUFFER_CHANNELS], ['BUFFER_API_KEY']],
  discover: discoverBuffer,
  publish: publishBuffer,
  status: readBufferStatus,
};
