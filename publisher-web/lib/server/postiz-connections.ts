import { readPostizIntegrations } from './postiz-adapter';
import { env } from 'cloudflare:workers';
import { vaultOverlay } from './credential-overlay';
import type { ConnectionInventory } from './connections';
import { postizCoverage } from '../postiz-coverage';

export async function postizConnections(): Promise<ConnectionInventory> {
  const result: ConnectionInventory = {
    provider: 'postiz',
    coverage: postizCoverage(null),
    state: 'missing_configuration',
    checkedAt: new Date().toISOString(),
    message:
      'Connect your Postiz server with its API key. Local installation alone does not connect it to this site.',
    accounts: [],
    groups: [],
  };
  const discovery = await readPostizIntegrations({
    ...(env as unknown as Record<string, unknown>),
    ...vaultOverlay(),
  });
  if (!discovery.configured) return result;
  if (discovery.failed)
    return {
      ...result,
      state: 'read_failed',
      message:
        discovery.failed === 401
          ? 'Postiz rejected the API key.'
          : 'Could not verify Postiz.',
    };
  const accounts = discovery.accounts;
  return {
    ...result,
    state: 'read_verified',
    coverage: postizCoverage(
      accounts.map((a) => ({ channel: a.identifier, connected: !a.disabled })),
    ),
    message: accounts.length
      ? 'Postiz accounts loaded. Formats and publishing permissions are checked per channel.'
      : 'Postiz server verified. Add an account in Postiz to get started.',
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      channel: a.identifier,
      connected: !a.disabled,
      hidden: false,
    })),
  };
}
