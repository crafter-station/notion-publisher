import { handle } from '../../../../../lib/server/context';
import { listFeeds, saveFeed } from '../../../../../lib/server/feed-sources';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => listFeeds(request));
export const POST = (request: Request) => handle(() => saveFeed(request));
