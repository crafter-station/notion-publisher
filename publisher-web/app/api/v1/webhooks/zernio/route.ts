import { handle, respond } from '../../../../../lib/server/context';
import { applyZernioWebhook } from '../../../../../lib/server/zernio/webhooks';

export const POST = (request: Request) =>
  handle(async () => {
    const rawBody = await request.text();
    const result = await applyZernioWebhook(rawBody, request.headers);
    return respond(result);
  });
