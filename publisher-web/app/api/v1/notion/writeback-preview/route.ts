import {
  ApiError,
  context,
  handle,
  respond,
} from '../../../../../lib/server/context';
import { loadRun } from '../../../../../lib/server/dispatch-queue';
import {
  readNotionPage,
  type NotionProperty,
} from '../../../../../lib/server/notion';
import {
  publisherCollection,
  publisherDiff,
} from '../../../../../lib/notion-write-plan';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) =>
  handle(async () => {
    const ctx = await context(request);
    const runId = new URL(request.url).searchParams.get('runId');
    if (!runId) throw new ApiError(400, 'missing_run', 'Specify a simulation runId.');
    const run = await loadRun(ctx, runId);
    const link = await ctx.db
      .prepare(
        'SELECT page_id FROM notion_links WHERE workspace_id=? AND draft_id=?',
      )
      .bind(ctx.workspaceId, run.draft_id)
      .first<{ page_id: string }>();
    let props: Record<string, NotionProperty> | undefined;
    if (link) {
      try {
        // The Publisher collection ID identifies the data source, not its parent database.
        const page = await readNotionPage(
          link.page_id,
          publisherCollection.slice('collection://'.length),
        );
        props = page.properties;
      } catch {
        /* Unknown values must not be interpreted as empty fields. */
      }
    }
    return respond({
      runId,
      linked: !!link,
      source: !link ? 'unlinked' : props ? 'verified' : 'unavailable',
      ...publisherDiff(props),
    });
  });
