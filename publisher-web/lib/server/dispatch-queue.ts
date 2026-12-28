import { z } from 'zod';
import { ApiError, context, respond } from './context';
import { readInput, serializeDraft } from './drafts';
import {
  connectorIds,
  inputSchema,
  orchestrate,
  routeTargets,
  schedule,
  type AccountSet,
  type Target,
} from './orchestrator';

type Ctx = Awaited<ReturnType<typeof context>>;
const statuses = [
  'queued',
  'dry_run_verified',
  'partial_stub',
  'blocked_by_gate',
  'canceled',
] as const;
const patchSchema = z.union([
  z.strictObject({ action: z.literal('reverify') }),
  z.strictObject({ status: z.literal('canceled') }),
  z.strictObject({ scheduledAt: schedule }),
]);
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
  targets_json: string;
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
  return {
    id: row.id,
    draftId: row.draft_id,
    draftRevision: row.draft_revision,
    draftTitle: row.draft_title,
    publicationSetId: row.publication_set_id,
    mode: row.mode,
    status: row.status,
    scheduledAt: row.scheduled_at,
    requestedBy: row.requested_by,
    notionWritebackStatus: row.notion_writeback_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revision: row.revision,
    liveAllowed: false,
  };
}
async function loadRun(ctx: Ctx, id: string) {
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
async function verify(
  ctx: Ctx,
  draftId: string,
  input: z.infer<typeof inputSchema>,
  previous?: Row,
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
  const set = previous
    ? undefined
    : await resolveSet(ctx, input.publicationSetId, draft.publicationSet);
  const targets: Target[] = previous
    ? JSON.parse(previous.targets_json)
    : routeTargets(input, draft, set);
  const id = previous?.id ?? crypto.randomUUID();
  const scheduledAt = previous
    ? previous.scheduled_at
    : date(input.scheduledAt);
  const now = new Date().toISOString();
  const plan = orchestrate(draft, targets, draft.linked);
  const status = scheduledAt && scheduledAt > now ? 'queued' : plan.status;
  const serialized = JSON.stringify(plan.items);
  if (new TextEncoder().encode(serialized).length > 900000)
    throw new ApiError(
      413,
      'preview_too_large',
      'Reduce draft size or select fewer destinations.',
    );
  const writeback = JSON.stringify(plan.notionWritebackPlan);
  const statements: D1PreparedStatement[] = [];
  const revision = previous?.revision ?? 1;
  // D1 batches are transactional. Replace items while the old revision still
  // matches, then advance it last so a concurrent cancellation wins safely.
  const guard =
    "run_id IN (SELECT id FROM dispatch_runs WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled')";
  if (previous) {
    statements.push(
      ctx.db
        .prepare('DELETE FROM dispatch_items WHERE ' + guard)
        .bind(ctx.workspaceId, id, revision),
    );
  } else {
    statements.push(
      ctx.db
        .prepare(`INSERT INTO dispatch_runs
      (id,workspace_id,draft_id,draft_revision,publication_set_id,targets_json,mode,status,scheduled_at,requested_by,notion_writeback_status,notion_writeback_plan_json,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'dry_run',?,?,?,'preview_only',?,?,?)`)
        .bind(
          id,
          ctx.workspaceId,
          draftId,
          draft.revision,
          set?.id ?? null,
          JSON.stringify(targets),
          status,
          scheduledAt,
          ctx.userId,
          writeback,
          now,
          now,
        ),
    );
  }
  statements.push(
    ctx.db
      .prepare(`INSERT INTO dispatch_items
    (id,run_id,channel_id,connector_id,account_label,status,gate_reasons_json,payload_preview_json,created_at)
    SELECT j.value->>'id',r.id,j.value->>'channelId',j.value->>'connectorId',j.value->>'accountLabel',
      j.value->>'status',j.value->'gateReasons',j.value->'payloadPreview',?
    FROM dispatch_runs r, json_each(?) j WHERE r.workspace_id=? AND r.id=? AND r.revision=? AND r.status!='canceled'`)
      .bind(now, serialized, ctx.workspaceId, id, revision),
  );
  if (previous)
    statements.push(
      ctx.db
        .prepare(`UPDATE dispatch_runs SET status=?,draft_revision=?,notion_writeback_plan_json=?,updated_at=?,revision=revision+1
    WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled'`)
        .bind(
          status,
          draft.revision,
          writeback,
          now,
          ctx.workspaceId,
          id,
          revision,
        ),
    );
  const results = await ctx.db.batch(statements);
  if (!results.at(-1)?.meta.changes) conflict();
  return respond(
    {
      run: summary(await loadRun(ctx, id)),
      items: plan.items,
      notionWritebackPlan: plan.notionWritebackPlan,
    },
    previous ? 200 : 201,
  );
}
export async function createDispatch(request: Request, id: string) {
  const ctx = await editor(request);
  const input = inputSchema.safeParse(await readInput(request));
  if (!input.success)
    throw new ApiError(
      400,
      'invalid_dispatch',
      'Only dry-run destination and schedule options are accepted.',
    );
  return verify(ctx, id, input.data);
}
export async function listQueue(request: Request) {
  const ctx = await context(request);
  const filters = z
    .strictObject({
      status: z.enum(statuses).optional(),
      connector: z.enum(connectorIds).optional(),
      after: z.uuid().optional(),
    })
    .safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!filters.success)
    throw new ApiError(400, 'invalid_filter', 'Invalid queue filter.');
  const { status, connector, after } = filters.data;
  const cursor = after ? await loadRun(ctx, after) : null;
  const rows = await ctx.db
    .prepare(`SELECT r.id,r.draft_id,r.draft_revision,d.title AS draft_title,r.publication_set_id,r.mode,r.status,r.scheduled_at,
    r.requested_by,r.notion_writeback_status,r.revision,r.created_at,r.updated_at,
    (SELECT json_group_array(json_object('channelId',channel_id,'connectorId',connector_id,'accountLabel',account_label,'status',status,'gateReasons',json(gate_reasons_json))) FROM dispatch_items WHERE run_id=r.id) AS summaries
    ${joinDraft} WHERE r.workspace_id=? AND (? IS NULL OR r.status=?)
    AND (? IS NULL OR EXISTS(SELECT 1 FROM dispatch_items WHERE run_id=r.id AND connector_id=?))
    AND (? IS NULL OR (r.created_at,r.id)<(?,?)) ORDER BY r.created_at DESC,r.id DESC LIMIT 26`)
    .bind(
      ctx.workspaceId,
      status ?? null,
      status ?? null,
      connector ?? null,
      connector ?? null,
      after ?? null,
      cursor?.created_at ?? null,
      after ?? null,
    )
    .all<Row & { summaries: string }>();
  const items = rows.results
    .slice(0, 25)
    .map((row) => ({ ...summary(row), items: JSON.parse(row.summaries) }));
  return respond({
    items,
    nextCursor: rows.results.length > 25 ? items.at(-1)?.id : null,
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
  if ('action' in action) return verify(ctx, row.draft_id, {}, row);
  const scheduledAt = 'scheduledAt' in action ? date(action.scheduledAt) : null;
  const status =
    'status' in action ? 'canceled' : scheduledAt ? 'queued' : null;
  const result = await ctx.db
    .prepare(`UPDATE dispatch_runs SET scheduled_at=?,status=COALESCE(?,(
    SELECT CASE WHEN SUM(status='stub_only')>0 THEN 'partial_stub' WHEN SUM(status!='dry_run_ready')>0 THEN 'blocked_by_gate' ELSE 'dry_run_verified' END
    FROM dispatch_items WHERE run_id=?)),updated_at=?,revision=revision+1 WHERE workspace_id=? AND id=? AND revision=? AND status!='canceled'`)
    .bind(
      scheduledAt,
      status,
      id,
      new Date().toISOString(),
      ctx.workspaceId,
      id,
      row.revision,
    )
    .run();
  if (!result.meta.changes) conflict();
  return respond({ run: summary(await loadRun(ctx, id)) });
}
