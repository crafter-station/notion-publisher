import { handle } from '../../../../../../lib/server/context';
import { setBrandRoute } from '../../../../../../lib/server/brands';
export const dynamic = 'force-dynamic';
export const PUT = (request: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => setBrandRoute(request, (await params).id));
