import { handle } from '../../../../../../lib/server/context';
import { getDraftBrand, setDraftBrand } from '../../../../../../lib/server/brands';
export const dynamic = 'force-dynamic';
export const GET = (request: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => getDraftBrand(request, (await params).id));
export const PUT = (request: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => setDraftBrand(request, (await params).id));
