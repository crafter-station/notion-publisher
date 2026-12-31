import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { channelCatalog } from '../../publisher-web/lib/channels.ts';
import { channelMenuGroup } from '../../publisher-web/lib/channel-groups.ts';
import { providerRoutes } from '../../publisher-web/lib/layers.ts';
import { providerCapabilities } from '../../publisher-web/lib/provider-capabilities.ts';
import { providerDefinitions } from '../../publisher-web/lib/provider-instances.ts';
import { socialProviderDocs } from '../../publisher-web/lib/social-provider-adapters.ts';
import type { Catalog, CatalogChannel, CatalogProvider } from './catalog-types.ts';
import { channelIcon, providerIcon } from './icons.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(root, '..');

function providerId(label: string) {
  return label
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function providerLabel(id: string, fallback: string) {
  const known: Record<string, string> = {
    typefully: 'Typefully',
    postly: 'Postly',
    postiz: 'Postiz',
    composio: 'Composio',
    zernio: 'Zernio',
    buffer: 'Buffer',
    upload_post: 'Upload-Post',
    metricool: 'Metricool',
    myskool: 'MySkool',
    restream: 'Restream',
    livepush: 'Livepush',
    once: 'ONCE',
    gumroad: 'Gumroad',
    luma: 'Luma',
    github: 'GitHub',
    native: 'Native adapters',
    native_adapters: 'Native adapters',
    manual: 'Manual handoff',
    manual_handoff: 'Manual handoff',
    bring_your_own_mcp: 'Bring your own MCP',
    byo_mcp: 'Bring your own MCP',
    open_publisher_events: 'Open Publisher Events',
    gameshipper: 'Gameshipper',
    gamepush: 'GamePush',
    deskifier: 'Deskifier',
    transistor: 'Transistor',
    buzzsprout: 'Buzzsprout',
    eventbrite: 'Eventbrite',
    meetup: 'Meetup',
    whop: 'Whop',
    daily_dev: 'daily.dev',
    native_dailydev: 'daily.dev',
  };
  return known[id] ?? fallback;
}

function channelName(id: string, fallback: string) {
  const known: Record<string, string> = {
    X: 'X',
    Devto: 'Dev.to',
    dailydev: 'daily.dev',
    itchio: 'itch.io',
    LumaEventPage: 'Luma',
    GumroadStorefront: 'Gumroad',
    GitHubReleases: 'GitHub Releases',
    GoogleBusinessProfile: 'Google Business Profile',
    ProductHunt: 'Product Hunt',
    HackerNews: 'Hacker News',
    LemonSqueezy: 'Lemon Squeezy',
    IndieHackers: 'Indie Hackers',
    AppleMusic: 'Apple Music',
    ApplePodcasts: 'Apple Podcasts',
    YouTubeMusic: 'YouTube Music',
    AmazonMusic: 'Amazon Music',
    Snapchat: 'Snapchat',
    CrazyGames: 'CrazyGames',
    Newgrounds: 'Newgrounds',
    EpicGames: 'Epic Games Store',
    Meetup: 'Meetup',
    Partiful: 'Partiful',
    beehiiv: 'beehiiv',
  };
  return known[id] ?? fallback;
}

function guessGroup(id: string, category: string) {
  if (id === 'Snapchat') return 'Social';
  if (id === 'Meetup' || id === 'Partiful' || id === 'LumaEventPage' || id === 'Eventbrite') return 'Events';
  if (['CrazyGames', 'Newgrounds', 'EpicGames', 'Steam', 'itchio'].includes(id)) return 'Launch and product';
  if (category === 'Events') return 'Events';
  if (category === 'Products') return 'Launch and product';
  if (category.startsWith('Music')) return 'Music';
  if (category === 'Newsletters') return 'Blogs and newsletters';
  return channelMenuGroup(id);
}

function guessCategory(id: string, group: string) {
  if (group === 'Events') return 'Events';
  if (group === 'Music') return 'Music & podcasts';
  if (group === 'Launch and product') return 'Products';
  if (group === 'Newsletters' || group === 'Blogs and newsletters') return 'Newsletters';
  return 'Social';
}

const channels = new Map<string, CatalogChannel>();
const providers = new Map<string, CatalogProvider>();

function ensureChannel(partial: {
  id: string;
  name?: string;
  category?: string;
  group?: string;
  origin: string;
  providers?: string[];
}) {
  const existing = channels.get(partial.id);
  const name = channelName(partial.id, partial.name ?? existing?.name ?? partial.id);
  const group = partial.group ?? existing?.group ?? guessGroup(partial.id, partial.category ?? existing?.category ?? 'Social');
  const category = partial.category ?? existing?.category ?? guessCategory(partial.id, group);
  const origin = existing ? existing.origin + ', ' + partial.origin : partial.origin;
  const mergedProviders = [...new Set([...(existing?.providers ?? []), ...(partial.providers ?? [])])];
  channels.set(partial.id, {
    id: partial.id,
    name,
    category,
    group,
    providers: mergedProviders,
    icon: channelIcon(partial.id, name),
    origin,
  });
}

function ensureProvider(partial: {
  id: string;
  label?: string;
  status?: string;
  origin: string;
  channels?: string[];
}) {
  const id = providerId(partial.id);
  if (!id) return id;
  const existing = providers.get(id);
  const label = providerLabel(id, partial.label ?? existing?.label ?? partial.id);
  const status = partial.status ?? existing?.status ?? 'catalog';
  const origin = existing ? existing.origin + ', ' + partial.origin : partial.origin;
  const mergedChannels = [...new Set([...(existing?.channels ?? []), ...(partial.channels ?? [])])];
  providers.set(id, {
    id,
    label,
    status,
    channels: mergedChannels,
    icon: providerIcon(id, label),
    origin,
  });
  return id;
}

function link(providerLabelOrId: string, channelId: string, origin: string) {
  const id = ensureProvider({ id: providerLabelOrId, origin });
  if (!id) return;
  const provider = providers.get(id);
  if (provider && !provider.channels.includes(channelId)) provider.channels.push(channelId);
  const channel = channels.get(channelId);
  if (channel && !channel.providers.includes(provider?.label ?? providerLabelOrId)) {
    channel.providers.push(provider?.label ?? providerLabelOrId);
  }
}

for (const destination of channelCatalog) {
  ensureChannel({
    id: destination.id,
    name: destination.name,
    category: destination.category,
    origin: 'publisher-web/lib/channels.ts',
    providers: [...destination.routes],
  });
  for (const route of destination.routes) {
    const id = ensureProvider({
      id: route,
      origin: 'publisher-web/lib/channels.ts routes',
      channels: [destination.id],
    });
    if (id) {
      const provider = providers.get(id);
      if (provider && !channels.get(destination.id)?.providers.includes(provider.label)) {
        channels.get(destination.id)?.providers.push(provider.label);
      }
    }
  }
}

for (const definition of providerDefinitions) {
  ensureProvider({
    id: definition.id,
    label: definition.label,
    status: definition.status,
    origin: 'publisher-web/lib/provider-instances.ts',
    channels: [...definition.channels],
  });
  for (const channelId of definition.channels) {
    ensureChannel({ id: channelId, origin: 'publisher-web/lib/provider-instances.ts' });
    link(definition.id, channelId, 'provider-instances');
  }
}

for (const capability of providerCapabilities) {
  ensureProvider({
    id: capability.provider,
    origin: 'publisher-web/lib/provider-capabilities.ts',
    channels: [capability.channel],
  });
  ensureChannel({ id: capability.channel, origin: 'publisher-web/lib/provider-capabilities.ts' });
  link(capability.provider, capability.channel, 'provider-capabilities');
}

for (const route of providerRoutes) {
  ensureProvider({
    id: route.id,
    label: route.label,
    origin: 'publisher-web/lib/layers.ts',
  });
}

for (const [id, docs] of Object.entries(socialProviderDocs)) {
  ensureProvider({
    id,
    label: docs.label,
    status: 'preview adapter',
    origin: 'publisher-web/lib/social-provider-adapters.ts',
  });
}

const eventSource = readFileSync(resolve(repo, 'publisher-web/lib/event-fanout.ts'), 'utf8');
for (const match of eventSource.matchAll(
  /channel: '([^']+)', channelLabel: '([^']+)', provider: '([^']+)'/g,
)) {
  const [, channelId, label, provider] = match;
  ensureChannel({
    id: channelId,
    name: label,
    category: 'Events',
    group: 'Events',
    origin: 'publisher-web/lib/event-fanout.ts',
    providers: [provider],
  });
  ensureProvider({
    id: provider,
    origin: 'publisher-web/lib/event-fanout.ts',
    channels: [channelId],
  });
  link(provider, channelId, 'event-fanout');
}

const vision = readFileSync(resolve(repo, 'docs/open-publisher/VISION.md'), 'utf8');
const orchestrated = vision.match(/### Provider set \(orchestrated\)\s+([^.]+)/);
if (orchestrated) {
  for (const name of orchestrated[1]
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)) {
    ensureProvider({
      id: name,
      origin: 'docs/open-publisher/VISION.md provider set',
      status: name.toLowerCase() === 'metricool' ? 'planned (v0.4)' : undefined,
    });
  }
}
const natives = vision.match(
  /### Native integrations \(direct\)\s+(.+?)\. GitHub Releases/,
);
if (natives) {
  for (const name of natives[1]
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)) {
    const id = name === 'daily.dev' ? 'native_dailydev' : name;
    const providerIdResolved = ensureProvider({
      id,
      label: name,
      origin: 'docs/open-publisher/VISION.md native integrations',
    });
    const match = [...channels.values()].find(
      (channel) =>
        channel.name.toLowerCase() === name.toLowerCase() ||
        channel.id.toLowerCase() === name.toLowerCase().replace(/\s+/g, ''),
    );
    if (match && providerIdResolved) {
      link(providerIdResolved, match.id, 'VISION native integrations');
    }
  }
}
if (/Snapchat Spotlight/.test(vision)) {
  ensureChannel({
    id: 'Snapchat',
    name: 'Snapchat',
    category: 'Social',
    group: 'Social',
    origin: 'docs/open-publisher/VISION.md cascade examples',
    providers: ['Zernio'],
  });
  link('zernio', 'Snapchat', 'VISION Snapchat via Zernio');
}

for (const channel of channels.values()) {
  channel.providers = [...new Set(channel.providers)].sort((a, b) => a.localeCompare(b));
}
for (const provider of providers.values()) {
  provider.channels = [...new Set(provider.channels)].sort((a, b) => a.localeCompare(b));
}

const byLabel = new Map<string, CatalogProvider>();
for (const provider of providers.values()) {
  const key = provider.label.toLowerCase();
  const existing = byLabel.get(key);
  if (!existing) {
    byLabel.set(key, provider);
    continue;
  }
  existing.channels = [...new Set([...existing.channels, ...provider.channels])].sort((a, b) =>
    a.localeCompare(b),
  );
  existing.origin += ', ' + provider.origin;
  providers.delete(provider.id);
}

const catalog: Catalog = {
  generatedAt: new Date().toISOString().slice(0, 10),
  sources: [
    'publisher-web/lib/channels.ts',
    'publisher-web/lib/provider-instances.ts',
    'publisher-web/lib/provider-capabilities.ts',
    'publisher-web/lib/layers.ts',
    'publisher-web/lib/social-provider-adapters.ts',
    'publisher-web/lib/event-fanout.ts',
    'docs/open-publisher/VISION.md',
  ],
  channels: [...channels.values()].sort((a, b) => a.name.localeCompare(b.name)),
  providers: [...providers.values()].sort((a, b) => a.label.localeCompare(b.label)),
};

const outDir = resolve(root, 'src/generated');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
console.log(
  'catalog',
  catalog.channels.length,
  'channels,',
  catalog.providers.length,
  'providers',
);
