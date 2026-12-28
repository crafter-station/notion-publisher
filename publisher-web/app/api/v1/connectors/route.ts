import { context, handle, respond } from '../../../../lib/server/context';
import { connectors } from '../../../../lib/server/orchestrator';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) =>
  handle(async () => {
    await context(request);
    return respond({ items: connectors(), liveAllowed: false });
  });
