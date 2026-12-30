import { handle } from '../../../../lib/server/context';
import { createProviderInstance, listProviderInstances } from '../../../../lib/server/provider-instances';
export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handle(() => listProviderInstances(request));
export const POST = (request: Request) => handle(() => createProviderInstance(request));
