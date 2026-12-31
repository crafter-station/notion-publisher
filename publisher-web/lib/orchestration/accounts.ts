import { getProviderAdapter } from './registry';
import type { AccountQuota, AccountStatus, DiscoveredChannel, RouteAccount } from './types';

export type InstanceLike = {
  id: string;
  provider: string;
  providerLabel: string;
  label: string;
  envVarName: string;
  channels: string[];
  position: number;
  health?: 'configured' | 'missing_env' | 'not_checked';
  brandId?: string | null;
  status?: AccountStatus;
  statusMessage?: string;
  quota?: Partial<AccountQuota> | null;
  discoveredChannels?: DiscoveredChannel[];
};

export function defaultQuotaFor(provider: string, channelsUsed = 0, postsUsed = 0): AccountQuota {
  const plan = getProviderAdapter(provider)?.quota ?? { channelLimit: null, postLimit: null, period: 'plan' as const };
  return {
    channelLimit: plan.channelLimit,
    postLimit: plan.postLimit,
    period: plan.period,
    channelsUsed,
    postsUsed,
  };
}

function statusFrom(instance: InstanceLike): AccountStatus {
  if (instance.status) return instance.status;
  if (instance.health === 'configured') return 'connected';
  if (instance.health === 'missing_env') return 'missing_env';
  return 'disconnected';
}

export function toRouteAccount(instance: InstanceLike): RouteAccount {
  const discovered = instance.discoveredChannels ?? [];
  const channelsUsed = instance.quota?.channelsUsed ?? discovered.length ?? instance.channels.length;
  const postsUsed = instance.quota?.postsUsed ?? 0;
  const base = defaultQuotaFor(instance.provider, channelsUsed, postsUsed);
  return {
    id: instance.id,
    provider: instance.provider,
    providerLabel: instance.providerLabel,
    label: instance.label,
    envVarName: instance.envVarName,
    brandId: instance.brandId ?? null,
    status: statusFrom(instance),
    statusMessage: instance.statusMessage,
    channels: instance.channels,
    discoveredChannels: discovered,
    position: instance.position,
    quota: {
      channelLimit: instance.quota?.channelLimit === undefined ? base.channelLimit : instance.quota.channelLimit,
      postLimit: instance.quota?.postLimit === undefined ? base.postLimit : instance.quota.postLimit,
      period: instance.quota?.period ?? base.period,
      channelsUsed,
      postsUsed,
    },
  };
}
