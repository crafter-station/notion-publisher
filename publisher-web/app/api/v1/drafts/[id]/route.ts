import {
  ApiError,
  context,
  handle,
  respond,
} from '../../../../../lib/server/context';
import {
  parseDraft,
  resolveDraftPublicationSet,
  readInput,
  serializeDraft,
} from '../../../../../lib/server/drafts';
type Params = { params: Promise<{ id: string }> };
export const dynamic = 'force-dynamic';
export async function GET(request: Request, { params }: Params) {
  return handle(async () => {
    const ctx = await context(request),
      { id } = await params;
    const row = await ctx.db
      .prepare('SELECT * FROM drafts WHERE id=? AND workspace_id=?')
      .bind(id, ctx.workspaceId)
      .first<Record<string, unknown>>();
    if (!row)
      throw new ApiError(
        404,
        'draft_not_found',
        'Draft not found.',
      );
    const notion = await ctx.db
      .prepare(
        'SELECT page_id,notion_url,remote_edited_at,imported_at FROM notion_links WHERE draft_id=? AND workspace_id=?',
      )
      .bind(id, ctx.workspaceId)
      .first();
    return respond({ ...serializeDraft(row), notion });
  });
}
export async function PATCH(request: Request, { params }: Params) {
  return handle(async () => {
    const ctx = await context(request, true),
      { id } = await params,
      raw = await readInput(request),
      input = parseDraft(raw);
    if (!Number.isSafeInteger(raw.revision) || raw.revision < 1)
      throw new ApiError(
        400,
        'revision_required',
        'Include the draft revision you are editing.',
      );
    if (input.mediaIds !== undefined) {
      if (ctx.role === 'approver')
        throw new ApiError(
          403,
          'editor_required',
          'Changing files requires an editor or administrator.',
        );
      const ids: string[] = JSON.parse(input.mediaIds);
      if (ids.length) {
        const valid = await ctx.db
          .prepare(
            `SELECT COUNT(*) AS count FROM media_uploads WHERE workspace_id=? AND state='ready' AND id IN (${ids.map(() => '?').join(',')})`,
          )
          .bind(ctx.workspaceId, ...ids)
          .first<{ count: number }>();
        if (valid?.count !== ids.length)
          throw new ApiError(
            409,
            'media_not_ready',
            'All files must be ready and belong to this workspace.',
          );
      }
    }
    let publicationSet: string | undefined;
    if (input.publicationSet !== undefined) {
      const previous = await ctx.db
        .prepare(
          'SELECT publication_set FROM drafts WHERE id=? AND workspace_id=?',
        )
        .bind(id, ctx.workspaceId)
        .first<{ publication_set: string }>();
      if (!previous)
        throw new ApiError(
          404,
          'draft_not_found',
          'Draft not found.',
        );
      publicationSet = await resolveDraftPublicationSet(
        ctx,
        input.publicationSet,
        previous.publication_set,
      );
    }
    const now = new Date().toISOString();
    const groups: unknown = raw.variantGroups;
    if (groups !== undefined) {
      const ids: string[] = JSON.parse(input.mediaIds ?? '[]');
      if (
        !groups ||
        typeof groups !== 'object' ||
        Array.isArray(groups) ||
        Object.entries(groups).some(
          ([key, value]) =>
            !ids.includes(key) ||
            typeof value !== 'string' ||
            !/^[a-zA-Z0-9_-]{0,100}$/.test(value),
        )
      )
        throw new ApiError(
          400,
          'invalid_variant_group',
          'Use up to 100 letters, numbers, hyphens, or underscores per group.',
        );
    }
    // Recheck readiness atomically in case an unused asset was removed after validation.
    const update = ctx.db
      .prepare(
        `UPDATE drafts SET title=?,body=?,versions=?,channel_settings=COALESCE(?,channel_settings),
          media_ids=COALESCE(?,media_ids),publication_set=COALESCE(?,publication_set),
          revision=revision+1,updated_by=?,updated_at=?,status='draft'
        WHERE id=? AND workspace_id=? AND revision=?
          AND NOT EXISTS (
            SELECT 1 FROM json_each(?) m WHERE NOT EXISTS (
              SELECT 1 FROM media_uploads u WHERE u.id=m.value
                AND u.workspace_id=drafts.workspace_id AND u.state='ready'
            )
          )`,
      )
      .bind(
        input.title,
        input.body,
        input.versions,
        input.channelSettings ?? null,
        input.mediaIds ?? null,
        publicationSet ?? null,
        ctx.userId,
        now,
        id,
        ctx.workspaceId,
        raw.revision,
        input.mediaIds ?? '[]',
      );
    // Keep group edits and the revision bump atomic. A stale revision changes neither.
    const result = groups
      ? (
          await ctx.db.batch([
            update,
            ctx.db
              .prepare(
                `UPDATE media_uploads SET variant_group=NULLIF(g.value,'')
       FROM json_each(?) AS g WHERE media_uploads.id=g.key AND changes()=1
       AND workspace_id=? AND state='ready'`,
              )
              .bind(JSON.stringify(groups), ctx.workspaceId),
          ])
        )[0]
      : await update.run();
    if (!result.meta.changes)
      throw new ApiError(
        409,
        'revision_conflict',
        'This draft changed. Reload the latest version before saving.',
      );
    return respond({
      id,
      revision: raw.revision + 1,
      status: 'draft',
      updated_at: now,
    });
  });
}

export async function DELETE(request: Request, { params }: Params) {
  return handle(async () => {
    const ctx = await context(request, true);
    if (ctx.role === 'approver') {
      throw new ApiError(
        403,
        'editor_required',
        'Deleting drafts requires an editor or administrator.',
      );
    }
    const { id } = await params;
    const existing = await ctx.db
      .prepare('SELECT id FROM drafts WHERE id=? AND workspace_id=?')
      .bind(id, ctx.workspaceId)
      .first<{ id: string }>();
    if (!existing) {
      throw new ApiError(404, 'draft_not_found', 'Draft not found.');
    }

    // Strictly local dry-run cleanup scoped to this workspace; no external API calls.
    const hasEvergreen = await ctx.db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='evergreen_rules'",
      )
      .first<{ name: string }>()
      .catch(() => null);

    const statements: D1PreparedStatement[] = [
      ctx.db
        .prepare(
          `DELETE FROM dispatch_items
           WHERE run_id IN (
             SELECT id FROM dispatch_runs WHERE workspace_id=? AND draft_id=?
           )`,
        )
        .bind(ctx.workspaceId, id),
      ctx.db
        .prepare(
          'DELETE FROM dispatch_runs WHERE workspace_id=? AND draft_id=?',
        )
        .bind(ctx.workspaceId, id),
      ctx.db
        .prepare(
          'DELETE FROM a3_approvals WHERE workspace_id=? AND draft_id=?',
        )
        .bind(ctx.workspaceId, id),
      ctx.db
        .prepare(
          'DELETE FROM notion_links WHERE workspace_id=? AND draft_id=?',
        )
        .bind(ctx.workspaceId, id),
      ctx.db
        .prepare(
          `DELETE FROM media_upload_parts
           WHERE upload_id IN (
             SELECT id FROM media_uploads WHERE workspace_id=? AND draft_id=?
           )`,
        )
        .bind(ctx.workspaceId, id),
      ctx.db
        .prepare(
          'DELETE FROM media_uploads WHERE workspace_id=? AND draft_id=?',
        )
        .bind(ctx.workspaceId, id),
      ctx.db
        .prepare(
          'DELETE FROM typefully_drafts WHERE workspace_id=? AND draft_id=?',
        )
        .bind(ctx.workspaceId, id),
      ctx.db
        .prepare(
          'DELETE FROM notion_writes WHERE workspace_id=? AND draft_id=?',
        )
        .bind(ctx.workspaceId, id),
    ];

    if (hasEvergreen?.name) {
      statements.push(
        ctx.db
          .prepare(
            'UPDATE evergreen_rules SET draft_id=NULL WHERE team_id=? AND draft_id=?',
          )
          .bind(ctx.workspaceId, id),
      );
    }

    statements.push(
      ctx.db
        .prepare('DELETE FROM drafts WHERE workspace_id=? AND id=?')
        .bind(ctx.workspaceId, id),
    );

    const results = await ctx.db.batch(statements);
    if (!results.at(-1)?.meta?.changes) {
      throw new ApiError(404, 'draft_not_found', 'Draft not found.');
    }

    return respond({
      deleted: true,
      id,
      dryRunOnly: true,
      liveAllowed: false,
      externalCallsMade: 0,
    });
  });
}
