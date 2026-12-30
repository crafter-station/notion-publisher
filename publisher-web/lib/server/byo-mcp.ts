import { env } from 'cloudflare:workers';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import { channelCatalog } from '../channels';

// Bring your own MCP.
// Stores the server URL, the auth header NAME and the NAME of the local env var
// that holds the header value. The value is read on the server only and is never
// stored, returned or logged. Listing tools is read-only: only initialize and
// tools/list are sent. tools/call is never used.

type Row = {
  id: string;
  workspace_id: string;
  name: string;
  url: string;
  auth_header_name: string;
  auth_env_name: string;
  tools_json: string;
  mapping_json: string;
  last_status: string;
  last_listed_at: string | null;
  created_at: string;
};

async function ensureTable(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS byo_mcp_servers (
        id text PRIMARY KEY NOT NULL,
        workspace_id text NOT NULL,
        name text NOT NULL,
        url text NOT NULL,
        auth_header_name text NOT NULL DEFAULT '',
        auth_env_name text NOT NULL DEFAULT '',
        tools_json text NOT NULL DEFAULT '[]',
        mapping_json text NOT NULL DEFAULT '{}',
        last_status text NOT NULL DEFAULT 'not_listed',
        last_listed_at text,
        created_at text NOT NULL
      )`,
    )
    .run();
}

const channelIds = new Set((channelCatalog as readonly { id: string }[]).map((c) => c.id));

function envValue(name: string): string | undefined {
  if (!name) return undefined;
  const value = (env as unknown as Record<string, unknown>)[name];
  return typeof value === 'string' && value ? value : undefined;
}

function serialize(row: Row) {
  const tools = JSON.parse(row.tools_json || '[]') as { name: string; description?: string }[];
  const mapping = JSON.parse(row.mapping_json || '{}') as Record<string, string>;
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    authHeaderName: row.auth_header_name,
    authEnvName: row.auth_env_name,
    authValuePresent: row.auth_env_name ? Boolean(envValue(row.auth_env_name)) : null,
    tools,
    mapping,
    lastStatus: row.last_status,
    lastListedAt: row.last_listed_at,
    writeToolsCalled: false,
  };
}

async function load(db: D1Database, workspaceId: string, id: string) {
  const row = await db
    .prepare('SELECT * FROM byo_mcp_servers WHERE workspace_id=? AND id=?')
    .bind(workspaceId, id)
    .first<Row>();
  if (!row) throw new ApiError(404, 'mcp_not_found', 'MCP server not found.');
  return row;
}

function checkUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ApiError(400, 'invalid_mcp_url', 'Enter a valid MCP server URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new ApiError(400, 'invalid_mcp_url', 'The MCP server URL must use http or https.');
  if (url.username || url.password)
    throw new ApiError(400, 'invalid_mcp_url', 'Do not put credentials in the MCP URL.');
  return url.toString();
}

const headerNamePattern = /^[A-Za-z0-9-]{1,64}$/;
const envNamePattern = /^[A-Z][A-Z0-9_]{0,80}$/;

export async function listByoMcp(request: Request) {
  const ctx = await context(request);
  await ensureTable(ctx.db);
  const rows = await ctx.db
    .prepare('SELECT * FROM byo_mcp_servers WHERE workspace_id=? ORDER BY created_at')
    .bind(ctx.workspaceId)
    .all<Row>();
  const items = (rows.results ?? []).map(serialize);
  const mapped = new Set<string>();
  for (const item of items) for (const channelId of Object.keys(item.mapping)) mapped.add(channelId);
  return respond({ items, mappedChannels: [...mapped] });
}

export async function createByoMcp(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureTable(ctx.db);
  const input = (await readInput(request)) as Record<string, unknown>;
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
  const url = checkUrl(typeof input.url === 'string' ? input.url.trim() : '');
  const authHeaderName = typeof input.authHeaderName === 'string' ? input.authHeaderName.trim() : '';
  const authEnvName = typeof input.authEnvName === 'string' ? input.authEnvName.trim() : '';
  if (!name) throw new ApiError(400, 'invalid_mcp', 'Give the MCP server a name.');
  if (authHeaderName && !headerNamePattern.test(authHeaderName))
    throw new ApiError(400, 'invalid_mcp_header', 'The auth header name may only contain letters, digits and dashes.');
  if (authEnvName && !envNamePattern.test(authEnvName))
    throw new ApiError(400, 'invalid_mcp_env', 'Enter the env var NAME (A-Z, 0-9, _), not its value.');
  if ('authValue' in input || 'authHeaderValue' in input || 'token' in input)
    throw new ApiError(400, 'secret_in_request', 'Do not send the auth value. Put it in a local env var and give only its name.');
  const id = crypto.randomUUID();
  await ctx.db
    .prepare(
      'INSERT INTO byo_mcp_servers (id, workspace_id, name, url, auth_header_name, auth_env_name, created_at) VALUES (?,?,?,?,?,?,?)',
    )
    .bind(id, ctx.workspaceId, name, url, authHeaderName, authEnvName, new Date().toISOString())
    .run();
  return respond({ item: serialize(await load(ctx.db, ctx.workspaceId, id)) }, 201);
}

export async function deleteByoMcp(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureTable(ctx.db);
  await load(ctx.db, ctx.workspaceId, id);
  await ctx.db.prepare('DELETE FROM byo_mcp_servers WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).run();
  return respond({ ok: true });
}

export async function listByoMcpTools(request: Request, id: string) {
  const ctx = await context(request, true);
  await ensureTable(ctx.db);
  const row = await load(ctx.db, ctx.workspaceId, id);
  const headers: Record<string, string> = {};
  let status = 'listed';
  let tools: { name: string; description?: string }[] = [];
  let error: string | null = null;
  if (row.auth_header_name && row.auth_env_name) {
    const value = envValue(row.auth_env_name);
    if (value) headers[row.auth_header_name] = value;
    else status = 'auth_env_missing';
  }
  const client = new Client({ name: 'open-publisher-dry-run', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(new URL(row.url), {
    requestInit: { headers },
  });
  try {
    await client.connect(transport, { timeout: 8000 });
    const listed = await client.listTools(undefined, { timeout: 8000 });
    tools = listed.tools.map((t) => ({
      name: t.name,
      description: typeof t.description === 'string' ? t.description.slice(0, 200) : undefined,
    }));
  } catch (e) {
    status = status === 'auth_env_missing' ? status : 'unreachable';
    const message = e instanceof Error ? e.message : String(e);
    error = message.replace(/\s+/g, ' ').slice(0, 160);
  } finally {
    await client.close().catch(() => undefined);
  }
  await ctx.db
    .prepare('UPDATE byo_mcp_servers SET tools_json=?, last_status=?, last_listed_at=? WHERE workspace_id=? AND id=?')
    .bind(JSON.stringify(tools), status, new Date().toISOString(), ctx.workspaceId, id)
    .run();
  return respond({
    item: serialize(await load(ctx.db, ctx.workspaceId, id)),
    health: { status, toolCount: tools.length, error, readOnly: true, methodsCalled: ['initialize', 'tools/list'], writeToolsCalled: false },
  });
}

export async function mapByoMcpTool(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureTable(ctx.db);
  const row = await load(ctx.db, ctx.workspaceId, id);
  const input = (await readInput(request)) as Record<string, unknown>;
  const channelId = typeof input.channelId === 'string' ? input.channelId : '';
  const toolName = typeof input.toolName === 'string' ? input.toolName.trim() : '';
  if (!channelIds.has(channelId)) throw new ApiError(400, 'unknown_channel', 'Unknown channel.');
  const mapping = JSON.parse(row.mapping_json || '{}') as Record<string, string>;
  if (!toolName) delete mapping[channelId];
  else {
    const tools = JSON.parse(row.tools_json || '[]') as { name: string }[];
    if (!tools.some((t) => t.name === toolName))
      throw new ApiError(400, 'unknown_tool', 'List the tools first and pick one of them.');
    mapping[channelId] = toolName;
  }
  await ctx.db
    .prepare('UPDATE byo_mcp_servers SET mapping_json=? WHERE workspace_id=? AND id=?')
    .bind(JSON.stringify(mapping), ctx.workspaceId, id)
    .run();
  return respond({ item: serialize(await load(ctx.db, ctx.workspaceId, id)) });
}

// Run 23: dry-run routing through assigned MCP tools.
// Builds the exact tools/call request a mapped channel would send.
// The request is only described (marked "would call"); it is never sent.

export type McpMapping = {
  serverId: string;
  serverName: string;
  serverUrl: string;
  toolName: string;
  authHeaderName: string;
  authEnvName: string;
};

export async function loadMcpMappings(
  db: D1Database,
  workspaceId: string,
): Promise<Map<string, McpMapping>> {
  const map = new Map<string, McpMapping>();
  try {
    await ensureTable(db);
    const rows = await db
      .prepare('SELECT * FROM byo_mcp_servers WHERE workspace_id=? ORDER BY created_at DESC, rowid DESC')
      .bind(workspaceId)
      .all<Row>();
    for (const row of rows.results ?? []) {
      const mapping = JSON.parse(row.mapping_json || '{}') as Record<string, string>;
      for (const [channelId, toolName] of Object.entries(mapping)) {
        if (!map.has(channelId))
          map.set(channelId, {
            serverId: row.id,
            serverName: row.name,
            serverUrl: row.url,
            toolName,
            authHeaderName: row.auth_header_name,
            authEnvName: row.auth_env_name,
          });
      }
    }
  } catch {
    // Mapping lookup must never break a dry run.
  }
  return map;
}

export function mcpWouldCall(
  mapping: McpMapping,
  channelId: string,
  draft: { title: string; body: string; versions?: Record<string, string>; channelSettings: Record<string, string> },
  payloadPreview: unknown,
) {
  const settings = Object.fromEntries(
    Object.entries(draft.channelSettings ?? {}).filter(
      ([key, value]) => typeof value === 'string' && value.trim() && key !== 'content_type',
    ),
  );
  return {
    label: 'would call',
    sent: false,
    writeToolsCalled: false,
    server: { id: mapping.serverId, name: mapping.serverName, url: mapping.serverUrl },
    transport: 'streamable-http',
    authHeader: mapping.authHeaderName
      ? { name: mapping.authHeaderName, valueFromEnv: mapping.authEnvName || null }
      : null,
    request: {
      jsonrpc: '2.0' as const,
      method: 'tools/call' as const,
      params: {
        name: mapping.toolName,
        arguments: {
          channel: channelId,
          title: draft.title,
          text: draft.versions?.[channelId]?.trim() ? draft.versions[channelId] : draft.body,
          settings,
          payloadPreview,
        },
      },
    },
  };
}

type DryRunItem = { channelId: string; payloadPreview: unknown };

export async function attachMcpWouldCalls<T extends DryRunItem>(
  db: D1Database,
  workspaceId: string,
  items: T[],
  draft: { title: string; body: string; versions?: Record<string, string>; channelSettings: Record<string, string> },
): Promise<T[]> {
  if (!items.length) return items;
  const mappings = await loadMcpMappings(db, workspaceId);
  if (!mappings.size) return items;
  return items.map((item) => {
    const mapping = mappings.get(item.channelId);
    if (!mapping) return item;
    const base =
      item.payloadPreview && typeof item.payloadPreview === 'object' && !Array.isArray(item.payloadPreview)
        ? (item.payloadPreview as Record<string, unknown>)
        : { payload: item.payloadPreview };
    if ('byoMcp' in base) return item;
    return {
      ...item,
      payloadPreview: {
        ...base,
        byoMcp: mcpWouldCall(mapping, item.channelId, draft, item.payloadPreview),
      },
    };
  });
}
