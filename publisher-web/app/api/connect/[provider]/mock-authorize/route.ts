import { env } from 'cloudflare:workers';
import { ApiError, handle } from '../../../../../lib/server/context';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ provider: string }> };

export const GET = (request: Request, { params }: Params) =>
  handle(async () => {
    if ((env as unknown as Record<string, unknown>).OPEN_PUBLISHER_PROVIDER_MOCK !== '1') {
      throw new ApiError(404, 'not_found', 'Not found.');
    }
    if (!(await params).provider) throw new ApiError(400, 'oauth_invalid', 'Missing provider.');
    const url = new URL(request.url);
    const redirect = url.searchParams.get('redirect_uri');
    const state = url.searchParams.get('state') || '';
    if (!redirect) throw new ApiError(400, 'oauth_invalid', 'Missing redirect.');
    const target = new URL(redirect);
    if (target.origin !== url.origin) throw new ApiError(400, 'oauth_invalid', 'Redirect must stay on this app.');
    target.searchParams.set('code', 'mock-ok');
    target.searchParams.set('state', state);
    return Response.redirect(target.href, 302);
  });
