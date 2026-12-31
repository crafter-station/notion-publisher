import type { MediaItem } from '../media-preflight';
import {
  HANDOFF_FORMATS,
  buildCampaignHandoff,
  renderCampaignHandoffMarkdown,
  type HandoffItemInput,
  type HandoffRunInput,
} from '../campaign-handoff';
import { computeStaggeredSchedule } from '../schedule-stagger';
import { z } from 'zod';
import { ApiError, context, respond } from './context';
import { readInput, serializeDraft } from './drafts';
import {
  scopeKey,
  connectorIds,
  inputSchema,
  orchestrate,
  routeTargets,
  schedule,
  type AccountSet,
  type Target,
} from './orchestrator';
import { loadWorkspaceRoutingRules } from './routing-rules';
import { attachMcpWouldCalls } from './byo-mcp';

type Ctx = Awaited<ReturnType<typeof context>>;
const statuses = [
  'queued',
  'paused',
  'dry_run_verified',
  'partial_stub',
  'blocked_by_gate',
  'canceled',
] as const;
const patchSchema = z.union([
  z.strictObject({ action: z.literal('reverify') }),
  z.strictObject({ action: z.literal('pause') }),
  z.strictObject({ action: z.literal('resume') }),
  z.strictObject({ status: z.literal('canceled') }),
  z.strictObject({ scheduledAt: schedule }),
  z.strictObject({ itemId: z.uuid(), scheduledAt: schedule }),
]);

function parseTargetsPayload(raw: string): {
  targets: Target[];
  options: Record<string, unknown>;
} {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { targets: parsed as Target[], options: {} };
    }
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as { targets?: unknown; options?: unknown };
      return {
        targets: Array.isArray(obj.targets) ? (obj.targets as Target[]) : [],
        options:
          obj.options && typeof obj.options === 'object' && !Array.isArray(obj.options)
            ? { ...(obj.options as Record<string, unknown>) }
            : {},
      };
    }
  } catch {
    // Fall through to empty payload.
  }
  return { targets: [], options: {} };
}

function isRunPaused(raw?: string | null): boolean {
  if (!raw) return false;
  return parseTargetsPayload(raw).options.paused === true;
}
function date(value?: string | null) {
  if (!value) return null;
  if (!Number.isFinite(Date.parse(value)) || Date.parse(value) <= Date.now())
    throw new ApiError(
      400,
      'invalid_schedule',
      'Choose a future ISO timestamp.',
    );
  return new Date(value).toISOString();
}
async function editor(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver')
    throw new ApiError(403, 'editor_required', 'Editing access required.');
  return ctx;
}
async function loadDraft(ctx: Ctx, id: string) {
  const row = await ctx.db
    .prepare(`SELECT d.*, EXISTS(SELECT 1 FROM notion_links n WHERE n.workspace_id=d.workspace_id AND n.draft_id=d.id) AS linked
    FROM drafts d WHERE d.workspace_id=? AND d.id=?`)
    .bind(ctx.workspaceId, id)
    .first<Record<string, unknown>>();
  if (!row) throw new ApiError(404, 'draft_not_found', 'Draft not found.');
  return {
    ...serializeDraft(row),
    revision: Number(row.revision),
    linked: Boolean(row.linked),
  };
}
async function resolveSet(ctx: Ctx, id?: string, pinned?: AccountSet | null) {
  if (pinned) {
    if (id && id !== pinned.id)
      throw new ApiError(
        409,
        'set_mismatch',
        'Change the pinned publication set on the draft first.',
      );
    return pinned;
  }
  if (!id) return;
  const row = await ctx.db
    .prepare(
      'SELECT id,revision,accounts FROM publication_sets WHERE workspace_id=? AND id=?',
    )
    .bind(ctx.workspaceId, id)
    .first<{ id: string; revision: number; accounts: string }>();
  if (!row)
    throw new ApiError(404, 'set_not_found', 'Publication set not found.');
  return { ...row, accounts: JSON.parse(row.accounts) } as AccountSet;
}
type Row = {
  id: string;
  draft_id: string;
  draft_revision: number;
  draft_title: string;
  publication_set_id: string | null;
  targets_json?: string;
  is_paused?: number;
  mode: string;
  status: string;
  scheduled_at: string | null;
  requested_by: string;
  notion_writeback_status: string;
  notion_writeback_plan_json: string;
  revision: number;
  created_at: string;
  updated_at: string;
};
const joinDraft =
  'FROM dispatch_runs r JOIN drafts d ON d.id=r.draft_id AND d.workspace_id=r.workspace_id';
function summary(row: Row) {
  const paused =
    row.status !== 'canceled' &&
    (row.is_paused !== undefined
      ? Boolean(row.is_paused)
      : isRunPaused(row.targets_json));
  return {
    id: row.id,
    draftId: row.draft_id,
    draftRevision: row.draft_revision,
    draftTitle: row.draft_title,
    publicationSetId: row.publication_set_id,
    mode: row.mode,
    status: paused ? 'paused' : row.status,
    paused,
    scheduledAt: row.scheduled_at,
    requestedBy: row.requested_by,
    notionWritebackStatus: row.notion_writeback_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revision: row.revision,
    liveAllowed: false,
  };
}
export async function loadRun(ctx: Ctx, id: string) {
  const row = await ctx.db
    .prepare(
      'SELECT r.*,d.title AS draft_title ' +
        joinDraft +
        ' WHERE r.workspace_id=? AND r.id=?',
    )
    .bind(ctx.workspaceId, id)
    .first<Row>();
  if (!row) throw new ApiError(404, 'run_not_found', 'Run not found.');
  return row;
}
function conflict(): never {
  throw new ApiError(
    409,
    'run_changed',
    'The run changed or was canceled. Refresh the queue.',
  );
}
async function checks(
  ctx: Ctx,
  draftId: string,
  revision: number,
  mediaIds: string[],
  excludeRun?: string,
) {
  const { db, workspaceId } = ctx;
  const [uploads, ledger, active] = await Promise.all([
    db
      .prepare(
        `SELECT id,size AS bytes,declared_type AS mime,variant_group AS variantGroup,file_name AS fileName FROM media_uploads WHERE workspace_id=? AND state='ready' AND id IN (SELECT value FROM json_each(?))`,
      )
      .bind(workspaceId, JSON.stringify(mediaIds))
      .all<MediaItem>(),
    db
      .prepare(
        `SELECT channel_id,account_label,status,expires_at FROM a3_approvals WHERE workspace_id=? AND draft_id=? AND draft_revision=? ORDER BY rowid`,
      )
      .bind(workspaceId, draftId, revision)
      .all<{
        channel_id: string;
        account_label: string;
        status: string;
        expires_at: string | null;
      }>(),
    db
      .prepare(
        `SELECT i.channel_id,i.account_label,i.run_id,i.connector_id FROM dispatch_items i JOIN dispatch_runs r ON r.id=i.run_id WHERE r.workspace_id=? AND r.draft_id=? AND r.status!='canceled' AND r.id!=? AND COALESCE(i.diagnostics_json->>'duplicateBlocked',0)=0 ORDER BY r.rowid DESC`,
      )
      .bind(workspaceId, draftId, excludeRun ?? '')
      .all<{
        channel_id: string;
        account_label: string | null;
        run_id: string;
        connector_id: string;
      }>(),
  ]);
  const byId = new Map(uploads.results.map((item) => [item.id, item]));
  const media = mediaIds.map(
    (id) => byId.get(id) ?? { id, bytes: 0, mime: '' },
  );
  const now = new Date().toISOString();
  const approvals = new Map(
    ledger.results.map((row) => [
      scopeKey(row.channel_id, row.account_label),
      row.expires_at && row.expires_at <= now && row.status === 'approved_once'
        ? 'revoked'
        : row.status,
    ]),
  );
  const duplicates = new Map(
    active.results.map((row) => [
      scopeKey(row.channel_id, row.account_label),
      { runId: row.run_id, connectorId: row.connector_id },
    ]),
  );
  return { media, approvals, duplicates };
}
export async function executeDryRun(
  ctx: Ctx,
  draftId: string,
  input: z.infer<typeof inputSchema>,
  previous?: Row,
  readOnly = false,
  retryConflict = true,
) {
  const draft = await loadDraft(ctx, draftId);
  if (
    previous &&
    draft.publicationSet &&
    draft.publicationSet.id !== previous.publication_set_id
  )
    throw new ApiError(
      409,
      'set_mismatch',
      'The draft has a different pinned set. Create a new dry run.',
    );
  const customRules = await loadWorkspaceRoutingRules(ctx.db, ctx.workspaceId);
  const set = previous
    ? undefined
    : await resolveSet(ctx, input.publicationSetId, draft.publicationSet);
  const saved = previous?.targets_json
    ? JSON.parse(previous.targets_json)
    : undefined;
  // Older runs stored only the target array.
  const targets: Target[] = Array.isArray(saved)
    ? saved
    : (saved?.targets ?? routeTargets(input, draft, set, customRules));
  const options = saved?.options ?? {
    dedupPolicy: input.dedupPolicy,
    autoFallback: input.autoFallback,
  };
  const id = previous?.id ?? crypto.randomUUID();
  let scheduledAt: string | null;
  let itemSchedules: (string | null)[];
  if (previous) {
    const existingItems = await ctx.db
      .prepare(
        'SELECT channel_id,account_label,scheduled_at FROM dispatch_items WHERE run_id=? ORDER BY rowid',
      )
      .bind(previous.id)
      .all<{
        channel_id: string;
        account_label: string | null;
        scheduled_at: string | null;
      }>();
    itemSchedules = targets.map((target, index) => {
      const matched = existingItems.results[index];
      if (matched && matched.channel_id === target.channelId) {
        return matched.scheduled_at ?? previous.scheduled_at;
      }
      const fallback = existingItems.results.find(
        (row) => row.channel_id === target.channelId,
      );
      return fallback?.scheduled_at ?? previous.scheduled_at;
    });
    const nonNullSchedules = itemSchedules
      .filter((s): s is string => Boolean(s))
      .sort();
    scheduledAt = nonNullSchedules[0] ?? previous.scheduled_at;
  } else {
    const baseScheduledAt = date(input.scheduledAt);
    if (baseScheduledAt) {
      const slots = computeStaggeredSchedule(
        targets.map((t) => t.channelId),
        baseScheduledAt,
        input.staggerMode ?? 'same',
      );
      itemSchedules = slots.map((slot) => slot.scheduledAt);
      scheduledAt = slots[0]?.scheduledAt ?? baseScheduledAt;
    } else {
      itemSchedules = targets.map(() => null);
      scheduledAt = null;
    }
  }
  const now = new Date().toISOString();
  const { media, approvals, duplicates } = await checks(
    ctx,
    draftId,
    draft.revision,
    draft.mediaIds,
    previous?.id,
  );
  const plan = orchestrate(
    draft,
    targets,
    draft.linked,
    media,
    approvals,
    duplicates,
    customRules,
    itemSchedules,
    options,
    id,
  );
  const hasFutureSchedule =
    (scheduledAt && scheduledAt > now) ||
    itemSchedules.some((s) => Boolean(s && s > now));
  const status =
    hasFutureSchedule &&
    plan.items.some((item) => !item.diagnostics.duplicateBlocked)
      ? 'queued'
      : plan.status;
  // Run 23: channels mapped to a Bring your own MCP tool carry the tools/call
  // request they would send, marked "would call". Nothing is sent.
  plan.items = await attachMcpWouldCalls(ctx.db, ctx.workspaceId, plan.items, draft);
  const serialized = JSON.stringify(
    plan.items.map((item) => ({
      id: item.id,
      channelId: item.channelId,
      connectorId: item.connectorId,
      accountLabel: item.accountLabel,
      status: item.status,
      scheduledAt: item.scheduledAt,
      gateReasons: item.gateReasons,
      payloadPreview: item.payloadPreview,
      diagnostics: item.diagnostics,
    })),
  );
  if (new TextEncoder().encode(serialized).length > 900000)
    throw new ApiError(
      413,
      'preview_too_large',
      'Reduce draft size or select fewer destinations.',
    );
  if (readOnly)
    return {
      status: 200,
      data: {
        ...plan,
        draftId,
        draftRevision: draft.revision,
        liveAllowed: false,
        persisted: false,
      },
    };
  const writeback = JSON.stringify(plan.notionWritebackPlan);
  const statements: D1PreparedStatement[] = [];
  const revision = previous?.revision ?? 1;
  // D1 batches are transactional. Replace items while the old revision still
  // matches, then advance it last so a concurrent cancellation wins safely.
  // Reject an old plan if an editor detached media while preflight was running.
  let currentDraft =
    'EXISTS (SELECT 1 FROM drafts WHERE workspace_id=? AND id=? AND revision=?)';
  const draftVersion = [ctx.workspaceId, draftId, draft.revision];
  // Recheck unblocked scopes inside the D1 transaction. A competing insert
  // invalidates the whole plan, including a reverify's item replacement.
  if (options.dedupPolicy === 'block') {
    const scopes = plan.items
      .filter((item) => !item.diagnostics.duplicateBlocked)
      .map((item) => [item.channelId, item.accountLabel]);
    currentDraft += ` AND NOT EXISTS (
      SELECT 1 FROM dispatch_runs active JOIN dispatch_items other ON active.id=other.run_id
      JOIN json_each(?) scope ON other.channel_id=scope.value->>0 AND other.account_label IS scope.value->>1
      WHERE active.workspace_id=? AND active.draft_id=? AND active.id!=? AND active.status!='canceled'
        AND COALESCE(other.diagnostics_json->>'duplicateBlocked',0)=0)`;
    draftVersion.push(JSON.stringify(scopes), ctx.workspaceId, draftId, id);
  }
  const guard =
    "run_id IN (SELECT id FROM dispatch_runs WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled')";
  if (previous) {
    statements.push(
      ctx.db
        .prepare(
          `DELETE FROM dispatch_items WHERE ${guard} AND ${currentDraft}`,
        )
        .bind(ctx.workspaceId, id, revision, ...draftVersion),
    );
  } else {
    statements.push(
      ctx.db
        .prepare(`INSERT INTO dispatch_runs
      (id,workspace_id,draft_id,draft_revision,publication_set_id,targets_json,mode,status,scheduled_at,requested_by,notion_writeback_status,notion_writeback_plan_json,created_at,updated_at)
      SELECT ?,?,?,?,?,?,'dry_run',?,?,?,'preview_only',?,?,? WHERE ${currentDraft}`)
        .bind(
          id,
          ctx.workspaceId,
          draftId,
          draft.revision,
          set?.id ?? null,
          JSON.stringify({ targets, options }),
          status,
          scheduledAt,
          ctx.userId,
          writeback,
          now,
          now,
          ...draftVersion,
        ),
    );
  }
  statements.push(
    ctx.db
      .prepare(`INSERT INTO dispatch_items
    (id,run_id,channel_id,connector_id,account_label,status,gate_reasons_json,payload_preview_json,diagnostics_json,scheduled_at,created_at)
    SELECT j.value->>'id',r.id,j.value->>'channelId',j.value->>'connectorId',j.value->>'accountLabel',
      j.value->>'status',j.value->'gateReasons',j.value->'payloadPreview',
      j.value->'diagnostics',
      j.value->>'scheduledAt',?
    FROM dispatch_runs r, json_each(?) j WHERE r.workspace_id=? AND r.id=? AND r.revision=? AND r.status!='canceled' AND ${currentDraft}`)
      .bind(now, serialized, ctx.workspaceId, id, revision, ...draftVersion),
  );
  if (previous)
    statements.push(
      ctx.db
        .prepare(`UPDATE dispatch_runs SET status=?,draft_revision=?,notion_writeback_plan_json=?,updated_at=?,revision=revision+1
    WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled' AND ${currentDraft}`)
        .bind(
          status,
          draft.revision,
          writeback,
          now,
          ctx.workspaceId,
          id,
          revision,
          ...draftVersion,
        ),
    );
  const results = await ctx.db.batch(statements);
  if (!results.at(-1)?.meta.changes) {
    if (retryConflict && options.dedupPolicy === 'block')
      return executeDryRun(ctx, draftId, input, previous, readOnly, false);
    conflict();
  }
  return {
    status: previous ? 200 : 201,
    data: {
      run: summary(await loadRun(ctx, id)),
      items: plan.items,
      notionWritebackPlan: plan.notionWritebackPlan,
    },
  };
}
async function verify(
  ctx: Ctx,
  draftId: string,
  input: z.infer<typeof inputSchema>,
  previous?: Row,
  readOnly = false,
) {
  const result = await executeDryRun(ctx, draftId, input, previous, readOnly);
  return respond(result.data, result.status);
}
export async function createDispatch(
  request: Request,
  id: string,
  readOnly = false,
) {
  const ctx = readOnly ? await context(request) : await editor(request);
  const input = inputSchema.safeParse(await readInput(request));
  if (!input.success)
    throw new ApiError(
      400,
      'invalid_dispatch',
      'Only dry-run destination and schedule options are accepted.',
    );
  return verify(ctx, id, input.data, undefined, readOnly);
}
export async function listQueue(request: Request) {
  const ctx = await context(request);
  const params = new URL(request.url).searchParams;
  if (params.size === 1 && params.get('count') === 'active') {
    const row = await ctx.db
      .prepare(`SELECT COUNT(*) AS count ${joinDraft}
        WHERE r.workspace_id=? AND r.status!='canceled'`)
      .bind(ctx.workspaceId)
      .first<{ count: number }>();
    return respond({ count: row?.count ?? 0 });
  }
  const filters = z
    .strictObject({
      status: z.enum(statuses).optional(),
      connector: z.enum(connectorIds).optional(),
      publicationSetId: z.uuid().optional(),
      after: z.uuid().optional(),
      limit: z.enum(['25', '50', '100', '250', '500']).optional(),
    })
    .safeParse(Object.fromEntries(params));
  if (!filters.success)
    throw new ApiError(400, 'invalid_filter', 'Invalid queue filter.');
  const { status, connector, publicationSetId, after, limit } = filters.data;
  const pageSize = limit ? Number(limit) : 25;
  const cursor = after ? await loadRun(ctx, after) : null;
  const rows = await ctx.db
    .prepare(`SELECT r.id,r.draft_id,r.draft_revision,d.title AS draft_title,r.publication_set_id,r.mode,r.status,r.scheduled_at,
    COALESCE(json_extract(r.targets_json, '$.options.paused'), 0) AS is_paused,
    r.requested_by,r.notion_writeback_status,r.revision,r.created_at,r.updated_at,
    (SELECT json_group_array(json_object('_ord',i.rowid,'id',i.id,'channelId',channel_id,'connectorId',connector_id,'accountLabel',account_label,'status',status,
      'scheduledAt',COALESCE(i.scheduled_at,r.scheduled_at),
      'gateReasons',json(i.gate_reasons_json),
      'diagnostics',json(i.diagnostics_json),
      'a3Status',COALESCE((SELECT CASE WHEN a.status='approved_once' AND
        (a.expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') OR d.revision!=r.draft_revision)
        THEN 'revoked' ELSE a.status END FROM a3_approvals a
        WHERE a.workspace_id=r.workspace_id AND a.draft_id=r.draft_id AND a.draft_revision=r.draft_revision
        AND a.channel_id=i.channel_id AND a.account_label=COALESCE(i.account_label,'') ORDER BY a.rowid DESC LIMIT 1),'pending'),
      'duplicateWarning',CASE WHEN r.status!='canceled' AND EXISTS(
        SELECT 1 FROM dispatch_runs active CROSS JOIN dispatch_items other ON other.run_id=active.id
        WHERE active.workspace_id=r.workspace_id AND active.draft_id=r.draft_id AND active.status!='canceled'
        AND COALESCE(other.diagnostics_json->>'duplicateBlocked',0)=0 AND other.channel_id=i.channel_id AND other.account_label IS i.account_label AND other.id!=i.id)
        THEN 'active_dispatch_exists' END)) FROM dispatch_items i WHERE i.run_id=r.id) AS summaries
    ${joinDraft} WHERE r.workspace_id=?
    AND (
      ? IS NULL
      OR (? = 'paused' AND r.status != 'canceled' AND COALESCE(json_extract(r.targets_json, '$.options.paused'), 0) = 1)
      OR (? = 'canceled' AND r.status = 'canceled')
      OR (? NOT IN ('paused', 'canceled') AND r.status = ? AND COALESCE(json_extract(r.targets_json, '$.options.paused'), 0) != 1)
    )
    AND (? IS NULL OR EXISTS(SELECT 1 FROM dispatch_items WHERE run_id=r.id AND connector_id=?))
    AND (? IS NULL OR r.publication_set_id=?)
    AND (? IS NULL OR (r.created_at,r.id)<(?,?)) ORDER BY r.created_at DESC,r.id DESC LIMIT ?`)
    .bind(
      ctx.workspaceId,
      status ?? null,
      status ?? null,
      status ?? null,
      status ?? null,
      status ?? null,
      connector ?? null,
      connector ?? null,
      publicationSetId ?? null,
      publicationSetId ?? null,
      after ?? null,
      cursor?.created_at ?? null,
      after ?? null,
      pageSize + 1,
    )
    .all<Row & { summaries: string }>();
  const items = rows.results.slice(0, pageSize).map((row) => {
    const parsed = (
      JSON.parse(row.summaries) as Array<
        Record<string, unknown> & { _ord?: number }
      >
    )
      .sort((a, b) => Number(a._ord ?? 0) - Number(b._ord ?? 0))
      .map(({ _ord: _unused, ...rest }) => rest);
    return { ...summary(row), items: parsed };
  });
  return respond({
    items,
    nextCursor: rows.results.length > pageSize ? items.at(-1)?.id : null,
  });
}

export async function exportQueueHandoff(request: Request) {
  const ctx = await context(request);
  const filters = z
    .strictObject({
      format: z.enum(HANDOFF_FORMATS).default('json'),
      status: z.enum(statuses).optional(),
      connector: z.enum(connectorIds).optional(),
      publicationSetId: z.uuid().optional(),
      runId: z.uuid().optional(),
      draftId: z.uuid().optional(),
    })
    .safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!filters.success) {
    throw new ApiError(
      400,
      'invalid_export_filter',
      'Invalid handoff export query. Use format=json|markdown and optional status, connector, publicationSetId, runId, or draftId.',
    );
  }
  const { format, status, connector, publicationSetId, runId, draftId } =
    filters.data;

  const runRows = await ctx.db
    .prepare(`SELECT r.id,r.draft_id,r.draft_revision,d.title AS draft_title,r.publication_set_id,r.mode,r.status,r.scheduled_at,
      COALESCE(json_extract(r.targets_json, '$.options.paused'), 0) AS is_paused,
      r.requested_by,r.notion_writeback_status,r.revision,r.created_at,r.updated_at,
      (SELECT json_group_array(json_object(
        '_ord',i.rowid,
        'id',i.id,
        'channelId',i.channel_id,
        'connectorId',i.connector_id,
        'accountLabel',i.account_label,
        'status',i.status,
        'scheduledAt',COALESCE(i.scheduled_at,r.scheduled_at),
        'gateReasons',json(i.gate_reasons_json),
        'payloadPreview',json(i.payload_preview_json),
        'diagnostics',json(i.diagnostics_json),
        'a3Status',COALESCE((SELECT CASE WHEN a.status='approved_once' AND
          (a.expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') OR d.revision!=r.draft_revision)
          THEN 'revoked' ELSE a.status END FROM a3_approvals a
          WHERE a.workspace_id=r.workspace_id AND a.draft_id=r.draft_id AND a.draft_revision=r.draft_revision
          AND a.channel_id=i.channel_id AND a.account_label=COALESCE(i.account_label,'') ORDER BY a.rowid DESC LIMIT 1),'pending'),
        'duplicateWarning',CASE WHEN r.status!='canceled' AND EXISTS(
          SELECT 1 FROM dispatch_runs active CROSS JOIN dispatch_items other ON other.run_id=active.id
          WHERE active.workspace_id=r.workspace_id AND active.draft_id=r.draft_id AND active.status!='canceled'
          AND COALESCE(other.diagnostics_json->>'duplicateBlocked',0)=0 AND other.channel_id=i.channel_id AND other.account_label IS i.account_label AND other.id!=i.id)
          THEN 'active_dispatch_exists' END
      )) FROM dispatch_items i WHERE i.run_id=r.id) AS detailed_items
      ${joinDraft}
      WHERE r.workspace_id=?
      AND (
        ? IS NULL
        OR (? = 'paused' AND r.status != 'canceled' AND COALESCE(json_extract(r.targets_json, '$.options.paused'), 0) = 1)
        OR (? = 'canceled' AND r.status = 'canceled')
        OR (? NOT IN ('paused', 'canceled') AND r.status = ? AND COALESCE(json_extract(r.targets_json, '$.options.paused'), 0) != 1)
      )
      AND (? IS NULL OR r.id=?)
      AND (? IS NULL OR r.draft_id=?)
      AND (? IS NULL OR r.publication_set_id=?)
      AND (? IS NULL OR EXISTS(SELECT 1 FROM dispatch_items WHERE run_id=r.id AND connector_id=?))
      ORDER BY r.created_at DESC,r.id DESC
      LIMIT 100`)
    .bind(
      ctx.workspaceId,
      status ?? null,
      status ?? null,
      status ?? null,
      status ?? null,
      status ?? null,
      runId ?? null,
      runId ?? null,
      draftId ?? null,
      draftId ?? null,
      publicationSetId ?? null,
      publicationSetId ?? null,
      connector ?? null,
      connector ?? null,
    )
    .all<Row & { detailed_items: string }>();

  const runs: HandoffRunInput[] = runRows.results.map((row) => {
    const rawItems = (
      JSON.parse(row.detailed_items || '[]') as Array<{
        _ord?: number;
        id: string;
        channelId: string;
        connectorId: string;
        accountLabel: string | null;
        status: string;
        scheduledAt: string | null;
        gateReasons?: string[];
        payloadPreview?: unknown;
        diagnostics?: {
          fallbackConnectors?: string[];
          captionValidation?: {
            charCount?: number;
            maxChars?: number | null;
            valid?: boolean;
          };
          mediaPreflight?: {
            status?: string;
            selectedIds?: string[];
          };
        };
        a3Status?: string;
        duplicateWarning?: string | null;
      }>
    ).sort((a, b) => Number(a._ord ?? 0) - Number(b._ord ?? 0));

    const filteredItems: HandoffItemInput[] = rawItems
      .filter((item) => !connector || item.connectorId === connector)
      .map((item) => ({
        id: item.id,
        channelId: item.channelId,
        connectorId: item.connectorId,
        accountLabel: item.accountLabel ?? null,
        status: item.status,
        scheduledAt: item.scheduledAt ?? row.scheduled_at,
        a3Status: item.a3Status ?? 'pending',
        duplicateWarning: item.duplicateWarning ?? null,
        gateReasons: Array.isArray(item.gateReasons) ? item.gateReasons : [],
        payloadPreview: item.payloadPreview ?? null,
        fallbackConnectors: Array.isArray(item.diagnostics?.fallbackConnectors)
          ? item.diagnostics.fallbackConnectors
          : [],
        captionCharCount:
          typeof item.diagnostics?.captionValidation?.charCount === 'number'
            ? item.diagnostics.captionValidation.charCount
            : null,
        captionMaxChars:
          typeof item.diagnostics?.captionValidation?.maxChars === 'number'
            ? item.diagnostics.captionValidation.maxChars
            : null,
        captionValid:
          typeof item.diagnostics?.captionValidation?.valid === 'boolean'
            ? item.diagnostics.captionValidation.valid
            : null,
        mediaStatus: item.diagnostics?.mediaPreflight?.status ?? null,
        mediaCount: Array.isArray(item.diagnostics?.mediaPreflight?.selectedIds)
          ? item.diagnostics.mediaPreflight.selectedIds.length
          : 0,
      }));

    return {
      id: row.id,
      draftId: row.draft_id,
      draftRevision: row.draft_revision,
      draftTitle: row.draft_title,
      mode: row.mode,
      status: row.status !== 'canceled' && row.is_paused ? 'paused' : row.status,
      scheduledAt: row.scheduled_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      notionWritebackStatus: row.notion_writeback_status,
      items: filteredItems,
    };
  });

  const report = buildCampaignHandoff({
    workspaceId: ctx.workspaceId,
    filters: {
      status: status ?? null,
      connector: connector ?? null,
      runId: runId ?? null,
      draftId,
    },
    runs,
  });
  const markdown = renderCampaignHandoffMarkdown(report);

  if (format === 'markdown') {
    const stamp = report.generatedAtLimaIso.slice(0, 10);
    return new Response(markdown, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="open-publisher-handoff-${stamp}.md"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return respond({
    ...report,
    format: 'json' as const,
    markdown,
  });
}
export async function inspectDispatch(request: Request, id: string) {
  const ctx = await context(request);
  const row = await loadRun(ctx, id);
  const records = await ctx.db
    .prepare(
      `SELECT id,channel_id,connector_id,account_label,status,scheduled_at,diagnostics_json,gate_reasons_json,payload_preview_json
    FROM dispatch_items WHERE run_id=? ORDER BY rowid`,
    )
    .bind(row.id)
    .all<{
      id: string;
      channel_id: string;
      connector_id: string;
      account_label: string | null;
      status: string;
      scheduled_at: string | null;
      diagnostics_json: string | null;
      gate_reasons_json: string;
      payload_preview_json: string;
    }>();
  return respond({
    run: summary(row),
    notionWritebackPlan: JSON.parse(row.notion_writeback_plan_json),
    items: records.results.map((item) => ({
      id: item.id,
      channelId: item.channel_id,
      connectorId: item.connector_id,
      accountLabel: item.account_label,
      status: item.status,
      scheduledAt: item.scheduled_at ?? row.scheduled_at,
      diagnostics: item.diagnostics_json
        ? JSON.parse(item.diagnostics_json)
        : undefined,
      gateReasons: JSON.parse(item.gate_reasons_json),
      payloadPreview: JSON.parse(item.payload_preview_json),
    })),
  });
}
export async function updateDispatch(request: Request, id: string) {
  const ctx = await editor(request);
  const input = patchSchema.safeParse(await readInput(request));
  if (!input.success)
    throw new ApiError(
      400,
      'invalid_action',
      'Choose exactly one queue action.',
    );
  const row = await loadRun(ctx, id);
  if (row.status === 'canceled') conflict();
  const action = input.data;
  if ('action' in action && action.action === 'reverify')
    return verify(ctx, row.draft_id, {}, row);
  const now = new Date().toISOString();
  if ('action' in action && (action.action === 'pause' || action.action === 'resume')) {
    const payload = parseTargetsPayload(row.targets_json ?? '[]');
    const pausing = action.action === 'pause';
    const nextOptions: Record<string, unknown> = {
      ...payload.options,
      paused: pausing,
    };
    if (pausing) {
      nextOptions.pausedAt = now;
    } else {
      delete nextOptions.pausedAt;
    }
    const nextTargetsJson = JSON.stringify({
      targets: payload.targets,
      options: nextOptions,
    });
    const res = await ctx.db
      .prepare(
        `UPDATE dispatch_runs SET targets_json=?,
          status=CASE
            WHEN ?=1 THEN status
            WHEN (scheduled_at IS NOT NULL AND scheduled_at>?) OR EXISTS(SELECT 1 FROM dispatch_items WHERE run_id=? AND scheduled_at IS NOT NULL AND scheduled_at>?) THEN 'queued'
            ELSE (SELECT CASE WHEN SUM(status='stub_only')>0 THEN 'partial_stub' WHEN SUM(status!='dry_run_ready')>0 THEN 'blocked_by_gate' ELSE 'dry_run_verified' END FROM dispatch_items WHERE run_id=?)
          END,
          updated_at=?,revision=revision+1
        WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled'`,
      )
      .bind(
        nextTargetsJson,
        pausing ? 1 : 0,
        now,
        id,
        now,
        id,
        now,
        ctx.workspaceId,
        id,
        row.revision,
      )
      .run();
    if (!res.meta.changes) conflict();
    return respond({ run: summary(await loadRun(ctx, id)) });
  }
  if ('itemId' in action) {
    const itemSchedule = date(action.scheduledAt);
    const existing = await ctx.db
      .prepare('SELECT id FROM dispatch_items WHERE id=? AND run_id=?')
      .bind(action.itemId, id)
      .first<{ id: string }>();
    if (!existing)
      throw new ApiError(404, 'item_not_found', 'Dispatch item not found.');
    const guard =
      "run_id IN (SELECT id FROM dispatch_runs WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled')";
    const batchResults = await ctx.db.batch([
      ctx.db
        .prepare(
          'UPDATE dispatch_items SET scheduled_at=? WHERE id=? AND ' + guard,
        )
        .bind(itemSchedule, action.itemId, ctx.workspaceId, id, row.revision),
      ctx.db
        .prepare(`UPDATE dispatch_runs SET
          scheduled_at=(SELECT MIN(scheduled_at) FROM dispatch_items WHERE run_id=? AND scheduled_at IS NOT NULL),
          status=CASE
            WHEN EXISTS(SELECT 1 FROM dispatch_items WHERE run_id=? AND scheduled_at IS NOT NULL AND scheduled_at>?) THEN 'queued'
            ELSE (SELECT CASE WHEN SUM(status='stub_only')>0 THEN 'partial_stub' WHEN SUM(status!='dry_run_ready')>0 THEN 'blocked_by_gate' ELSE 'dry_run_verified' END FROM dispatch_items WHERE run_id=?)
          END,
          updated_at=?,revision=revision+1
          WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled'`)
        .bind(id, id, now, id, now, ctx.workspaceId, id, row.revision),
    ]);
    if (!batchResults.at(-1)?.meta.changes) conflict();
    const updatedRun = await loadRun(ctx, id);
    const updatedItems = await ctx.db
      .prepare(
        'SELECT id,channel_id,connector_id,account_label,status,scheduled_at FROM dispatch_items WHERE run_id=? ORDER BY rowid',
      )
      .bind(id)
      .all<{
        id: string;
        channel_id: string;
        connector_id: string;
        account_label: string | null;
        status: string;
        scheduled_at: string | null;
      }>();
    return respond({
      run: summary(updatedRun),
      items: updatedItems.results.map((item) => ({
        id: item.id,
        channelId: item.channel_id,
        connectorId: item.connector_id,
        accountLabel: item.account_label,
        status: item.status,
        scheduledAt: item.scheduled_at ?? updatedRun.scheduled_at,
      })),
    });
  }
  const scheduledAt = 'scheduledAt' in action ? date(action.scheduledAt) : null;
  const status =
    'status' in action ? 'canceled' : scheduledAt ? 'queued' : null;
  const statements: D1PreparedStatement[] = [];
  if ('scheduledAt' in action) {
    statements.push(
      ctx.db
        .prepare(
          "UPDATE dispatch_items SET scheduled_at=? WHERE run_id IN (SELECT id FROM dispatch_runs WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled')",
        )
        .bind(scheduledAt, ctx.workspaceId, id, row.revision),
    );
  }
  statements.push(
    ctx.db
      .prepare(`UPDATE dispatch_runs SET scheduled_at=?,status=COALESCE(?,(
    SELECT CASE WHEN SUM(status='stub_only')>0 THEN 'partial_stub' WHEN SUM(status!='dry_run_ready')>0 THEN 'blocked_by_gate' ELSE 'dry_run_verified' END
    FROM dispatch_items WHERE run_id=?)),updated_at=?,revision=revision+1 WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled'`)
      .bind(scheduledAt, status, id, now, ctx.workspaceId, id, row.revision),
  );
  const results = await ctx.db.batch(statements);
  if (!results.at(-1)?.meta.changes) conflict();
  return respond({ run: summary(await loadRun(ctx, id)) });
}
