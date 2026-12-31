/** Client-safe Zernio adapter. Same id replaces the built-in preview. No I/O, no secrets. */

import {
  declaredChannels,
  normalizeChannelRows,
  registerProviderAdapter,
} from '../../orchestration/registry';
import type {
  AdapterContext,
  DiscoveredChannel,
  MediaKind,
  ProviderAdapter,
} from '../../orchestration/types';
import { buildSocialProviderPayload } from '../../social-provider-adapters';
import { ZERNIO_CHANNELS } from './platforms';
import {
  ZERNIO_CREDENTIAL_BASE,
  ZERNIO_PROVIDER,
} from './register';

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

export function registerZernioAdapter(): ProviderAdapter {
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
  return registerProviderAdapter(adapter);
}
