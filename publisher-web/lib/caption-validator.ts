import { countPlatformText, type PlatformTextUnit } from './platform-text';

const limits: Record<string, number> = {
  X: 280,
  Bluesky: 300,
  Threads: 500,
  Mastodon: 500,
  Instagram: 2200,
  TikTok: 2200,
  LinkedIn: 3000,
  Facebook: 63206,
  Reddit: 40000,
  // https://www.producthunt.com/launch/preparing-for-launch
  ProductHunt: 500,
};

const firstCommentLimits: Record<string, number> = {
  X: 280,
  Bluesky: 300,
  Threads: 500,
  Mastodon: 500,
  Instagram: 2200,
  LinkedIn: 1250,
  YouTube: 10000,
};

const HN_CAPS_ALLOWLIST = new Set([
  'HN',
  'API',
  'APIS',
  'SDK',
  'CLI',
  'SQL',
  'MCP',
  'HTTP',
  'HTTPS',
  'JSON',
  'HTML',
  'CSS',
  'URL',
  'LLM',
  'LLMS',
  'OSS',
  'SQLITE',
  'WASM',
  'LLVM',
  'CUDA',
  'SIMD',
  'RISC',
  'GRPC',
  'REST',
  'YAML',
  'TOML',
  'JSONL',
  'OPEN',
  'SHOW',
  'ASK',
]);

const HN_CLICKBAIT_RE =
  /\b(you won'?t believe|mind[- ]blowing|game[- ]changer|insane|shocking|10x your|secret hack|must[- ]see|revolutionary|destroys?|click here|unbelievable)\b/i;

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export function analyzeHackerNewsTitle(rawTitle: string) {
  const title = rawTitle.trim();
  const charCount = Array.from(title).length;
  const hasExclamation = /!/.test(title);
  const words = title.match(/[A-Za-z]{4,}/g) ?? [];
  const shoutingWords = words.filter(
    (word) => word === word.toUpperCase() && !HN_CAPS_ALLOWLIST.has(word),
  );
  const letters = title.replace(/[^A-Za-z]/g, '');
  const upperLetters = title.replace(/[^A-Z]/g, '');
  const highUpperRatio =
    letters.length >= 10 && upperLetters.length / letters.length > 0.45;
  const hasExcessiveCaps = shoutingWords.length >= 2 || highUpperRatio;
  const hasClickbait = HN_CLICKBAIT_RE.test(title);
  const isShowHn = /^Show HN:/i.test(title);
  return {
    title,
    charCount,
    tooLong: charCount > 80,
    hasExclamation,
    hasExcessiveCaps,
    hasClickbait,
    isShowHn,
  };
}

export type CaptionOptions = {
  title?: string;
  subreddit?: string;
  tags?: string[];
  connectorId?: string;
  tagline?: string;
  subtitle?: string;
  url?: string;
  firstComment?: string;
  format?: string;
};

function countingUnit(channelId: string, format?: string): PlatformTextUnit {
  if (channelId === 'X') return format === 'long' || format === 'article' ? 'characters' : 'X weighted characters';
  if (channelId === 'Bluesky') return 'graphemes';
  if (channelId === 'Mastodon') return 'Mastodon characters';
  if (channelId === 'TikTok' && (format === 'video' || format === 'photo')) return 'UTF-16 units';
  if (channelId === 'Farcaster') return 'UTF-8 bytes';
  return 'characters';
}

export function validateChannelCaption(
  channelId: string,
  caption: string,
  options: CaptionOptions = {},
) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const unit = countingUnit(channelId, options.format);
  let maxChars = Object.hasOwn(limits, channelId) ? limits[channelId] : null;
  if (channelId === 'X' && options.format === 'long') maxChars = 25000;
  if (channelId === 'TikTok' && options.format === 'photo') maxChars = 4000;
  const charCount = countPlatformText(caption, unit);
  const parts =
    options.connectorId === 'typefully' ||
    options.connectorId === 'native_threads'
      ? caption.replace(/\r\n/g, '\n').split('\n\n\n\n')
      : [caption];
  if (maxChars && parts.some((part) => countPlatformText(part, unit) > maxChars))
    errors.push('Shorten each post to ' + maxChars + ' characters or fewer.');
  if (parts.length > 1 && parts.some((part) => !part.trim()))
    errors.push('Remove empty thread posts.');
  if (
    /\[\s*(?:embed\s+video|todo|tbd|link)\s*\]|\{\{[\s\S]*?\}\}/i.test(
      [
        caption,
        options.title,
        options.tagline,
        options.subtitle,
        options.firstComment,
        ...(options.tags ?? []),
      ].join('\n'),
    )
  )
    errors.push('Replace placeholder text with final copy or a real link.');
  if (channelId === 'Reddit') {
    if (!options.title?.trim() || Array.from(options.title).length > 300)
      errors.push('Provide a Reddit title of 1 to 300 characters.');
    if (!/^\w+$/.test(options.subreddit?.trim().replace(/^\/?r\//i, '') ?? ''))
      errors.push('Choose a valid subreddit.');
  }
  if (channelId === 'Devto' || channelId === 'Dev.to') {
    if (!caption.trim()) errors.push('Add a Markdown body.');
    const tags = options.tags ?? [];
    if (!tags.length || tags.length > 4 || tags.some((t) => !t.trim()))
      errors.push('Provide one to four non-empty Dev.to tags.');
  }
  if (channelId === 'Hashnode') {
    if (!options.title?.trim()) errors.push('Provide a Hashnode title.');
    if (!caption.trim()) errors.push('Add a Markdown body.');
    const tags = (options.tags ?? []).filter((t) => t.trim());
    if (tags.length > 5) errors.push('Provide up to five Hashnode tags.');
  }
  if (channelId === 'Medium') {
    if (!options.title?.trim()) errors.push('Provide a Medium title.');
    if (!caption.trim()) errors.push('Add a Markdown body.');
    const tags = (options.tags ?? []).filter((t) => t.trim());
    if (tags.length > 5) errors.push('Provide up to five Medium tags.');
  }
  if (channelId === 'Ghost') {
    if (!options.title?.trim()) errors.push('Provide a Ghost post title.');
    if (!caption.trim()) errors.push('Add a Markdown body.');
  }
  if (channelId === 'Substack') {
    if (!options.title?.trim() || /[\r\n]/.test(options.title))
      errors.push('Provide a single-line Substack subject.');
    if (!caption.trim()) errors.push('Add a Markdown newsletter body.');
  }
  if (channelId === 'ProductHunt') {
    if (!options.title?.trim())
      errors.push('Provide a Product Hunt product name.');
    if (!caption.trim())
      errors.push('Provide a Product Hunt description (1 to 500 characters).');
    const tagline = options.tagline?.trim();
    if (options.tagline !== undefined) {
      if (!tagline || Array.from(tagline).length > 60)
        errors.push('Provide a Product Hunt tagline of 1 to 60 characters.');
    } else if (options.connectorId === 'native_producthunt') {
      errors.push('Provide a Product Hunt tagline of 1 to 60 characters.');
    }
    const topics = (options.tags ?? []).filter((t) => t.trim());
    if (topics.length > 3)
      errors.push('Provide up to three Product Hunt topics.');
  }
  if (channelId === 'HackerNews') {
    const hn = analyzeHackerNewsTitle(options.title ?? '');
    if (!hn.title || hn.tooLong)
      errors.push('Provide a Hacker News title of 1 to 80 characters.');
    if (hn.hasExclamation)
      warnings.push('Remove exclamation marks from the Hacker News title.');
    if (hn.hasExcessiveCaps)
      warnings.push('Avoid excessive capitalization in the Hacker News title.');
    if (hn.hasClickbait)
      warnings.push('Remove clickbait phrasing from the Hacker News title.');
    const rawUrl = options.url?.trim() ?? '';
    const hasText = Boolean(caption.trim());
    if (rawUrl && !isValidHttpUrl(rawUrl))
      errors.push('Provide a valid HTTP(S) URL for Hacker News.');
    if (!rawUrl && !hasText)
      errors.push('Provide either a URL or a text body for Hacker News.');
    if (rawUrl && hasText)
      warnings.push(
        'Hacker News submissions accept either a URL or text body, not both.',
      );
  }
  if (options.connectorId === 'composio_linkedin')
    warnings.push('LinkedIn mentions render as plain text.');
  if (
    channelId === 'TikTok' &&
    options.connectorId === 'postiz' &&
    charCount > 2000
  )
    errors.push('Shorten the Postiz TikTok caption to 2000 characters.');
  const firstComment = options.firstComment?.trim() ?? '';
  if (firstComment) {
    const firstCommentMax = Object.hasOwn(firstCommentLimits, channelId)
      ? firstCommentLimits[channelId]
      : null;
    if (!firstCommentMax) {
      warnings.push(
        'First comment auto-plug is not supported on ' + channelId + '.',
      );
    } else if (countPlatformText(firstComment, countingUnit(channelId)) > firstCommentMax) {
      errors.push(
        'Shorten the first comment to ' +
          firstCommentMax +
          ' characters or fewer.',
      );
    }
  }
  return {
    channelId,
    charCount,
    unit,
    maxChars,
    valid: !errors.length,
    errors,
    warnings,
  };
}
