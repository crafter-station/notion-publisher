import { handle, respond, context } from '../../../../../lib/server/context';
import { readInput } from '../../../../../lib/server/drafts';
import { fanOutEvent, normalizeEvent } from '../../../../../lib/event-fanout';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handle(async () => {
  await context(request);
  const event = normalizeEvent((await readInput(request)) as Record<string, unknown>);
  return respond({ event, provider: 'Open Publisher Events', targets: fanOutEvent(event), dryRunOnly: true, liveAllowed: false });
});
