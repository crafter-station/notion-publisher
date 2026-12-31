// Client-safe registration: same ids replace the built-in Buffer/Metricool preview adapters.
// Live HTTP stays in lib/server/buffer-adapter.ts and metricool-adapter.ts (never imported here).
// Checked 2026-12-31. See docs/open-publisher/PROVIDERS.md and BUFFER-METRICOOL.md.

import {
  declaredChannels,
  normalizeChannelRows,
  registerProviderAdapter,
} from './orchestration/registry';
import type {
  AdapterContext,
  DiscoveredChannel,
  ProviderAdapter,
} from './orchestration/types';
import { buildSocialProviderPayload } from './social-provider-adapters';

const BUFFER_CHANNELS = [
  'Facebook',
  'Instagram',
  'TikTok',
  'LinkedIn',
  'Threads',
  'Bluesky',
  'YouTube',
  'Pinterest',
  'GoogleBusinessProfile',
  'Mastodon',
  'X',
  'Substack',
] as const;

const METRICOOL_CHANNELS = [
  'Facebook',
  'Instagram',
  'X',
  'LinkedIn',
  'TikTok',
  'Pinterest',
  'YouTube',
  'GoogleBusinessProfile',
  'Threads',
  'Bluesky',
] as const;

const media = ['text', 'image', 'video', 'carousel', 'thread'] as const;

function discover(adapter: ProviderAdapter, ctx: AdapterContext): DiscoveredChannel[] {
  if (ctx.mockedChannels)
    return normalizeChannelRows(
      adapter,
      ctx.mockedChannels,
      ctx.mock ? 'mock' : 'discovered',
    );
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

let registered = false;

/** Replace built-in Buffer and Metricool preview adapters with live implementations. */
export function registerLiveBufferAndMetricool() {
  if (registered) return;
  registered = true;

  const buffer: ProviderAdapter = {
    id: 'buffer',
    label: 'Buffer',
    envBase: 'BUFFER_API_KEY',
    fallbackRank: 40,
    kind: 'social',
    implementation: 'existing',
    supportedChannels: [...BUFFER_CHANNELS],
    media: [...media],
    scheduling: true,
    quota: { channelLimit: 3, postLimit: 10, period: 'plan' },
    discoverChannels: (ctx) => discover(buffer, ctx),
    buildPreview: (input) => buildSocialProviderPayload('buffer', input),
  };
  registerProviderAdapter(buffer);

  const metricool: ProviderAdapter = {
    id: 'metricool',
    label: 'Metricool',
    envBase: 'METRICOOL_API_TOKEN',
    fallbackRank: 50,
    kind: 'social',
    implementation: 'existing',
    supportedChannels: [...METRICOOL_CHANNELS],
    media: [...media],
    scheduling: true,
    quota: { channelLimit: 5, postLimit: 50, period: 'month' },
    discoverChannels: (ctx) => discover(metricool, ctx),
    buildPreview: (input) => buildSocialProviderPayload('metricool', input),
  };
  registerProviderAdapter(metricool);
}

registerLiveBufferAndMetricool();
