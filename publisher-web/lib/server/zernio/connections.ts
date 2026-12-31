import { env } from 'cloudflare:workers';
import { vaultOverlay } from '../credential-overlay';
import type { ConnectionInventory } from '../connections';
import { setting } from '../delivery-transport';
import { listZernioAccounts, listZernioEnvKeys } from './accounts';

export async function zernioConnections(): Promise<ConnectionInventory> {
  const bindings: Record<string, unknown> = {
    ...(env as unknown as Record<string, unknown>),
    ...vaultOverlay(),
  };
  const keys = listZernioEnvKeys(bindings);
  const result: ConnectionInventory = {
    provider: 'zernio',
    state: 'missing_configuration',
    checkedAt: new Date().toISOString(),
    message: 'Missing key: ZERNIO_API_KEY',
    accounts: [],
    groups: [],
  };
  if (!keys.length) return result;
  try {
    const accounts = [];
    for (const envVarName of keys) {
      const key = setting(envVarName);
      const listed = await listZernioAccounts(key, envVarName);
      for (const row of listed) {
        accounts.push({
          id: envVarName + ':' + row.id,
          name:
            row.name +
            ' · ' +
            (envVarName === 'ZERNIO_API_KEY'
              ? 'default'
              : envVarName.slice('ZERNIO_API_KEY_'.length)),
          channel: row.channel,
          connected: row.connected,
          hidden: row.hidden,
        });
      }
    }
    return {
      ...result,
      state: 'read_verified',
      message: 'Zernio connected accounts',
      accounts,
    };
  } catch {
    return {
      ...result,
      state: 'read_failed',
      message: 'Zernio account lookup failed.',
    };
  }
}
