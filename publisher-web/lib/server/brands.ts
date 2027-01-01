// Brands sit on top of provider instances.
// Brand = name, handle, logo, timezone, and a per-network mapping to one provider instance.
// Publish resolution: draft -> brand -> network (channel) -> instance -> provider.
// Guard: a draft can never resolve to an account mapped to another brand.
// Stores env var NAMES only.
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import { channelCatalog } from '../channels';
import { defaultEnvVarName, routeText } from '../provider-instances';
import {
  summarizeBrandConnections,
  type EnrichedBrandRoute,
} from '../brand-connections';
import { pickRoute, routeReceipt, toRouteAccount } from '../orchestration';
import { ensureProviderInstancesTable, loadInstances } from './provider-instances';

export type Brand = {
  id: string;
  name: string;
  handle: string;
  logo: string;
  timezone: string;
  routes: EnrichedBrandRoute[];
  connectedCount: number;
  mappedCount: number;
  connectedAccounts: number;
  totalAccounts: number;
};

type BrandRow = { id: string; name: string; handle: string; logo: string; timezone: string };

const channelIds = new Set(channelCatalog.map((c) => c.id));

async function ensureTables(db: D1Database) {
  await ensureProviderInstancesTable(db);
  const cols = await db.prepare('PRAGMA table_info(provider_instances)').all<{ name: string }>();
  if (!cols.results.some((c) => c.name === 'brand_id')) {
    try {
      await db.prepare('ALTER TABLE provider_instances ADD COLUMN brand_id text').run();
    } catch (error) {
      const current = await db.prepare('PRAGMA table_info(provider_instances)').all<{ name: string }>();
      if (!current.results.some((c) => c.name === 'brand_id')) throw error;
    }
  }
  await db.prepare(`CREATE TABLE IF NOT EXISTS brands (
    id text PRIMARY KEY NOT NULL,
    workspace_id text NOT NULL,
    name text NOT NULL,
    handle text NOT NULL DEFAULT '',
    logo text NOT NULL DEFAULT '',
    timezone text NOT NULL DEFAULT 'America/Lima',
    created_at text NOT NULL,
    UNIQUE (workspace_id, name)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS brand_routes (
    workspace_id text NOT NULL,
    brand_id text NOT NULL,
    channel_id text NOT NULL,
    instance_id text NOT NULL,
    note text NOT NULL DEFAULT '',
    PRIMARY KEY (workspace_id, brand_id, channel_id)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS draft_brands (
    workspace_id text NOT NULL,
    draft_id text NOT NULL,
    brand_id text NOT NULL,
    updated_at text NOT NULL,
    PRIMARY KEY (workspace_id, draft_id)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS publication_resolutions (
    id text PRIMARY KEY NOT NULL,
    workspace_id text NOT NULL,
    draft_id text NOT NULL,
    brand_id text NOT NULL,
    channel_id text NOT NULL,
    provider text NOT NULL,
    instance_id text NOT NULL,
    account_label text NOT NULL,
    env_var_name text NOT NULL,
    created_at text NOT NULL
  )`).run();
}

async function ensureInstance(db: D1Database, workspaceId: string, provider: string, label: string, envVarName: string, channels: string[], brandId: string | null) {
  const found = await db.prepare('SELECT id FROM provider_instances WHERE workspace_id=? AND provider=? AND label=?').bind(workspaceId, provider, label).first<{ id: string }>();
  if (found) return found.id;
  const pos = await db.prepare('SELECT MAX(position) AS m FROM provider_instances WHERE workspace_id=? AND provider=?').bind(workspaceId, provider).first<{ m: number | null }>();
  const position = (pos?.m ?? 0) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  // Multiple composer components request brands together on a fresh workspace.
  await db.prepare('INSERT INTO provider_instances (id, workspace_id, provider, label, env_var_name, channels_json, position, created_at, updated_at, brand_id) SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM provider_instances WHERE workspace_id=? AND provider=? AND label=?)')
    .bind(id, workspaceId, provider, label, envVarName || defaultEnvVarName(provider, position), JSON.stringify(channels), position, now, now, brandId, workspaceId, provider, label)
    .run();
  const stored = await db.prepare('SELECT id FROM provider_instances WHERE workspace_id=? AND provider=? AND label=?').bind(workspaceId, provider, label).first<{ id: string }>();
  if (!stored) throw new Error('Could not initialize provider account.');
  return stored.id;
}

async function ensureBrand(db: D1Database, workspaceId: string, name: string, handle: string) {
  const found = await db.prepare('SELECT id FROM brands WHERE workspace_id=? AND name=?').bind(workspaceId, name).first<{ id: string }>();
  if (found) return found.id;
  const id = crypto.randomUUID();
  await db.prepare("INSERT INTO brands (id, workspace_id, name, handle, logo, timezone, created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(workspace_id, name) DO NOTHING")
    .bind(id, workspaceId, name, handle, '', 'America/Lima', new Date().toISOString()).run();
  const stored = await db.prepare('SELECT id FROM brands WHERE workspace_id=? AND name=?').bind(workspaceId, name).first<{ id: string }>();
  if (!stored) throw new Error('Could not initialize brand.');
  return stored.id;
}

async function mapRoute(db: D1Database, workspaceId: string, brandId: string, channel: string, instanceId: string, note = '') {
  await db.prepare('INSERT INTO brand_routes (workspace_id, brand_id, channel_id, instance_id, note) VALUES (?,?,?,?,?) ON CONFLICT(workspace_id, brand_id, channel_id) DO NOTHING')
    .bind(workspaceId, brandId, channel, instanceId, note).run();
}

// Seeds TheVeller and DistilledBrew once per workspace. Idempotent.
async function seedBrands(db: D1Database, workspaceId: string) {
  const distilled = await ensureBrand(db, workspaceId, 'DistilledBrew', '@distilledbrew');
  const veller = await ensureBrand(db, workspaceId, 'TheVeller', '@theveller');
  // Run 28 brand model B: Typefully instances are named "default" (TheVeller) and "distilledbrew" (DistilledBrew).
  await db.prepare("UPDATE provider_instances SET label='distilledbrew' WHERE workspace_id=? AND provider='typefully' AND label='DistilledBrew' AND env_var_name='TYPEFULLY_API_KEY_DISTILLEDBREW'").bind(workspaceId).run();
  await db.prepare("UPDATE provider_instances SET label='default' WHERE workspace_id=? AND provider='typefully' AND label='TheVeller' AND env_var_name='TYPEFULLY_API_KEY'").bind(workspaceId).run();
  const tfDistilled = await ensureInstance(db, workspaceId, 'typefully', 'distilledbrew', 'TYPEFULLY_API_KEY_DISTILLEDBREW', ['X', 'Threads', 'Bluesky', 'Mastodon'], distilled);
  const postlyDistilled = await ensureInstance(db, workspaceId, 'postly', 'DistilledBrew', 'POSTLY_API_KEY_DISTILLEDBREW', ['LinkedIn', 'TikTok', 'YouTube', 'Instagram'], distilled);
  const postizDistilled = await ensureInstance(db, workspaceId, 'postiz', 'DistilledBrew', 'POSTIZ_API_KEY_DISTILLEDBREW', ['Lemmy'], distilled);
  for (const c of ['X', 'Threads', 'Bluesky', 'Mastodon']) await mapRoute(db, workspaceId, distilled, c, tfDistilled);
  for (const c of ['LinkedIn', 'TikTok', 'YouTube', 'Instagram']) await mapRoute(db, workspaceId, distilled, c, postlyDistilled);
  await mapRoute(db, workspaceId, distilled, 'Lemmy', postizDistilled);
  const daily = await ensureInstance(db, workspaceId, 'native_dailydev', 'DistilledBrew', 'DAILY_DEV_TOKEN_DISTILLEDBREW', ['dailydev'], distilled);
  await mapRoute(db, workspaceId, distilled, 'dailydev', daily, 'daily.dev squad: Crafter Station');
  const tfVeller = await ensureInstance(db, workspaceId, 'typefully', 'default', 'TYPEFULLY_API_KEY', ['X', 'Threads', 'Bluesky', 'Mastodon', 'LinkedIn'], veller);
  const postlyVeller = await ensureInstance(db, workspaceId, 'postly', 'TheVeller', 'POSTLY_API_KEY', ['LinkedIn', 'TikTok', 'YouTube', 'Instagram', 'Facebook'], veller);
  for (const c of ['X', 'Threads', 'Bluesky', 'Mastodon']) await mapRoute(db, workspaceId, veller, c, tfVeller);
  // TheVeller Facebook -> Postly confirmed by Ignacio on 2026-12-30.
  for (const c of ['LinkedIn', 'TikTok', 'YouTube', 'Instagram', 'Facebook']) await mapRoute(db, workspaceId, veller, c, postlyVeller);
}

export async function listBrands(db: D1Database, workspaceId: string): Promise<Brand[]> {
  const brands = await db.prepare('SELECT id, name, handle, logo, timezone FROM brands WHERE workspace_id=? ORDER BY name').bind(workspaceId).all<BrandRow>();
  const instances = await loadInstances(db, workspaceId);
  const routes = await db.prepare('SELECT brand_id, channel_id, instance_id, note FROM brand_routes WHERE workspace_id=?').bind(workspaceId).all<{ brand_id: string; channel_id: string; instance_id: string; note: string }>();
  return brands.results.map((b) => {
    const rawRoutes = routes.results
      .filter((r) => r.brand_id === b.id)
      .map((r) => ({ channel: r.channel_id, instanceId: r.instance_id, note: r.note }));
    return {
      ...b,
      ...summarizeBrandConnections(b.id, b.name, rawRoutes, instances),
    };
  });
}

async function ready(db: D1Database, workspaceId: string) {
  await ensureTables(db);
  await db.prepare('CREATE TABLE IF NOT EXISTS brand_seeds (workspace_id text PRIMARY KEY)').run();
  if (!(await db.prepare('SELECT 1 FROM brand_seeds WHERE workspace_id=?').bind(workspaceId).first())) {
    if (!(await db.prepare('SELECT 1 FROM brands WHERE workspace_id=?').bind(workspaceId).first()))
      await seedBrands(db, workspaceId);
    await db.prepare('INSERT OR IGNORE INTO brand_seeds VALUES (?)').bind(workspaceId).run();
  }
  await ensureCrafterStation(db, workspaceId);
}

// Add Crafter Station once, including to workspaces seeded before it existed.
// It starts without routes so it never publishes through another brand's accounts.
async function ensureCrafterStation(db: D1Database, workspaceId: string) {
  await db.prepare('CREATE TABLE IF NOT EXISTS brand_seed_extensions (workspace_id text NOT NULL, name text NOT NULL, PRIMARY KEY (workspace_id, name))').run();
  const done = await db.prepare("SELECT 1 FROM brand_seed_extensions WHERE workspace_id=? AND name='crafter-station'").bind(workspaceId).first();
  if (done) return;
  await db.prepare("INSERT OR IGNORE INTO brands (id, workspace_id, name, handle, logo, timezone, created_at) VALUES (?,?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), workspaceId, 'Crafter Station', '', '', 'America/Lima', new Date().toISOString()).run();
  await db.prepare("INSERT OR IGNORE INTO brand_seed_extensions VALUES (?,'crafter-station')").bind(workspaceId).run();
}

export async function validateDraftBrand(db: D1Database, workspaceId: string, role: string | undefined, value: unknown): Promise<string> {
  if (role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ready(db, workspaceId);
  const brand = typeof value === 'string'
    ? await db.prepare('SELECT id FROM brands WHERE workspace_id=? AND id=?').bind(workspaceId, value).first<{ id: string }>()
    : null;
  if (!brand) throw new ApiError(400, 'brand_required', 'Choose an existing brand for this draft.');
  return brand.id;
}

export async function getBrands(request: Request) {
  const ctx = await context(request);
  await ready(ctx.db, ctx.workspaceId);
  await ensureCrafterStation(ctx.db, ctx.workspaceId);
  return respond({ brands: await listBrands(ctx.db, ctx.workspaceId) });
}

function text(value: unknown, max: number, fallback = '') {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'string' || value.trim().length > max) throw new ApiError(400, 'invalid_brand_field', 'Brand fields must be text up to ' + max + ' characters.');
  return value.trim();
}

export async function createBrand(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ready(ctx.db, ctx.workspaceId);
  await ensureCrafterStation(ctx.db, ctx.workspaceId);
  const raw = await readInput(request);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ApiError(400, 'invalid_brand_input', 'Send a JSON object with a brand name.');
  }
  const input = raw as Record<string, unknown>;
  const name = text(input.name, 60);
  if (!name) throw new ApiError(400, 'invalid_brand_name', 'Brand name is required.');
  const existing = await ctx.db
    .prepare('SELECT id FROM brands WHERE workspace_id=? AND LOWER(name)=LOWER(?)')
    .bind(ctx.workspaceId, name)
    .first<{ id: string }>();
  if (existing) throw new ApiError(409, 'brand_exists', 'A brand with this name already exists.');
  const id = crypto.randomUUID();
  const handle = text(input.handle, 60);
  const logo = text(input.logo, 300);
  const timezone = text(input.timezone, 60, 'America/Lima') || 'America/Lima';
  try {
    await ctx.db.prepare('INSERT INTO brands (id, workspace_id, name, handle, logo, timezone, created_at) VALUES (?,?,?,?,?,?,?)')
      .bind(id, ctx.workspaceId, name, handle, logo, timezone, new Date().toISOString()).run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/UNIQUE constraint failed/i.test(message)) {
      throw new ApiError(409, 'brand_exists', 'A brand with this name already exists.');
    }
    throw error;
  }
  return respond({ brands: await listBrands(ctx.db, ctx.workspaceId), createdId: id }, 201);
}

export async function updateBrand(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ready(ctx.db, ctx.workspaceId);
  const row = await ctx.db.prepare('SELECT id, name, handle, logo, timezone FROM brands WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).first<BrandRow>();
  if (!row) throw new ApiError(404, 'brand_not_found', 'Brand not found.');
  const input = (await readInput(request)) as Record<string, unknown>;
  await ctx.db.prepare('UPDATE brands SET name=?, handle=?, logo=?, timezone=? WHERE workspace_id=? AND id=?')
    .bind(text(input.name, 60, row.name) || row.name, text(input.handle, 60, row.handle), text(input.logo, 300, row.logo), text(input.timezone, 60, row.timezone) || row.timezone, ctx.workspaceId, id).run();
  return respond({ brands: await listBrands(ctx.db, ctx.workspaceId) });
}

// Map a network (channel) of a brand to one provider instance. The instance is then owned by that brand.
export async function setBrandRoute(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ready(ctx.db, ctx.workspaceId);
  const input = (await readInput(request)) as Record<string, unknown>;
  const channel = typeof input.channel === 'string' ? input.channel : '';
  const instanceId = typeof input.instanceId === 'string' ? input.instanceId : '';
  if (!channelIds.has(channel)) throw new ApiError(400, 'unknown_channel', 'Unknown channel id.');
  const brand = await ctx.db.prepare('SELECT id FROM brands WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).first<{ id: string }>();
  if (!brand) throw new ApiError(404, 'brand_not_found', 'Brand not found.');
  if (!instanceId) {
    await ctx.db.prepare('DELETE FROM brand_routes WHERE workspace_id=? AND brand_id=? AND channel_id=?').bind(ctx.workspaceId, id, channel).run();
    return respond({ brands: await listBrands(ctx.db, ctx.workspaceId) });
  }
  const owner = await ctx.db.prepare('SELECT brand_id FROM provider_instances WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, instanceId).first<{ brand_id: string | null }>();
  if (!owner) throw new ApiError(404, 'instance_not_found', 'Provider account not found.');
  if (owner.brand_id && owner.brand_id !== id) throw new ApiError(409, 'instance_belongs_to_other_brand', 'That provider account belongs to another brand.');
  const usedElsewhere = await ctx.db.prepare('SELECT brand_id FROM brand_routes WHERE workspace_id=? AND instance_id=? AND brand_id<>? LIMIT 1').bind(ctx.workspaceId, instanceId, id).first<{ brand_id: string }>();
  if (usedElsewhere) throw new ApiError(409, 'instance_belongs_to_other_brand', 'That provider account is mapped to another brand.');
  await ctx.db.prepare('UPDATE provider_instances SET brand_id=? WHERE workspace_id=? AND id=?').bind(id, ctx.workspaceId, instanceId).run();
  await ctx.db.prepare('INSERT INTO brand_routes (workspace_id, brand_id, channel_id, instance_id, note) VALUES (?,?,?,?,?) ON CONFLICT(workspace_id, brand_id, channel_id) DO UPDATE SET instance_id=excluded.instance_id, note=excluded.note')
    .bind(ctx.workspaceId, id, channel, instanceId, text(input.note, 120)).run();
  return respond({ brands: await listBrands(ctx.db, ctx.workspaceId) });
}

export async function getDraftBrand(request: Request, draftId: string) {
  const ctx = await context(request);
  await ready(ctx.db, ctx.workspaceId);
  const row = await ctx.db.prepare('SELECT brand_id FROM draft_brands WHERE workspace_id=? AND draft_id=?').bind(ctx.workspaceId, draftId).first<{ brand_id: string }>();
  return respond({ draftId, brandId: row?.brand_id ?? null, brandRequired: true });
}

export async function setDraftBrand(request: Request, draftId: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ready(ctx.db, ctx.workspaceId);
  const draft = await ctx.db.prepare('SELECT id FROM drafts WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, draftId).first<{ id: string }>();
  if (!draft) throw new ApiError(404, 'draft_not_found', 'Draft not found.');
  const input = (await readInput(request)) as Record<string, unknown>;
  const brandId = typeof input.brandId === 'string' ? input.brandId : '';
  const brand = await ctx.db.prepare('SELECT id FROM brands WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, brandId).first<{ id: string }>();
  if (!brand) throw new ApiError(400, 'brand_required', 'Choose an existing brand for this draft.');
  await ctx.db.prepare('INSERT INTO draft_brands (workspace_id, draft_id, brand_id, updated_at) VALUES (?,?,?,?) ON CONFLICT(workspace_id, draft_id) DO UPDATE SET brand_id=excluded.brand_id, updated_at=excluded.updated_at')
    .bind(ctx.workspaceId, draftId, brandId, new Date().toISOString()).run();
  return respond({ draftId, brandId, brandRequired: true });
}

// Resolve draft -> brand -> network -> instance -> provider, record the resolution, guard cross-brand accounts.
export async function resolveDraft(request: Request) {
  const ctx = await context(request, true);
  await ready(ctx.db, ctx.workspaceId);
  const input = (await readInput(request)) as Record<string, unknown>;
  const draftId = typeof input.draftId === 'string' ? input.draftId : '';
  const channels = Array.isArray(input.channels) ? input.channels.filter((c): c is string => typeof c === 'string') : [];
  const assigned = await ctx.db.prepare('SELECT brand_id FROM draft_brands WHERE workspace_id=? AND draft_id=?').bind(ctx.workspaceId, draftId).first<{ brand_id: string }>();
  if (!assigned) throw new ApiError(409, 'brand_required', 'This draft has no brand. Choose a brand before publishing.');
  const brands = await listBrands(ctx.db, ctx.workspaceId);
  const brand = brands.find((b) => b.id === assigned.brand_id);
  if (!brand) throw new ApiError(409, 'brand_required', 'The brand of this draft no longer exists.');
  const owners = await ctx.db.prepare('SELECT id, brand_id FROM provider_instances WHERE workspace_id=?').bind(ctx.workspaceId).all<{ id: string; brand_id: string | null }>();
  const ownerOf = new Map(owners.results.map((o) => [o.id, o.brand_id]));
  const instances = await loadInstances(ctx.db, ctx.workspaceId);
  const accounts = instances.map(toRouteAccount);
  const resolutions = [];
  const now = new Date().toISOString();
  for (const channel of channels) {
    const mapped = brand.routes.find((r) => r.channel === channel);
    const pick = pickRoute({ brandId: brand.id, channel, preferredAccountId: mapped?.instanceId }, accounts);
    if (!pick) {
      resolutions.push({ channel, resolved: false, reason: brand.name + ' has no account mapped for ' + channel + '. Manual handoff.' });
      continue;
    }
    const owner = ownerOf.get(pick.account.id);
    const mappedElsewhere = brands.some((b) => b.id !== brand.id && b.routes.some((r) => r.instanceId === pick.account.id));
    if ((owner && owner !== brand.id) || mappedElsewhere) {
      resolutions.push({ channel, resolved: false, blocked: true, reason: 'Guard: this route points to another brand\'s account.' });
      continue;
    }
    await ctx.db.prepare('INSERT INTO publication_resolutions (id, workspace_id, draft_id, brand_id, channel_id, provider, instance_id, account_label, env_var_name, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), ctx.workspaceId, draftId, brand.id, channel, pick.account.provider, pick.account.id, pick.account.label, pick.account.envVarName, now).run();
    const receipt = routeReceipt({ brandId: brand.id, channel, preferredAccountId: mapped?.instanceId }, pick);
    resolutions.push({
      channel,
      resolved: true,
      brand: brand.name,
      provider: pick.account.provider,
      providerLabel: pick.account.providerLabel,
      instanceId: pick.account.id,
      accountLabel: pick.account.label,
      envVarName: pick.account.envVarName,
      routeText: routeText(pick.account.providerLabel, brand.name),
      explanation: pick.explanation,
      receipt,
      note: mapped?.note ?? '',
    });
  }
  return respond({ draftId, brandId: brand.id, brand: brand.name, handle: brand.handle, resolutions, recorded: resolutions.filter((r) => r.resolved).length });
}

export async function listResolutions(request: Request) {
  const ctx = await context(request);
  await ready(ctx.db, ctx.workspaceId);
  const draftId = new URL(request.url).searchParams.get('draftId');
  const rows = draftId
    ? await ctx.db.prepare('SELECT * FROM publication_resolutions WHERE workspace_id=? AND draft_id=? ORDER BY created_at DESC LIMIT 200').bind(ctx.workspaceId, draftId).all()
    : await ctx.db.prepare('SELECT * FROM publication_resolutions WHERE workspace_id=? ORDER BY created_at DESC LIMIT 200').bind(ctx.workspaceId).all();
  return respond({ items: rows.results });
}

export { ready as ensureBrands };
