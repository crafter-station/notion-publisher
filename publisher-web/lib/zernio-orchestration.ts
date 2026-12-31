// Client-safe registration: same id replaces the built-in Zernio preview adapter.
// Live HTTP stays in lib/server/zernio (never imported here).
// Checked 2026-12-31. See docs/open-publisher/PROVIDERS.md.

import {
  declaredChannels,
  normalizeChannelRows,
  registerProviderAdapter,
} from './orchestration/registry';
import type {
  AdapterContext,
  DiscoveredChannel,
  MediaKind,
  ProviderAdapter,
} from './orchestration/types';
import { buildSocialProviderPayload } from './social-provider-adapters';

export const ZERNIO_PROVIDER = 'zernio' as const;
export const ZERNIO_CREDENTIAL_BASE = 'ZERNIO_API_KEY';

/** Account 1 is ZERNIO_API_KEY; account N is ZERNIO_API_KEY_N. */
export function zernioEnvVarName(accountIndex: number): string {
  return accountIndex <= 1
    ? ZERNIO_CREDENTIAL_BASE
    : ZERNIO_CREDENTIAL_BASE + '_' + accountIndex;
}

const ZERNIO_CHANNELS = [
  'X',
  'Instagram',
  'TikTok',
  'LinkedIn',
  'Facebook',
  'YouTube',
  'Threads',
  'Pinterest',
  'Bluesky',
  'Reddit',
  'Telegram',
  'WhatsApp',
  'GoogleBusinessProfile',
  'Snapchat',
  'Discord',
  'Slack',
] as const;

const MEDIA: MediaKind[] = ['text', 'image', 'video', 'carousel', 'thread'];

function discover(adapter: ProviderAdapter, ctx: AdapterContext): DiscoveredChannel[] {
  if (ctx.mockedChannels) {
    return normalizeChannelRows(
      adapter,
      ctx.mockedChannels,
      ctx.mock ? 'mock' : 'discovered',
    );
  }
  if (ctx.mock) {
    const limit = adapter.quota.channelLimit;
    const ids =
      limit == null
        ? adapter.supportedChannels
        : adapter.supportedChannels.slice(0, limit);
    return normalizeChannelRows(adapter, ids, 'mock');
  }
  return declaredChannels(adapter);
}

let registeredAdapter: ProviderAdapter | undefined;

/** Replace the built-in Zernio preview adapter with the live implementation. */
export function registerZernioAdapter(): ProviderAdapter {
  if (registeredAdapter) return registeredAdapter;
  const adapter: ProviderAdapter = {
    id: ZERNIO_PROVIDER,
    label: 'Zernio',
    envBase: ZERNIO_CREDENTIAL_BASE,
    fallbackRank: 30,
    kind: 'social',
    implementation: 'existing',
    supportedChannels: [...ZERNIO_CHANNELS],
    media: MEDIA,
    scheduling: true,
    quota: { channelLimit: 2, postLimit: 10, period: 'plan' },
    discoverChannels: (ctx) => discover(adapter, ctx),
    buildPreview: (input) => buildSocialProviderPayload('zernio', input),
  };
  registeredAdapter = registerProviderAdapter(adapter);
  return registeredAdapter;
}

registerZernioAdapter();
