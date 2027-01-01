import { handle } from '../../../../lib/server/context';
import { listLocalConnectors } from '../../../../lib/server/local-connectors';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => listLocalConnectors(request));
