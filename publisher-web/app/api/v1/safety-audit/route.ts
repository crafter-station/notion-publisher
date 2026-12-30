import { context, handle, respond } from '../../../../lib/server/context';
import { getSafetyAudit } from '../../../../lib/server/safety-audit';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  handle(async () => {
    const ctx = await context(request);
    return respond(await getSafetyAudit(ctx));
  });
