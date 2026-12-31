// Connectors already configured on this Mac: list, import on click, read channels, undo.
// Listing and channel lookups never store a credential. Import only ever adds rows, in
// credential names nothing else uses, so existing accounts, brands and routes are untouched.
import { channelCatalog } from '../channels';
import { envSuffix, fieldEnvName, instanceFieldNames, providerAuth } from '../credential-fields';
import {
  detectionSourceNames,
  type DetectionSourceKind,
  type LocalChannel,
  type LocalChannelsResponse,
  type LocalDetection,
  type LocalDetectionsResponse,
  type LocalImportResponse,
} from '../local-connector-detect';
import { defaultQuotaFor } from '../orchestration';
import { defaultEnvVarName, providerDefinition } from '../provider-instances';
import { connectionReaders } from './connection-readers';
import { ApiError, context, respond } from './context';
import { withVault } from './credential-overlay';
import { envConfigured, envBinding } from './credential-resolver';
import { ensureCredentialVault, listVaultHints, loadVaultSecrets, vaultInsertStatement } from './credential-store';
import { readInput } from './drafts';
import { bridgeCredentials, bridgeDetections } from './local-bridge';
import { ensureProviderInstancesTable, type ProviderInstanceRow } from './provider-instances';
import { discoverZernioInstanceChannels } from './zernio/discover';

type ImportRow = {
  detection_id: string;
  instance_id: string;
  env_var_name: string;
};
type ImportedRow = ImportRow & Pick<ProviderInstanceRow, 'provider' | 'label' | 'discovered_channels_json'>;

const READERS: Record<string, keyof typeof connectionReaders> = {
  typefully: 'typefully',
  postly: 'postly',
  postiz: 'postiz',
  composio: 'composio',
  buffer: 'buffer',
  metricool: 'metricool',
  gumroad: 'gumroad',
  luma: 'luma',
  myskool: 'skool',
};

async function ensureImportsTable(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS local_connector_imports (
        workspace_id text NOT NULL,
        detection_id text NOT NULL,
        instance_id text NOT NULL,
        env_var_name text NOT NULL,
        created_at text NOT NULL,
        PRIMARY KEY (workspace_id, detection_id)
      )`,
    )
    .run();
}

/** Imports whose provider account still exists. Accounts removed elsewhere stop counting as imported. */
async function importedRows(db: D1Database, workspaceId: string): Promise<ImportedRow[]> {
  await ensureProviderInstancesTable(db);
  await ensureImportsTable(db);
  const result = await db
    .prepare(
      `SELECT i.detection_id, i.instance_id, i.env_var_name, p.provider, p.label, p.discovered_channels_json
       FROM local_connector_imports i
       JOIN provider_instances p ON p.workspace_id=i.workspace_id AND p.id=i.instance_id
       WHERE i.workspace_id=?`,
    )
    .bind(workspaceId)
    .all<ImportedRow>();
  return result.results;
}

function slotNames(provider: string, envVarName: string): string[] {
  return instanceFieldNames(provider, envVarName, providerDefinition(provider)?.envBase ?? envVarName);
}

function missingRequired(provider: string, envVarName: string, has: (name: string) => boolean): string[] {
  const envBase = providerDefinition(provider)?.envBase ?? envVarName;
  const suffix = envSuffix(envVarName, envBase);
  return providerAuth(provider, envBase)
    .fields.filter((field) => field.required)
    .map((field) => fieldEnvName(field.envBase, suffix))
    .filter((name) => !has(name));
}

/** Only rows a provider account returned. "declared" rows are the provider catalog, not this account. */
function storedChannels(raw: string | null | undefined): LocalChannel[] {
  try {
    const rows: unknown = JSON.parse(raw || '[]');
    if (!Array.isArray(rows)) return [];
    return rows.flatMap((row: { id?: unknown; displayName?: unknown; source?: unknown } | null) =>
      row && typeof row.id === 'string' && row.source === 'discovered'
        ? [{ id: row.id, ...(typeof row.displayName === 'string' ? { name: row.displayName } : {}) }]
        : [],
    );
  } catch {
    return [];
  }
}

const canLookUp = (provider: string) => provider === 'zernio' || Object.hasOwn(READERS, provider);

export async function listLocalConnectors(request: Request) {
  const ctx = await context(request);
  const { bridge, items } = await bridgeDetections(request);
  if (bridge !== 'ready') return respond({ bridge, items: [] } satisfies LocalDetectionsResponse);
  const imports = new Map((await importedRows(ctx.db, ctx.workspaceId)).map((row) => [row.detection_id, row]));
  const vaultNames = new Set((await listVaultHints(ctx.db, ctx.workspaceId)).map((row) => row.envVarName));
  // Rebuild every row from known fields so nothing unexpected from the bridge passes through.
  const listed = items.flatMap((item): LocalDetection[] => {
    const { providerId, sourceKind, detectionId } = item;
    if (!providerId || !/^[a-z0-9_]{1,40}$/.test(providerId)) return [];
    if (!sourceKind || !Object.hasOwn(detectionSourceNames, sourceKind)) return [];
    if (detectionId !== providerId + '::' + sourceKind) return [];
    const definition = providerDefinition(providerId);
    const row = imports.get(detectionId);
    return [
      {
        detectionId,
        providerId,
        displayName: definition?.label ?? String(item.displayName ?? providerId).slice(0, 60),
        sourceKind,
        envVarNames: (item.envVarNames ?? []).filter((name) => /^[A-Z][A-Z0-9_]{1,80}$/.test(name)),
        importState: row
          ? 'imported'
          : !item.importable
            ? 'no_credential'
            : definition
              ? 'available'
              : 'not_supported',
        imported: row
          ? {
              instanceId: row.instance_id,
              label: row.label,
              missingEnvVars: missingRequired(
                row.provider,
                row.env_var_name,
                (name) => vaultNames.has(name) || envConfigured(name),
              ),
            }
          : null,
        discoveredChannels: row ? storedChannels(row.discovered_channels_json) : [],
        supportedChannels: definition?.channels ?? [],
        channelLookup: Boolean(row || item.importable) && canLookUp(providerId),
      },
    ];
  });
  return respond({ bridge, items: listed } satisfies LocalDetectionsResponse);
}

async function editor(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  return ctx;
}

async function detectionInput(request: Request) {
  const input = (await readInput(request)) as Record<string, unknown>;
  const detectionId = typeof input.detectionId === 'string' ? input.detectionId : '';
  const [provider, sourceKind, extra] = detectionId.split('::');
  if (!provider || extra !== undefined || !Object.hasOwn(detectionSourceNames, sourceKind ?? ''))
    throw new ApiError(400, 'invalid_detection', 'Choose a detected connector.');
  return { detectionId, provider, sourceKind: sourceKind as DetectionSourceKind };
}

async function providerRows(db: D1Database, workspaceId: string) {
  const result = await db
    .prepare('SELECT * FROM provider_instances WHERE workspace_id=?')
    .bind(workspaceId)
    .all<ProviderInstanceRow>();
  return result.results;
}

/** First credential slot whose names are unused by the vault, the environment and other accounts. */
function freeSlot(provider: string, accounts: ProviderInstanceRow[], vault: Record<string, string>): string {
  const reserved = new Set([
    ...Object.keys(vault),
    ...accounts.flatMap((row) => [row.env_var_name, ...slotNames(row.provider, row.env_var_name)]),
  ]);
  for (let n = 1; n <= accounts.length + Object.keys(vault).length + 50; n++) {
    const name = defaultEnvVarName(provider, n);
    if (slotNames(provider, name).every((field) => !reserved.has(field) && !envConfigured(field))) return name;
  }
  throw new ApiError(409, 'no_free_slot', 'Too many accounts for this provider.');
}

export async function importLocalConnector(request: Request) {
  const ctx = await editor(request);
  const { detectionId, provider, sourceKind } = await detectionInput(request);
  const definition = providerDefinition(provider);
  if (!definition)
    throw new ApiError(400, 'not_supported', 'Open Publisher has no account type for this provider.');
  await ensureCredentialVault(ctx.db);

  const reply = (
    outcome: LocalImportResponse['outcome'],
    account: { id: string; label: string; env_var_name: string },
    names: Iterable<string>,
  ) => {
    const present = new Set(names);
    return respond(
      {
        outcome,
        detectionId,
        instanceId: account.id,
        label: account.label,
        missingEnvVars: missingRequired(
          provider,
          account.env_var_name,
          (name) => present.has(name) || envConfigured(name),
        ),
      } satisfies LocalImportResponse,
      outcome === 'imported' ? 201 : 200,
    );
  };
  const existingImport = async () => {
    const row = (await importedRows(ctx.db, ctx.workspaceId)).find((item) => item.detection_id === detectionId);
    if (!row) return null;
    const names = (await listVaultHints(ctx.db, ctx.workspaceId)).map((item) => item.envVarName);
    return reply('already_imported', { id: row.instance_id, label: row.label, env_var_name: row.env_var_name }, names);
  };

  const before = await existingImport();
  if (before) return before;
  const credentials = await bridgeCredentials(request, detectionId);
  const secret = credentials[definition.envBase]?.trim();
  if (!secret)
    throw new ApiError(409, 'no_credential', 'No importable credential was found for this connector.');
  if (Object.values(credentials).some((value) => value.length > 4000))
    throw new ApiError(400, 'secret_too_long', 'That key is too long.');

  // A concurrent import can take the same slot or detection. The batch then fails as a whole.
  for (let attempt = 0; attempt < 3; attempt++) {
    const accounts = await providerRows(ctx.db, ctx.workspaceId);
    const vault = await loadVaultSecrets(ctx.db, ctx.workspaceId);
    const same = accounts.find(
      (row) => row.provider === provider && (vault[row.env_var_name] || envBinding(row.env_var_name)) === secret,
    );
    if (same) return reply('already_connected', same, Object.keys(vault));

    const envVarName = freeSlot(provider, accounts, vault);
    const suffix = envSuffix(envVarName, definition.envBase);
    const stored = providerAuth(provider, definition.envBase).fields.flatMap((field) => {
      const value = credentials[field.envBase]?.trim();
      return value ? [{ name: fieldEnvName(field.envBase, suffix), value }] : [];
    });
    const id = crypto.randomUUID();
    const label = definition.label + ' · ' + detectionSourceNames[sourceKind];
    const now = new Date().toISOString();
    const position = Math.max(0, ...accounts.filter((row) => row.provider === provider).map((row) => row.position)) + 1;
    const names = new Set(stored.map((item) => item.name));
    const missing = missingRequired(provider, envVarName, (name) => names.has(name));
    const statements = [
      ctx.db
        .prepare('DELETE FROM local_connector_imports WHERE workspace_id=? AND detection_id=? AND NOT EXISTS (SELECT 1 FROM provider_instances p WHERE p.workspace_id=local_connector_imports.workspace_id AND p.id=local_connector_imports.instance_id)')
        .bind(ctx.workspaceId, detectionId),
      ctx.db
        .prepare('INSERT INTO local_connector_imports (workspace_id, detection_id, instance_id, env_var_name, created_at) VALUES (?,?,?,?,?)')
        .bind(ctx.workspaceId, detectionId, id, envVarName, now),
      ...(await Promise.all(stored.map((item) => vaultInsertStatement(ctx.db, ctx.workspaceId, item.name, item.value)))),
      ctx.db
        .prepare(
          'INSERT INTO provider_instances (id, workspace_id, provider, label, env_var_name, channels_json, position, created_at, updated_at, brand_id, status, status_message, quota_json, discovered_channels_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        )
        .bind(
          id,
          ctx.workspaceId,
          provider,
          label,
          envVarName,
          JSON.stringify(definition.channels),
          position,
          now,
          now,
          null,
          missing.length ? 'missing_env' : 'connected',
          '',
          JSON.stringify(defaultQuotaFor(provider, 0, 0)),
          '[]',
        ),
    ];
    try {
      await ctx.db.batch(statements);
      return reply('imported', { id, label, env_var_name: envVarName }, names);
    } catch {
      const winner = await existingImport();
      if (winner) return winner;
    }
  }
  throw new ApiError(409, 'import_conflict', 'Could not import this connector. Try again.');
}

/** Removes one account created by import, plus the vault names reserved for it. */
export async function undoLocalImport(request: Request, instanceId: string) {
  const ctx = await editor(request);
  await ensureCredentialVault(ctx.db);
  const row = (await importedRows(ctx.db, ctx.workspaceId)).find((item) => item.instance_id === instanceId);
  if (!row) throw new ApiError(404, 'import_not_found', 'This account was not created by a local import.');
  // Another account may have been pointed at the same credential since. Keep what it uses.
  const usedElsewhere = new Set(
    (await providerRows(ctx.db, ctx.workspaceId))
      .filter((account) => account.id !== instanceId)
      .flatMap((account) => [account.env_var_name, ...slotNames(account.provider, account.env_var_name)]),
  );
  const names = slotNames(row.provider, row.env_var_name).filter((name) => !usedElsewhere.has(name));
  await ctx.db.batch([
    ...names.map((name) =>
      ctx.db.prepare('DELETE FROM credential_vault WHERE workspace_id=? AND env_var_name=?').bind(ctx.workspaceId, name),
    ),
    ctx.db.prepare('DELETE FROM provider_instances WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, instanceId),
    ctx.db
      .prepare('DELETE FROM local_connector_imports WHERE workspace_id=? AND instance_id=?')
      .bind(ctx.workspaceId, instanceId),
  ]);
  return respond({ removed: true, instanceId, detectionId: row.detection_id });
}

const simplify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const CHANNEL_IDS = new Map(channelCatalog.map((item) => [simplify(item.id), item.id]));
const CHANNEL_ALIASES: Record<string, string> = {
  twitter: 'X',
  googlebusiness: 'GoogleBusinessProfile',
  googlemybusiness: 'GoogleBusinessProfile',
  gmb: 'GoogleBusinessProfile',
  linkedinpage: 'LinkedIn',
  instagramstandalone: 'Instagram',
};
function canonicalChannel(raw: string): string {
  const key = simplify(raw);
  return CHANNEL_ALIASES[key] ?? CHANNEL_IDS.get(key) ?? raw;
}

type Lookup = { state: LocalChannelsResponse['state']; channels: LocalChannel[] };

/** Read-only account lookup with exactly these credentials, never the app's own. */
async function lookUpChannels(provider: string, credentials: Record<string, string>): Promise<Lookup> {
  const envBase = providerDefinition(provider)?.envBase ?? '';
  // Blank the provider's other fields so a reader cannot mix in another account's ids.
  const blanks = Object.fromEntries(slotNames(provider, envBase).map((name) => [name, '']));
  return withVault({ ...blanks, ...credentials }, async (): Promise<Lookup> => {
    if (provider === 'zernio') {
      try {
        const rows = await discoverZernioInstanceChannels(envBase, false);
        return { state: 'verified', channels: rows.map((row) => ({ id: row.id, name: row.displayName })) };
      } catch {
        return { state: 'failed', channels: [] };
      }
    }
    const inventory = await connectionReaders[READERS[provider]]();
    if (inventory.state !== 'read_verified')
      return { state: inventory.state === 'read_failed' ? 'failed' : inventory.state, channels: [] };
    const channels = new Map<string, LocalChannel>();
    for (const account of inventory.accounts) {
      if (!account.connected || account.hidden) continue;
      const id = canonicalChannel(account.channel);
      if (!channels.has(id)) channels.set(id, { id, name: account.name });
    }
    return { state: 'verified', channels: [...channels.values()] };
  });
}

export async function readLocalConnectorChannels(request: Request) {
  const ctx = await editor(request);
  const { detectionId, provider } = await detectionInput(request);
  const definition = providerDefinition(provider);
  if (!definition || !canLookUp(provider))
    throw new ApiError(400, 'lookup_not_supported', 'Channels cannot be read for this provider.');
  const row = (await importedRows(ctx.db, ctx.workspaceId)).find((item) => item.detection_id === detectionId);
  let credentials: Record<string, string>;
  if (row) {
    const vault = await loadVaultSecrets(ctx.db, ctx.workspaceId);
    const suffix = envSuffix(row.env_var_name, definition.envBase);
    credentials = Object.fromEntries(
      providerAuth(provider, definition.envBase).fields.flatMap((field) => {
        const value = vault[fieldEnvName(field.envBase, suffix)];
        return value ? [[field.envBase, value]] : [];
      }),
    );
  } else {
    credentials = await bridgeCredentials(request, detectionId);
  }
  if (!credentials[definition.envBase])
    throw new ApiError(409, 'no_credential', 'No credential is available for this connector.');

  const { state, channels } = await lookUpChannels(provider, credentials);
  if (row && state === 'verified') {
    const usable = channels.map((item) => item.id).filter((id) => definition.channels.includes(id));
    await ctx.db
      .prepare('UPDATE provider_instances SET discovered_channels_json=?, channels_json=?, updated_at=? WHERE workspace_id=? AND id=?')
      .bind(
        JSON.stringify(
          channels.map((item) => ({ id: item.id, nativeId: item.id, displayName: item.name, source: 'discovered' })),
        ),
        JSON.stringify(usable.length ? usable : definition.channels),
        new Date().toISOString(),
        ctx.workspaceId,
        row.instance_id,
      )
      .run();
  }
  return respond({ detectionId, state, channels } satisfies LocalChannelsResponse);
}
