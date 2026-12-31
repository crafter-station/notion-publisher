import { env } from 'cloudflare:workers';
import {
  DeliveryError,
  identifier,
  jsonRequest,
  mockProviders,
  record,
} from '../delivery-transport';
import { zernioChannelFor, zernioPlatformFor } from './platforms';
import {
  isZernioEnvVar,
  ZERNIO_API_BASE,
  ZERNIO_CREDENTIAL_BASE,
} from './register';

export type ZernioConnectedAccount = {
  id: string;
  platform: string;
  channel: string;
  name: string;
  connected: boolean;
  hidden: boolean;
  envVarName: string;
};

const KEY_PATTERN = /^ZERNIO_API_KEY(_[A-Z0-9]+)*$/;

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function listZernioEnvKeys(
  bindings: Record<string, unknown> = env as unknown as Record<string, unknown>,
): string[] {
  const named = Object.keys(bindings)
    .filter((name) => KEY_PATTERN.test(name))
    .filter((name) => {
      const value = bindings[name];
      return typeof value === 'string' && value.trim().length > 0;
    });
  if (named.length) return sortZernioKeys(named);
  if (
    mockProviders &&
    bindings.OPEN_PUBLISHER_MOCK_KEYS === '1' &&
    bindings.OPEN_PUBLISHER_MOCK_MISSING !== ZERNIO_CREDENTIAL_BASE
  ) {
    return bindings.OPEN_PUBLISHER_MOCK_MULTIPLE === '1'
      ? [ZERNIO_CREDENTIAL_BASE, ZERNIO_CREDENTIAL_BASE + '_2']
      : [ZERNIO_CREDENTIAL_BASE];
  }
  return [];
}

function sortZernioKeys(keys: string[]): string[] {
  return [...new Set(keys)].sort((a, b) => {
    if (a === ZERNIO_CREDENTIAL_BASE) return -1;
    if (b === ZERNIO_CREDENTIAL_BASE) return 1;
    return a.localeCompare(b);
  });
}

export async function listZernioAccounts(
  key: string,
  envVarName: string,
): Promise<ZernioConnectedAccount[]> {
  const rows: ZernioConnectedAccount[] = [];
  let cursor = '';
  for (let page = 0; page < 20; page++) {
    const url =
      ZERNIO_API_BASE +
      '/accounts?status=connected&excludeHidden=true' +
      (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
    const data = record(
      await jsonRequest(url, { Authorization: 'Bearer ' + key }),
    );
    const list = Array.isArray(data.data)
      ? data.data
      : Array.isArray(data.accounts)
        ? data.accounts
        : Array.isArray(data)
          ? data
          : [];
    for (const raw of list) {
      const row = record(raw);
      const id = identifier(row.id);
      const platform = text(row.platform);
      const channel = zernioChannelFor(platform);
      if (!id || !channel) continue;
      const status = text(row.status, 'connected');
      const connected =
        row.connected !== false &&
        row.isEnabled !== false &&
        row.needsReconnection !== true &&
        status !== 'disconnected' &&
        status !== 'parked';
      rows.push({
        id,
        platform,
        channel,
        name: text(row.displayName) || text(row.username) || id,
        connected,
        hidden: row.hidden === true,
        envVarName,
      });
    }
    const pagination = record(data.pagination);
    const next =
      typeof pagination.nextCursor === 'string' ? pagination.nextCursor : '';
    if (!next) break;
    cursor = next;
  }
  return rows;
}

export async function discoverZernioAccount(
  target: {
    channel: string;
    accountId: string;
    envVarName: string;
    account: string;
  },
  selected: string | undefined,
  pin: string,
  key: string,
): Promise<void> {
  const platform = zernioPlatformFor(target.channel);
  if (!platform)
    throw new DeliveryError('Zernio does not support ' + target.channel + '.');
  const variable = 'ZERNIO_' + target.channel.toUpperCase() + '_ID';
  const suffix = isZernioEnvVar(target.envVarName)
    ? target.envVarName.slice(ZERNIO_CREDENTIAL_BASE.length)
    : '';
  const pinName = variable + suffix;
  const wanted = pin || selected || '';
  const accounts = (await listZernioAccounts(key, target.envVarName)).filter(
    (row) =>
      row.channel === target.channel && row.connected && !row.hidden,
  );
  const matches = wanted
    ? accounts.filter((row) => row.id === wanted)
    : accounts;
  if (!matches.length)
    throw new DeliveryError('No matching connected account for this channel.');
  if (matches.length > 1)
    throw new DeliveryError(
      'Multiple accounts. Select an exact account with ' + pinName + '.',
    );
  target.accountId = matches[0].id;
}
