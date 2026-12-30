import { handle } from '../../../../../../lib/server/context';
import { draftFromFeed } from '../../../../../../lib/server/feed-sources';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handle(() => draftFromFeed(request));
