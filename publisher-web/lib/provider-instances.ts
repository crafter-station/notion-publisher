// Generic multi-instance providers (client-safe types and helpers).
// A workspace can connect N accounts (instances) of the same provider.
// Each instance has a label, an environment variable NAME (never a value) and its own channels.
// Layers: sources (Notion, RSS/JSON feeds) -> providers (publishing routes, with instances) -> channels (destinations).

export type ProviderDefinition = {
  id: string;
  label: string;
  envBase: string;
  channels: string[];
  kind: 'social' | 'events' | 'games' | 'other';
  status: 'existing' | 'preview adapter' | 'stub';
};

const social = ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon'];

export const providerDefinitions: ProviderDefinition[] = [
  { id: 'native_dailydev', label: 'daily.dev', envBase: 'DAILY_DEV_TOKEN', channels: ['dailydev'], kind: 'social', status: 'existing' },
  { id: 'postly', label: 'Postly', envBase: 'POSTLY_API_KEY', channels: ['X', 'LinkedIn', 'Instagram', 'Facebook', 'Threads', 'TikTok', 'YouTube', 'Pinterest', 'Bluesky', 'Mastodon', 'GoogleBusinessProfile', 'Telegram'], kind: 'social', status: 'existing' },
  { id: 'typefully', label: 'Typefully', envBase: 'TYPEFULLY_API_KEY', channels: [...social, 'Substack'], kind: 'social', status: 'existing' },
  { id: 'postiz', label: 'Postiz', envBase: 'POSTIZ_API_KEY', channels: ['X', 'LinkedIn', 'Instagram', 'Facebook', 'Threads', 'TikTok', 'YouTube', 'Pinterest', 'Bluesky', 'Mastodon', 'Discord', 'Slack', 'Telegram', 'Reddit', 'Skool'], kind: 'social', status: 'existing' },
  { id: 'composio', label: 'Composio', envBase: 'COMPOSIO_API_KEY', channels: ['Reddit', 'LinkedIn', 'Telegram', 'Discord', 'YouTube', 'Eventbrite'], kind: 'other', status: 'existing' },
  { id: 'upload_post', label: 'Upload-Post', envBase: 'UPLOAD_POST_API_KEY', channels: ['TikTok', 'Instagram', 'YouTube', 'Facebook', 'LinkedIn', 'X', 'Threads', 'Pinterest', 'Bluesky', 'Reddit', 'GoogleBusinessProfile', 'Discord', 'Telegram'], kind: 'social', status: 'preview adapter' },
  { id: 'zernio', label: 'Zernio', envBase: 'ZERNIO_API_KEY', channels: ['X', 'Instagram', 'TikTok', 'LinkedIn', 'Facebook', 'YouTube', 'Threads', 'Pinterest', 'Bluesky', 'Reddit', 'Telegram', 'WhatsApp', 'GoogleBusinessProfile'], kind: 'social', status: 'preview adapter' },
  { id: 'buffer', label: 'Buffer', envBase: 'BUFFER_API_KEY', channels: ['Facebook', 'Instagram', 'TikTok', 'LinkedIn', 'Threads', 'Bluesky', 'YouTube', 'Pinterest', 'GoogleBusinessProfile', 'Mastodon', 'X', 'Substack'], kind: 'social', status: 'preview adapter' },
  { id: 'myskool', label: 'MySkool', envBase: 'SKOOL_API_KEY', channels: ['Skool'], kind: 'other', status: 'existing' },
  { id: 'restream', label: 'Restream', envBase: 'RESTREAM_ACCESS_TOKEN', channels: ['Restream', 'YouTube', 'Twitch', 'Kick', 'Facebook', 'LinkedIn', 'X', 'TikTok', 'Instagram'], kind: 'other', status: 'existing' },
  { id: 'once', label: 'ONCE', envBase: 'ONCE_API_KEY', channels: ['Spotify', 'AppleMusic', 'YouTubeMusic', 'AmazonMusic', 'Tidal', 'Deezer'], kind: 'other', status: 'stub' },
  { id: 'gumroad', label: 'Gumroad', envBase: 'GUMROAD_TOKEN', channels: ['GumroadStorefront'], kind: 'other', status: 'existing' },
  { id: 'luma', label: 'Luma', envBase: 'LUMA_API_KEY', channels: ['LumaEventPage'], kind: 'events', status: 'existing' },
  { id: 'open_publisher_events', label: 'Open Publisher Events', envBase: 'EVENTBRITE_API_TOKEN', channels: ['LumaEventPage', 'Eventbrite'], kind: 'events', status: 'preview adapter' },
  { id: 'gameshipper', label: 'Gameshipper', envBase: 'GAMESHIPPER_API_KEY', channels: ['Steam', 'itchio', 'GitHubReleases'], kind: 'games', status: 'stub' },
  { id: 'gamepush', label: 'GamePush', envBase: 'GAMEPUSH_API_KEY', channels: [], kind: 'games', status: 'stub' },
  { id: 'deskifier', label: 'Deskifier', envBase: 'DESKIFIER_API_KEY', channels: ['Steam', 'itchio'], kind: 'games', status: 'stub' },
];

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
};

export function defaultEnvVarName(provider: string, position: number) {
  const base = providerDefinition(provider)?.envBase ?? provider.toUpperCase() + '_API_KEY';
  return position <= 1 ? base : base + '_' + position;
}

export function routeText(providerLabel: string, accountLabel: string) {
  return 'via ' + providerLabel + ' \u00b7 ' + accountLabel;
}

export type ChannelMapEntry = {
  channel: string;
  routes: { instanceId: string; provider: string; providerLabel: string; accountLabel: string; envVarName: string; health: ProviderInstance['health'] }[];
};

export function aggregateChannelMap(instances: ProviderInstance[]): ChannelMapEntry[] {
  const map = new Map<string, ChannelMapEntry>();
  for (const inst of instances) {
    for (const channel of inst.channels) {
      const entry = map.get(channel) ?? { channel, routes: [] };
      entry.routes.push({ instanceId: inst.id, provider: inst.provider, providerLabel: inst.providerLabel, accountLabel: inst.label, envVarName: inst.envVarName, health: inst.health });
      map.set(channel, entry);
    }
  }
  return [...map.values()].sort((a, b) => a.channel.localeCompare(b.channel));
}

// Picks provider + instance for a channel. Configured instances win, then provider order.
export function pickInstanceRoute(channel: string, instances: ProviderInstance[], preferredProviders: string[] = []) {
  const routes = aggregateChannelMap(instances).find((e) => e.channel === channel)?.routes ?? [];
  if (!routes.length) return null;
  const score = (r: (typeof routes)[number]) => {
    const pref = preferredProviders.indexOf(r.provider);
    return (r.health === 'configured' ? 0 : 100) + (pref < 0 ? 50 : pref);
  };
  return [...routes].sort((a, b) => score(a) - score(b))[0];
}
