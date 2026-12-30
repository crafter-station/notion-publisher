import { handle } from '../../../../../../lib/server/context';
import { previewFeed } from '../../../../../../lib/server/feed-sources';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => previewFeed(request));
