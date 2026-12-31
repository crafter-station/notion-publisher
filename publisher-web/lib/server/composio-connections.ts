// Server-side Composio connection inventory reader for /api/v1/connections and /sources.
// Reads from AES-GCM vault overlay first, then Cloudflare Worker env bindings.
// Never logs or returns raw API keys.

import { env } from 'cloudflare:workers';
import type { ConnectionInventory } from './connections';
import { vaultOverlay } from './credential-overlay';
import { jsonRequest } from './delivery-transport';
import { checkComposioAuth } from './composio-adapter';

export async function composioConnections(
  overrideBindings?: Record<string, unknown>,
): Promise<ConnectionInventory> {
  const bindings: Record<string, unknown> = overrideBindings ?? {
    ...(env as unknown as Record<string, unknown>),
    ...vaultOverlay(),
  };

  const result: ConnectionInventory = {
    provider: 'composio',
    state: 'missing_configuration',
    checkedAt: new Date().toISOString(),
    message: 'Missing key: COMPOSIO_API_KEY',
    accounts: [],
    groups: [],
  };

  const key = bindings.COMPOSIO_API_KEY;
  if (typeof key !== 'string' || !key.trim()) return result;

  const auth = await checkComposioAuth(jsonRequest, bindings, '');
  if (!auth.ok) {
    return {
      ...result,
      state: 'read_failed',
      message: auth.message,
    };
  }

  return {
    ...result,
    state: 'read_verified',
    message: auth.message,
    accounts: auth.accounts.map((account) => ({
      id: account.id,
      name: account.name,
      channel: account.channel ?? account.toolkitSlug,
      connected: account.active,
      hidden: false,
    })),
  };
}
