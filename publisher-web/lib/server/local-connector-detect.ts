// Local-first provider autodetection (server-side, strictly read-only).
//
// SECURITY INVARIANTS:
// - Never log, print, expose in API responses, or commit any secret/token/key.
// - Never create, edit, or touch any global config files (~/.claude, ~/.cursor, ~/.codex, ~/.gemini, etc.).
// - Read local configs in memory only.
// - Credentials are extracted ONLY inside extractLocalConnectorSecrets() on explicit user click
//   and immediately stored in Open Publisher's local AES-GCM vault.

import { secretHint } from '../credential-crypto';
import { catalogCopy, providerAuth } from '../credential-fields';
import { providerDefinitions } from '../provider-instances';
import {
  PUBLISHING_LAYER_NOTE,
  type DetectedConnector,
  type DetectionSourceKind,
  type LocalConnectorDetectResponse,
} from '../local-connector-detect';

export type {
  DetectedConnector,
  DetectedConnectorStatus,
  DetectionSourceKind,
  LocalConnectorDetectResponse,
} from '../local-connector-detect';

export type CliRunResult = {
  code: number;
  stdout: string;
  stderr?: string;
};

export type CliRunner = (
  bin: string,
  args: string[],
  timeoutMs?: number,
) => Promise<CliRunResult | null>;

export type LocalDetectOptions = {
  /** Override home directory (used by unit tests with os.tmpdir() fixtures). */
  homeDir?: string;
  /** Optional workspace directory to inspect local .env / .env.local read-only. */
  workspaceDir?: string;
  /** Override process environment map (used by unit tests). */
  env?: Record<string, string | undefined>;
  /** Env var NAMES already stored in Open Publisher's vault or active runtime bindings. */
  existingEnvVars?: Iterable<string>;
  /** Injectable CLI runner (used by unit tests; defaults to safe read-only node child_process). */
  runCli?: CliRunner | null;
  /** Set true to skip spawning CLIs (e.g., pure file fixture tests). */
  skipCliProbes?: boolean;
};

type ProviderCatalogRule = {
  providerId: string;
  displayName: string;
  primaryEnvVar: string;
  envVars: string[];
  /** Alternate env var names seen in third-party MCP configs -> mapped to Open Publisher env var name. */
  envAliases: Record<string, string>;
  /** Header names in HTTP MCP configs that carry the primary credential. */
  headerNames: string[];
  /** Keywords matching MCP server name, command, args, or URL. */
  mcpKeywords: string[];
  /** Local config file paths relative to homeDir. */
  configPaths: string[];
  /** JSON keys in local config files mapped to Open Publisher env var names. */
  configJsonKeys: Record<string, string>;
  category: string;
  supportedChannels: string[];
  inConnectCatalog: boolean;
};

type InternalDetection = {
  meta: DetectedConnector;
  /** Kept strictly in server memory; NEVER serialized into detectLocalConnectors() output. */
  credentials: Record<string, string>;
  /** Optional lazy CLI token extractor (only invoked on explicit user click in Import). */
  extractViaCli?: () => Promise<Record<string, string>>;
};

const SOURCE_PRIORITY: Record<DetectionSourceKind, number> = {
  claude_code_mcp: 10,
  cursor_mcp: 20,
  codex_mcp: 30,
  gemini_mcp: 40,
  antigravity_mcp: 45,
  cli: 50,
  local_config: 60,
  local_env: 70,
};

function buildCatalogRules(): ProviderCatalogRule[] {
  const fromCatalog = new Map(providerDefinitions.map((p) => [p.id, p]));
  const makeRule = (
    providerId: string,
    overrides: Partial<ProviderCatalogRule> & {
      mcpKeywords: string[];
      envAliases?: Record<string, string>;
      headerNames?: string[];
      configPaths?: string[];
      configJsonKeys?: Record<string, string>;
      fallbackDisplayName?: string;
      fallbackEnvBase?: string;
      fallbackCategory?: string;
      fallbackChannels?: string[];
    },
  ): ProviderCatalogRule => {
    const def = fromCatalog.get(providerId);
    const envBase = def?.envBase ?? overrides.fallbackEnvBase ?? providerId.toUpperCase() + '_API_KEY';
    const auth = providerAuth(providerId, envBase);
    const fieldEnvVars = auth.fields.map((f) => f.envBase);
    const envVars = overrides.envVars ?? (fieldEnvVars.length ? fieldEnvVars : [envBase]);
    const copy = catalogCopy(providerId);
    return {
      providerId,
      displayName: def?.label ?? overrides.fallbackDisplayName ?? providerId,
      primaryEnvVar: envVars[0] ?? envBase,
      envVars,
      envAliases: overrides.envAliases ?? {},
      headerNames: overrides.headerNames ?? ['x-api-key', 'authorization'],
      mcpKeywords: overrides.mcpKeywords,
      configPaths: overrides.configPaths ?? [],
      configJsonKeys: overrides.configJsonKeys ?? {},
      category: def ? copy.category : overrides.fallbackCategory ?? 'Other',
      supportedChannels: def?.channels ?? overrides.fallbackChannels ?? [],
      inConnectCatalog: Boolean(def),
    };
  };

  return [
    makeRule('composio', {
      mcpKeywords: ['composio', 'rube'],
      envAliases: {
        COMPOSIO_TOKEN: 'COMPOSIO_API_KEY',
        COMPOSIO_KEY: 'COMPOSIO_API_KEY',
        COMPOSIO_ENTITY_ID: 'COMPOSIO_USER_ID',
      },
      headerNames: ['x-api-key', 'authorization'],
      configPaths: ['.composio/user_data.json', '.config/composio/config.json'],
      configJsonKeys: {
        api_key: 'COMPOSIO_API_KEY',
        apiKey: 'COMPOSIO_API_KEY',
        COMPOSIO_API_KEY: 'COMPOSIO_API_KEY',
        user_id: 'COMPOSIO_USER_ID',
        userId: 'COMPOSIO_USER_ID',
        entity_id: 'COMPOSIO_USER_ID',
      },
    }),
    makeRule('postiz', {
      mcpKeywords: ['postiz'],
      envAliases: {
        POSTIZ_API_BASE_URL: 'POSTIZ_BASE_URL',
        POSTIZ_URL: 'POSTIZ_BASE_URL',
        POSTIZ_TOKEN: 'POSTIZ_API_KEY',
      },
      headerNames: ['authorization', 'x-api-key'],
      configPaths: ['.config/postiz/config.json', '.postiz/config.json'],
      configJsonKeys: {
        apiKey: 'POSTIZ_API_KEY',
        api_key: 'POSTIZ_API_KEY',
        POSTIZ_API_KEY: 'POSTIZ_API_KEY',
        baseUrl: 'POSTIZ_BASE_URL',
        base_url: 'POSTIZ_BASE_URL',
        POSTIZ_BASE_URL: 'POSTIZ_BASE_URL',
      },
    }),
    makeRule('typefully', {
      mcpKeywords: ['typefully'],
      envAliases: {
        TYPEFULLY_TOKEN: 'TYPEFULLY_API_KEY',
      },
      headerNames: ['x-api-key', 'authorization'],
      configPaths: ['.config/typefully/config.json', '.typefully/config.json'],
      configJsonKeys: {
        apiKey: 'TYPEFULLY_API_KEY',
        api_key: 'TYPEFULLY_API_KEY',
        TYPEFULLY_API_KEY: 'TYPEFULLY_API_KEY',
        socialSetId: 'TYPEFULLY_SOCIAL_SET_ID',
        social_set_id: 'TYPEFULLY_SOCIAL_SET_ID',
      },
    }),
    makeRule('postly', {
      mcpKeywords: ['postly'],
      envAliases: {
        POSTLY_TOKEN: 'POSTLY_API_KEY',
      },
      headerNames: ['x-api-key', 'authorization'],
      configPaths: ['.config/postly/config.json', '.postly/config.json'],
      configJsonKeys: {
        apiKey: 'POSTLY_API_KEY',
        api_key: 'POSTLY_API_KEY',
        POSTLY_API_KEY: 'POSTLY_API_KEY',
        workspaceId: 'POSTLY_WORKSPACE_ID',
        workspace_id: 'POSTLY_WORKSPACE_ID',
      },
    }),
    makeRule('zernio', {
      mcpKeywords: ['zernio'],
      configPaths: ['.config/zernio/config.json'],
      configJsonKeys: {
        apiKey: 'ZERNIO_API_KEY',
        api_key: 'ZERNIO_API_KEY',
      },
    }),
    makeRule('buffer', {
      mcpKeywords: ['buffer'],
      envAliases: {
        BUFFER_ACCESS_TOKEN: 'BUFFER_API_KEY',
        BUFFER_TOKEN: 'BUFFER_API_KEY',
      },
      configPaths: ['.config/buffer/config.json'],
      configJsonKeys: {
        apiKey: 'BUFFER_API_KEY',
        api_key: 'BUFFER_API_KEY',
        token: 'BUFFER_API_KEY',
      },
    }),
    makeRule('metricool', {
      mcpKeywords: ['metricool'],
      envAliases: {
        METRICOOL_API_KEY: 'METRICOOL_API_TOKEN',
      },
      headerNames: ['x-mc-auth', 'authorization'],
      configPaths: ['.config/metricool/config.json'],
      configJsonKeys: {
        apiToken: 'METRICOOL_API_TOKEN',
        apiKey: 'METRICOOL_API_TOKEN',
        userId: 'METRICOOL_USER_ID',
        blogId: 'METRICOOL_BLOG_ID',
      },
    }),
    makeRule('upload_post', {
      mcpKeywords: ['upload-post', 'upload_post', 'uploadpost'],
      configPaths: ['.config/upload-post/config.json'],
      configJsonKeys: { apiKey: 'UPLOAD_POST_API_KEY', api_key: 'UPLOAD_POST_API_KEY' },
    }),
    makeRule('myskool', {
      mcpKeywords: ['myskool', 'skool'],
      envAliases: { MYSKOOL_API_KEY: 'SKOOL_API_KEY' },
      configPaths: ['.config/myskool/config.json'],
      configJsonKeys: { apiKey: 'SKOOL_API_KEY', api_key: 'SKOOL_API_KEY' },
    }),
    makeRule('restream', {
      mcpKeywords: ['restream'],
      envAliases: { RESTREAM_TOKEN: 'RESTREAM_ACCESS_TOKEN' },
      configPaths: ['.config/restream/config.json'],
      configJsonKeys: { accessToken: 'RESTREAM_ACCESS_TOKEN', token: 'RESTREAM_ACCESS_TOKEN' },
    }),
    makeRule('gumroad', {
      mcpKeywords: ['gumroad'],
      envAliases: {
        GUMROAD_ACCESS_TOKEN: 'GUMROAD_TOKEN',
        GUMROAD_API_KEY: 'GUMROAD_TOKEN',
      },
      configPaths: ['.config/gumroad/config.json'],
      configJsonKeys: { token: 'GUMROAD_TOKEN', access_token: 'GUMROAD_TOKEN' },
    }),
    makeRule('luma', {
      mcpKeywords: ['luma', 'lu.ma'],
      headerNames: ['x-luma-api-key', 'authorization'],
      configPaths: ['.config/luma/config.json'],
      configJsonKeys: { apiKey: 'LUMA_API_KEY', api_key: 'LUMA_API_KEY' },
    }),
    makeRule('native_dailydev', {
      mcpKeywords: ['daily.dev', 'dailydev'],
      envAliases: { DAILYDEV_API_KEY: 'DAILY_DEV_TOKEN', DAILY_DEV_API_KEY: 'DAILY_DEV_TOKEN' },
      configPaths: ['.config/dailydev/config.json'],
      configJsonKeys: { token: 'DAILY_DEV_TOKEN', apiKey: 'DAILY_DEV_TOKEN' },
    }),
    makeRule('open_publisher_events', {
      mcpKeywords: ['eventbrite'],
      envAliases: { EVENTBRITE_TOKEN: 'EVENTBRITE_API_TOKEN' },
      configPaths: ['.config/eventbrite/config.json'],
      configJsonKeys: { token: 'EVENTBRITE_API_TOKEN', apiToken: 'EVENTBRITE_API_TOKEN' },
    }),
    makeRule('notion', {
      fallbackDisplayName: 'Notion',
      fallbackEnvBase: 'NOTION_TOKEN',
      fallbackCategory: 'Source',
      fallbackChannels: [],
      envVars: ['NOTION_TOKEN', 'NOTION_DATABASE_ID'],
      envAliases: {
        NOTION_API_KEY: 'NOTION_TOKEN',
        NOTION_SECRET: 'NOTION_TOKEN',
        NOTION_INTERNAL_INTEGRATION_SECRET: 'NOTION_TOKEN',
        OPENAPI_MCP_HEADERS: 'NOTION_TOKEN',
      },
      headerNames: ['authorization'],
      mcpKeywords: ['notion'],
      configPaths: ['.config/notion/config.json'],
      configJsonKeys: {
        token: 'NOTION_TOKEN',
        apiKey: 'NOTION_TOKEN',
        api_key: 'NOTION_TOKEN',
        databaseId: 'NOTION_DATABASE_ID',
        database_id: 'NOTION_DATABASE_ID',
      },
    }),
    makeRule('github', {
      fallbackDisplayName: 'GitHub',
      fallbackEnvBase: 'GITHUB_TOKEN',
      fallbackCategory: 'Launch',
      fallbackChannels: ['GitHubReleases'],
      envVars: ['GITHUB_TOKEN'],
      envAliases: {
        GITHUB_PERSONAL_ACCESS_TOKEN: 'GITHUB_TOKEN',
        GH_TOKEN: 'GITHUB_TOKEN',
      },
      headerNames: ['authorization'],
      mcpKeywords: ['github'],
      configPaths: [],
      configJsonKeys: {},
    }),
  ];
}

const CATALOG_RULES = buildCatalogRules();

/** Redacts a secret into a safe hint (never reveals prefix or short values). */
export function redactSecretHint(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 8) return '••••';
  return '••••' + secretHint(trimmed);
}

/** Rejects placeholder strings like <KEY>, ${VAR}, YOUR_API_KEY, etc. */
function isPlaceholderValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length < 4) return true;
  if (/^<[^>]+>$/.test(trimmed)) return true;
  if (/^\$\{[^}]+\}$/.test(trimmed)) return true;
  if (/^\$[A-Z0-9_]+$/.test(trimmed)) return true;
  if (/^(your[_-]|replace[_-]|changeme|example|placeholder|xxx+|todo)/i.test(trimmed)) return true;
  return false;
}

function stripBearer(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^bearer\s+(.+)$/i);
  return match ? match[1].trim() : trimmed;
}

function resolveMaybeEnvRef(
  raw: string,
  envMap: Record<string, string | undefined>,
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const braceRef = trimmed.match(/^\$\{([A-Z0-9_]+)\}$/);
  if (braceRef) {
    const resolved = envMap[braceRef[1]]?.trim() ?? '';
    return resolved && !isPlaceholderValue(resolved) ? resolved : null;
  }
  const dollarRef = trimmed.match(/^\$([A-Z0-9_]+)$/);
  if (dollarRef) {
    const resolved = envMap[dollarRef[1]]?.trim() ?? '';
    return resolved && !isPlaceholderValue(resolved) ? resolved : null;
  }
  if (isPlaceholderValue(trimmed)) return null;
  return trimmed;
}

function extractTokenFromOpenApiHeaders(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const [k, v] of Object.entries(parsed)) {
      if (k.toLowerCase() === 'authorization' && typeof v === 'string') {
        const cleaned = stripBearer(v);
        if (!isPlaceholderValue(cleaned)) return cleaned;
      }
    }
  } catch {
    // ignore malformed JSON
  }
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

type ParsedMcpServer = {
  name: string;
  command: string;
  args: string[];
  url: string;
  env: Record<string, string>;
  headers: Record<string, string>;
  bearerTokenEnvVar?: string;
};

function parseJsonMcpServers(raw: string): ParsedMcpServer[] {
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch {
    return [];
  }
  const root = asRecord(doc);
  if (!root) return [];

  const buckets: Record<string, unknown>[] = [];
  const topServers = asRecord(root.mcpServers);
  if (topServers) buckets.push(topServers);

  // Claude Code ~/.claude.json also stores per-project mcpServers under projects[path].mcpServers
  const projects = asRecord(root.projects);
  if (projects) {
    for (const projVal of Object.values(projects)) {
      const proj = asRecord(projVal);
      const projServers = proj ? asRecord(proj.mcpServers) : null;
      if (projServers) buckets.push(projServers);
    }
  }

  const out: ParsedMcpServer[] = [];
  for (const bucket of buckets) {
    for (const [name, entryVal] of Object.entries(bucket)) {
      const entry = asRecord(entryVal);
      if (!entry) continue;
      const envObj: Record<string, string> = {};
      const rawEnv = asRecord(entry.env);
      if (rawEnv) {
        for (const [k, v] of Object.entries(rawEnv)) {
          if (typeof v === 'string') envObj[k] = v;
        }
      }
      const headersObj: Record<string, string> = {};
      const rawHeaders = asRecord(entry.headers);
      if (rawHeaders) {
        for (const [k, v] of Object.entries(rawHeaders)) {
          if (typeof v === 'string') headersObj[k] = v;
        }
      }
      out.push({
        name,
        command: typeof entry.command === 'string' ? entry.command : '',
        args: Array.isArray(entry.args)
          ? entry.args.filter((a): a is string => typeof a === 'string')
          : [],
        url: typeof entry.url === 'string' ? entry.url : typeof entry.serverUrl === 'string' ? entry.serverUrl : '',
        env: envObj,
        headers: headersObj,
      });
    }
  }
  return out;
}

function unquoteTomlValue(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseTomlStringArray(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return [];
  const inner = trimmed.slice(1, -1);
  const matches = inner.match(/"[^"]*"|'[^']*'/g);
  return matches ? matches.map((m) => m.slice(1, -1)) : [];
}

/**
 * Safe, dependency-free read-only parser for Codex ~/.codex/config.toml `[mcp_servers.<name>]` sections.
 */
export function parseCodexTomlMcpServers(raw: string): ParsedMcpServer[] {
  const map = new Map<string, ParsedMcpServer>();
  const ensure = (name: string): ParsedMcpServer => {
    let entry = map.get(name);
    if (!entry) {
      entry = { name, command: '', args: [], url: '', env: {}, headers: {} };
      map.set(name, entry);
    }
    return entry;
  };

  let currentServer = '';
  let subtable: '' | 'env' | 'headers' = '';

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const sectionMatch = line.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      const header = sectionMatch[1].trim();
      const mcpMatch = header.match(
        /^mcp_servers\.(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_-]+))(?:\.(env|http_headers|headers))?$/,
      );
      if (mcpMatch) {
        currentServer = mcpMatch[1] || mcpMatch[2] || mcpMatch[3] || '';
        const sub = mcpMatch[4] ?? '';
        subtable = sub === 'env' ? 'env' : sub === 'http_headers' || sub === 'headers' ? 'headers' : '';
        ensure(currentServer);
      } else {
        currentServer = '';
        subtable = '';
      }
      continue;
    }

    if (!currentServer) continue;
    const kvMatch = line.match(/^(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_.-]+))\s*=\s*(.+)$/);
    if (!kvMatch) continue;
    const key = kvMatch[1] || kvMatch[2] || kvMatch[3] || '';
    const valueRaw = kvMatch[4].replace(/\s+#.*$/, '').trim();
    const server = ensure(currentServer);

    if (subtable === 'env') {
      server.env[key] = unquoteTomlValue(valueRaw);
    } else if (subtable === 'headers') {
      server.headers[key] = unquoteTomlValue(valueRaw);
    } else if (key === 'command') {
      server.command = unquoteTomlValue(valueRaw);
    } else if (key === 'url') {
      server.url = unquoteTomlValue(valueRaw);
    } else if (key === 'args') {
      server.args = parseTomlStringArray(valueRaw);
    } else if (key === 'bearer_token_env_var') {
      server.bearerTokenEnvVar = unquoteTomlValue(valueRaw);
    }
  }

  return [...map.values()];
}

function parseDotEnv(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const cleaned = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eq = cleaned.indexOf('=');
    if (eq <= 0) continue;
    const key = cleaned.slice(0, eq).trim();
    if (!/^[A-Z][A-Z0-9_]{1,80}$/.test(key)) continue;
    let val = cleaned.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (val) out[key] = val;
  }
  return out;
}

function parseGhHostsYml(raw: string): { host: string; user: string | null; oauthToken: string | null } | null {
  let inGithub = false;
  let user: string | null = null;
  let oauthToken: string | null = null;

  for (const rawLine of raw.split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;
    if (!rawLine.startsWith(' ') && !rawLine.startsWith('\t')) {
      const hostMatch = rawLine.trim().match(/^([^:\s]+):$/);
      inGithub = hostMatch ? hostMatch[1].toLowerCase() === 'github.com' : false;
      continue;
    }
    if (!inGithub) continue;
    const kv = rawLine.trim().match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const val = unquoteTomlValue(kv[2]);
    if (key === 'user' && val) user = val;
    if (key === 'oauth_token' && val && !isPlaceholderValue(val)) oauthToken = val;
  }

  if (!user && !oauthToken) return null;
  return { host: 'github.com', user, oauthToken };
}

function matchRuleForMcpServer(server: ParsedMcpServer): ProviderCatalogRule[] {
  const haystack = [server.name, server.command, ...server.args, server.url].join(' ').toLowerCase();
  const envKeys = new Set(Object.keys(server.env));
  const matched: ProviderCatalogRule[] = [];

  for (const rule of CATALOG_RULES) {
    const keywordHit = rule.mcpKeywords.some((kw) => haystack.includes(kw.toLowerCase()));
    const envHit =
      rule.envVars.some((k) => envKeys.has(k)) ||
      Object.keys(rule.envAliases).some((alias) => envKeys.has(alias));
    if (keywordHit || envHit) {
      matched.push(rule);
    }
  }
  return matched;
}

function extractMcpServerCredentials(
  rule: ProviderCatalogRule,
  server: ParsedMcpServer,
  envMap: Record<string, string | undefined>,
): Record<string, string> {
  const creds: Record<string, string> = {};

  // 1. Direct env var names
  for (const targetKey of rule.envVars) {
    const raw = server.env[targetKey];
    if (raw) {
      const resolved = resolveMaybeEnvRef(raw, envMap);
      if (resolved) creds[targetKey] = resolved;
    }
  }

  // 2. Aliased env var names
  for (const [alias, targetKey] of Object.entries(rule.envAliases)) {
    if (creds[targetKey]) continue;
    const raw = server.env[alias];
    if (!raw) continue;
    if (alias === 'OPENAPI_MCP_HEADERS') {
      const token = extractTokenFromOpenApiHeaders(raw);
      if (token) creds[targetKey] = token;
      continue;
    }
    const resolved = resolveMaybeEnvRef(raw, envMap);
    if (resolved) creds[targetKey] = resolved;
  }

  // 3. HTTP headers on URL-based MCP servers
  if (!creds[rule.primaryEnvVar]) {
    for (const [headerName, headerVal] of Object.entries(server.headers)) {
      if (!rule.headerNames.includes(headerName.toLowerCase())) continue;
      const cleaned = stripBearer(headerVal);
      const resolved = resolveMaybeEnvRef(cleaned, envMap);
      if (resolved) {
        creds[rule.primaryEnvVar] = resolved;
        break;
      }
    }
  }

  // 4. Codex bearer_token_env_var
  if (!creds[rule.primaryEnvVar] && server.bearerTokenEnvVar) {
    const resolved = envMap[server.bearerTokenEnvVar]?.trim() ?? '';
    if (resolved && !isPlaceholderValue(resolved)) {
      creds[rule.primaryEnvVar] = resolved;
    }
  }

  return creds;
}

async function createDefaultCliRunner(): Promise<CliRunner | null> {
  try {
    const cp = await import(/* @vite-ignore */ 'node:child_process');
    return (bin, args, timeoutMs = 4000) =>
      new Promise((resolve) => {
        try {
          const child = cp.spawn(bin, args, {
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, NO_COLOR: '1' },
          });
          let stdout = '';
          let stderr = '';
          const timer = setTimeout(() => {
            child.kill();
            resolve({ code: -1, stdout, stderr });
          }, timeoutMs);
          child.stdout.on('data', (chunk: Uint8Array) => {
            stdout += String(chunk);
          });
          child.stderr.on('data', (chunk: Uint8Array) => {
            stderr += String(chunk);
          });
          child.on('error', () => {
            clearTimeout(timer);
            resolve(null);
          });
          child.on('close', (code: number | null) => {
            clearTimeout(timer);
            resolve({ code: code ?? -1, stdout, stderr });
          });
        } catch {
          resolve(null);
        }
      });
  } catch {
    return null;
  }
}

async function loadNodeFs() {
  try {
    const [fs, path, os] = await Promise.all([
      import(/* @vite-ignore */ 'node:fs/promises'),
      import(/* @vite-ignore */ 'node:path'),
      import(/* @vite-ignore */ 'node:os'),
    ]);
    return { fs, path, os };
  } catch {
    return null;
  }
}

async function readTextSafe(
  readFile: (p: string, enc: 'utf8') => Promise<string>,
  filePath: string,
): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf8');
  } catch {
    return null;
  }
}

function makeDetection(
  rule: ProviderCatalogRule,
  sourceKind: DetectionSourceKind,
  sourceLabel: string,
  credentials: Record<string, string>,
  existingEnvVars: Set<string>,
  opts: {
    customHint?: string;
    importableOverride?: boolean;
    extractViaCli?: () => Promise<Record<string, string>>;
  } = {},
): InternalDetection {
  const credentialKeys = Object.keys(credentials);
  const hasPrimary = Boolean(credentials[rule.primaryEnvVar]);
  const importable = opts.importableOverride ?? (hasPrimary || credentialKeys.length > 0);
  const alreadyConnected = existingEnvVars.has(rule.primaryEnvVar);
  const envVarNames = credentialKeys.length > 0 ? credentialKeys : [rule.primaryEnvVar];

  const primarySecret = credentials[rule.primaryEnvVar] ?? (credentialKeys[0] ? credentials[credentialKeys[0]] : '');
  const redactedHint =
    opts.customHint ??
    (primarySecret
      ? redactSecretHint(primarySecret)
      : 'MCP server configured (no inline key)');

  const status: DetectedConnector['status'] = alreadyConnected
    ? 'imported'
    : importable
      ? 'detected'
      : 'detected_no_key';

  return {
    meta: {
      detectionId: `${rule.providerId}::${sourceKind}`,
      providerId: rule.providerId,
      displayName: rule.displayName,
      sourceLabel,
      sourceKind,
      status,
      redactedHint,
      envVarNames,
      importable,
      alreadyConnected,
      category: rule.category,
      supportedChannels: [...rule.supportedChannels],
      inConnectCatalog: rule.inConnectCatalog,
    },
    credentials,
    extractViaCli: opts.extractViaCli,
  };
}

async function scanInternal(
  options: LocalDetectOptions = {},
): Promise<{ detections: InternalDetection[]; runtime: 'node' | 'unavailable' }> {
  const node = await loadNodeFs();
  if (!node) {
    return { detections: [], runtime: 'unavailable' };
  }

  const { fs, path, os } = node;
  const homeDir = options.homeDir ?? os.homedir();
  const envMap: Record<string, string | undefined> =
    options.env ?? (typeof process !== 'undefined' ? process.env : {});
  const existingEnvVars = new Set<string>(options.existingEnvVars ?? []);

  const byKey = new Map<string, InternalDetection>();
  const addDetection = (item: InternalDetection) => {
    const key = item.meta.detectionId;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, item);
      return;
    }
    // Prefer an importable detection (one that has credentials) over a key-less one for the same source.
    if (!prev.meta.importable && item.meta.importable) {
      byKey.set(key, item);
    } else if (prev.meta.importable && item.meta.importable) {
      // Merge any extra env vars (e.g. COMPOSIO_USER_ID alongside COMPOSIO_API_KEY)
      const mergedCreds = { ...prev.credentials, ...item.credentials };
      const mergedNames = [...new Set([...prev.meta.envVarNames, ...item.meta.envVarNames])];
      byKey.set(key, {
        ...prev,
        credentials: mergedCreds,
        meta: { ...prev.meta, envVarNames: mergedNames },
      });
    }
  };

  // 1. Inspect MCP configs across Claude Code, Cursor, Codex, Gemini, and Antigravity (strictly read-only).
  const jsonMcpSources: Array<{
    relPath: string;
    sourceKind: DetectionSourceKind;
    sourceLabel: string;
  }> = [
    { relPath: '.claude.json', sourceKind: 'claude_code_mcp', sourceLabel: 'Detected in Claude Code MCP config' },
    { relPath: '.claude/settings.json', sourceKind: 'claude_code_mcp', sourceLabel: 'Detected in Claude Code MCP config' },
    { relPath: '.claude/settings.local.json', sourceKind: 'claude_code_mcp', sourceLabel: 'Detected in Claude Code MCP config' },
    { relPath: '.cursor/mcp.json', sourceKind: 'cursor_mcp', sourceLabel: 'Detected in Cursor MCP config' },
    { relPath: '.gemini/settings.json', sourceKind: 'gemini_mcp', sourceLabel: 'Detected in Gemini MCP config' },
    { relPath: '.gemini/antigravity/mcp_config.json', sourceKind: 'antigravity_mcp', sourceLabel: 'Detected in Antigravity MCP config' },
    { relPath: '.antigravity/mcp_config.json', sourceKind: 'antigravity_mcp', sourceLabel: 'Detected in Antigravity MCP config' },
    { relPath: '.config/antigravity/mcp.json', sourceKind: 'antigravity_mcp', sourceLabel: 'Detected in Antigravity MCP config' },
  ];

  for (const src of jsonMcpSources) {
    const content = await readTextSafe(fs.readFile, path.join(homeDir, src.relPath));
    if (!content) continue;
    const servers = parseJsonMcpServers(content);
    for (const server of servers) {
      for (const rule of matchRuleForMcpServer(server)) {
        const creds = extractMcpServerCredentials(rule, server, envMap);
        addDetection(makeDetection(rule, src.sourceKind, src.sourceLabel, creds, existingEnvVars));
      }
    }
  }

  // Codex ~/.codex/config.toml
  const codexToml = await readTextSafe(fs.readFile, path.join(homeDir, '.codex/config.toml'));
  if (codexToml) {
    const servers = parseCodexTomlMcpServers(codexToml);
    for (const server of servers) {
      for (const rule of matchRuleForMcpServer(server)) {
        const creds = extractMcpServerCredentials(rule, server, envMap);
        addDetection(
          makeDetection(rule, 'codex_mcp', 'Detected in Codex MCP config', creds, existingEnvVars),
        );
      }
    }
  }

  // 2. Inspect installed / logged-in CLIs (read-only).
  const cliRunner = options.skipCliProbes
    ? null
    : options.runCli !== undefined
      ? options.runCli
      : await createDefaultCliRunner();

  // 2a. GitHub CLI (gh): check ~/.config/gh/hosts.yml and optional `gh auth status`
  const githubRule = CATALOG_RULES.find((r) => r.providerId === 'github')!;
  const ghHostsRaw = await readTextSafe(fs.readFile, path.join(homeDir, '.config/gh/hosts.yml'));
  const ghHost = ghHostsRaw ? parseGhHostsYml(ghHostsRaw) : null;
  if (ghHost) {
    const creds: Record<string, string> = {};
    if (ghHost.oauthToken) creds.GITHUB_TOKEN = ghHost.oauthToken;
    const userPart = ghHost.user ? `gh CLI (@${ghHost.user})` : 'gh CLI';
    const hint = ghHost.oauthToken
      ? `${userPart} · ${redactSecretHint(ghHost.oauthToken)}`
      : `${userPart} · Keychain token`;
    addDetection(
      makeDetection(githubRule, 'cli', 'Detected in GitHub CLI (gh)', creds, existingEnvVars, {
        customHint: hint,
        importableOverride: Boolean(ghHost.oauthToken) || Boolean(cliRunner),
        extractViaCli:
          !ghHost.oauthToken && cliRunner
            ? async () => {
                const res = await cliRunner('gh', ['auth', 'token'], 4000);
                const token = res && res.code === 0 ? res.stdout.trim() : '';
                return token && !isPlaceholderValue(token) ? ({ GITHUB_TOKEN: token } as Record<string, string>) : ({} as Record<string, string>);
              }
            : undefined,
      }),
    );
  } else if (cliRunner) {
    const statusRes = await cliRunner('gh', ['auth', 'status'], 4000);
    if (statusRes && statusRes.code === 0) {
      const combined = statusRes.stdout + '\n' + (statusRes.stderr ?? '');
      const userMatch = combined.match(/account\s+([A-Za-z0-9-]+)\b/i);
      const userLabel = userMatch ? `gh CLI (@${userMatch[1]})` : 'gh CLI (logged in)';
      addDetection(
        makeDetection(githubRule, 'cli', 'Detected in GitHub CLI (gh)', {}, existingEnvVars, {
          customHint: userLabel,
          importableOverride: true,
          extractViaCli: async () => {
            const res = await cliRunner('gh', ['auth', 'token'], 4000);
            const token = res && res.code === 0 ? res.stdout.trim() : '';
            return token && !isPlaceholderValue(token) ? ({ GITHUB_TOKEN: token } as Record<string, string>) : ({} as Record<string, string>);
          },
        }),
      );
    }
  }

  // 3. Inspect known local provider config files (Composio, Postiz, Typefully, Postly, Notion, etc.).
  for (const rule of CATALOG_RULES) {
    for (const relPath of rule.configPaths) {
      const raw = await readTextSafe(fs.readFile, path.join(homeDir, relPath));
      if (!raw) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }
      const obj = asRecord(parsed);
      if (!obj) continue;
      const creds: Record<string, string> = {};
      for (const [jsonKey, envVarName] of Object.entries(rule.configJsonKeys)) {
        const val = obj[jsonKey];
        if (typeof val === 'string') {
          const resolved = resolveMaybeEnvRef(val, envMap);
          if (resolved && !creds[envVarName]) {
            creds[envVarName] = resolved;
          }
        }
      }
      if (Object.keys(creds).length > 0) {
        const isComposioCli = rule.providerId === 'composio' && relPath.startsWith('.composio/');
        addDetection(
          makeDetection(
            rule,
            isComposioCli ? 'cli' : 'local_config',
            isComposioCli
              ? 'Detected in Composio CLI config (~/.composio)'
              : `Detected in local ${rule.displayName} config`,
            creds,
            existingEnvVars,
          ),
        );
      }
    }
  }

  // 4. Inspect local env vars (and optional workspace .env.local / .env read-only).
  const mergedLocalEnv: Record<string, string> = {};
  if (options.workspaceDir) {
    for (const envFile of ['.env', '.env.local']) {
      const raw = await readTextSafe(fs.readFile, path.join(options.workspaceDir, envFile));
      if (raw) Object.assign(mergedLocalEnv, parseDotEnv(raw));
    }
  }
  for (const [k, v] of Object.entries(envMap)) {
    if (typeof v === 'string' && v.trim()) mergedLocalEnv[k] = v.trim();
  }

  for (const rule of CATALOG_RULES) {
    const creds: Record<string, string> = {};
    for (const envKey of rule.envVars) {
      const val = mergedLocalEnv[envKey];
      if (val && !isPlaceholderValue(val)) {
        creds[envKey] = val;
      }
    }
    for (const [alias, targetKey] of Object.entries(rule.envAliases)) {
      if (creds[targetKey]) continue;
      const val = mergedLocalEnv[alias];
      if (val && !isPlaceholderValue(val)) {
        creds[targetKey] = val;
      }
    }
    if (creds[rule.primaryEnvVar]) {
      addDetection(
        makeDetection(
          rule,
          'local_env',
          'Detected in local environment',
          creds,
          existingEnvVars,
        ),
      );
    }
  }

  const detections = [...byKey.values()].sort((a, b) => {
    const importDiff = Number(b.meta.importable) - Number(a.meta.importable);
    if (importDiff !== 0) return importDiff;
    const prioDiff = SOURCE_PRIORITY[a.meta.sourceKind] - SOURCE_PRIORITY[b.meta.sourceKind];
    if (prioDiff !== 0) return prioDiff;
    return a.meta.displayName.localeCompare(b.meta.displayName, 'en');
  });

  return { detections, runtime: 'node' };
}

/**
 * Scan the local machine (read-only) and return ONLY safe metadata suitable for the UI.
 * Never returns raw secrets, tokens, or file contents.
 */
export async function detectLocalConnectors(
  options: LocalDetectOptions = {},
): Promise<LocalConnectorDetectResponse> {
  const { detections, runtime } = await scanInternal(options);
  return {
    items: detections.map((d) => ({ ...d.meta, envVarNames: [...d.meta.envVarNames], supportedChannels: [...d.meta.supportedChannels] })),
    scannedAt: new Date().toISOString(),
    runtime,
    publishingLayerNote: PUBLISHING_LAYER_NOTE,
  };
}

/**
 * Server-only helper invoked EXCLUSIVELY on explicit user click ("Import").
 * Reads credentials in memory for a specific detectionId so the caller can immediately
 * encrypt and save them in Open Publisher's local AES-GCM vault.
 */
export async function extractLocalConnectorSecrets(
  detectionId: string,
  options: LocalDetectOptions = {},
): Promise<{ detection: DetectedConnector; credentials: Record<string, string> } | null> {
  const { detections } = await scanInternal(options);
  const match = detections.find((d) => d.meta.detectionId === detectionId);
  if (!match) return null;

  let credentials = { ...match.credentials };
  if (Object.keys(credentials).length === 0 && match.extractViaCli) {
    credentials = await match.extractViaCli();
  }

  return {
    detection: { ...match.meta, envVarNames: [...match.meta.envVarNames], supportedChannels: [...match.meta.supportedChannels] },
    credentials,
  };
}
