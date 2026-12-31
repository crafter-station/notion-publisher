/** Server-only channel discovery. Adapter discoverChannels stays client-safe (no I/O). */

import {
  getProviderAdapter,
  normalizeChannelRows,
} from '../../orchestration/registry';
import type { DiscoveredChannel } from '../../orchestration/types';
import { setting } from '../delivery-transport';
import { listZernioAccounts } from './accounts';
import { ZERNIO_PROVIDER } from './register';

export async function discoverZernioInstanceChannels(
  envVarName: string,
  mock: boolean,
): Promise<DiscoveredChannel[]> {
  const adapter = getProviderAdapter(ZERNIO_PROVIDER);
  if (!adapter) return [];
  if (mock) {
    return adapter.discoverChannels({
      accountId: '',
      envVarName,
      mock: true,
    });
  }
  const key = setting(envVarName);
  const accounts = await listZernioAccounts(key, envVarName);
  return normalizeChannelRows(
    adapter,
    accounts
      .filter((row) => row.connected && !row.hidden)
      .map((row) => ({
        id: row.channel,
        nativeId: row.id,
        handle: row.name,
        displayName: row.name,
      })),
    'discovered',
  );
}
