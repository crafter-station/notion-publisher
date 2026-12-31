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

function hasMissingCredential(inst: ProviderInstance): boolean {
  return (
    inst.status === 'missing_env' ||
    inst.health === 'missing_env' ||
    (inst.credentialHints?.some(
      (hint) => hint.required !== false && hint.source === 'missing',
    ) ?? false)
  );
}

export function accountStatusLabel(inst: ProviderInstance): string {
  if (hasMissingCredential(inst) && inst.status !== 'invalid_key' && inst.status !== 'error') {
    return 'Missing key';
  }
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
  if (hasMissingCredential(inst)) return false;
  return inst.status === 'connected' || (!inst.status && inst.health === 'configured');
}

export function connectedAccountCount(instances: ProviderInstance[]): number {
  return instances.filter(isConnectedAccount).length;
}

export function unlocksLine(channelCount: number): string {
  if (channelCount === 0) return 'Unlocks no channels yet';
  return 'Unlocks ' + channelCount + (channelCount === 1 ? ' channel' : ' channels');
}

export function quotaLine(
  quota?: AdapterDoc['quota'] | { channelLimit: number | null; postLimit?: number | null; period: string },
  channelCount?: number,
): string {
  if (channelCount === 0) return 'No unlocked channels yet';
  if (!quota) return 'No published quota';
  const parts: string[] = [];
  if (quota.channelLimit != null) parts.push(quota.channelLimit + ' channels on the free plan');
  if ('postLimit' in quota && quota.postLimit != null) {
    parts.push(quota.postLimit + ' posts / ' + quota.period);
  }
  return parts.join(' · ') || 'No published quota';
}

export function readinessLabel(missingCount: number, ready: boolean): string {
  if (missingCount > 0) {
    return missingCount + ' missing var' + (missingCount === 1 ? '' : 's');
  }
  return ready ? 'Configured' : 'Unchecked';
}
