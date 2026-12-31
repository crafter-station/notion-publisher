import { handle } from '../../../../../../lib/server/context';
import { undoLocalImport } from '../../../../../../lib/server/local-connectors';
export const dynamic = 'force-dynamic';
type Params = { params: Promise<{ instanceId: string }> };
export const DELETE = (request: Request, { params }: Params) =>
  handle(async () => undoLocalImport(request, (await params).instanceId));
