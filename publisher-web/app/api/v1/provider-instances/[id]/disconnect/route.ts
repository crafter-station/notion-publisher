import { handle } from '../../../../../../lib/server/context';
import { disconnectProviderInstance } from '../../../../../../lib/server/provider-instances';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export const POST = (request: Request, { params }: Params) =>
  handle(async () => disconnectProviderInstance(request, (await params).id));
