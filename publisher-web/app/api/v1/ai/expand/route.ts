import { context, handle, respond, ApiError } from '../../../../../lib/server/context';
import { readInput } from '../../../../../lib/server/drafts';
import { expandDraft, setMockRequested } from '../../../../../lib/server/ai-providers';
import { contentTypes, type ContentTypeId } from '../../../../../lib/content-types';

export const dynamic = 'force-dynamic';

// Expands one post into per-channel variants. Proposals only; nothing is saved or published.
export const POST = (request: Request) =>
  handle(async () => {
    await context(request);
    setMockRequested(request);
    const input = (await readInput(request)) as Record<string, unknown>;
    const title = typeof input.title === 'string' ? input.title.slice(0, 500) : '';
    const body = typeof input.body === 'string' ? input.body.slice(0, 10000) : '';
    const contentType = (typeof input.contentType === 'string' ? input.contentType : 'social') as ContentTypeId;
    if (!contentTypes.some((t) => t.id === contentType))
      throw new ApiError(400, 'unknown_content_type', 'Unknown content type.');
    if (!body.trim() && !title.trim())
      throw new ApiError(400, 'missing_content', 'Write or generate a post before expanding.');
    const result = await expandDraft({ title, body, contentType });
    return respond({ ...result, dryRunOnly: true, liveAllowed: false });
  });
