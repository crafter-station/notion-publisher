// Multi-instance provider accounts. Stores labels, env var NAMES and channel ids only.
// Never stores or returns secret values.
import { env } from 'cloudflare:workers';
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import { channelCatalog } from '../channels';
import {
  aggregateChannelMap,
  defaultEnvVarName,
  providerDefinition,
  providerDefinitions,
  type ProviderInstance,
} from '../provider-instances';
import {
  defaultQuotaFor,
  getProviderAdapter,
  pickRoute,
  routeReceipt,
  toRouteAccount,
} from '../orchestration';
import type { AccountQuota, AccountStatus, DiscoveredChannel, MediaKind, RouteNeed } from '../orchestration/types';
import { discoverZernioInstanceChannels } from './zernio/discover';

export type ProviderInstanceRow = {
  id: string;
  provider: string;
  label: string;
  env_var_name: string;
  channels_json: string;
  position: number;
  created_at: string;
  updated_at: string;
  brand_id?: string | null;
  status?: string | null;
  status_message?: string | null;
  quota_json?: string | null;
  discovered_channels_json?: string | null;
};

const channelIds = new Set(channelCatalog.map((c) => c.id));
const ENV_NAME = /^[A-Z][A-Z0-9_]{1,80}$/;
const STATUSES = new Set<AccountStatus>(['connected', 'error', 'missing_env', 'disconnected']);

export async function ensureProviderInstancesTable(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS provider_instances (
        id text PRIMARY KEY NOT NULL,
        workspace_id text NOT NULL,
        provider text NOT NULL,
        label text NOT NULL,
        env_var_name text NOT NULL,
        channels_json text NOT NULL DEFAULT '[]',
        position integer NOT NULL DEFAULT 1,
        created_at text NOT NULL,
        updated_at text NOT NULL
      )`,
    )
    .run();
  await ensureColumn(db, 'brand_id', 'brand_id text');
  await ensureColumn(db, 'status', "status text NOT NULL DEFAULT ''");
  await ensureColumn(db, 'status_message', "status_message text NOT NULL DEFAULT ''");
  await ensureColumn(db, 'quota_json', "quota_json text NOT NULL DEFAULT '{}'");
  await ensureColumn(db, 'discovered_channels_json', "discovered_channels_json text NOT NULL DEFAULT '[]'");
}

async function ensureColumn(db: D1Database, name: string, ddl: string) {
  const cols = await db.prepare('PRAGMA table_info(provider_instances)').all<{ name: string }>();
  if (cols.results.some((c) => c.name === name)) return;
  try {
    await db.prepare('ALTER TABLE provider_instances ADD COLUMN ' + ddl).run();
  } catch (error) {
    const current = await db.prepare('PRAGMA table_info(provider_instances)').all<{ name: string }>();
    if (!current.results.some((c) => c.name === name)) throw error;
  }
}

function envConfigured(name: string) {
  const value = (env as unknown as Record<string, unknown>)[name];
  return typeof value === 'string' && value.length > 0;
}

function mockMode() {
  return (env as unknown as Record<string, unknown>).OPEN_PUBLISHER_PROVIDER_MOCK === '1';
}

function parseJsonArray(raw: string | null | undefined): unknown[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseQuota(provider: string, raw: string | null | undefined, channelsUsed: number): AccountQuota {
  const base = defaultQuotaFor(provider, channelsUsed, 0);
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Partial<AccountQuota>;
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      channelLimit: parsed.channelLimit === undefined ? base.channelLimit : parsed.channelLimit,
      postLimit: parsed.postLimit === undefined ? base.postLimit : parsed.postLimit,
      period: parsed.period ?? base.period,
      channelsUsed: typeof parsed.channelsUsed === 'number' ? parsed.channelsUsed : channelsUsed,
      postsUsed: typeof parsed.postsUsed === 'number' ? parsed.postsUsed : 0,
    };
  } catch {
    return base;
  }
}

function parseStatus(raw: string | null | undefined, configured: boolean): AccountStatus {
  if (raw && STATUSES.has(raw as AccountStatus)) {
    if (raw === 'connected' && !configured) return 'missing_env';
    if (raw === 'error') return 'error';
    return raw as AccountStatus;
  }
  return configured ? 'connected' : 'missing_env';
}

export function serializeInstance(row: ProviderInstanceRow): ProviderInstance {
  const listed = parseJsonArray(row.channels_json).filter((c): c is string => typeof c === 'string');
  const adapter = getProviderAdapter(row.provider);
  const storedDiscovered = parseJsonArray(row.discovered_channels_json);
  const discovered = adapter && storedDiscovered.length
    ? adapter.discoverChannels({
        accountId: row.id,
        envVarName: row.env_var_name,
        mock: false,
        mockedChannels: storedDiscovered,
      })
    : [];
  const configured = envConfigured(row.env_var_name);
  const status = parseStatus(row.status, configured);
  const quota = parseQuota(row.provider, row.quota_json, discovered.length || listed.length);
  return {
    id: row.id,
    provider: row.provider,
    providerLabel: providerDefinition(row.provider)?.label ?? row.provider,
    label: row.label,
    envVarName: row.env_var_name,
    channels: listed,
    position: row.position,
    health: configured ? 'configured' : 'missing_env',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    brandId: row.brand_id ?? null,
    status,
    statusMessage: row.status_message || undefined,
    quota,
    discoveredChannels: discovered,
  };
}

async function rows(db: D1Database, workspaceId: string) {
  const result = await db
    .prepare('SELECT * FROM provider_instances WHERE workspace_id=? ORDER BY provider, position, created_at')
    .bind(workspaceId)
    .all<ProviderInstanceRow>();
  return result.results.map(serializeInstance);
}

function cleanLabel(value: unknown) {
  const label = typeof value === 'string' ? value.trim() : '';
  if (!label || label.length > 60) throw new ApiError(400, 'invalid_label', 'Label must be 1 to 60 characters.');
  return label;
}

function cleanChannels(value: unknown, provider: string) {
  if (value === undefined) return providerDefinition(provider)?.channels ?? [];
  if (!Array.isArray(value)) throw new ApiError(400, 'invalid_channels', 'Channels must be a list of channel ids.');
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !channelIds.has(item)) throw new ApiError(400, 'unknown_channel', 'Unknown channel id: ' + String(item));
    if (!out.includes(item)) out.push(item);
  }
  return out;
}

function cleanEnvName(value: unknown, fallback: string) {
  if (value === undefined || value === '') return fallback;
  if (typeof value !== 'string' || !ENV_NAME.test(value)) {
    throw new ApiError(400, 'invalid_env_var_name', 'Use an environment variable name such as ZERNIO_API_KEY_2, never a value.');
  }
  return value;
}

function cleanQuota(provider: string, value: unknown, channelsUsed: number): AccountQuota {
  const base = defaultQuotaFor(provider, channelsUsed, 0);
  if (value === undefined || value === null) return base;
  if (typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, 'invalid_quota', 'Quota must be an object with plan limits.');
  const input = value as Record<string, unknown>;
  const num = (key: string, fallback: number | null) => {
    if (input[key] === undefined) return fallback;
    if (input[key] === null) return null;
    if (typeof input[key] !== 'number' || !Number.isFinite(input[key]) || (input[key] as number) < 0) {
      throw new ApiError(400, 'invalid_quota', 'Quota ' + key + ' must be a non-negative number.');
    }
    return input[key] as number;
  };
  const period = input.period;
  if (period !== undefined && period !== 'plan' && period !== 'day' && period !== 'month') {
    throw new ApiError(400, 'invalid_quota', 'Quota period must be plan, day or month.');
  }
  return {
    channelLimit: num('channelLimit', base.channelLimit),
    postLimit: num('postLimit', base.postLimit),
    period: period ?? base.period,
    channelsUsed: num('channelsUsed', channelsUsed) ?? channelsUsed,
    postsUsed: num('postsUsed', 0) ?? 0,
  };
}

function cleanDiscovered(provider: string, value: unknown, mock: boolean): DiscoveredChannel[] {
  const adapter = getProviderAdapter(provider);
  if (!adapter) return [];
  if (value === undefined) {
    return adapter.discoverChannels({ accountId: '', envVarName: adapter.envBase, mock });
  }
  if (!Array.isArray(value)) throw new ApiError(400, 'invalid_channels', 'discoveredChannels must be a list.');
  return adapter.discoverChannels({ accountId: '', envVarName: adapter.envBase, mock: true, mockedChannels: value });
}

function adapterDocs() {
  return providerDefinitions.map((p) => {
    const adapter = getProviderAdapter(p.id);
    return {
      id: p.id,
      label: p.label,
      envBase: p.envBase,
      kind: p.kind,
      implementation: p.status,
      fallbackRank: adapter?.fallbackRank ?? 500,
      supportedChannels: p.channels,
      media: adapter?.media ?? ['text'],
      scheduling: adapter?.scheduling ?? false,
      quota: adapter?.quota ?? { channelLimit: null, postLimit: null, period: 'plan' },
    };
  });
}

function payload(instances: ProviderInstance[]) {
  return {
    instances,
    channelMap: aggregateChannelMap(instances),
    providers: providerDefinitions,
    adapters: adapterDocs(),
  };
}

export async function listProviderInstances(request: Request) {
  const ctx = await context(request);
  await ensureProviderInstancesTable(ctx.db);
  return respond(payload(await rows(ctx.db, ctx.workspaceId)));
}

async function mapDiscoveredRoutes(db: D1Database, workspaceId: string, brandId: string, instanceId: string, channels: string[]) {
  for (const channel of channels) {
    await db
      .prepare(
        'INSERT INTO brand_routes (workspace_id, brand_id, channel_id, instance_id, note) VALUES (?,?,?,?,?) ON CONFLICT(workspace_id, brand_id, channel_id) DO NOTHING',
      )
      .bind(workspaceId, brandId, channel, instanceId, '')
      .run();
  }
}

export async function createProviderInstance(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureProviderInstancesTable(ctx.db);
  const input = (await readInput(request)) as Record<string, unknown>;
  const provider = typeof input.provider === 'string' ? input.provider : '';
  if (!providerDefinition(provider)) throw new ApiError(400, 'unknown_provider', 'Unknown provider.');
  const existing = await ctx.db
    .prepare('SELECT COUNT(*) AS n, MAX(position) AS maxPos FROM provider_instances WHERE workspace_id=? AND provider=?')
    .bind(ctx.workspaceId, provider)
    .first<{ n: number; maxPos: number | null }>();
  const position = (existing?.maxPos ?? 0) + 1;
  const label = input.label === undefined ? 'Account ' + position : cleanLabel(input.label);
  const envVarName = cleanEnvName(input.envVarName, defaultEnvVarName(provider, position));
  const discovered = cleanDiscovered(provider, input.discoveredChannels, mockMode());
  const channels = input.channels === undefined && discovered.length
    ? discovered.map((c) => c.id)
    : cleanChannels(input.channels, provider);
  const quota = cleanQuota(provider, input.quota, discovered.length || channels.length);
  const brandId = typeof input.brandId === 'string' && input.brandId ? input.brandId : null;
  const configured = envConfigured(envVarName);
  const status: AccountStatus = input.status === 'error' ? 'error' : configured ? 'connected' : 'missing_env';
  const statusMessage = typeof input.statusMessage === 'string' ? input.statusMessage.slice(0, 200) : '';
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await ctx.db
    .prepare(
      'INSERT INTO provider_instances (id, workspace_id, provider, label, env_var_name, channels_json, position, created_at, updated_at, brand_id, status, status_message, quota_json, discovered_channels_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    )
    .bind(
      id,
      ctx.workspaceId,
      provider,
      label,
      envVarName,
      JSON.stringify(channels),
      position,
      now,
      now,
      brandId,
      status,
      statusMessage,
      JSON.stringify(quota),
      JSON.stringify(discovered),
    )
    .run();
  if (brandId && (discovered.length || channels.length)) {
    try {
      await mapDiscoveredRoutes(ctx.db, ctx.workspaceId, brandId, id, discovered.length ? discovered.map((c) => c.id) : channels);
    } catch {
      // brand_routes may not exist yet on a brand-less workspace
    }
  }
  return respond({ ...payload(await rows(ctx.db, ctx.workspaceId)), createdId: id }, 201);
}

export async function updateProviderInstance(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureProviderInstancesTable(ctx.db);
  const row = await ctx.db.prepare('SELECT * FROM provider_instances WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).first<ProviderInstanceRow>();
  if (!row) throw new ApiError(404, 'instance_not_found', 'Provider account not found.');
  const input = (await readInput(request)) as Record<string, unknown>;
  const current = serializeInstance(row);
  const label = input.label === undefined ? row.label : cleanLabel(input.label);
  const envVarName = cleanEnvName(input.envVarName, row.env_var_name);
  const channels = input.channels === undefined ? current.channels : cleanChannels(input.channels, row.provider);
  const discovered = input.discoveredChannels === undefined
    ? current.discoveredChannels ?? []
    : cleanDiscovered(row.provider, input.discoveredChannels, true);
  const quota = input.quota === undefined ? current.quota ?? defaultQuotaFor(row.provider, channels.length, 0) : cleanQuota(row.provider, input.quota, discovered.length || channels.length);
  const brandId = input.brandId === undefined ? row.brand_id ?? null : typeof input.brandId === 'string' && input.brandId ? input.brandId : null;
  const status = input.status === 'error' ? 'error' : parseStatus(typeof input.status === 'string' ? input.status : row.status, envConfigured(envVarName));
  const statusMessage = typeof input.statusMessage === 'string' ? input.statusMessage.slice(0, 200) : row.status_message ?? '';
  await ctx.db
    .prepare(
      'UPDATE provider_instances SET label=?, env_var_name=?, channels_json=?, updated_at=?, brand_id=?, status=?, status_message=?, quota_json=?, discovered_channels_json=? WHERE workspace_id=? AND id=?',
    )
    .bind(
      label,
      envVarName,
      JSON.stringify(channels),
      new Date().toISOString(),
      brandId,
      status,
      statusMessage,
      JSON.stringify(quota),
      JSON.stringify(discovered),
      ctx.workspaceId,
      id,
    )
    .run();
  return respond(payload(await rows(ctx.db, ctx.workspaceId)));
}

export async function deleteProviderInstance(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureProviderInstancesTable(ctx.db);
  const result = await ctx.db.prepare('DELETE FROM provider_instances WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).run();
  if (!result.meta.changes) throw new ApiError(404, 'instance_not_found', 'Provider account not found.');
  return respond({ ...payload(await rows(ctx.db, ctx.workspaceId)), deleted: true });
}

export async function discoverProviderInstance(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureProviderInstancesTable(ctx.db);
  const row = await ctx.db.prepare('SELECT * FROM provider_instances WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).first<ProviderInstanceRow>();
  if (!row) throw new ApiError(404, 'instance_not_found', 'Provider account not found.');
  let input: Record<string, unknown> = {};
  try {
    input = (await readInput(request)) as Record<string, unknown>;
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'invalid_json') throw error;
  }
  const discovered =
    row.provider === 'zernio' && input.discoveredChannels === undefined
      ? await discoverZernioInstanceChannels(row.env_var_name, mockMode())
      : cleanDiscovered(
          row.provider,
          input.discoveredChannels,
          mockMode() || input.discoveredChannels !== undefined,
        );
  const quota = parseQuota(row.provider, row.quota_json, discovered.length);
  quota.channelsUsed = discovered.length;
  const channels = discovered.length ? discovered.map((c) => c.id) : serializeInstance(row).channels;
  await ctx.db
    .prepare('UPDATE provider_instances SET discovered_channels_json=?, channels_json=?, quota_json=?, updated_at=? WHERE workspace_id=? AND id=?')
    .bind(JSON.stringify(discovered), JSON.stringify(channels), JSON.stringify(quota), new Date().toISOString(), ctx.workspaceId, id)
    .run();
  if (row.brand_id && discovered.length) {
    try {
      await mapDiscoveredRoutes(ctx.db, ctx.workspaceId, row.brand_id, id, discovered.map((c) => c.id));
    } catch {
      // ignore missing brand_routes
    }
  }
  return respond({ ...payload(await rows(ctx.db, ctx.workspaceId)), discovered });
}

export async function routeProviderAccounts(request: Request) {
  const ctx = await context(request);
  await ensureProviderInstancesTable(ctx.db);
  const input = (await readInput(request)) as Record<string, unknown>;
  const channels = Array.isArray(input.channels) ? input.channels.filter((c): c is string => typeof c === 'string') : [];
  if (!channels.length) throw new ApiError(400, 'invalid_channels', 'Choose at least one channel.');
  const media = typeof input.media === 'string' ? (input.media as MediaKind) : undefined;
  const scheduled = Boolean(input.scheduled);
  const brandId = typeof input.brandId === 'string' ? input.brandId : null;
  const instances = await rows(ctx.db, ctx.workspaceId);
  const accounts = instances.map(toRouteAccount);
  const routes = channels.map((channel) => {
    const need: RouteNeed = {
      brandId,
      channel,
      media,
      scheduled,
      preferredAccountId: typeof input.preferredAccountId === 'string' ? input.preferredAccountId : undefined,
    };
    const pick = pickRoute(need, accounts);
    if (!pick) {
      return { channel, resolved: false, reason: 'No provider account for this brand supports ' + channel + '.' };
    }
    return { resolved: true, ...routeReceipt(need, pick) };
  });
  return respond({ routes });
}

export async function loadInstances(db: D1Database, workspaceId: string) {
  await ensureProviderInstancesTable(db);
  return rows(db, workspaceId);
}
