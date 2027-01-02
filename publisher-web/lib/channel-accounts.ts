import { accountStatusLabel } from './connect-status';
import { formatsFor, type DestinationSelection } from './destination-formats';
import type { AccountStatus } from './orchestration/types';
import type { ProviderInstance } from './provider-instances';

export type ChannelAccountBrand = {
  id: string;
  name: string;
  handle: string;
  routes: {
    channel: string;
    instanceId?: string;
    provider?: string;
    providerLabel: string;
    accountLabel: string;
    status?: AccountStatus;
    connected?: boolean;
  }[];
};

export type ChannelAccount = {
  key: string;
  channel: string;
  brandId: string;
  brandName: string;
  brandHandle: string;
  provider: string;
  providerLabel: string;
  instanceId: string;
  handle: string;
  status: AccountStatus;
  healthLabel: string;
  statusMessage: string;
  selectable: boolean;
  blockedReason: string;
};

export function channelAccountKey(provider: string, brandId: string, instanceId: string, channel: string): string {
  return provider + ':' + brandId + ':' + instanceId + ':' + channel;
}

export function accountHealthLabel(status: AccountStatus | undefined): string {
  if (status === 'error') return 'Error';
  if (status === 'connected') return 'Connected';
  return 'Needs reconnect';
}

export function accountCanSelect(status: AccountStatus | undefined): boolean {
  return status !== 'error' && status !== 'invalid_key';
}

function handleFor(inst: ProviderInstance, channel: string, accountLabel: string): string {
  const discovered = inst.discoveredChannels?.find((row) => row.id === channel);
  return discovered?.handle || accountLabel || inst.label;
}

function blockedReason(status: AccountStatus, message: string): string {
  if (status === 'error') return message || 'This account is in error.';
  if (status === 'invalid_key') return message || 'This account needs reconnect.';
  return '';
}

export function collectChannelAccounts(
  brands: readonly ChannelAccountBrand[],
  instances: readonly ProviderInstance[],
): ChannelAccount[] {
  const byId = new Map(instances.map((inst) => [inst.id, inst]));
  const seen = new Set<string>();
  const out: ChannelAccount[] = [];

  const add = (brand: ChannelAccountBrand, inst: ProviderInstance, channel: string, accountLabel: string, providerLabel: string) => {
    const dedupe = inst.provider + '\0' + brand.id + '\0' + inst.id + '\0' + channel;
    if (seen.has(dedupe)) return;
    seen.add(dedupe);
    const status = inst.status ?? 'missing_env';
    const message = inst.statusMessage || accountStatusLabel(inst);
    out.push({
      key: channelAccountKey(inst.provider, brand.id, inst.id, channel),
      channel,
      brandId: brand.id,
      brandName: brand.name,
      brandHandle: brand.handle,
      provider: inst.provider,
      providerLabel: providerLabel || inst.providerLabel,
      instanceId: inst.id,
      handle: handleFor(inst, channel, accountLabel),
      status,
      healthLabel: accountHealthLabel(status),
      statusMessage: message,
      selectable: accountCanSelect(status),
      blockedReason: blockedReason(status, message),
    });
  };

  for (const brand of brands) {
    for (const route of brand.routes) {
      const inst = route.instanceId
        ? byId.get(route.instanceId)
        : instances.find((item) => item.brandId === brand.id && item.label === route.accountLabel && (!route.provider || item.provider === route.provider));
      if (inst) add(brand, inst, route.channel, route.accountLabel, route.providerLabel);
    }
    for (const inst of instances.filter((item) => item.brandId === brand.id)) {
      const channels = inst.discoveredChannels?.length ? inst.discoveredChannels.map((row) => row.id) : inst.channels;
      for (const channel of channels) add(brand, inst, channel, inst.label, inst.providerLabel);
    }
  }

  for (const inst of instances.filter((item) => !item.brandId || !brands.some((brand) => brand.id === item.brandId))) {
    const brand = { id: inst.brandId || 'unassigned', name: inst.label, handle: '', routes: [] };
    const channels = inst.discoveredChannels?.length ? inst.discoveredChannels.map((row) => row.id) : inst.channels;
    for (const channel of channels) add(brand, inst, channel, inst.label, inst.providerLabel);
  }

  return out;
}

export function accountForDestination(
  destination: DestinationSelection,
  accounts: readonly ChannelAccount[],
  activeBrandId: string | null,
): ChannelAccount | undefined {
  if (destination.accountKey) return accounts.find((account) => account.key === destination.accountKey);
  const sameChannel = accounts.filter((account) => account.channel === destination.channel);
  if (activeBrandId) return sameChannel.find((account) => account.brandId === activeBrandId) ?? sameChannel[0];
  return sameChannel[0];
}

export function destinationUsesAccount(
  destination: DestinationSelection | undefined,
  account: ChannelAccount,
  accounts: readonly ChannelAccount[],
  activeBrandId: string | null,
): boolean {
  if (!destination || destination.channel !== account.channel) return false;
  return accountForDestination(destination, accounts, activeBrandId)?.key === account.key;
}

export function toggleChannelAccount(
  value: readonly DestinationSelection[],
  account: ChannelAccount,
  accounts: readonly ChannelAccount[],
  activeBrandId: string | null,
): DestinationSelection[] {
  const current = value.find((item) => item.channel === account.channel);
  if (current && destinationUsesAccount(current, account, accounts, activeBrandId)) {
    return value.filter((item) => item.channel !== account.channel);
  }
  const format = current?.format ?? formatsFor(account.channel)[0].id;
  return [
    ...value.filter((item) => item.channel !== account.channel),
    { channel: account.channel, format, accountKey: account.key },
  ];
}

export function selectedAccountCount(value: readonly DestinationSelection[], channel: string): number {
  return value.some((item) => item.channel === channel) ? 1 : 0;
}

export function previewAccountLabel(account: ChannelAccount): string {
  return [account.brandName, account.handle, account.healthLabel].filter(Boolean).join(' · ');
}

export function resolveBundleAccounts(
  items: readonly DestinationSelection[],
  accounts: readonly ChannelAccount[],
  activeBrandId: string | null,
): { channel: string; format: string; account: ChannelAccount | null }[] {
  return items.map((item) => {
    const candidates = accounts.filter((account) => account.channel === item.channel && account.selectable);
    const preferred = (activeBrandId ? candidates.find((account) => account.brandId === activeBrandId) : undefined)
      ?? candidates.find((account) => !activeBrandId || account.brandId === activeBrandId)
      ?? null;
    return { channel: item.channel, format: item.format, account: preferred };
  });
}

export const PREVIEW_ACCOUNT_STORAGE_KEY = 'open-publisher:preview-account';
