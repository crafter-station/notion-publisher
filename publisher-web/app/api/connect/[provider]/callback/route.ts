import { connectedTabHtml, oauthErrorHtml, completeOauthCallback } from '../../../../../lib/server/connect-oauth';
import { database } from '../../../../../lib/server/context';
import { storeOauthToken } from '../../../../../lib/server/provider-instances';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ provider: string }> };

export const GET = async (request: Request, { params }: Params) => {
  const provider = (await params).provider;
  const url = new URL(request.url);
  try {
    const db = database();
    const result = await completeOauthCallback(db, provider, url.origin, url.searchParams);
    await storeOauthToken(db, result.workspaceId, result.instanceId, result.tokenEnvBase, result.accessToken);
    return new Response(connectedTabHtml(), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Connect failed.';
    return new Response(oauthErrorHtml(message), {
      status: 400,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
};
