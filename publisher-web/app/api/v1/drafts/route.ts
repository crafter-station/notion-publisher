import { validateDraftBrand } from '../../../../lib/server/brands';
import { ApiError, context, handle, respond } from '../../../../lib/server/context';
import {
  parseDraft,
  resolveDraftPublicationSet,
  readInput,
  serializeDraft,
} from '../../../../lib/server/drafts';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return handle(async () => {
    const ctx = await context(request);
    const status = new URL(request.url).searchParams.get('status');
    if (status !== null && !['draft', 'in_review', 'approved'].includes(status))
      throw new ApiError(400, 'invalid_status', 'Invalid review status.');
    const rows = await ctx.db
      .prepare(
        status === null
          ? 'SELECT * FROM drafts WHERE workspace_id=? ORDER BY updated_at DESC LIMIT 100'
          : 'SELECT * FROM drafts WHERE workspace_id=? AND status=? ORDER BY updated_at DESC LIMIT 100',
      )
      .bind(...(status === null ? [ctx.workspaceId] : [ctx.workspaceId, status]))
      .all<Record<string, unknown>>();
    return respond({ items: rows.results.map(serializeDraft) });
  });
}
export async function POST(request: Request) {
  return handle(async () => {
    const ctx = await context(request, true),
      raw = await readInput(request),
      input = parseDraft(raw),
      id = crypto.randomUUID(),
      now = new Date().toISOString();
    if (input.mediaIds && input.mediaIds !== '[]')
      throw new ApiError(400, 'save_draft_first', 'Save the draft before uploading and attaching files.');
    const requestedBrand = (raw as { brandId?: unknown }).brandId;
    const brandId = requestedBrand === undefined || requestedBrand === null
      ? null
      : await validateDraftBrand(ctx.db, ctx.workspaceId, ctx.role, requestedBrand);
    const publicationSet = await resolveDraftPublicationSet(ctx, input.publicationSet);
    const insert = ctx.db
      .prepare(
        'INSERT INTO drafts (id,workspace_id,title,body,versions,channel_settings,publication_set,status,revision,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,1,?,?,?,?)',
      )
      .bind(
        id,
        ctx.workspaceId,
        input.title,
        input.body,
        input.versions,
        input.channelSettings || '{}',
        publicationSet ?? 'null',
        'draft',
        ctx.userId,
        ctx.userId,
        now,
        now,
      );
    if (brandId) {
      await ctx.db.batch([
        insert,
        ctx.db.prepare('INSERT INTO draft_brands (workspace_id, draft_id, brand_id, updated_at) VALUES (?,?,?,?)')
          .bind(ctx.workspaceId, id, brandId, now),
      ]);
    } else {
      await insert.run();
    }
    return respond({ id, revision: 1, status: 'draft', updated_at: now }, 201);
  });
}
