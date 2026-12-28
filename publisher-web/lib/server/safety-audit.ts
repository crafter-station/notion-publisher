import { env } from 'cloudflare:workers';
import migrationJournal from '../../drizzle/meta/_journal.json';
import { publisherCollection } from '../notion-write-plan';
import { connectors, type Connector } from './orchestrator';

export const WEBHOOK_DRY_RUN_ROUTES = [
  '/webhooks/publish',
  '/webhooks/publish-gumroad',
  '/webhooks/unpublish-gumroad',
  '/webhooks/publish-postly',
  '/webhooks/publish-luma',
  '/webhooks/publish-github',
  '/webhooks/publish-composio',
  '/webhooks/publish-postiz',
  '/webhooks/publish-typefully',
  '/webhooks/draft-typefully',
  '/webhooks/publish-restream',
] as const;

export const MCP_TOOL_COUNT = 41;

export type SafetyAuditContext = {
  db: D1Database;
  workspaceId: string;
};

export type ConnectorSafetyItem = {
  id: Connector;
  layer: string;
  capabilityMode: string;
  configured: boolean;
  requiredEnvKeys: string[];
  missingEnvKeys: string[];
};

export type SafetyAuditReport = {
  checkedAt: string;
  workspaceId: string;
  dryRunEnforced: true;
  globalLiveGate: 'off';
  livePublishAllowed: false;
  liveAllowed: false;
  connectors: {
    total: number;
    configured: number;
    unconfigured: number;
    items: ConnectorSafetyItem[];
  };
  migrations: {
    count: number;
    latest: string | null;
    d1Reachable: boolean;
    appliedCount: number | null;
    latestApplied: string | null;
  };
  notionInvariants: {
    collection: typeof publisherCollection;
    presentationOnly: true;
    schemaChangesAllowed: false;
    xAndTwitterSeparate: true;
    untouchedFields: ['X Post', 'Twitter Post', 'Postly Plan'];
  };
  webhookDryRunGuarantee: string[];
  mcp: {
    endpoint: '/api/v1/mcp';
    toolCount: number;
    readOnlyDefault: true;
  };
};

function isEnvKeyPresent(
  bindings: Record<string, unknown>,
  key: string,
): boolean {
  const value = bindings[key];
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Build a read-only local Safety & Live-Gate audit report.
 * Strictly returns boolean env presence and env variable NAMES only;
 * secret values are never read into or returned from this payload.
 */
export async function getSafetyAudit(
  ctx: SafetyAuditContext,
): Promise<SafetyAuditReport> {
  const bindings = env as unknown as Record<string, unknown>;
  const catalog = connectors();

  const connectorItems: ConnectorSafetyItem[] = catalog.map((connector) => {
    const requiredEnvKeys = [...connector.configKeys];
    const missingEnvKeys = requiredEnvKeys.filter(
      (key) => !isEnvKeyPresent(bindings, key),
    );
    return {
      id: connector.id,
      layer: connector.layer,
      capabilityMode: connector.capabilityMode,
      configured: connector.configured,
      requiredEnvKeys,
      missingEnvKeys,
    };
  });

  const configuredCount = connectorItems.filter((item) => item.configured).length;
  const unconfiguredCount = connectorItems.length - configuredCount;

  const journalEntries = migrationJournal.entries;
  const latestJournalTag = journalEntries.at(-1)?.tag ?? null;

  let d1Reachable = false;
  let appliedCount: number | null = null;
  let latestApplied: string | null = null;
  try {
    const ping = await ctx.db
      .prepare('SELECT 1 AS ok')
      .first<{ ok: number }>();
    d1Reachable = ping?.ok === 1;
    const d1Migrations = await ctx.db
      .prepare('SELECT COUNT(*) AS count, MAX(name) AS latest FROM d1_migrations')
      .first<{ count: number; latest: string | null }>()
      .catch(() => null);
    if (d1Migrations && typeof d1Migrations.count === 'number') {
      appliedCount = d1Migrations.count;
      latestApplied = d1Migrations.latest ?? null;
    }
  } catch {
    d1Reachable = false;
  }

  return {
    checkedAt: new Date().toISOString(),
    workspaceId: ctx.workspaceId,
    dryRunEnforced: true,
    globalLiveGate: 'off',
    livePublishAllowed: false,
    liveAllowed: false,
    connectors: {
      total: connectorItems.length,
      configured: configuredCount,
      unconfigured: unconfiguredCount,
      items: connectorItems,
    },
    migrations: {
      count: journalEntries.length,
      latest: latestJournalTag,
      d1Reachable,
      appliedCount,
      latestApplied,
    },
    notionInvariants: {
      collection: publisherCollection,
      presentationOnly: true,
      schemaChangesAllowed: false,
      xAndTwitterSeparate: true,
      untouchedFields: ['X Post', 'Twitter Post', 'Postly Plan'],
    },
    webhookDryRunGuarantee: [...WEBHOOK_DRY_RUN_ROUTES],
    mcp: {
      endpoint: '/api/v1/mcp',
      toolCount: MCP_TOOL_COUNT,
      readOnlyDefault: true,
    },
  };
}
