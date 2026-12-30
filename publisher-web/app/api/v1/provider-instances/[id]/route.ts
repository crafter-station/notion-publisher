import { handle } from '../../../../../lib/server/context';
import { deleteProviderInstance, updateProviderInstance } from '../../../../../lib/server/provider-instances';
export const dynamic = 'force-dynamic';
type Params = { params: Promise<{ id: string }> };
export const PATCH = (request: Request, { params }: Params) => handle(async () => updateProviderInstance(request, (await params).id));
export const DELETE = (request: Request, { params }: Params) => handle(async () => deleteProviderInstance(request, (await params).id));
