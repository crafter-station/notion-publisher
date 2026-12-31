import { env } from 'cloudflare:workers';
import { vaultOverlay } from './credential-overlay';
import type { ConnectionInventory } from './connections';
import { jsonRequest } from './delivery-transport';
import { discoverMetricool } from './metricool-adapter';

export async function metricoolConnections(): Promise<ConnectionInventory> {
  const bindings: Record<string, unknown> = {
    ...(env as unknown as Record<string, unknown>),
    ...vaultOverlay(),
  };
  const result: ConnectionInventory = {
    provider: 'metricool',
    state: 'missing_configuration',
    checkedAt: new Date().toISOString(),
    message: bindings.METRICOOL_API_TOKEN
      ? 'Missing key: METRICOOL_USER_ID'
      : 'Missing key: METRICOOL_API_TOKEN',
    accounts: [],
    groups: [],
  };
  if (
    typeof bindings.METRICOOL_API_TOKEN !== 'string' ||
    !bindings.METRICOOL_API_TOKEN.trim() ||
    typeof bindings.METRICOOL_USER_ID !== 'string' ||
    !bindings.METRICOOL_USER_ID.trim()
  )
    return result;
  const discovery = await discoverMetricool(jsonRequest, bindings, '');
  if (!discovery.configured) return result;
  if (discovery.failed)
    return {
      ...result,
      state: 'read_failed',
      message:
        discovery.failed === 401
          ? 'Metricool rejected the token or userId (HTTP 401). Advanced/Custom plan required.'
          : 'Could not list Metricool brands.',
    };
  const groups = new Map<string, { id: string; name: string; channelIds: string[] }>();
  for (const account of discovery.accounts) {
    const blogId = account.id.split(':')[0];
    const group = groups.get(blogId) ?? {
      id: blogId,
      name: account.name.split(' · ')[0] || 'Brand ' + blogId,
      channelIds: [],
    };
    group.channelIds.push(account.channel);
    groups.set(blogId, group);
  }
  return {
    ...result,
    state: 'read_verified',
    message:
      'Metricool brands loaded from GET /v2/settings/brands. Connected networks become channels. No publishing webhooks; status is GET /v2/scheduler/posts/{id}.',
    accounts: discovery.accounts.map((account) => ({
      id: account.id,
      name: account.name,
      channel: account.channel,
      connected: !account.disabled,
      hidden: account.disabled,
    })),
    groups: [...groups.values()],
  };
}
