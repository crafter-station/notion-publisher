// Multi-instance provider accounts. Stores labels, env var NAMES and channel ids only.
// Never stores or returns secret values.
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import { channelCatalog } from '../channels';
import {
  aggregateChannelMap,
  defaultEnvVarName,
  healthFromStatus,
  providerDefinition,
  providerDefinitions,
  type CredentialHint,
  type ProviderInstance,
} from '../provider-instances';
import {
  authBadge,
  catalogCopy,
  envSuffix,
  fieldEnvName,
  instanceFieldNames,
  providerAuth,
} from '../credential-fields';
import {
  defaultQuotaFor,
  getProviderAdapter,
  pickRoute,
  routeReceipt,
  toRouteAccount,
} from '../orchestration';
import type { AccountQuota, AccountStatus, DiscoveredChannel, MediaKind, RouteNeed } from '../orchestration/types';
import { deleteVaultSecrets, listVaultHints, writeVaultSecret } from './credential-store';
import { credentialPresent, envConfigured, resolveCredential } from './credential-resolver';
import { invalidMockSecret, mockMode, providerAuthMode } from './connect-flow';
import { discoverZernioInstanceChannels } from './zernio/discover';
import { checkComposioAuth } from './composio-adapter';
import { jsonRequest } from './delivery-transport';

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
  last_tested_at?: string | null;
};

const channelIds = new Set(channelCatalog.map((c) => c.id));
const ENV_NAME = /^[A-Z][A-Z0-9_]{1,80}$/;
const STATUSES = new Set<AccountStatus>(['connected', 'error', 'missing_env', 'disconnected', 'invalid_key']);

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
  await ensureColumn(db, 'last_tested_at', 'last_tested_at text');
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

type VaultView = { names: Set<string>; hints: Record<string, string> };

function hintsFor(row: ProviderInstanceRow, vault: VaultView): CredentialHint[] {
  const adapter = getProviderAdapter(row.provider);
  const envBase = adapter?.envBase ?? row.env_var_name;
  const suffix = envSuffix(row.env_var_name, envBase);
  const fields = providerAuth(row.provider, envBase).fields;
  return fields.map((field) => {
    const envVarName = fieldEnvName(field.envBase, suffix);
    if (vault.names.has(envVarName)) {
      return {
        envVarName,
        hint: vault.hints[envVarName] || '',
        source: 'vault' as const,
        required: field.required,
      };
    }
    if (envConfigured(envVarName)) {
      return {
        envVarName,
        hint: 'env',
        source: 'env' as const,
        required: field.required,
      };
    }
    return {
      envVarName,
      hint: '',
      source: 'missing' as const,
      required: field.required,
    };
  });
}

export function serializeInstance(row: ProviderInstanceRow, vault: VaultView = { names: new Set(), hints: {} }): ProviderInstance {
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
  const hints = hintsFor(row, vault);
  const requiredHints = hints.filter((hint) => hint.required !== false);
  const configured =
    requiredHints.length > 0
      ? requiredHints.every((hint) => hint.source !== 'missing')
      : vault.names.has(row.env_var_name) || envConfigured(row.env_var_name);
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
    health: healthFromStatus(status, configured ? 'configured' : 'missing_env'),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    brandId: row.brand_id ?? null,
    status,
    statusMessage: row.status_message || undefined,
    quota,
    discoveredChannels: discovered,
    lastTestedAt: row.last_tested_at ?? null,
    credentialHints: hints,
  };
}

async function vaultView(db: D1Database, workspaceId: string): Promise<VaultView> {
  const hints = await listVaultHints(db, workspaceId);
  return {
    names: new Set(hints.map((h) => h.envVarName)),
    hints: Object.fromEntries(hints.map((h) => [h.envVarName, h.hint])),
  };
}

async function rows(db: D1Database, workspaceId: string) {
  const vault = await vaultView(db, workspaceId);
  const result = await db
    .prepare('SELECT * FROM provider_instances WHERE workspace_id=? ORDER BY provider, position, created_at')
    .bind(workspaceId)
    .all<ProviderInstanceRow>();
  return result.results.map((row) => serializeInstance(row, vault));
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
    const copy = catalogCopy(p.id);
    const auth = providerAuth(p.id, p.envBase);
    const mode = providerAuthMode(p.id, auth.mode);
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
      blurb: copy.blurb,
      category: copy.category,
      authMode: mode,
      authBadge: authBadge(mode),
      keyUrl: auth.keyUrl,
      keyUrlLabel: auth.keyUrlLabel,
      oauthNote: auth.oauthNote,
      fields: auth.fields.map((field) => ({
        envBase: field.envBase,
        label: field.label,
        input: field.input,
        required: field.required,
        help: field.help,
      })),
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
  const configured = await credentialPresent(ctx.db, ctx.workspaceId, envVarName);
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
  const configured = await credentialPresent(ctx.db, ctx.workspaceId, envVarName);
  const status = input.status === 'error' ? 'error' : parseStatus(typeof input.status === 'string' ? input.status : row.status, configured);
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
  const row = await ctx.db.prepare('SELECT * FROM provider_instances WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).first<ProviderInstanceRow>();
  if (!row) throw new ApiError(404, 'instance_not_found', 'Provider account not found.');
  const adapter = getProviderAdapter(row.provider);
  const names = instanceFieldNames(row.provider, row.env_var_name, adapter?.envBase ?? row.env_var_name);
  await deleteVaultSecrets(ctx.db, ctx.workspaceId, names);
  await ctx.db.prepare('DELETE FROM provider_instances WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).run();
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
      : row.provider === 'composio' && input.discoveredChannels === undefined && !mockMode()
        ? await (async () => {
            const secret = await resolveCredential(ctx.db, ctx.workspaceId, row.env_var_name);
            if (!secret) return [];
            const suffix = envSuffix(row.env_var_name, 'COMPOSIO_API_KEY');
            const userId = await resolveCredential(ctx.db, ctx.workspaceId, fieldEnvName('COMPOSIO_USER_ID', suffix));
            const auth = await checkComposioAuth(
              jsonRequest,
              {
                [row.env_var_name]: secret,
                ...(userId ? { [fieldEnvName('COMPOSIO_USER_ID', suffix)]: userId } : {}),
              },
              suffix,
            );
            return auth.discoveredChannels;
          })()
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

async function loadRow(db: D1Database, workspaceId: string, id: string) {
  const row = await db.prepare('SELECT * FROM provider_instances WHERE workspace_id=? AND id=?').bind(workspaceId, id).first<ProviderInstanceRow>();
  if (!row) throw new ApiError(404, 'instance_not_found', 'Provider account not found.');
  return row;
}

async function persistAccount(
  db: D1Database,
  workspaceId: string,
  id: string,
  patch: {
    status: AccountStatus;
    statusMessage: string;
    discovered: DiscoveredChannel[];
    channels: string[];
    quota: AccountQuota;
    lastTestedAt: string | null;
  },
) {
  await db
    .prepare(
      'UPDATE provider_instances SET status=?, status_message=?, discovered_channels_json=?, channels_json=?, quota_json=?, last_tested_at=?, updated_at=? WHERE workspace_id=? AND id=?',
    )
    .bind(
      patch.status,
      patch.statusMessage,
      JSON.stringify(patch.discovered),
      JSON.stringify(patch.channels),
      JSON.stringify(patch.quota),
      patch.lastTestedAt,
      new Date().toISOString(),
      workspaceId,
      id,
    )
    .run();
}

function discoverForTest(provider: string, accountId: string, envVarName: string): DiscoveredChannel[] {
  const adapter = getProviderAdapter(provider);
  if (!adapter) return [];
  return adapter.discoverChannels({
    accountId,
    envVarName,
    mock: mockMode(),
  });
}

export async function applyTestResult(
  db: D1Database,
  workspaceId: string,
  row: ProviderInstanceRow,
  secret: string | undefined,
) {
  const now = new Date().toISOString();
  if (!secret?.trim()) {
    await persistAccount(db, workspaceId, row.id, {
      status: 'missing_env',
      statusMessage: 'No key saved for this account yet.',
      discovered: [],
      channels: serializeInstance(row).channels,
      quota: parseQuota(row.provider, row.quota_json, 0),
      lastTestedAt: now,
    });
    return { status: 'missing_env' as AccountStatus, discovered: [] as DiscoveredChannel[] };
  }
  if (mockMode() && invalidMockSecret(secret)) {
    await persistAccount(db, workspaceId, row.id, {
      status: 'invalid_key',
      statusMessage: 'The provider rejected this key.',
      discovered: [],
      channels: serializeInstance(row).channels,
      quota: parseQuota(row.provider, row.quota_json, 0),
      lastTestedAt: now,
    });
    return { status: 'invalid_key' as AccountStatus, discovered: [] as DiscoveredChannel[] };
  }
  if (row.provider === 'composio' && !mockMode()) {
    const suffix = envSuffix(row.env_var_name, 'COMPOSIO_API_KEY');
    const userId = await resolveCredential(db, workspaceId, fieldEnvName('COMPOSIO_USER_ID', suffix));
    const auth = await checkComposioAuth(
      jsonRequest,
      {
        [row.env_var_name]: secret.trim(),
        ...(userId ? { [fieldEnvName('COMPOSIO_USER_ID', suffix)]: userId } : {}),
      },
      suffix,
    );
    const channels = auth.discoveredChannels.length
      ? auth.discoveredChannels.map((c) => c.id)
      : serializeInstance(row).channels;
    const quota = parseQuota(row.provider, row.quota_json, auth.discoveredChannels.length);
    quota.channelsUsed = auth.discoveredChannels.length;
    await persistAccount(db, workspaceId, row.id, {
      status: auth.status,
      statusMessage: auth.ok ? '' : auth.message,
      discovered: auth.discoveredChannels,
      channels,
      quota,
      lastTestedAt: now,
    });
    if (auth.ok && row.brand_id && auth.discoveredChannels.length) {
      try {
        await mapDiscoveredRoutes(db, workspaceId, row.brand_id, row.id, auth.discoveredChannels.map((c) => c.id));
      } catch {
        // brand_routes may not exist yet
      }
    }
    return { status: auth.status, discovered: auth.discoveredChannels };
  }
  const discovered = discoverForTest(row.provider, row.id, row.env_var_name);
  const channels = discovered.length ? discovered.map((c) => c.id) : serializeInstance(row).channels;
  const quota = parseQuota(row.provider, row.quota_json, discovered.length);
  quota.channelsUsed = discovered.length;
  await persistAccount(db, workspaceId, row.id, {
    status: 'connected',
    statusMessage: '',
    discovered,
    channels,
    quota,
    lastTestedAt: now,
  });
  if (row.brand_id && discovered.length) {
    try {
      await mapDiscoveredRoutes(db, workspaceId, row.brand_id, row.id, discovered.map((c) => c.id));
    } catch {
      // brand_routes may not exist yet
    }
  }
  return { status: 'connected' as AccountStatus, discovered };
}

export async function connectProviderInstance(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureProviderInstancesTable(ctx.db);
  const row = await loadRow(ctx.db, ctx.workspaceId, id);
  const input = (await readInput(request)) as Record<string, unknown>;
  const fields = input.fields && typeof input.fields === 'object' && !Array.isArray(input.fields)
    ? (input.fields as Record<string, unknown>)
    : {};
  const adapter = getProviderAdapter(row.provider);
  const envBase = adapter?.envBase ?? row.env_var_name;
  const suffix = envSuffix(row.env_var_name, envBase);
  const auth = providerAuth(row.provider, envBase);
  const stored: string[] = [];
  let primarySecret = '';
  for (const field of auth.fields) {
    const key = field.envBase;
    const named = fields[key] ?? fields[fieldEnvName(key, suffix)] ?? fields[row.env_var_name];
    if (typeof named !== 'string' || !named.trim()) {
      if (field.required && field.envBase === envBase) {
        throw new ApiError(400, 'empty_secret', 'Paste a key for ' + field.label + '.');
      }
      continue;
    }
    const envVarName = fieldEnvName(field.envBase, suffix);
    await writeVaultSecret(ctx.db, ctx.workspaceId, envVarName, named);
    stored.push(envVarName);
    if (envVarName === row.env_var_name) primarySecret = named.trim();
  }
  if (!stored.length) throw new ApiError(400, 'empty_secret', 'Paste a key to connect this account.');
  const tested = await applyTestResult(ctx.db, ctx.workspaceId, row, primarySecret || 'connected');
  return respond({
    ...payload(await rows(ctx.db, ctx.workspaceId)),
    connectedId: id,
    status: tested.status,
    discovered: tested.discovered,
  });
}

export async function testProviderInstance(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureProviderInstancesTable(ctx.db);
  const row = await loadRow(ctx.db, ctx.workspaceId, id);
  const secret = await resolveCredential(ctx.db, ctx.workspaceId, row.env_var_name);
  const tested = await applyTestResult(ctx.db, ctx.workspaceId, row, secret);
  return respond({
    ...payload(await rows(ctx.db, ctx.workspaceId)),
    testedId: id,
    status: tested.status,
    discovered: tested.discovered,
  });
}

export async function disconnectProviderInstance(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureProviderInstancesTable(ctx.db);
  const row = await loadRow(ctx.db, ctx.workspaceId, id);
  const adapter = getProviderAdapter(row.provider);
  const names = instanceFieldNames(row.provider, row.env_var_name, adapter?.envBase ?? row.env_var_name);
  await deleteVaultSecrets(ctx.db, ctx.workspaceId, names);
  await persistAccount(ctx.db, ctx.workspaceId, id, {
    status: 'disconnected',
    statusMessage: 'Disconnected. Keys were removed from this device.',
    discovered: [],
    channels: serializeInstance(row).channels,
    quota: parseQuota(row.provider, row.quota_json, 0),
    lastTestedAt: row.last_tested_at ?? null,
  });
  return respond({ ...payload(await rows(ctx.db, ctx.workspaceId)), disconnectedId: id });
}

export async function storeOauthToken(db: D1Database, workspaceId: string, instanceId: string, envBase: string, token: string) {
  const row = await loadRow(db, workspaceId, instanceId);
  const adapter = getProviderAdapter(row.provider);
  const suffix = envSuffix(row.env_var_name, adapter?.envBase ?? envBase);
  await writeVaultSecret(db, workspaceId, fieldEnvName(envBase, suffix), token);
  return applyTestResult(db, workspaceId, row, token);
}

export async function loadInstances(db: D1Database, workspaceId: string) {
  await ensureProviderInstancesTable(db);
  return rows(db, workspaceId);
}
