import { env } from 'cloudflare:workers';
import { context, handle, respond } from '../../../../../lib/server/context';
import { connectors } from '../../../../../lib/server/orchestrator';
import {
  postlyConnections,
  identityConnections,
} from '../../../../../lib/server/connections';
import { postizConnections } from '../../../../../lib/server/postiz-connections';

export const dynamic = 'force-dynamic';
const caveats: Record<string, string[]> = {
  postly: ['5 MB por archivo. Dev.to no admite vídeo.'],
  typefully: [
    'Sin Pro, 10 MB en Bluesky y Mastodon. El vídeo en X requiere Pro.',
  ],
  composio_linkedin: ['Las menciones se muestran como texto plano.'],
};
const warnings = [
  'Facebook returned an OAuth 401 error through Composio. Check authorization before using it.',
  'Assign profiles without a linked ID manually.',
];
async function connected(id: string) {
  if (id === 'typefully' || id.startsWith('composio_')) {
    // Check account identity only. Tool execution would require a POST.
    const config = env as unknown as Record<string, string>;
    const toolkit = id.replace(/^composio_/, '');
    const account =
      config['COMPOSIO_' + toolkit.toUpperCase() + '_CONNECTED_ACCOUNT_ID'];
    const response = await fetch(
      'https://backend.composio.dev/api/v3.1/connected_accounts/' +
        encodeURIComponent(account),
      {
        method: 'GET',
        headers: { 'x-api-key': config.COMPOSIO_API_KEY },
        redirect: 'manual',
        signal: AbortSignal.timeout(4500),
      },
    );
    if (!response.ok) return false;
    const data = (await response.json()) as {
      id: string;
      status: string;
      toolkit?: { slug: string };
      toolkit_slug?: string;
      user_id?: string;
      userId?: string;
      entity_id?: string;
    };
    return (
      data.id === account &&
      data.status === 'ACTIVE' &&
      (data.toolkit?.slug ?? data.toolkit_slug) === toolkit &&
      (data.user_id ?? data.userId ?? data.entity_id) ===
        config.COMPOSIO_USER_ID
    );
  }
  const inventory =
    id === 'postiz'
      ? await postizConnections()
      : id === 'postly'
        ? await postlyConnections()
        : id === 'gumroad' || id === 'luma' || id === 'github'
          ? await identityConnections(id)
          : null;
  return (
    inventory?.state === 'read_verified' &&
    inventory.accounts.some((a) => a.connected && !a.hidden)
  );
}
export const GET = (request: Request) =>
  handle(async () => {
    await context(request);
    const items = await Promise.all(
      connectors().map(async (c) => {
        const status =
          c.id === 'skool'
            ? c.configured
              ? 'dry_run'
              : 'missing_config'
            : c.capabilityMode === 'discover_only'
              ? 'read_only'
              : c.capabilityMode !== 'live_gated'
              ? 'stub_only'
              : !c.configured
                ? 'missing_config'
                : c.id.startsWith('native_') || c.id === 'resend_email'
                  ? 'read_only'
                  : (await connected(c.id).catch(() => false))
                    ? 'connected'
                    : 'disconnected';
        return {
          id: c.id,
          status,
          configured: c.configured,
          capabilityMode: c.capabilityMode,
          liveAllowed: false,
          caveats:
            caveats[c.id] ??
            (c.id.startsWith('native_') || c.id === 'resend_email'
              ? [
                  'Solo se verifica la configuración local. La cuenta no se ha autenticado.',
                ]
              : []),
        };
      }),
    );
    const summary = {
      connected: 0,
      disconnected: 0,
      missing_config: 0,
      read_only: 0,
      dry_run: 0,
      stub_only: 0,
    };
    for (const item of items) summary[item.status as keyof typeof summary]++;
    return respond({ items, summary, warnings, liveAllowed: false });
  });
