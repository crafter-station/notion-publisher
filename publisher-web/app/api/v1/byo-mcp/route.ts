import { handle } from '../../../../lib/server/context';
import { createByoMcp, listByoMcp } from '../../../../lib/server/byo-mcp';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => listByoMcp(request));
export const POST = (request: Request) => handle(() => createByoMcp(request));
