import { handle } from '../../../../../lib/server/context';
import { updateBrand } from '../../../../../lib/server/brands';
export const dynamic = 'force-dynamic';
export const PATCH = (request: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => updateBrand(request, (await params).id));
