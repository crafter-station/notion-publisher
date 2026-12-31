// Composio REST API v3.1 / v2 provider adapter (official public REST API).
// Docs: https://docs.composio.dev
// Supports:
//  - Auth check via GET /api/v3.1/connected_accounts (header: x-api-key)
//  - Connected accounts listing & channel discovery (v3.1 and v2 shapes)
//  - Action / tool execution via POST /api/v3.1/tools/execute/{tool_slug} (or v2 /actions/{slug}/execute)
// Never logs, prints, or returns raw API keys.

import {
  SocialAdapterError,
  type AdapterDiscovery,
  type AdapterPublishInput,
  type AdapterPublishResult,
  type DiscoveredChannel as SocialDiscoveredChannel,
  type JsonClient,
} from '../social-adapter-contract';
import {
  getProviderAdapter,
  normalizeChannelRows,
} from '../orchestration/registry';
import type { AccountStatus, DiscoveredChannel } from '../orchestration/types';
import { COMPOSIO_CHANNELS, COMPOSIO_PROVIDER } from '../composio-orchestration';

export const COMPOSIO_API_V3 = 'https://backend.composio.dev/api/v3.1';
export const COMPOSIO_API_V2 = 'https://backend.composio.dev/api/v2';

export const COMPOSIO_DOCS = {
  label: 'Composio',
  apiKind: 'rest' as const,
  sourceUrl: 'https://docs.composio.dev',
  endpoints: {
    v3ConnectedAccounts: COMPOSIO_API_V3 + '/connected_accounts',
    v3ExecuteTool: COMPOSIO_API_V3 + '/tools/execute/{tool_slug}',
    v2ConnectedAccounts: COMPOSIO_API_V2 + '/connectedAccounts',
    v2ExecuteAction: COMPOSIO_API_V2 + '/actions/{action_slug}/execute',
  },
  authHeader: 'x-api-key' as const,
};

export type ComposioApiVersion = 'v3' | 'v2';

export type ComposioConnectedAccount = {
  id: string;
  toolkitSlug: string;
  channel: string | null;
  name: string;
  userId: string | null;
  status: string;
  active: boolean;
};

export type ComposioAuthCheckResult = {
  ok: boolean;
  status: AccountStatus;
  message: string;
  accounts: ComposioConnectedAccount[];
  discoveredChannels: DiscoveredChannel[];
};

export type ComposioToolExecutionInput = {
  toolSlug: string;
  connectedAccountId: string;
  userId?: string;
  arguments: Record<string, unknown>;
  version?: string;
  apiVersion?: ComposioApiVersion;
};

export type ComposioToolExecutionResult = {
  successful: boolean;
  toolSlug: string;
  data: Record<string, unknown>;
  logId?: string;
  error?: string;
};

const TOOLKIT_TO_CHANNEL: Record<string, (typeof COMPOSIO_CHANNELS)[number]> = {
  reddit: 'Reddit',
  linkedin: 'LinkedIn',
  telegram: 'Telegram',
  discord: 'Discord',
  discordbot: 'Discord',
  youtube: 'YouTube',
  eventbrite: 'Eventbrite',
  twitter: 'X',
  x: 'X',
  slack: 'Slack',
  slackbot: 'Slack',
  github: 'GitHubReleases',
  medium: 'Medium',
  devto: 'Devto',
  dev_to: 'Devto',
  instagram: 'Instagram',
  facebook: 'Facebook',
  threads: 'Threads',
  bluesky: 'Bluesky',
  mastodon: 'Mastodon',
};

const CHANNEL_TO_TOOL: Record<string, string> = {
  Reddit: 'REDDIT_CREATE_REDDIT_POST',
  LinkedIn: 'LINKEDIN_CREATE_LINKED_IN_POST',
  Telegram: 'TELEGRAM_SEND_MESSAGE',
  Discord: 'DISCORD_SEND_MESSAGE',
  YouTube: 'YOUTUBE_UPLOAD_VIDEO',
  Eventbrite: 'EVENTBRITE_CREATE_EVENT',
  X: 'TWITTER_CREATION_OF_A_POST',
  Slack: 'SLACK_SENDS_A_MESSAGE_TO_A_SLACK_CHANNEL',
  GitHubReleases: 'GITHUB_CREATE_A_RELEASE',
  Medium: 'MEDIUM_CREATE_POST',
  Devto: 'DEVTO_CREATE_ARTICLE',
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function envString(env: Record<string, unknown>, name: string): string {
  const value = env[name];
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

function apiKeyFor(env: Record<string, unknown>, suffix: string): string {
  return envString(env, 'COMPOSIO_API_KEY' + suffix);
}

function userIdFor(env: Record<string, unknown>, suffix: string): string {
  return envString(env, 'COMPOSIO_USER_ID' + suffix) || envString(env, 'COMPOSIO_USER_ID');
}

function authHeaders(apiKey: string): Record<string, string> {
  return {
    'x-api-key': apiKey,
    Accept: 'application/json',
  };
}

export function mapComposioToolkit(slug: unknown): string | null {
  if (typeof slug !== 'string' || !slug.trim()) return null;
  const normalized = slug.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return TOOLKIT_TO_CHANNEL[normalized] ?? TOOLKIT_TO_CHANNEL[normalized.replace(/_/g, '')] ?? null;
}

export function composioToolForChannel(channel: string): string | null {
  return CHANNEL_TO_TOOL[channel] ?? null;
}

export function mapComposioHttpError(status: number, body?: string): SocialAdapterError {
  if (status === 401 || status === 403) {
    return new SocialAdapterError(
      'Composio rejected the API key. Check COMPOSIO_API_KEY in the local vault.',
      false,
      'auth',
    );
  }
  if (status === 429) {
    return new SocialAdapterError(
      'Composio rate-limited the request. Wait and retry with backoff.',
      false,
      'rate_limit',
    );
  }
  if (status >= 500) {
    return new SocialAdapterError(
      'Composio returned HTTP ' + status + '. Check the account before retrying.',
      true,
      'unknown',
    );
  }
  const detail = body?.trim() ? ' ' + body.trim().slice(0, 180) : '';
  return new SocialAdapterError(
    'Composio returned HTTP ' + status + '.' + detail,
    false,
    'validation',
  );
}

function parseAccountRow(raw: unknown): ComposioConnectedAccount | null {
  const row = asRecord(raw);
  const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : '';
  if (!id) return null;

  const toolkitObj = asRecord(row.toolkit);
  const toolkitSlug =
    (typeof toolkitObj.slug === 'string' && toolkitObj.slug.trim()) ||
    (typeof row.toolkit_slug === 'string' && row.toolkit_slug.trim()) ||
    (typeof row.appName === 'string' && row.appName.trim()) ||
    (typeof row.appUniqueId === 'string' && row.appUniqueId.trim()) ||
    '';

  if (!toolkitSlug) return null;

  const status = typeof row.status === 'string' ? row.status.trim().toUpperCase() : 'UNKNOWN';
  const active = status === 'ACTIVE' || status === 'CONNECTED';
  const userId =
    (typeof row.user_id === 'string' && row.user_id.trim()) ||
    (typeof row.userId === 'string' && row.userId.trim()) ||
    (typeof row.entity_id === 'string' && row.entity_id.trim()) ||
    (typeof row.entityId === 'string' && row.entityId.trim()) ||
    null;

  const stateObj = asRecord(row.state);
  const valObj = asRecord(stateObj.val);
  const dataObj = asRecord(row.data);
  const displayHint =
    (typeof row.name === 'string' && row.name.trim()) ||
    (typeof valObj.username === 'string' && valObj.username.trim()) ||
    (typeof dataObj.username === 'string' && dataObj.username.trim()) ||
    (typeof toolkitObj.name === 'string' && toolkitObj.name.trim()) ||
    toolkitSlug;

  return {
    id,
    toolkitSlug: toolkitSlug.toLowerCase(),
    channel: mapComposioToolkit(toolkitSlug),
    name: displayHint,
    userId,
    status,
    active,
  };
}

function isAuthError(error: unknown): boolean {
  if (error instanceof SocialAdapterError) return error.code === 'auth';
  if (error instanceof Error) {
    return /HTTP\s+(401|403)\b|unauthorized|forbidden|invalid api key/i.test(error.message);
  }
  return false;
}

/**
 * List connected accounts from Composio REST API v3.1 (or v2 when requested).
 * Handles cursor pagination safely up to 10 pages.
 */
export async function listComposioConnectedAccounts(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix = '',
  options: {
    apiVersion?: ComposioApiVersion;
    toolkitSlugs?: string[];
    activeOnly?: boolean;
    maxPages?: number;
  } = {},
): Promise<ComposioConnectedAccount[]> {
  const apiKey = apiKeyFor(env, suffix);
  if (!apiKey) {
    throw new SocialAdapterError('Missing key: COMPOSIO_API_KEY' + suffix, false, 'auth');
  }

  const configuredUserId = userIdFor(env, suffix);
  const apiVersion = options.apiVersion ?? 'v3';
  const maxPages = Math.max(1, Math.min(options.maxPages ?? 10, 20));
  const accounts: ComposioConnectedAccount[] = [];
  const seenIds = new Set<string>();
  let cursor = '';

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams();
    params.set('limit', '100');
    if (apiVersion === 'v3') {
      params.set('account_type', 'ALL');
      if (configuredUserId) params.set('user_ids', configuredUserId);
      if (options.toolkitSlugs?.length) params.set('toolkit_slugs', options.toolkitSlugs.join(','));
      if (cursor) params.set('cursor', cursor);
    } else {
      if (configuredUserId) params.set('user_uuid', configuredUserId);
      if (options.toolkitSlugs?.length) params.set('appNames', options.toolkitSlugs.join(','));
      if (page > 0) params.set('page', String(page + 1));
    }

    const baseUrl = apiVersion === 'v2' ? COMPOSIO_API_V2 + '/connectedAccounts' : COMPOSIO_API_V3 + '/connected_accounts';
    const url = baseUrl + '?' + params.toString();
    const payload = asRecord(await client(url, authHeaders(apiKey)));
    const rawItems = Array.isArray(payload.items)
      ? payload.items
      : Array.isArray(payload.data)
        ? payload.data
        : [];

    for (const raw of rawItems) {
      const parsed = parseAccountRow(raw);
      if (!parsed || seenIds.has(parsed.id)) continue;
      if (configuredUserId && parsed.userId && parsed.userId !== configuredUserId) continue;
      if (options.activeOnly && !parsed.active) continue;
      seenIds.add(parsed.id);
      accounts.push(parsed);
    }

    const nextCursor =
      typeof payload.next_cursor === 'string' && payload.next_cursor.trim()
        ? payload.next_cursor.trim()
        : typeof payload.nextCursor === 'string' && payload.nextCursor.trim()
          ? payload.nextCursor.trim()
          : '';
    if (!nextCursor || apiVersion === 'v2') break;
    cursor = nextCursor;
  }

  return accounts;
}

/**
 * Convert Composio connected accounts to Open Publisher orchestration DiscoveredChannel[].
 */
export function composioAccountsToDiscoveredChannels(
  accounts: readonly ComposioConnectedAccount[],
  source: DiscoveredChannel['source'] = 'discovered',
): DiscoveredChannel[] {
  const adapter = getProviderAdapter(COMPOSIO_PROVIDER);
  const mapped = accounts
    .filter((account) => account.active && account.channel)
    .map((account) => ({
      id: account.channel!,
      nativeId: account.id,
      handle: account.name,
      displayName: account.name + ' (' + account.toolkitSlug + ')',
    }));
  if (adapter) {
    return normalizeChannelRows(adapter, mapped, source);
  }
  const seen = new Set<string>();
  const out: DiscoveredChannel[] = [];
  for (const row of mapped) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    out.push({ ...row, source });
  }
  return out;
}

/**
 * Verify Composio API key and discover connected channels in a single read-only pass.
 */
export async function checkComposioAuth(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix = '',
  apiVersion: ComposioApiVersion = 'v3',
): Promise<ComposioAuthCheckResult> {
  const apiKey = apiKeyFor(env, suffix);
  if (!apiKey) {
    return {
      ok: false,
      status: 'missing_env',
      message: 'No Composio API key saved yet.',
      accounts: [],
      discoveredChannels: [],
    };
  }

  try {
    const accounts = await listComposioConnectedAccounts(client, env, suffix, { apiVersion });
    const discoveredChannels = composioAccountsToDiscoveredChannels(accounts, 'discovered');
    const activeCount = accounts.filter((a) => a.active).length;
    return {
      ok: true,
      status: 'connected',
      message:
        activeCount > 0
          ? `Composio verified (${activeCount} active connected account${activeCount === 1 ? '' : 's'}).`
          : 'Composio API key verified. No active connected accounts found yet.',
      accounts,
      discoveredChannels,
    };
  } catch (error) {
    if (isAuthError(error)) {
      return {
        ok: false,
        status: 'invalid_key',
        message: 'Composio rejected the API key. Re-import or update COMPOSIO_API_KEY.',
        accounts: [],
        discoveredChannels: [],
      };
    }
    return {
      ok: false,
      status: 'error',
      message: 'Could not reach Composio to verify the connection. Try again.',
      accounts: [],
      discoveredChannels: [],
    };
  }
}

/**
 * AdapterDiscovery-compatible channel discovery helper (mirrors discoverBuffer / discoverMetricool).
 */
export async function discoverComposio(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix = '',
): Promise<AdapterDiscovery> {
  const apiKey = apiKeyFor(env, suffix);
  if (!apiKey) return { configured: false };
  try {
    const accounts = await listComposioConnectedAccounts(client, env, suffix);
    const mapped: SocialDiscoveredChannel[] = accounts
      .filter((a) => a.channel !== null)
      .map((a) => ({
        id: a.id,
        name: a.name,
        channel: a.channel!,
        service: a.toolkitSlug,
        type: a.status.toLowerCase(),
        disabled: !a.active,
      }));
    return { configured: true, accounts: mapped };
  } catch (error) {
    if (isAuthError(error)) {
      return { configured: true, accounts: [], failed: 401 };
    }
    return { configured: true, accounts: [], failed: 502 };
  }
}

/**
 * Execute a Composio tool/action via REST API v3.1 (/tools/execute/{tool_slug})
 * or v2 (/actions/{action_slug}/execute).
 */
export async function executeComposioTool(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix = '',
  input: ComposioToolExecutionInput,
): Promise<ComposioToolExecutionResult> {
  const apiKey = apiKeyFor(env, suffix);
  if (!apiKey) {
    throw new SocialAdapterError('Missing key: COMPOSIO_API_KEY' + suffix, false, 'auth');
  }
  const slug = input.toolSlug.trim();
  if (!slug || !/^[A-Z0-9_]{2,120}$/.test(slug)) {
    throw new SocialAdapterError('Invalid Composio tool slug.', false, 'validation');
  }
  if (!input.connectedAccountId.trim()) {
    throw new SocialAdapterError('Select a Composio connected account id.', false, 'validation');
  }

  const userId = input.userId?.trim() || userIdFor(env, suffix) || undefined;
  const apiVersion = input.apiVersion ?? 'v3';
  const url =
    apiVersion === 'v2'
      ? COMPOSIO_API_V2 + '/actions/' + encodeURIComponent(slug) + '/execute'
      : COMPOSIO_API_V3 + '/tools/execute/' + encodeURIComponent(slug);

  const body =
    apiVersion === 'v2'
      ? {
          connectedAccountId: input.connectedAccountId.trim(),
          ...(userId ? { entityId: userId } : {}),
          input: input.arguments,
        }
      : {
          connected_account_id: input.connectedAccountId.trim(),
          ...(userId ? { user_id: userId } : {}),
          version: input.version?.trim() || 'latest',
          arguments: input.arguments,
        };

  const payload = asRecord(await client(url, authHeaders(apiKey), body));
  const successful = payload.successful === true || payload.successfull === true;
  const data = asRecord(payload.data);
  const logId =
    typeof payload.log_id === 'string'
      ? payload.log_id
      : typeof payload.logId === 'string'
        ? payload.logId
        : undefined;
  const errorMessage =
    typeof payload.error === 'string' && payload.error.trim()
      ? payload.error.trim()
      : undefined;

  return {
    successful,
    toolSlug: slug,
    data,
    ...(logId ? { logId } : {}),
    ...(errorMessage ? { error: errorMessage } : {}),
  };
}

/**
 * Build channel-specific arguments for publishing a post via Composio tools.
 */
export function buildComposioPublishRequest(input: AdapterPublishInput): {
  toolSlug: string;
  arguments: Record<string, unknown>;
} {
  const toolSlug = composioToolForChannel(input.channel);
  if (!toolSlug) {
    throw new SocialAdapterError(
      'Composio does not have a mapped publish tool for ' + input.channel + '.',
      false,
      'validation',
    );
  }
  const text = input.text.trim();
  const title = input.title?.trim() || '';
  if (!text && !(input.media ?? []).length) {
    throw new SocialAdapterError('Add post text or media before publishing.', false, 'validation');
  }

  switch (input.channel) {
    case 'Reddit':
      return {
        toolSlug,
        arguments: {
          title: title || text.slice(0, 120),
          text,
          kind: 'self',
          ...(input.variant ? { subreddit: input.variant } : {}),
        },
      };
    case 'LinkedIn':
      return {
        toolSlug,
        arguments: {
          commentary: text,
          visibility: 'PUBLIC',
        },
      };
    case 'X':
      return {
        toolSlug,
        arguments: {
          text,
        },
      };
    case 'Telegram':
      return {
        toolSlug,
        arguments: {
          text,
          ...(input.variant ? { chat_id: input.variant } : {}),
        },
      };
    case 'Discord':
      return {
        toolSlug,
        arguments: {
          content: text,
          ...(input.variant ? { channel_id: input.variant } : {}),
        },
      };
    case 'Slack':
      return {
        toolSlug,
        arguments: {
          text,
          ...(input.variant ? { channel: input.variant } : {}),
        },
      };
    default:
      return {
        toolSlug,
        arguments: {
          ...(title ? { title } : {}),
          text,
        },
      };
  }
}

export async function publishViaComposio(
  client: JsonClient,
  env: Record<string, unknown>,
  suffix = '',
  input: AdapterPublishInput,
): Promise<AdapterPublishResult> {
  const built = buildComposioPublishRequest(input);
  const result = await executeComposioTool(client, env, suffix, {
    toolSlug: built.toolSlug,
    connectedAccountId: input.accountId,
    arguments: built.arguments,
  });
  if (!result.successful) {
    throw new SocialAdapterError(
      result.error || 'Composio could not confirm tool execution for ' + input.channel + '.',
      true,
      'unknown',
    );
  }
  const nested = asRecord(result.data.data);
  const receiptId =
    (typeof result.data.id === 'string' && result.data.id) ||
    (typeof nested.id === 'string' && nested.id) ||
    result.logId ||
    built.toolSlug;
  return {
    id: receiptId,
    status: 'sent',
    scheduledAt: null,
  };
}
