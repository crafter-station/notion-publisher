// Generic multi-instance providers (client-safe types and helpers).
// A workspace can connect N accounts (instances) of the same provider.
// Each instance has a label, an environment variable NAME (never a value) and its own channels.
// Layers: sources (Notion, RSS/JSON feeds) -> providers (publishing routes, with instances) -> channels (destinations).

import { listProviderAdapters, pickRoute, toRouteAccount } from './orchestration/index';
import { routeText } from './orchestration/route-text';
import type { AccountQuota, AccountStatus, DiscoveredChannel } from './orchestration/types';

export { routeText };

export type ProviderDefinition = {
  id: string;
  label: string;
  envBase: string;
  channels: string[];
  kind: 'social' | 'events' | 'games' | 'other';
  status: 'existing' | 'preview adapter' | 'stub';
};

export const providerDefinitions: ProviderDefinition[] = listProviderAdapters().map((adapter) => ({
  id: adapter.id,
  label: adapter.label,
  envBase: adapter.envBase,
  channels: adapter.supportedChannels,
  kind: adapter.kind,
  status: adapter.implementation,
}));

export const providerDefinition = (id: string) => providerDefinitions.find((p) => p.id === id);

export type ProviderInstance = {
  id: string;
  provider: string;
  providerLabel: string;
  label: string;
  envVarName: string;
  channels: string[];
  position: number;
  health: 'configured' | 'missing_env' | 'not_checked';
  createdAt: string;
  updatedAt: string;
  brandId?: string | null;
  status?: AccountStatus;
  statusMessage?: string;
  quota?: AccountQuota;
  discoveredChannels?: DiscoveredChannel[];
};

export function defaultEnvVarName(provider: string, position: number) {
  const base = providerDefinition(provider)?.envBase ?? provider.toUpperCase() + '_API_KEY';
  return position <= 1 ? base : base + '_' + position;
}

export type ChannelMapEntry = {
  channel: string;
  routes: {
    instanceId: string;
    provider: string;
    providerLabel: string;
    accountLabel: string;
    envVarName: string;
    health: ProviderInstance['health'];
    brandId?: string | null;
    quota?: AccountQuota;
  }[];
};

function instanceChannels(inst: ProviderInstance): string[] {
  const discovered = inst.discoveredChannels?.map((c) => c.id) ?? [];
  return [...new Set([...inst.channels, ...discovered])];
}

export function aggregateChannelMap(instances: ProviderInstance[]): ChannelMapEntry[] {
  const map = new Map<string, ChannelMapEntry>();
  for (const inst of instances) {
    for (const channel of instanceChannels(inst)) {
      const entry = map.get(channel) ?? { channel, routes: [] };
      entry.routes.push({
        instanceId: inst.id,
        provider: inst.provider,
        providerLabel: inst.providerLabel,
        accountLabel: inst.label,
        envVarName: inst.envVarName,
        health: inst.health,
        brandId: inst.brandId,
        quota: inst.quota,
      });
      map.set(channel, entry);
    }
  }
  return [...map.values()].sort((a, b) => a.channel.localeCompare(b.channel));
}

function healthFromStatus(status: AccountStatus | undefined, fallback: ProviderInstance['health']): ProviderInstance['health'] {
  switch (status) {
    case 'connected':
      return 'configured';
    case 'missing_env':
      return 'missing_env';
    case 'error':
    case 'disconnected':
      return fallback === 'configured' ? 'not_checked' : fallback;
    case undefined:
      return fallback;
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

// Picks provider + instance for a channel. Quota, capability and adapter rank, then configured health.
export function pickInstanceRoute(channel: string, instances: ProviderInstance[], preferredProviders: string[] = []) {
  const pick = pickRoute({ channel, preferredProviders }, instances.map(toRouteAccount));
  if (!pick) return null;
  return {
    instanceId: pick.account.id,
    provider: pick.account.provider,
    providerLabel: pick.account.providerLabel,
    accountLabel: pick.account.label,
    envVarName: pick.account.envVarName,
    health: healthFromStatus(pick.account.status, 'not_checked'),
    explanation: pick.explanation,
  };
}
