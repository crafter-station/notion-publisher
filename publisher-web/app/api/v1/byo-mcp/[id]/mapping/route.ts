import { handle } from '../../../../../../lib/server/context';
import { mapByoMcpTool } from '../../../../../../lib/server/byo-mcp';

export const dynamic = 'force-dynamic';
export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => mapByoMcpTool(request, (await params).id));
