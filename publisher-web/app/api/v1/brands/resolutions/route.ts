import { handle } from '../../../../../lib/server/context';
import { listResolutions } from '../../../../../lib/server/brands';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => listResolutions(request));
