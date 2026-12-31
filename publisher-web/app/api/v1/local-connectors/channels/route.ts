import { handle } from '../../../../../lib/server/context';
import { readLocalConnectorChannels } from '../../../../../lib/server/local-connectors';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handle(() => readLocalConnectorChannels(request));
