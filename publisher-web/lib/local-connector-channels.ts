// How channels read from a detected account are identified, merged and named.
import { channel, provider } from './channel-labels';
import { channelCatalog } from './channels';
import type { LocalChannel } from './local-connector-detect';

const simplify = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const CHANNEL_IDS = new Map(channelCatalog.map((item) => [simplify(item.id), item.id]));
// Names providers use for a channel. Identity readers report the provider itself.
const CHANNEL_ALIASES: Record<string, string> = {
  twitter: 'X',
  googlebusiness: 'GoogleBusinessProfile',
  googlemybusiness: 'GoogleBusinessProfile',
  gmb: 'GoogleBusinessProfile',
  linkedinpage: 'LinkedIn',
  instagramstandalone: 'Instagram',
  gumroad: 'GumroadStorefront',
  luma: 'LumaEventPage',
};

export const isCatalogChannel = (id: string) => channelCatalog.some((item) => item.id === id);

export function canonicalChannel(raw: string): string {
  const key = simplify(raw);
  return CHANNEL_ALIASES[key] ?? CHANNEL_IDS.get(key) ?? raw;
}

/** A readable name, also for channels outside the catalog ("some_app" becomes "Some app"). */
export function channelLabel(raw: string): string {
  const id = canonicalChannel(raw);
  if (isCatalogChannel(id)) return channel(id);
  const known = provider(id);
  if (known !== id) return known;
  const words = id.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const EMAIL = /(^|\s)[^\s@]+@[^\s@]+\.[^\s@]+/;
const MAX_NAME = 60;

/**
 * The account name if it can be shown. Providers choose this text, so email addresses,
 * anything that looks like a key and anything overlapping the credentials are dropped.
 */
export function safeAccountName(raw: unknown, credentials: string[] = []): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const name = raw.replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!name || EMAIL.test(name)) return undefined;
  if (name.split(' ').some((word) => /^[\w.~+/=-]{24,}$/.test(word) && /\d/.test(word))) return undefined;
  if (credentials.some((value) => value && (name.includes(value) || (name.length >= 4 && value.includes(name)))))
    return undefined;
  const letters = Array.from(name);
  return letters.length > MAX_NAME ? letters.slice(0, MAX_NAME - 1).join('') + '…' : name;
}

/** One entry per channel. Several accounts on one channel show as "First name +1". */
export function mergeChannels(
  accounts: { channel: string; name?: unknown }[],
  credentials: string[] = [],
): LocalChannel[] {
  const channels = new Map<string, { name?: string; count: number }>();
  for (const account of accounts) {
    const id = canonicalChannel(account.channel);
    const entry = channels.get(id) ?? { count: 0 };
    entry.count++;
    entry.name ??= safeAccountName(account.name, credentials);
    channels.set(id, entry);
  }
  return [...channels].map(([id, { name, count }]) => ({
    id,
    ...(name ? { name: count > 1 ? name + ' +' + (count - 1) : name } : {}),
  }));
}

/** The account name, unless it only repeats the channel or provider name. */
export function distinctAccountName(entry: LocalChannel, providerName: string): string | undefined {
  if (!entry.name) return undefined;
  const repeated = [entry.id, channelLabel(entry.id), providerName].map(simplify);
  return repeated.includes(simplify(entry.name)) ? undefined : entry.name;
}
