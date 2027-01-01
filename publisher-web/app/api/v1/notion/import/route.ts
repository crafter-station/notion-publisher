import {
  context,
  handle,
  respond,
  ApiError,
} from '../../../../../lib/server/context';
import { readInput, parseDraft } from '../../../../../lib/server/drafts';
import { validateDraftBrand } from '../../../../../lib/server/brands';
import {
  notionContent,
  notionSnapshot,
} from '../../../../../lib/notion-content';
import { listLocalNotionBridgeFixtures } from '../../../../../lib/notion-bridge-preview';
import { readNotionPage } from '../../../../../lib/server/notion';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  return handle(async () => {
    const ctx = await context(request, true);
    const input = await readInput(request);
    const requestedBrand = (input as { brandId?: unknown } | null)?.brandId;
    const brandId =
      requestedBrand === undefined || requestedBrand === null || requestedBrand === ''
        ? null
        : await validateDraftBrand(ctx.db, ctx.workspaceId, ctx.role, requestedBrand);
    const requestedFixtureId =
      typeof input?.fixtureId === 'string'
        ? input.fixtureId.trim()
        : typeof input?.pageId === 'string' && input.pageId.startsWith('fixture-')
          ? input.pageId.trim()
          : null;

    if (requestedFixtureId) {
      const fixture = listLocalNotionBridgeFixtures().find(
        (row) => row.id === requestedFixtureId,
      );
      if (!fixture) {
        throw new ApiError(
          400,
          'invalid_page',
          'Select a valid Notion record or preview fixture.',
        );
      }
      const content = parseDraft(fixture.draftPayload);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      // Local fixture import stays strictly dry-run: zero live Notion reads/writes
      // and no live notion_links row.
      const insertDraft = ctx.db
        .prepare(
          'INSERT INTO drafts (id,workspace_id,title,body,versions,channel_settings,publication_set,status,revision,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,1,?,?,?,?)',
        )
        .bind(
          id,
          ctx.workspaceId,
          content.title,
          content.body,
          content.versions,
          content.channelSettings || '{}',
          'null',
          'draft',
          ctx.userId,
          ctx.userId,
          now,
          now,
        );
      if (brandId) {
        await ctx.db.batch([
          insertDraft,
          ctx.db
            .prepare(
              'INSERT INTO draft_brands (workspace_id, draft_id, brand_id, updated_at) VALUES (?,?,?,?) ON CONFLICT(workspace_id, draft_id) DO NOTHING',
            )
            .bind(ctx.workspaceId, id, brandId, now),
        ]);
      } else {
        await insertDraft.run();
      }
      return respond(
        {
          id,
          brandId,
          imported: true,
          source: 'local_fixture',
          fixtureId: fixture.id,
          dryRun: true,
          notionWritten: false,
        },
        201,
      );
    }

    if (
      typeof input?.pageId !== 'string' ||
      !/^(?:[a-f0-9]{32}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.test(
        input.pageId,
      )
    )
      throw new ApiError(
        400,
        'invalid_page',
        'Select a valid Notion record.',
      );
    const pageId = input.pageId.replaceAll('-', '').toLowerCase();
    const existing = await ctx.db
      .prepare(
        'SELECT draft_id FROM notion_links WHERE workspace_id=? AND page_id=?',
      )
      .bind(ctx.workspaceId, pageId)
      .first<{ draft_id: string }>();
    if (existing) return respond({ id: existing.draft_id, imported: false });
    let row;
    try {
      row = await readNotionPage(pageId);
    } catch (error) {
      const concurrent = await ctx.db
        .prepare(
          'SELECT draft_id FROM notion_links WHERE workspace_id=? AND page_id=?',
        )
        .bind(ctx.workspaceId, pageId)
        .first<{ draft_id: string }>();
      if (concurrent)
        return respond({ id: concurrent.draft_id, imported: false });
      throw error;
    }
    const content = parseDraft(notionContent(row.properties));
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(ctx.workspaceId + ':' + pageId),
    );
    const id =
      'notion-' +
      Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('');
    const now = new Date().toISOString();
    // A transaction and deterministic ID make concurrent imports idempotent.
    // Never update an existing draft: it may contain newer team edits.
    const statements = [
      ctx.db
        .prepare(
          'INSERT INTO drafts (id,workspace_id,title,body,versions,channel_settings,status,revision,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?,?,?) ON CONFLICT(id) DO NOTHING',
        )
        .bind(
          id,
          ctx.workspaceId,
          content.title,
          content.body,
          content.versions,
          content.channelSettings || '{}',
          'draft',
          ctx.userId,
          ctx.userId,
          now,
          now,
        ),
      ctx.db
        .prepare(
          'INSERT INTO notion_links (workspace_id,page_id,draft_id,notion_url,remote_edited_at,remote_snapshot,imported_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(workspace_id,page_id) DO NOTHING',
        )
        .bind(
          ctx.workspaceId,
          pageId,
          id,
          row.url,
          row.last_edited_time,
          notionSnapshot(row.properties),
          now,
        ),
    ];
    if (brandId) {
      statements.push(
        ctx.db
          .prepare(
            'INSERT INTO draft_brands (workspace_id, draft_id, brand_id, updated_at) VALUES (?,?,?,?) ON CONFLICT(workspace_id, draft_id) DO NOTHING',
          )
          .bind(ctx.workspaceId, id, brandId, now),
      );
    }
    await ctx.db.batch(statements);
    return respond({ id, brandId, imported: true }, 201);
  });
}
