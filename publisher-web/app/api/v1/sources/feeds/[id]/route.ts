import { handle } from '../../../../../../lib/server/context';
import { deleteFeed } from '../../../../../../lib/server/feed-sources';
export const dynamic = 'force-dynamic';
export const DELETE = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => deleteFeed(request, (await params).id));
