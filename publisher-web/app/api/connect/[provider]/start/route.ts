import { ApiError, context, handle } from '../../../../../lib/server/context';
import { createOauthStart } from '../../../../../lib/server/connect-oauth';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ provider: string }> };

export const GET = (request: Request, { params }: Params) =>
  handle(async () => {
    // Top-level tab navigation has no Origin header, so this stays a session read plus a state write.
    const ctx = await context(request, false);
    if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
    const provider = (await params).provider;
    const url = new URL(request.url);
    const instanceId = url.searchParams.get('instanceId') || '';
    if (!instanceId) throw new ApiError(400, 'instance_required', 'Connect starts from a provider account.');
    const started = await createOauthStart(ctx.db, {
      workspaceId: ctx.workspaceId,
      provider,
      instanceId,
      origin: url.origin,
    });
    return Response.redirect(started.authorizeUrl, 302);
  });
