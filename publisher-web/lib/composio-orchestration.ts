// Client-safe Composio orchestration adapter registration.
// Live HTTP calls stay in lib/server/composio-adapter.ts (never imported here).
// Based on Composio public REST API v3.1/v2 (https://docs.composio.dev).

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

export const COMPOSIO_PROVIDER = 'composio' as const;
export const COMPOSIO_CREDENTIAL_BASE = 'COMPOSIO_API_KEY' as const;

export const COMPOSIO_CHANNELS = [
  'Reddit',
  'LinkedIn',
  'Telegram',
  'Discord',
  'YouTube',
  'Eventbrite',
  'X',
  'Slack',
  'GitHubReleases',
  'Medium',
  'Devto',
  'Instagram',
  'Facebook',
  'Threads',
  'Bluesky',
  'Mastodon',
] as const;

const COMPOSIO_TOOL_BY_CHANNEL: Record<string, string> = {
  Reddit: 'REDDIT_CREATE_REDDIT_POST',
  LinkedIn: 'LINKEDIN_CREATE_LINKED_IN_POST',
  Telegram: 'TELEGRAM_SEND_MESSAGE',
  Discord: 'DISCORD_SEND_MESSAGE',
  YouTube: 'YOUTUBE_UPLOAD_VIDEO',
  Eventbrite: 'EVENTBRITE_CREATE_EVENT',
  X: 'TWITTER_CREATION_OF_A_POST',
  Slack: 'SLACK_SENDS_A_MESSAGE_TO_A_SLACK_CHANNEL',
  GitHubReleases: 'GITHUB_CREATE_A_RELEASE',
  Medium: 'MEDIUM_CREATE_POST',
  Devto: 'DEVTO_CREATE_ARTICLE',
};

function discover(adapter: ProviderAdapter, ctx: AdapterContext): DiscoveredChannel[] {
  if (ctx.mockedChannels) {
    return normalizeChannelRows(
      adapter,
      ctx.mockedChannels,
      ctx.mock ? 'mock' : 'discovered',
    );
  }
  if (ctx.mock) {
    return normalizeChannelRows(
      adapter,
      ['Reddit', 'LinkedIn', 'Telegram', 'Discord'],
      'mock',
    );
  }
  return declaredChannels(adapter);
}

let registered = false;

export function registerComposioAdapter() {
  if (registered) return;
  registered = true;

  const adapter: ProviderAdapter = {
    id: COMPOSIO_PROVIDER,
    label: 'Composio',
    envBase: COMPOSIO_CREDENTIAL_BASE,
    fallbackRank: 80,
    kind: 'other',
    implementation: 'existing',
    supportedChannels: [...COMPOSIO_CHANNELS],
    media: ['text', 'image', 'video'],
    scheduling: false,
    quota: { channelLimit: null, postLimit: null, period: 'plan' },
    discoverChannels: (ctx) => discover(adapter, ctx),
    buildPreview: (input) => ({
      provider: COMPOSIO_PROVIDER,
      endpoint: 'https://backend.composio.dev/api/v3.1/tools/execute/{tool_slug}',
      authHeader: 'x-api-key',
      envVarName: input.envVarName,
      routes: input.channels.map((channel) => ({
        channel,
        toolSlug: COMPOSIO_TOOL_BY_CHANNEL[channel] ?? null,
        textLength: input.text.length,
      })),
    }),
  };

  registerProviderAdapter(adapter);
}

registerComposioAdapter();
