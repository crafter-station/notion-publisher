import { handle } from '../../../../../lib/server/context';
import { importLocalConnector } from '../../../../../lib/server/local-connectors';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handle(() => importLocalConnector(request));
