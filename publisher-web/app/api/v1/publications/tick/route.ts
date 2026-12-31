import { handle } from '../../../../../lib/server/context';
import { tick } from '../../../../../lib/server/publications';

export const POST = (request: Request) => handle(() => tick(request));

import { env } from 'cloudflare:workers';
import { env as legacyEnv } from '../../../../../lib/server/provider-fetch-runtime';
export function GET(request: Request) {
  const vars = env as unknown as Record<string,string>;
  return new Response(null, {status: import.meta.env.DEV &&
    vars.OPEN_PUBLISHER_PROVIDER_MOCK === '1' && legacyEnv.OPEN_PUBLISHER_PROVIDER_MOCK === '1' && vars.OPEN_PUBLISHER_SCHEDULER_TOKEN &&
    request.headers.get('authorization') === 'Bearer ' + vars.OPEN_PUBLISHER_SCHEDULER_TOKEN ? 204 : 404});
}
