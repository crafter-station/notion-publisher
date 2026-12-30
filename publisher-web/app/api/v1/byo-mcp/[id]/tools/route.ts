import { handle } from '../../../../../../lib/server/context';
import { listByoMcpTools } from '../../../../../../lib/server/byo-mcp';

export const dynamic = 'force-dynamic';
export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => listByoMcpTools(request, (await params).id));
