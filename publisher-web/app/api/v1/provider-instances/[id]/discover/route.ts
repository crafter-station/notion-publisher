import { handle } from '../../../../../../lib/server/context';
import { discoverProviderInstance } from '../../../../../../lib/server/provider-instances';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export const POST = (request: Request, { params }: Params) =>
  handle(async () => discoverProviderInstance(request, (await params).id));
