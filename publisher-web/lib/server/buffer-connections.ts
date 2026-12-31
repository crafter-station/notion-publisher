import { env } from 'cloudflare:workers';
import { vaultOverlay } from './credential-overlay';
import type { ConnectionInventory } from './connections';
import { jsonRequest } from './delivery-transport';
import { discoverBuffer } from './buffer-adapter';

export async function bufferConnections(): Promise<ConnectionInventory> {
  const bindings: Record<string, unknown> = {
    ...(env as unknown as Record<string, unknown>),
    ...vaultOverlay(),
  };
  const result: ConnectionInventory = {
    provider: 'buffer',
    state: 'missing_configuration',
    checkedAt: new Date().toISOString(),
    message: 'Missing key: BUFFER_API_KEY',
    accounts: [],
    groups: [],
  };
  if (typeof bindings.BUFFER_API_KEY !== 'string' || !bindings.BUFFER_API_KEY.trim())
    return result;
  const discovery = await discoverBuffer(jsonRequest, bindings, '');
  if (!discovery.configured) return result;
  if (discovery.failed)
    return {
      ...result,
      state: 'read_failed',
      message:
        discovery.failed === 401
          ? 'Buffer rejected the API key (HTTP 401).'
          : 'Could not list Buffer channels.',
    };
  return {
    ...result,
    state: 'read_verified',
    message:
      'Buffer channels loaded from GraphQL account.organizations and channels(organizationId). No publishing webhooks; status is GET post(id).',
    accounts: discovery.accounts.map((account) => ({
      id: account.id,
      name: account.name,
      channel: account.channel,
      connected: !account.disabled,
      hidden: account.disabled,
    })),
  };
}
