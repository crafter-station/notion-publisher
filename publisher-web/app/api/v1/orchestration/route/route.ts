import { handle } from '../../../../../lib/server/context';
import { routeProviderAccounts } from '../../../../../lib/server/provider-instances';

export const dynamic = 'force-dynamic';

export const POST = (request: Request) => handle(() => routeProviderAccounts(request));
