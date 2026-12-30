// Multi-instance provider accounts. Stores labels, env var NAMES and channel ids only.
// Never stores or returns secret values. Dry-run only.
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

export type ProviderInstanceRow = {
  id: string;
  provider: string;
  label: string;
  env_var_name: string;
  channels_json: string;
  position: number;
  created_at: string;
  updated_at: string;
};

const channelIds = new Set(channelCatalog.map((c) => c.id));
const ENV_NAME = /^[A-Z][A-Z0-9_]{1,80}$/;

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
}

function envConfigured(name: string) {
  const value = (env as unknown as Record<string, unknown>)[name];
  return typeof value === 'string' && value.length > 0;
}

export function serializeInstance(row: ProviderInstanceRow): ProviderInstance {
  let channels: string[] = [];
  try {
    const parsed = JSON.parse(row.channels_json);
    if (Array.isArray(parsed)) channels = parsed.filter((c) => typeof c === 'string');
  } catch {
    channels = [];
  }
  return {
    id: row.id,
    provider: row.provider,
    providerLabel: providerDefinition(row.provider)?.label ?? row.provider,
    label: row.label,
    envVarName: row.env_var_name,
    channels,
    position: row.position,
    health: envConfigured(row.env_var_name) ? 'configured' : 'missing_env',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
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

function payload(instances: ProviderInstance[]) {
  return {
    instances,
    channelMap: aggregateChannelMap(instances),
    providers: providerDefinitions,
    dryRunOnly: true,
    liveAllowed: false,
  };
}

export async function listProviderInstances(request: Request) {
  const ctx = await context(request);
  await ensureProviderInstancesTable(ctx.db);
  return respond(payload(await rows(ctx.db, ctx.workspaceId)));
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
  const channels = cleanChannels(input.channels, provider);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await ctx.db
    .prepare('INSERT INTO provider_instances (id, workspace_id, provider, label, env_var_name, channels_json, position, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(id, ctx.workspaceId, provider, label, envVarName, JSON.stringify(channels), position, now, now)
    .run();
  return respond({ ...payload(await rows(ctx.db, ctx.workspaceId)), createdId: id }, 201);
}

export async function updateProviderInstance(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureProviderInstancesTable(ctx.db);
  const row = await ctx.db.prepare('SELECT * FROM provider_instances WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).first<ProviderInstanceRow>();
  if (!row) throw new ApiError(404, 'instance_not_found', 'Provider account not found.');
  const input = (await readInput(request)) as Record<string, unknown>;
  const label = input.label === undefined ? row.label : cleanLabel(input.label);
  const envVarName = cleanEnvName(input.envVarName, row.env_var_name);
  const channels = input.channels === undefined ? serializeInstance(row).channels : cleanChannels(input.channels, row.provider);
  await ctx.db
    .prepare('UPDATE provider_instances SET label=?, env_var_name=?, channels_json=?, updated_at=? WHERE workspace_id=? AND id=?')
    .bind(label, envVarName, JSON.stringify(channels), new Date().toISOString(), ctx.workspaceId, id)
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

export async function loadInstances(db: D1Database, workspaceId: string) {
  await ensureProviderInstancesTable(db);
  return rows(db, workspaceId);
}
