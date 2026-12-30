import { handle } from '../../../../../lib/server/context';
import { resolveDraft } from '../../../../../lib/server/brands';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handle(() => resolveDraft(request));
