import { handle, respond, context, ApiError } from '../../../../../lib/server/context';
import { readInput } from '../../../../../lib/server/drafts';
import { eventErrors, fanOutEvent, normalizeEvent } from '../../../../../lib/event-fanout';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handle(async () => {
  await context(request);
  const input = await readInput(request);
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ApiError(400, 'invalid_event', 'Send an event object.');
  }
  const event = normalizeEvent(input as Record<string, unknown>);
  const errors = eventErrors(event);
  if (errors.length) throw new ApiError(400, 'invalid_event', errors.join(' '));
  return respond({ event, provider: 'Open Publisher Events', targets: fanOutEvent(event), dryRunOnly: true, liveAllowed: false });
});
