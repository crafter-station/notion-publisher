import { channelCatalog } from '../channels';
import {
  aggregatePublisherAnalytics,
  getRangeWindow,
  type AnalyticsRange,
  type PublisherAnalyticsReport,
  type RawAnalyticsApproval,
  type RawAnalyticsItem,
  type RawAnalyticsRun,
} from '../analytics-core';
import type { context } from './context';
import { connectors } from './orchestrator';
import { loadWorkspaceRoutingRules } from './routing-rules';

export {
  ANALYTICS_RANGES,
  aggregatePublisherAnalytics,
  analyticsToCsv,
  type AnalyticsRange,
  type PublisherAnalyticsReport,
} from '../analytics-core';

type Ctx = Awaited<ReturnType<typeof context>>;

export async function getPublisherAnalytics(
  ctx: Ctx,
  options: { range?: AnalyticsRange; now?: Date } = {},
): Promise<PublisherAnalyticsReport> {
  const range: AnalyticsRange = options.range ?? '30d';
  const now = options.now ?? new Date();
  const { sqlPrefilterIso } = getRangeWindow(range, now);
  const { db, workspaceId } = ctx;

  const [
    customRules,
    runsResult,
    itemsResult,
    approvalsResult,
    activeCountsResult,
    countsRow,
  ] = await Promise.all([
    loadWorkspaceRoutingRules(db, workspaceId),
    sqlPrefilterIso
      ? db
          .prepare(
            `SELECT id, draft_id AS draftId, status, scheduled_at AS scheduledAt, created_at AS createdAt
             FROM dispatch_runs
             WHERE workspace_id=? AND created_at>=?
             ORDER BY created_at ASC`,
          )
          .bind(workspaceId, sqlPrefilterIso)
          .all<RawAnalyticsRun>()
      : db
          .prepare(
            `SELECT id, draft_id AS draftId, status, scheduled_at AS scheduledAt, created_at AS createdAt
             FROM dispatch_runs
             WHERE workspace_id=?
             ORDER BY created_at ASC`,
          )
          .bind(workspaceId)
          .all<RawAnalyticsRun>(),
    sqlPrefilterIso
      ? db
          .prepare(
            `SELECT i.id, i.run_id AS runId, i.channel_id AS channelId, i.connector_id AS connectorId,
                    i.account_label AS accountLabel, i.status, i.scheduled_at AS scheduledAt,
                    i.diagnostics_json AS diagnosticsJson, i.created_at AS createdAt
             FROM dispatch_items i
             JOIN dispatch_runs r ON r.id=i.run_id
             WHERE r.workspace_id=? AND r.created_at>=?
             ORDER BY i.rowid ASC`,
          )
          .bind(workspaceId, sqlPrefilterIso)
          .all<RawAnalyticsItem>()
      : db
          .prepare(
            `SELECT i.id, i.run_id AS runId, i.channel_id AS channelId, i.connector_id AS connectorId,
                    i.account_label AS accountLabel, i.status, i.scheduled_at AS scheduledAt,
                    i.diagnostics_json AS diagnosticsJson, i.created_at AS createdAt
             FROM dispatch_items i
             JOIN dispatch_runs r ON r.id=i.run_id
             WHERE r.workspace_id=?
             ORDER BY i.rowid ASC`,
          )
          .bind(workspaceId)
          .all<RawAnalyticsItem>(),
    sqlPrefilterIso
      ? db
          .prepare(
            `SELECT id, status, expires_at AS expiresAt, created_at AS createdAt
             FROM a3_approvals
             WHERE workspace_id=? AND created_at>=?
             ORDER BY rowid ASC`,
          )
          .bind(workspaceId, sqlPrefilterIso)
          .all<RawAnalyticsApproval>()
      : db
          .prepare(
            `SELECT id, status, expires_at AS expiresAt, created_at AS createdAt
             FROM a3_approvals
             WHERE workspace_id=?
             ORDER BY rowid ASC`,
          )
          .bind(workspaceId)
          .all<RawAnalyticsApproval>(),
    db
      .prepare(
        `SELECT r.draft_id AS draftId, i.channel_id AS channelId, COALESCE(i.account_label, '') AS accountLabel, COUNT(*) AS cnt
         FROM dispatch_items i
         JOIN dispatch_runs r ON r.id=i.run_id
         WHERE r.workspace_id=? AND r.status!='canceled'
         GROUP BY r.draft_id, i.channel_id, COALESCE(i.account_label, '')`,
      )
      .bind(workspaceId)
      .all<{
        draftId: string;
        channelId: string;
        accountLabel: string;
        cnt: number;
      }>(),
    db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM drafts WHERE workspace_id=?) AS draftCount,
           (SELECT COUNT(*) FROM campaign_presets WHERE workspace_id=?) AS presetCount,
           (SELECT COUNT(*) FROM routing_rules WHERE workspace_id=?) AS customRoutingRules`,
      )
      .bind(workspaceId, workspaceId, workspaceId)
      .first<{
        draftCount: number;
        presetCount: number;
        customRoutingRules: number;
      }>(),
  ]);

  const activeTargetCounts = new Map<string, number>();
  for (const row of activeCountsResult.results) {
    activeTargetCounts.set(
      `${row.draftId}\0${row.channelId}\0${row.accountLabel}`,
      Number(row.cnt),
    );
  }

  const connectorCatalog = connectors(customRules);

  return aggregatePublisherAnalytics({
    range,
    now,
    runs: runsResult.results,
    items: itemsResult.results,
    approvals: approvalsResult.results,
    activeTargetCounts,
    draftCount: Number(countsRow?.draftCount ?? 0),
    presetCount: Number(countsRow?.presetCount ?? 0),
    customRoutingRules: Number(countsRow?.customRoutingRules ?? 0),
    connectors: connectorCatalog,
    totalDestinations: channelCatalog.length,
  });
}
