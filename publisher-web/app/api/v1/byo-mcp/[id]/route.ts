import { handle } from '../../../../../lib/server/context';
import { deleteByoMcp } from '../../../../../lib/server/byo-mcp';

export const dynamic = 'force-dynamic';
export const DELETE = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => deleteByoMcp(request, (await params).id));
