const CHANNEL_ALIASES: Record<string, string> = {
  'x / twitter': 'x',
  twitter: 'x',
  'dev.to': 'devto',
  devto: 'devto',
  'product hunt': 'producthunt',
  ph: 'producthunt',
  'hacker news': 'hackernews',
  hn: 'hackernews',
  gumroad: 'gumroadstorefront',
  'gumroad storefront': 'gumroadstorefront',
  github: 'githubreleases',
  'github releases': 'githubreleases',
  luma: 'lumaeventpage',
  'luma event page': 'lumaeventpage',
  'google business profile': 'googlebusinessprofile',
};

const NEWSLETTER_CHANNELS = new Set(['email', 'substack', 'ghost']);

export type UtmOptions = {
  channelId: string;
  campaign: string;
  medium?: string;
  content?: string;
};

export function slugifyUtm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeChannelSource(channelId: string): string {
  const lowered = channelId.trim().toLowerCase();
  const aliased = CHANNEL_ALIASES[lowered];
  if (aliased) return aliased;
  const compact = lowered.replace(/[^a-z0-9_-]/g, '');
  return compact || slugifyUtm(channelId);
}

export function defaultUtmMediumForChannel(channelId: string): string {
  const source = normalizeChannelSource(channelId);
  return NEWSLETTER_CHANNELS.has(source) ? 'newsletter' : 'social';
}

export function buildChannelUtmUrl(rawUrl: string, opts: UtmOptions): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return rawUrl;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return rawUrl;
  }

  if (
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
    parsed.username ||
    parsed.password
  ) {
    return rawUrl;
  }

  const source = normalizeChannelSource(opts.channelId);
  const medium =
    opts.medium !== undefined && slugifyUtm(opts.medium)
      ? slugifyUtm(opts.medium)
      : defaultUtmMediumForChannel(opts.channelId);
  const campaign = slugifyUtm(opts.campaign);
  const content = opts.content ? slugifyUtm(opts.content) : '';

  if (source) parsed.searchParams.set('utm_source', source);
  if (medium) parsed.searchParams.set('utm_medium', medium);
  if (campaign) parsed.searchParams.set('utm_campaign', campaign);
  if (content) parsed.searchParams.set('utm_content', content);

  return parsed.toString();
}

const TRAILING_PUNCTUATION = new Set([
  '.',
  ',',
  ';',
  ':',
  '!',
  '?',
  "'",
  '"',
  ']',
  '}',
  '>',
]);

function splitTrailingPunctuation(rawMatch: string): {
  url: string;
  trailing: string;
} {
  let url = rawMatch;
  let trailing = '';

  while (url.length > 0) {
    const last = url[url.length - 1];
    if (TRAILING_PUNCTUATION.has(last)) {
      trailing = last + trailing;
      url = url.slice(0, -1);
      continue;
    }
    if (last === ')') {
      const openCount = (url.match(/\(/g) ?? []).length;
      const closeCount = (url.match(/\)/g) ?? []).length;
      if (closeCount > openCount) {
        trailing = last + trailing;
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { url, trailing };
}

const HTTPS_URL_RE = /https:\/\/[^\s<>"'`]+/g;

export function applyUtmToText(
  text: string,
  opts: UtmOptions,
): { text: string; updatedUrls: number } {
  let updatedUrls = 0;
  const nextText = text.replace(HTTPS_URL_RE, (match) => {
    const { url, trailing } = splitTrailingPunctuation(match);
    if (!url) return match;
    const tagged = buildChannelUtmUrl(url, opts);
    if (tagged !== url) {
      updatedUrls += 1;
    }
    return tagged + trailing;
  });

  return { text: nextText, updatedUrls };
}
