import type { AccountStatus } from './orchestration/types';
import type { ProviderCategory } from './credential-fields';
import type { ProviderInstance } from './provider-instances';

export type AdapterDoc = {
  id: string;
  label: string;
  envBase: string;
  implementation: string;
  fallbackRank: number;
  supportedChannels: string[];
  quota: { channelLimit: number | null; postLimit: number | null; period: string };
  blurb?: string;
  category?: ProviderCategory;
  authBadge?: 'OAuth' | 'API key';
};

export function accountStatusLabel(inst: ProviderInstance): string {
  switch (inst.status) {
    case 'connected':
      return 'Connected';
    case 'invalid_key':
      return 'Needs reconnect';
    case 'error':
      return 'Error';
    case 'missing_env':
      return 'Missing key';
    case 'disconnected':
      return 'Disconnected';
    case undefined:
      return inst.health === 'configured' ? 'Connected' : inst.health === 'missing_env' ? 'Missing key' : 'Unchecked';
    default: {
      const _exhaustive: never = inst.status;
      return _exhaustive;
    }
  }
}

export function accountStatusTone(status: AccountStatus | ProviderInstance['health'] | undefined): string {
  switch (status) {
    case 'connected':
    case 'configured':
      return 'connected';
    case 'invalid_key':
      return 'needs-auth';
    case 'error':
      return 'error';
    case 'missing_env':
    case 'disconnected':
    case 'not_checked':
    case undefined:
      return 'missing';
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

export function isConnectedAccount(inst: ProviderInstance): boolean {
  return inst.status === 'connected' || (!inst.status && inst.health === 'configured');
}

export function connectedAccountCount(instances: ProviderInstance[]): number {
  return instances.filter(isConnectedAccount).length;
}
