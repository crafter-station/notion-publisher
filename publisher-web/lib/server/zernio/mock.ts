/** Isolated mock fixtures. Imported by delivery-transport only. Do not import transport here. */

const PLATFORMS = [
  'twitter',
  'instagram',
  'tiktok',
  'linkedin',
  'facebook',
  'youtube',
  'threads',
  'pinterest',
  'bluesky',
  'reddit',
  'telegram',
  'whatsapp',
  'googlebusiness',
  'snapchat',
  'discord',
  'slack',
] as const;

type Json = Record<string, unknown>;

function mockAccounts(multiple: boolean) {
  return PLATFORMS.flatMap((platform) =>
    (multiple ? [1, 2] : [1]).map((i) => ({
      id: 'test-zernio-' + platform + i,
      platform,
      username: 'test-' + platform + i,
      displayName: 'Test ' + platform,
      status: 'connected',
      isEnabled: true,
      isActive: true,
      needsReconnection: false,
    })),
  );
}

export function zernioMockResponse(
  url: string,
  init: RequestInit,
  bindings: Record<string, unknown>,
): Response | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.hostname !== 'api.zernio.com') {
    if (
      init.method === 'PUT' &&
      parsed.hostname.endsWith('.r2.cloudflarestorage.com') &&
      parsed.pathname.includes('zernio')
    )
      return new Response(null, { status: 204 });
    return null;
  }
  const path = parsed.pathname.replace(/\/$/, '');
  const multiple = bindings.OPEN_PUBLISHER_MOCK_MULTIPLE === '1';
  if (init.method === 'GET' && path.endsWith('/v2/accounts')) {
    return Response.json({
      data: mockAccounts(multiple),
      pagination: { nextCursor: null },
    });
  }
  if (bindings.OPEN_PUBLISHER_MOCK_FAILURE === 'ambiguous')
    throw new Error('Lost provider response');
  if (bindings.OPEN_PUBLISHER_MOCK_FAILURE === 'rejected')
    return new Response(null, { status: 422 });
  if (init.method === 'PUT') return new Response(null, { status: 204 });
  if (typeof init.body !== 'string') return new Response(null, { status: 400 });
  const body = JSON.parse(init.body) as Json;
  if (path.endsWith('/v2/media/uploads')) {
    return Response.json({
      id: 'test-zernio-media',
      uploadUrl: 'https://test.r2.cloudflarestorage.com/zernio',
      url: 'https://cdn.zernio.invalid/test',
    });
  }
  if (path.includes('/v2/media/uploads/') && path.endsWith('/complete')) {
    return Response.json({
      id: 'test-zernio-media',
      url: 'https://cdn.zernio.invalid/test',
    });
  }
  if (path.endsWith('/v2/posts')) {
    const platforms = Array.isArray(body.platforms) ? body.platforms : [];
    const valid = platforms.every((row) => {
      const item = row && typeof row === 'object' ? (row as Json) : {};
      return (
        typeof item.platform === 'string' &&
        typeof item.accountId === 'string' &&
        item.accountId.startsWith('test-')
      );
    });
    const timed =
      (body.publishNow === true && !body.scheduledFor) ||
      (typeof body.scheduledFor === 'string' && body.publishNow !== true);
    if (!platforms.length || !valid || !timed)
      return new Response(null, { status: 400 });
    return Response.json({
      id: 'test-zernio-post',
      status: body.scheduledFor ? 'scheduled' : 'published',
    });
  }
  return new Response(null, { status: 404 });
}
