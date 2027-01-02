// Unified destination model: the writer picks destinations and, per destination, a format.
// The composer panel and the visible fields are inferred from that selection.
import { contentTypes, type ContentTypeId } from './content-types';

export type DestinationFormat = {
  id: string;
  label: string;
  /** Character limit for the main copy, when the format defines one. */
  limit?: number;
  /** Shared fields this format uses besides the body. */
  uses: FieldKind[];
  note?: string;
};

export type FieldKind = 'title' | 'description' | 'tags' | 'thumbnail';

export type DestinationSelection = { channel: string; format: string; accountKey?: string };

const post = (limit?: number): DestinationFormat[] => [{ id: 'post', label: 'Post', limit, uses: [] }];

export const destinationFormats: Record<string, DestinationFormat[]> = {
  X: [
    { id: 'standard', label: 'Post (280)', limit: 280, uses: [] },
    { id: 'long', label: 'Long post (25,000)', limit: 25000, uses: [], note: 'Requires X Premium.' },
    { id: 'article', label: 'Article', uses: ['title'] },
  ],
  YouTube: [
    { id: 'video', label: 'Long video', uses: ['title', 'description', 'tags', 'thumbnail'] },
    { id: 'short', label: 'Short', uses: ['title', 'description'] },
    { id: 'community', label: 'Community post', uses: [] },
    { id: 'live', label: 'Live', uses: ['title', 'description', 'thumbnail'] },
  ],
  Instagram: [
    { id: 'post', label: 'Post', limit: 2200, uses: [] },
    { id: 'carousel', label: 'Carousel', limit: 2200, uses: [] },
    { id: 'reel', label: 'Reel', limit: 2200, uses: ['thumbnail'] },
    { id: 'story', label: 'Story', uses: [] },
    { id: 'live', label: 'Live', uses: ['title'] },
  ],
  TikTok: [
    { id: 'video', label: 'Video', limit: 2200, uses: [] },
    { id: 'photo', label: 'Photo carousel', limit: 2200, uses: ['title'] },
    { id: 'live', label: 'Live', uses: ['title'] },
  ],
  Snapchat: [
    { id: 'spotlight', label: 'Spotlight', limit: 160, uses: ['title'] },
    { id: 'story', label: 'Story', uses: [] },
    { id: 'saved_story', label: 'Saved story', uses: ['title'] },
  ],
  LinkedIn: [
    { id: 'post', label: 'Post', limit: 3000, uses: [] },
    { id: 'document', label: 'Document', limit: 3000, uses: ['title'] },
    { id: 'article', label: 'Article', uses: ['title'] },
    { id: 'newsletter', label: 'Newsletter', uses: ['title'] },
    { id: 'live', label: 'Live', uses: ['title'] },
  ],
  Reddit: [{ id: 'post', label: 'Post', limit: 40000, uses: ['title'] }],
  ProductHunt: [{ id: 'launch', label: 'Launch', uses: ['title', 'description', 'thumbnail'] }],
  GumroadStorefront: [{ id: 'product', label: 'Product', uses: ['title', 'description', 'thumbnail'] }],
  Whop: [{ id: 'product', label: 'Product', uses: ['title', 'description'] }],
  Substack: [{ id: 'post', label: 'Post', uses: ['title', 'description'] }, { id: 'note', label: 'Note', uses: [] }],
  Ghost: [{ id: 'post', label: 'Post', uses: ['title', 'tags'] }],
  Devto: [{ id: 'article', label: 'Article', uses: ['title', 'tags', 'thumbnail'] }],
  Medium: [{ id: 'story', label: 'Story', uses: ['title', 'tags'] }],
  Hashnode: [{ id: 'article', label: 'Article', uses: ['title', 'tags', 'thumbnail'] }],
  WordPress: [{ id: 'post', label: 'Post', uses: ['title', 'tags'] }],
  Blogger: [{ id: 'post', label: 'Post', uses: ['title'] }],
  HackerNews: [{ id: 'submission', label: 'Submission', limit: 80, uses: ['title'] }],
  Twitch: [{ id: 'live', label: 'Live', uses: ['title', 'thumbnail'] }],
  Kick: [{ id: 'live', label: 'Live', uses: ['title', 'thumbnail'] }],
  ApplePodcasts: [{ id: 'podcast', label: 'Podcast episode', uses: ['title', 'description'] }],
  CrazyGames: [{ id: 'game', label: 'Game', uses: ['title', 'description'] }],
  EpicGames: [{ id: 'game', label: 'Game', uses: ['title', 'description'] }],
  Meetup: [{ id: 'post', label: 'Event', uses: ['title', 'description'] }],
  Partiful: [{ id: 'post', label: 'Event', uses: ['title', 'description'] }],
};

export function formatsFor(channel: string): DestinationFormat[] {
  return destinationFormats[channel] ?? post();
}

export function formatFor(channel: string, format: string): DestinationFormat {
  const list = formatsFor(channel);
  return list.find((f) => f.id === format) ?? list[0];
}

export function parseDestinations(value: string | undefined): DestinationSelection[] {
  if (!value) return [];
  const seen = new Set<string>();
  const out: DestinationSelection[] = [];
  for (const part of value.split(',')) {
    const at = part.indexOf('@');
    const head = at >= 0 ? part.slice(0, at) : part;
    const accountKey = at >= 0 ? decodeURIComponent(part.slice(at + 1)) : '';
    const [channel, format] = head.split(':');
    if (!channel || seen.has(channel)) continue;
    seen.add(channel);
    out.push({ channel, format: formatFor(channel, format ?? '').id, ...(accountKey ? { accountKey } : {}) });
  }
  return out;
}

export function serializeDestinations(list: DestinationSelection[]): string {
  return list.map((d) => d.channel + ':' + d.format + (d.accountKey ? '@' + encodeURIComponent(d.accountKey) : '')).join(',');
}

const launchChannels = new Set(['ProductHunt', 'GumroadStorefront', 'Whop', 'GitHubReleases', 'HackerNews', 'Skool']);
const musicChannels = new Set(['Spotify', 'AppleMusic', 'YouTubeMusic', 'AmazonMusic', 'Tidal', 'Deezer', 'Pandora']);
const eventChannels = new Set(['LumaEventPage', 'Eventbrite']);
const articleChannels = new Set(['Substack', 'Ghost', 'Devto', 'Medium', 'Hashnode', 'WordPress', 'Blogger', 'Email', 'dailydev']);

export function familyForDestination(d: DestinationSelection): ContentTypeId {
  if (d.format === 'live' || d.channel === 'Twitch' || d.channel === 'Kick') return 'stream';
  if (launchChannels.has(d.channel)) return 'launch';
  if (musicChannels.has(d.channel)) return 'music';
  if (eventChannels.has(d.channel)) return 'event';
  if (articleChannels.has(d.channel) || d.format === 'article' || d.format === 'newsletter') return 'article';
  return 'social';
}

/** Families implied by the selection, in a stable priority order. Empty selection means social. */
export function inferFamilies(list: DestinationSelection[]): ContentTypeId[] {
  const order: ContentTypeId[] = ['stream', 'launch', 'music', 'event', 'article', 'game', 'social'];
  const set = new Set(list.map(familyForDestination));
  const out = order.filter((f) => set.has(f));
  return out.length ? out : ['social'];
}

const fieldLabels: Record<FieldKind, string> = { title: 'Title', description: 'Description', tags: 'Tags', thumbnail: 'Thumbnail' };

/** Shared fields used by at least one selected destination/format, with the destinations that use each. */
export function derivedFields(list: DestinationSelection[]): { kind: FieldKind; label: string; usedBy: string[] }[] {
  const kinds: FieldKind[] = ['title', 'description', 'tags', 'thumbnail'];
  return kinds
    .map((kind) => ({
      kind,
      label: fieldLabels[kind],
      usedBy: list.filter((d) => formatFor(d.channel, d.format).uses.includes(kind)).map((d) => d.channel),
    }))
    .filter((f) => f.usedBy.length > 0);
}

export function familyLabel(id: ContentTypeId): string {
  return contentTypes.find((t) => t.id === id)?.label ?? id;
}
