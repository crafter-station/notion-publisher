import { isConnectedAccount } from './connect-status';
import { routeText, type ProviderInstance } from './provider-instances';
import type { AccountStatus } from './orchestration/types';

export type BrandRouteRecord = {
  channel: string;
  instanceId: string;
  note: string;
};

export type EnrichedBrandRoute = {
  channel: string;
  instanceId: string;
  provider: string;
  providerLabel: string;
  accountLabel: string;
  envVarName: string;
  note: string;
  routeText: string;
  connected: boolean;
  status: AccountStatus;
};

export type BrandConnectionSummary = {
  routes: EnrichedBrandRoute[];
  connectedCount: number;
  mappedCount: number;
  connectedAccounts: number;
  totalAccounts: number;
};

export function summarizeBrandConnections(
  brandId: string,
  brandName: string,
  rawRoutes: readonly BrandRouteRecord[],
  instances: readonly ProviderInstance[],
): BrandConnectionSummary {
  const byId = new Map(instances.map((inst) => [inst.id, inst]));
  const routeInstanceIds = new Set(rawRoutes.map((r) => r.instanceId));

  const routes: EnrichedBrandRoute[] = rawRoutes.map((r) => {
    const inst = byId.get(r.instanceId);
    const connected = Boolean(inst && isConnectedAccount(inst));
    const status: AccountStatus =
      inst?.status ?? (connected ? 'connected' : 'missing_env');
    return {
      channel: r.channel,
      instanceId: r.instanceId,
      provider: inst?.provider ?? '',
      providerLabel: inst?.providerLabel ?? '',
      accountLabel: inst?.label ?? '',
      envVarName: inst?.envVarName ?? '',
      note: r.note,
      routeText: inst ? routeText(inst.providerLabel, brandName) : '',
      connected,
      status,
    };
  });

  const brandInstances = instances.filter(
    (inst) => inst.brandId === brandId || routeInstanceIds.has(inst.id),
  );
  const connectedChannels = new Set<string>();

  for (const route of routes) {
    if (route.connected) connectedChannels.add(route.channel);
  }
  for (const inst of brandInstances) {
    if (!isConnectedAccount(inst)) continue;
    const channels = inst.discoveredChannels?.length
      ? inst.discoveredChannels.map((c) => c.id)
      : inst.channels;
    for (const channel of channels) connectedChannels.add(channel);
  }

  return {
    routes,
    connectedCount: connectedChannels.size,
    mappedCount: routes.length,
    connectedAccounts: brandInstances.filter(isConnectedAccount).length,
    totalAccounts: brandInstances.length,
  };
}
