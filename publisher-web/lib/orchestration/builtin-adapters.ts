import { declaredChannels, normalizeChannelRows, registerProviderAdapter } from './registry';
import type { AdapterContext, AdapterImplementation, AdapterKind, DiscoveredChannel, MediaKind, ProviderAdapter, ProviderQuotaPlan } from './types';
import { buildSocialProviderPayload } from '../social-provider-adapters';

const unlimited: ProviderQuotaPlan = { channelLimit: null, postLimit: null, period: 'plan' };
const socialMedia: MediaKind[] = ['text', 'image', 'video', 'carousel', 'thread'];

function discover(adapter: ProviderAdapter, ctx: AdapterContext): DiscoveredChannel[] {
  if (ctx.mockedChannels) return normalizeChannelRows(adapter, ctx.mockedChannels, ctx.mock ? 'mock' : 'discovered');
  if (ctx.mock) {
    const limit = adapter.quota.channelLimit;
    const ids = limit == null ? adapter.supportedChannels : adapter.supportedChannels.slice(0, limit);
    return normalizeChannelRows(adapter, ids, 'mock');
  }
  return declaredChannels(adapter);
}

type Spec = {
  id: string;
  label: string;
  envBase: string;
  fallbackRank: number;
  kind: AdapterKind;
  implementation: AdapterImplementation;
  supportedChannels: string[];
  media: MediaKind[];
  scheduling: boolean;
  quota: ProviderQuotaPlan;
  buildPreview?: ProviderAdapter['buildPreview'];
};

const social = ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon'];

const specs: Spec[] = [
  {
    id: 'typefully',
    label: 'Typefully',
    envBase: 'TYPEFULLY_API_KEY',
    fallbackRank: 10,
    kind: 'social',
    implementation: 'existing',
    supportedChannels: [...social, 'Substack'],
    media: socialMedia,
    scheduling: true,
    quota: unlimited,
  },
  {
    id: 'postly',
    label: 'Postly',
    envBase: 'POSTLY_API_KEY',
    fallbackRank: 20,
    kind: 'social',
    implementation: 'existing',
    supportedChannels: ['X', 'LinkedIn', 'Instagram', 'Facebook', 'Threads', 'TikTok', 'YouTube', 'Pinterest', 'Bluesky', 'Mastodon', 'GoogleBusinessProfile', 'Telegram'],
    media: socialMedia,
    scheduling: true,
    quota: unlimited,
  },
  {
    id: 'native_dailydev',
    label: 'daily.dev',
    envBase: 'DAILY_DEV_TOKEN',
    fallbackRank: 25,
    kind: 'social',
    implementation: 'existing',
    supportedChannels: ['dailydev'],
    media: ['text'],
    scheduling: false,
    quota: unlimited,
  },
  {
    id: 'zernio',
    label: 'Zernio',
    envBase: 'ZERNIO_API_KEY',
    fallbackRank: 30,
    kind: 'social',
    implementation: 'preview adapter',
    supportedChannels: ['X', 'Instagram', 'TikTok', 'LinkedIn', 'Facebook', 'YouTube', 'Threads', 'Pinterest', 'Bluesky', 'Reddit', 'Telegram', 'WhatsApp', 'GoogleBusinessProfile'],
    media: socialMedia,
    scheduling: true,
    quota: { channelLimit: 2, postLimit: 10, period: 'plan' },
    buildPreview: (input) => buildSocialProviderPayload('zernio', input),
  },
  {
    id: 'buffer',
    label: 'Buffer',
    envBase: 'BUFFER_API_KEY',
    fallbackRank: 40,
    kind: 'social',
    implementation: 'preview adapter',
    supportedChannels: ['Facebook', 'Instagram', 'TikTok', 'LinkedIn', 'Threads', 'Bluesky', 'YouTube', 'Pinterest', 'GoogleBusinessProfile', 'Mastodon', 'X', 'Substack'],
    media: socialMedia,
    scheduling: true,
    quota: { channelLimit: 3, postLimit: 10, period: 'plan' },
    buildPreview: (input) => buildSocialProviderPayload('buffer', input),
  },
  {
    id: 'metricool',
    label: 'Metricool',
    envBase: 'METRICOOL_API_KEY',
    fallbackRank: 50,
    kind: 'social',
    implementation: 'preview adapter',
    supportedChannels: ['X', 'Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'TikTok', 'Pinterest', 'GoogleBusinessProfile', 'Twitch', 'Threads'],
    media: socialMedia,
    scheduling: true,
    quota: { channelLimit: 5, postLimit: 50, period: 'month' },
  },
  {
    id: 'upload_post',
    label: 'Upload-Post',
    envBase: 'UPLOAD_POST_API_KEY',
    fallbackRank: 60,
    kind: 'social',
    implementation: 'preview adapter',
    supportedChannels: ['TikTok', 'Instagram', 'YouTube', 'Facebook', 'LinkedIn', 'X', 'Threads', 'Pinterest', 'Bluesky', 'Reddit', 'GoogleBusinessProfile', 'Discord', 'Telegram'],
    media: socialMedia,
    scheduling: true,
    quota: unlimited,
    buildPreview: (input) => buildSocialProviderPayload('upload_post', input),
  },
  {
    id: 'postiz',
    label: 'Postiz',
    envBase: 'POSTIZ_API_KEY',
    fallbackRank: 70,
    kind: 'social',
    implementation: 'existing',
    supportedChannels: ['X', 'LinkedIn', 'Instagram', 'Facebook', 'Threads', 'TikTok', 'YouTube', 'Pinterest', 'Bluesky', 'Mastodon', 'Discord', 'Slack', 'Telegram', 'Reddit', 'Skool'],
    media: socialMedia,
    scheduling: true,
    quota: unlimited,
  },
  {
    id: 'composio',
    label: 'Composio',
    envBase: 'COMPOSIO_API_KEY',
    fallbackRank: 80,
    kind: 'other',
    implementation: 'existing',
    supportedChannels: ['Reddit', 'LinkedIn', 'Telegram', 'Discord', 'YouTube', 'Eventbrite'],
    media: ['text', 'image', 'video'],
    scheduling: false,
    quota: unlimited,
  },
  {
    id: 'myskool',
    label: 'MySkool',
    envBase: 'SKOOL_API_KEY',
    fallbackRank: 90,
    kind: 'other',
    implementation: 'existing',
    supportedChannels: ['Skool'],
    media: ['text', 'image'],
    scheduling: false,
    quota: unlimited,
  },
  {
    id: 'restream',
    label: 'Restream',
    envBase: 'RESTREAM_ACCESS_TOKEN',
    fallbackRank: 100,
    kind: 'other',
    implementation: 'existing',
    supportedChannels: ['Restream', 'YouTube', 'Twitch', 'Kick', 'Facebook', 'LinkedIn', 'X', 'TikTok', 'Instagram'],
    media: ['video'],
    scheduling: true,
    quota: unlimited,
  },
  {
    id: 'luma',
    label: 'Luma',
    envBase: 'LUMA_API_KEY',
    fallbackRank: 110,
    kind: 'events',
    implementation: 'existing',
    supportedChannels: ['LumaEventPage'],
    media: ['text', 'image'],
    scheduling: true,
    quota: unlimited,
  },
  {
    id: 'open_publisher_events',
    label: 'Open Publisher Events',
    envBase: 'EVENTBRITE_API_TOKEN',
    fallbackRank: 120,
    kind: 'events',
    implementation: 'preview adapter',
    supportedChannels: ['LumaEventPage', 'Eventbrite'],
    media: ['text', 'image'],
    scheduling: true,
    quota: unlimited,
  },
  {
    id: 'gumroad',
    label: 'Gumroad',
    envBase: 'GUMROAD_TOKEN',
    fallbackRank: 130,
    kind: 'other',
    implementation: 'existing',
    supportedChannels: ['GumroadStorefront'],
    media: ['text', 'image'],
    scheduling: false,
    quota: unlimited,
  },
  {
    id: 'once',
    label: 'ONCE',
    envBase: 'ONCE_API_KEY',
    fallbackRank: 140,
    kind: 'other',
    implementation: 'stub',
    supportedChannels: ['Spotify', 'AppleMusic', 'YouTubeMusic', 'AmazonMusic', 'Tidal', 'Deezer'],
    media: ['text'],
    scheduling: false,
    quota: unlimited,
  },
  {
    id: 'gameshipper',
    label: 'Gameshipper',
    envBase: 'GAMESHIPPER_API_KEY',
    fallbackRank: 150,
    kind: 'games',
    implementation: 'stub',
    supportedChannels: ['Steam', 'itchio', 'GitHubReleases'],
    media: ['text', 'image'],
    scheduling: false,
    quota: unlimited,
  },
  {
    id: 'gamepush',
    label: 'GamePush',
    envBase: 'GAMEPUSH_API_KEY',
    fallbackRank: 160,
    kind: 'games',
    implementation: 'stub',
    supportedChannels: ['CrazyGames', 'Poki', 'Newgrounds'],
    media: ['text'],
    scheduling: false,
    quota: unlimited,
  },
  {
    id: 'deskifier',
    label: 'Deskifier',
    envBase: 'DESKIFIER_API_KEY',
    fallbackRank: 170,
    kind: 'games',
    implementation: 'stub',
    supportedChannels: ['Steam', 'itchio'],
    media: ['text', 'image'],
    scheduling: false,
    quota: unlimited,
  },
];

function toAdapter(spec: Spec): ProviderAdapter {
  const adapter: ProviderAdapter = {
    ...spec,
    discoverChannels: (ctx) => discover(adapter, ctx),
  };
  return adapter;
}

let registered = false;

export function registerBuiltInAdapters() {
  if (registered) return;
  registered = true;
  for (const spec of specs) registerProviderAdapter(toAdapter(spec));
}

registerBuiltInAdapters();
