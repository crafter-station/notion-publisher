import { env } from 'cloudflare:workers';
import { context, handle, respond } from '../../../../../lib/server/context';
import { serializeDraft } from '../../../../../lib/server/drafts';
import { ensureBrands } from '../../../../../lib/server/brands';

export const dynamic = 'force-dynamic';

type PublicationRow = { id: string; draft_id: string; status: string; error: string | null; due: string | null; updated: string; channel: string; brand_id: string | null };

export async function GET(request: Request) {
  return handle(async () => {
    const ctx = await context(request);
    await ensureBrands(ctx.db, ctx.workspaceId);
    const assignments = await ctx.db.prepare('SELECT draft_id, brand_id FROM draft_brands WHERE workspace_id=?')
      .bind(ctx.workspaceId).all<{ draft_id: string; brand_id: string }>();
    const exists = await ctx.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='publications'").first();
    const transport = (env as unknown as Record<string, string>).OPEN_PUBLISHER_PROVIDER_MOCK === '1' ? 'test' : 'provider';
    const publications = exists
      ? (await ctx.db.prepare("SELECT id, draft_id, status, error, due, updated, json_extract(snapshot,'$.target.channel') AS channel, json_extract(snapshot,'$.target.brandId') AS brand_id FROM publications WHERE workspace_id=? AND transport=? AND draft_id IS NOT NULL ORDER BY updated DESC")
          .bind(ctx.workspaceId, transport).all<PublicationRow>()).results
      : [];
    // Include older drafts that the composer's latest-100 list does not return.
    const extra = await ctx.db.prepare("SELECT * FROM drafts WHERE workspace_id=? ORDER BY updated_at DESC LIMIT 400 OFFSET 100").bind(ctx.workspaceId).all<Record<string, unknown>>();
    return respond({
      extraDrafts: extra.results.map(serializeDraft),
      assignments: Object.fromEntries(assignments.results.map((a) => [a.draft_id, a.brand_id])),
      publications: publications.map((p) => ({
        id: p.id, draftId: p.draft_id, status: p.status, error: p.error,
        due: p.due, updated: p.updated, channel: p.channel, brandId: p.brand_id,
      })),
    });
  });
}
