import { handle } from '../../../../lib/server/context';
import { publications } from '../../../../lib/server/publications';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => publications(request));
export const POST = GET;
