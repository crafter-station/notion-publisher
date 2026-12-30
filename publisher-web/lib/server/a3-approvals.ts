import { z } from 'zod';
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import { canonical, connectors } from './orchestrator';

const states = z.enum(['pending', 'approved_once', 'consumed', 'revoked']);
export const approvalFilters = {
  draftId: z.uuid().optional(),
  channelId: z.string().min(1).max(80).optional(),
  status: states.optional(),
};
const note = z.string().max(2000);
const create = z.strictObject({
  draftId: z.uuid(),
  campaignLabel: z.string().trim().min(1).max(200),
  channelId: z.string().min(1).max(80),
  accountLabel: z.string().trim().max(600).nullish(),
  status: z.enum(['pending', 'approved_once']).default('pending'),
  note: note.default(''),
  expiresAt: z.iso.datetime({ offset: true }).nullish(),
  draftRevision: z.number().int().positive().optional(),
});
const patch = z
  .strictObject({
    status: z.enum(['approved_once', 'consumed', 'revoked']).optional(),
    note: note.optional(),
  })
  .refine((input) => input.note !== undefined || !!input.status);
const projection = `SELECT a.id,a.draft_id AS draftId,a.draft_revision AS draftRevision,a.campaign_label AS campaignLabel,
  a.channel_id AS channelId,NULLIF(a.account_label,'') AS accountLabel,a.status,a.approved_by AS approvedBy,
  a.approved_at AS approvedAt,a.note,a.expires_at AS expiresAt,a.created_at AS createdAt,a.updated_at AS updatedAt,
  d.revision AS currentRevision FROM a3_approvals a JOIN drafts d ON d.workspace_id=a.workspace_id AND d.id=a.draft_id WHERE a.workspace_id=?`;
type Ctx = Awaited<ReturnType<typeof context>>;
type Entry = {
  id: string;
  status: z.infer<typeof states>;
  draftRevision: number;
  currentRevision: number;
  expiresAt: string | null;
};
function present(row: Entry) {
  const expired = !!row.expiresAt && row.expiresAt <= new Date().toISOString();
  const stale = row.draftRevision !== row.currentRevision;
  return {
    ...row,
    expired,
    stale,
    usable: row.status === 'approved_once' && !expired && !stale,
    liveAllowed: false,
  };
}
async function entry(ctx: Ctx, id: string) {
  const row = await ctx.db
    .prepare(projection + ' AND a.id=?')
    .bind(ctx.workspaceId, id)
    .first<Entry>();
  if (!row)
    throw new ApiError(404, 'approval_not_found', 'Approval not found.');
  return present(row);
}
function invalid(): never {
  throw new ApiError(
    400,
    'invalid_approval',
    'Check the approval scope, status and expiration.',
  );
}
function conflict(): never {
  throw new ApiError(
    409,
    'approval_conflict',
    'Check the draft revision, approval status and expiry.',
  );
}
function human(ctx: Ctx, request: Request) {
  if (request.headers.has('authorization') || ctx.role === 'editor')
    throw new ApiError(
      403,
      'human_approver_required',
      'A signed-in approver or administrator must record this decision.',
    );
}
export async function listApprovals(request: Request) {
  const ctx = await context(request);
  const parsed = z
    .strictObject(approvalFilters)
    .safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) invalid();
  const { draftId, channelId, status } = parsed.data;
  const channel = channelId ? canonical(channelId) : null;
  const rows = await ctx.db
    .prepare(
      projection +
        ` AND (? IS NULL OR a.draft_id=?) AND (? IS NULL OR a.channel_id=?) AND (? IS NULL OR a.status=?) ORDER BY a.rowid DESC`,
    )
    .bind(
      ctx.workspaceId,
      draftId ?? null,
      draftId ?? null,
      channel,
      channel,
      status ?? null,
      status ?? null,
    )
    .all<Entry>();
  return respond({ items: rows.results.map(present) });
}
export async function createApproval(request: Request) {
  const ctx = await context(request, true);
  const parsed = create.safeParse(await readInput(request));
  if (!parsed.success) invalid();
  const data = parsed.data;
  const approved = data.status === 'approved_once';
  if (approved) human(ctx, request);
  const channel = canonical(data.channelId);
  if (!connectors().some((c) => c.channels.includes(channel))) invalid();
  const now = new Date().toISOString();
  if (
    data.expiresAt &&
    (!Number.isFinite(Date.parse(data.expiresAt)) ||
      Date.parse(data.expiresAt) <= Date.now())
  )
    invalid();
  const expires = data.expiresAt
    ? new Date(data.expiresAt).toISOString()
    : null;
  const draft = await ctx.db
    .prepare('SELECT revision FROM drafts WHERE workspace_id=? AND id=?')
    .bind(ctx.workspaceId, data.draftId)
    .first<{ revision: number }>();
  if (!draft) throw new ApiError(404, 'draft_not_found', 'Draft not found.');
  if (data.draftRevision && data.draftRevision !== draft.revision) conflict();
  const id = crypto.randomUUID();
  const scope = [
    ctx.workspaceId,
    data.draftId,
    draft.revision,
    channel,
    data.accountLabel ?? '',
  ];
  const results = await ctx.db.batch([
    ctx.db
      .prepare(
        `UPDATE a3_approvals SET status='revoked',updated_at=? WHERE workspace_id=? AND draft_id=? AND draft_revision=? AND channel_id=? AND account_label=? AND status IN ('pending','approved_once') AND expires_at<=?`,
      )
      .bind(now, ...scope, now),
    ctx.db
      .prepare(`INSERT INTO a3_approvals(id,workspace_id,draft_id,draft_revision,channel_id,account_label,campaign_label,status,approved_by,approved_at,note,expires_at,created_at,updated_at)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? FROM drafts WHERE workspace_id=? AND id=? AND revision=? ON CONFLICT DO NOTHING`)
      .bind(
        id,
        ...scope,
        data.campaignLabel,
        data.status,
        approved ? ctx.userId : null,
        approved ? now : null,
        data.note,
        expires,
        now,
        now,
        ctx.workspaceId,
        data.draftId,
        draft.revision,
      ),
  ]);
  if (!results[1].meta.changes) conflict();
  return respond(await entry(ctx, id), 201);
}
export async function updateApproval(request: Request, id: string) {
  const ctx = await context(request, true);
  human(ctx, request);
  const parsed = patch.safeParse(await readInput(request));
  if (!parsed.success) invalid();
  const previous = await entry(ctx, id);
  const { status, note } = parsed.data;
  if (previous.status === 'consumed' || previous.status === 'revoked')
    conflict();
  if (status === 'approved_once' && previous.status !== 'pending') conflict();
  if (status === 'consumed' && previous.status !== 'approved_once') conflict();
  const now = new Date().toISOString();
  const result = await ctx.db
    .prepare(`UPDATE a3_approvals SET status=?,note=COALESCE(?,note),updated_at=?,
    approved_by=COALESCE(?,approved_by),approved_at=COALESCE(?,approved_at)
    WHERE workspace_id=? AND id=? AND status=? AND (?='revoked' OR
    ((expires_at IS NULL OR expires_at>?) AND draft_revision=(SELECT revision FROM drafts WHERE id=a3_approvals.draft_id AND workspace_id=a3_approvals.workspace_id)))`)
    .bind(
      status ?? previous.status,
      note ?? null,
      now,
      status === 'approved_once' ? ctx.userId : null,
      status === 'approved_once' ? now : null,
      ctx.workspaceId,
      id,
      previous.status,
      status ?? null,
      now,
    )
    .run();
  if (!result.meta.changes) conflict();
  return respond(await entry(ctx, id));
}
