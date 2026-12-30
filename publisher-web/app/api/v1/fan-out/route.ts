import { ApiError, context, handle, respond } from '../../../../lib/server/context';
import { readInput } from '../../../../lib/server/drafts';
import { getAiProvider } from '../../../../lib/fan-out';
import { contentTypes, type ContentTypeId } from '../../../../lib/content-types';

export const dynamic = 'force-dynamic';

// Proposes channels and per-channel variants. Read-only: nothing is saved or published.
export const POST = (request: Request) =>
  handle(async () => {
    await context(request);
    const input = (await readInput(request)) as Record<string, unknown>;
    const title = typeof input.title === 'string' ? input.title : '';
    const body = typeof input.body === 'string' ? input.body : '';
    const contentType = (typeof input.contentType === 'string' ? input.contentType : 'social') as ContentTypeId;
    if (!contentTypes.some((t) => t.id === contentType))
      throw new ApiError(400, 'unknown_content_type', 'Unknown content type.');
    if (!body.trim() && !title.trim())
      throw new ApiError(400, 'missing_content', 'Pass a title or body.');
    const provider = getAiProvider();
    const proposals = await provider.proposeFanOut({ title, body, contentType });
    return respond({ provider: provider.id, contentType, proposals, liveAllowed: false });
  });
