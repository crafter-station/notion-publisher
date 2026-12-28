import { context, handle, respond } from '../../../../lib/server/context';
import { connectors } from '../../../../lib/server/orchestrator';
import { loadWorkspaceRoutingRules } from '../../../../lib/server/routing-rules';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) =>
  handle(async () => {
    const ctx = await context(request);
    const customRules = await loadWorkspaceRoutingRules(
      ctx.db,
      ctx.workspaceId,
    );
    return respond({ items: connectors(customRules), liveAllowed: false });
  });
