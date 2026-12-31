import { analyzeHackerNewsTitle } from './caption-validator';

// Matches lib/thread-content.ts four-newline delimiter so adapted X threads
// remain 100% compatible with the Composer thread editor and Typefully adapter.
const THREAD_DELIMITER = '\n\n\n\n';

function splitThreadParts(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split(THREAD_DELIMITER);
}

function joinThreadParts(parts: string[]): string {
  return parts.join(THREAD_DELIMITER);
}

export type AdaptCopyInput = {
  title?: string;
  body: string;
  channelId: string;
};

export type CopyAdaptationResult = {
  channelId: string;
  adaptedText: string;
  threadParts?: string[];
  suggestedTags?: string[];
  changes: string[];
  warnings: string[];
};

const EMBED_VIDEO_RE = /\[\s*embed\s+video\s*\]/gi;
const OTHER_PLACEHOLDER_RE = /\[\s*(?:todo|tbd|link)\s*\]|\{\{[\s\S]*?\}\}/i;
const HASHTAG_RE = /(?:^|[\s(])#([a-zA-Z0-9_\u00C0-\u024F]{2,40})/g;

const CHANNEL_ALIASES: Record<string, string> = {
  Twitter: 'X',
  'X / Twitter': 'X',
  DevTo: 'Devto',
  'Dev.to': 'Devto',
  Luma: 'LumaEventPage',
  Gumroad: 'GumroadStorefront',
  GitHub: 'GitHubReleases',
  'Product Hunt': 'ProductHunt',
  PH: 'ProductHunt',
  'Hacker News': 'HackerNews',
  HN: 'HackerNews',
};

const CHANNEL_LIMITS: Record<string, number> = {
  X: 280,
  Bluesky: 300,
  Threads: 500,
  Mastodon: 500,
  Discord: 2000,
  Instagram: 2200,
  TikTok: 2200,
  LinkedIn: 3000,
  Telegram: 4096,
  Reddit: 40000,
  Facebook: 63206,
  ProductHunt: 500,
};

const LINKEDIN_FOLD_CHARS = 210;

const DEVTO_STOP_WORDS = new Set([
  // Spanish stop words
  'de',
  'la',
  'el',
  'en',
  'y',
  'a',
  'los',
  'las',
  'del',
  'se',
  'un',
  'una',
  'unos',
  'unas',
  'por',
  'para',
  'con',
  'sin',
  'sobre',
  'entre',
  'como',
  'que',
  'quien',
  'donde',
  'cuando',
  'mas',
  'menos',
  'muy',
  'pero',
  'solo',
  'todo',
  'toda',
  'todos',
  'todas',
  'este',
  'esta',
  'estos',
  'estas',
  'ese',
  'esa',
  'tus',
  'sus',
  'nos',
  'les',
  'al',
  'lo',
  'le',
  'su',
  'tu',
  'mi',
  'mis',
  'hoy',
  'aqui',
  'asi',
  'ya',
  'es',
  'son',
  'fue',
  'ser',
  'hay',
  // English stop words
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'these',
  'those',
  'into',
  'onto',
  'over',
  'under',
  'about',
  'after',
  'before',
  'how',
  'why',
  'what',
  'when',
  'where',
  'who',
  'your',
  'our',
  'their',
  'his',
  'her',
  'its',
  'you',
  'we',
  'they',
  'are',
  'was',
  'were',
  'been',
  'being',
  'have',
  'has',
  'had',
  'can',
  'will',
  'just',
  'more',
  'most',
  'new',
  'not',
  'but',
  'out',
  'all',
  'any',
  'use',
  'using',
]);

function charLen(value: string): number {
  return Array.from(value).length;
}

function sliceChars(value: string, max: number): string {
  return Array.from(value).slice(0, max).join('');
}

function normalizeChannelId(channelId: string): string {
  const trimmed = channelId.trim();
  return CHANNEL_ALIASES[trimmed] ?? trimmed;
}

function stripEmbedVideo(text: string): { text: string; removed: number } {
  let removed = 0;
  const next = text.replace(EMBED_VIDEO_RE, () => {
    removed += 1;
    return '';
  });
  return { text: next, removed };
}

function normalizeWhitespace(
  text: string,
  preserveThreadBreaks = false,
): { text: string; changed: boolean } {
  const normalized = text.replace(/\r\n/g, '\n');
  let cleaned: string;
  if (preserveThreadBreaks && normalized.includes(THREAD_DELIMITER)) {
    const parts = splitThreadParts(normalized)
      .map((part) => normalizeBlockWhitespace(part))
      .filter((part) => part.length > 0);
    cleaned = joinThreadParts(parts);
  } else {
    cleaned = normalizeBlockWhitespace(normalized);
  }
  return { text: cleaned, changed: cleaned !== text };
}

function normalizeBlockWhitespace(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitSentences(text: string): string[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const units: string[] = [];
  for (let pIndex = 0; pIndex < paragraphs.length; pIndex += 1) {
    const paragraph = paragraphs[pIndex];
    const sentences = paragraph
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (let sIndex = 0; sIndex < sentences.length; sIndex += 1) {
      units.push(sentences[sIndex]);
    }
    if (pIndex < paragraphs.length - 1) {
      units.push('\n\n');
    }
  }
  return units;
}

function splitWordChunks(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (charLen(word) > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const chars = Array.from(word);
      for (let i = 0; i < chars.length; i += maxChars) {
        chunks.push(chars.slice(i, i + maxChars).join(''));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (charLen(candidate) <= maxChars) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = word;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function packIntoChunks(text: string, maxBodyChars: number): string[] {
  const units = splitSentences(text);
  const chunks: string[] = [];
  let current = '';
  let pendingParagraphBreak = false;

  for (const unit of units) {
    if (unit === '\n\n') {
      if (current) pendingParagraphBreak = true;
      continue;
    }
    const sep = current ? (pendingParagraphBreak ? '\n\n' : ' ') : '';
    const candidate = `${current}${sep}${unit}`;
    if (charLen(candidate) <= maxBodyChars) {
      current = candidate;
      pendingParagraphBreak = false;
      continue;
    }
    if (current) {
      chunks.push(current.trim());
      current = '';
      pendingParagraphBreak = false;
    }
    if (charLen(unit) <= maxBodyChars) {
      current = unit;
    } else {
      const wordChunks = splitWordChunks(unit, maxBodyChars);
      for (let i = 0; i < wordChunks.length - 1; i += 1) {
        chunks.push(wordChunks[i].trim());
      }
      current = wordChunks[wordChunks.length - 1] ?? '';
    }
  }
  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

/**
 * Deterministically split long X/Twitter copy (>280 chars) into numbered thread
 * parts (`1/N ...`, `2/N ...`) at sentence/word boundaries, each <= 280 chars.
 */
function splitIntoNumberedThread(text: string, maxChars = 280): string[] {
  let prefixReserve = 4; // e.g. "1/9 "
  for (let pass = 0; pass < 4; pass += 1) {
    const rawChunks = packIntoChunks(text, Math.max(20, maxChars - prefixReserve));
    const total = rawChunks.length;
    const neededPrefix = charLen(`${total}/${total} `);
    const numbered = rawChunks.map((chunk, idx) => `${idx + 1}/${total} ${chunk}`);
    if (numbered.every((part) => charLen(part) <= maxChars)) {
      return numbered;
    }
    prefixReserve = Math.max(prefixReserve + 1, neededPrefix);
  }
  // Final safety fallback ensuring strict <= maxChars per part.
  const safeChunks = packIntoChunks(text, Math.max(20, maxChars - 8));
  const total = safeChunks.length;
  return safeChunks.map((chunk, idx) => {
    const prefix = `${idx + 1}/${total} `;
    const allowed = maxChars - charLen(prefix);
    return prefix + sliceChars(chunk, allowed).trimEnd();
  });
}

/**
 * Condense text to <= maxChars at a clean sentence boundary (or word boundary
 * when the first sentence alone exceeds the limit), appending "...".
 */
function condenseToLimit(text: string, maxChars: number): string {
  if (charLen(text) <= maxChars) return text;
  const ellipsis = '...';
  const budget = Math.max(1, maxChars - ellipsis.length);

  const units = splitSentences(text);
  let built = '';
  let pendingBreak = false;

  for (const unit of units) {
    if (unit === '\n\n') {
      if (built) pendingBreak = true;
      continue;
    }
    const sep = built ? (pendingBreak ? '\n\n' : ' ') : '';
    const candidate = `${built}${sep}${unit}`;
    if (charLen(candidate) <= budget) {
      built = candidate;
      pendingBreak = false;
    } else {
      break;
    }
  }

  if (built.trim()) {
    const cleaned = built.trim().replace(/[.,;:!?]+$/, '');
    return `${cleaned}${ellipsis}`;
  }

  // First sentence alone exceeded budget: trim at word boundary.
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  let wordBuilt = '';
  for (const word of words) {
    const candidate = wordBuilt ? `${wordBuilt} ${word}` : word;
    if (charLen(candidate) <= budget) {
      wordBuilt = candidate;
    } else {
      break;
    }
  }
  if (wordBuilt.trim()) {
    const cleaned = wordBuilt.trim().replace(/[.,;:!?]+$/, '');
    return `${cleaned}${ellipsis}`;
  }

  return `${sliceChars(text.trim(), budget).trimEnd()}${ellipsis}`;
}

function sanitizeDevtoTag(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 30);
}

function extractDevtoTags(title: string, body: string, maxTags = 4): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();

  const pushTag = (raw: string, checkStopWord: boolean) => {
    if (tags.length >= maxTags) return;
    const clean = sanitizeDevtoTag(raw);
    if (clean.length < 2) return;
    if (/^\d+$/.test(clean)) return;
    if (checkStopWord && DEVTO_STOP_WORDS.has(clean)) return;
    if (seen.has(clean)) return;
    seen.add(clean);
    tags.push(clean);
  };

  // 1. Prefer explicit hashtags from body.
  for (const match of body.matchAll(HASHTAG_RE)) {
    pushTag(match[1], false);
  }

  // 2. Supplement from title keywords.
  const titleWords = title
    .split(/[^a-zA-Z0-9\u00C0-\u024F]+/)
    .filter((w) => w.length >= 3);
  for (const word of titleWords) {
    pushTag(word, true);
  }

  // 3. Supplement from first heading or early body keywords if still empty.
  if (!tags.length) {
    const bodyWords = body
      .split(/[^a-zA-Z0-9\u00C0-\u024F]+/)
      .filter((w) => w.length >= 4);
    for (const word of bodyWords.slice(0, 40)) {
      pushTag(word, true);
    }
  }

  // 4. Deterministic fallback so Dev.to validation always has >= 1 valid tag.
  if (!tags.length) {
    tags.push('webdev');
  }

  return tags;
}

function countHashtags(text: string): number {
  let count = 0;
  for (const _ of text.matchAll(HASHTAG_RE)) count += 1;
  return count;
}

/**
 * Pure, deterministic, 100% local per-channel copy adapter.
 * Zero external LLM or network calls.
 * Never merges Notion `X Post` and `Twitter Post` fields.
 */
export function adaptCopyForChannel(
  input: AdaptCopyInput,
): CopyAdaptationResult {
  const channelId = normalizeChannelId(input.channelId);
  const title = (input.title ?? '').trim();
  const rawBody = input.body ?? '';
  const changes: string[] = [];
  const warnings: string[] = [];

  const stripped = stripEmbedVideo(rawBody);
  if (stripped.removed > 0) {
    changes.push(
      stripped.removed === 1
        ? 'Removed the [embed video] placeholder.'
        : `Removed ${stripped.removed} [embed video] placeholders.`,
    );
  }

  const preserveThreads = channelId === 'X';
  const normalized = normalizeWhitespace(stripped.text, preserveThreads);
  if (normalized.changed && stripped.removed === 0) {
    changes.push('Cleaned up line breaks and extra spaces.');
  }

  let adaptedText = normalized.text;
  let threadParts: string[] | undefined;
  let suggestedTags: string[] | undefined;

  if (channelId === 'X') {
    const limit = CHANNEL_LIMITS.X;
    const existingParts = adaptedText.includes(THREAD_DELIMITER)
      ? splitThreadParts(adaptedText).filter((p) => p.trim())
      : [adaptedText];

    if (
      existingParts.length > 1 &&
      existingParts.every((part) => charLen(part) <= limit)
    ) {
      threadParts = existingParts;
      adaptedText = joinThreadParts(existingParts);
      changes.push(
        `Kept all ${existingParts.length} posts in the thread within the 280-character limit.`,
      );
    } else {
      const flat =
        existingParts.length > 1 ? existingParts.join('\n\n') : adaptedText;
      if (charLen(flat) > limit) {
        threadParts = splitIntoNumberedThread(flat, limit);
        adaptedText = joinThreadParts(threadParts);
        changes.push(
          `Split the text into ${threadParts.length} numbered posts of up to 280 characters each.`,
        );
        warnings.push(
          `Split into ${threadParts.length} posts. Use Typefully for X threads. Single-post connectors allow up to 280 characters.`,
        );
      } else {
        adaptedText = flat;
        if (!changes.length) {
          changes.push(
            `Ready for X (${charLen(adaptedText)}/${limit} characters).`,
          );
        }
      }
    }
  } else if (
    channelId === 'Bluesky' ||
    channelId === 'Threads' ||
    channelId === 'Mastodon'
  ) {
    const limit = CHANNEL_LIMITS[channelId];
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the ${channelId} post from ${originalLen} to ${charLen(adaptedText)} characters (limit ${limit}).`,
      );
      warnings.push(
        `The post exceeded the ${limit}-character limit for ${channelId}. Trimmed to the nearest sentence.`,
      );
    } else if (!changes.length) {
      changes.push(
        `Within the ${channelId} limit (${originalLen}/${limit} characters).`,
      );
    }
  } else if (channelId === 'LinkedIn') {
    const limit = CHANNEL_LIMITS.LinkedIn;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the LinkedIn post from ${originalLen} to ${charLen(adaptedText)} characters (limit ${limit}).`,
      );
      warnings.push(
        `The original post exceeded the LinkedIn limit of ${limit} characters.`,
      );
    }
    const firstParagraph = adaptedText.split(/\n{2,}/)[0] ?? adaptedText;
    const hookLen = charLen(firstParagraph);
    changes.push(
      `LinkedIn opening: ${hookLen} characters. The feed shows about ${LINKEDIN_FOLD_CHARS} before the fold.`,
    );
    if (hookLen > LINKEDIN_FOLD_CHARS) {
      warnings.push(
        `The first paragraph has ${hookLen} characters and extends beyond the LinkedIn fold at about ${LINKEDIN_FOLD_CHARS}.`,
      );
    }
  } else if (channelId === 'Devto') {
    if (!adaptedText.trim() && title) {
      adaptedText = `# ${title}`;
      changes.push('Created a Markdown draft from the title.');
    }
    suggestedTags = extractDevtoTags(title, adaptedText);
    changes.push(
      `Suggested Dev.to tags (${suggestedTags.length}): ${suggestedTags.join(', ')}.`,
    );
    if (!title) {
      warnings.push(
        'Add an internal title for your Dev.to article.',
      );
    }
    if (!adaptedText.trim()) {
      warnings.push('Add Markdown content for Dev.to.');
    }
  } else if (channelId === 'Reddit') {
    const limit = CHANNEL_LIMITS.Reddit;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the Reddit post from ${originalLen} to ${charLen(adaptedText)} characters.`,
      );
      warnings.push(
        `The original post exceeded the Reddit limit of ${limit} characters.`,
      );
    }
    if (countHashtags(adaptedText) > 0) {
      warnings.push(
        'Reddit does not index hashtags like other social networks.',
      );
    }
    if (!title || charLen(title) > 300) {
      warnings.push(
        'Enter a valid subreddit and a Reddit title of 1 to 300 characters.',
      );
    }
    if (!changes.length) {
      changes.push(
        `Reddit post checked (${charLen(adaptedText)} characters).`,
      );
    }
  } else if (channelId === 'Telegram') {
    const limit = CHANNEL_LIMITS.Telegram;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the Telegram message from ${originalLen} to ${charLen(adaptedText)} characters.`,
      );
      warnings.push(
        `The original message exceeded the Telegram limit of ${limit} characters.`,
      );
    }
    if (charLen(adaptedText) > 1024) {
      warnings.push(
        'Telegram limits photo and video captions to 1,024 characters.',
      );
    }
    if (!changes.length) {
      changes.push(
        `Ready for Telegram (${charLen(adaptedText)}/${limit} characters).`,
      );
    }
  } else if (channelId === 'Discord') {
    const limit = CHANNEL_LIMITS.Discord;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the Discord message from ${originalLen} to ${charLen(adaptedText)} characters.`,
      );
      warnings.push(
        `The original message exceeded the Discord limit of ${limit} characters.`,
      );
    } else if (!changes.length) {
      changes.push(
        `Ready for Discord (${originalLen}/${limit} characters).`,
      );
    }
  } else if (channelId === 'Instagram') {
    const limit = CHANNEL_LIMITS.Instagram;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the Instagram caption from ${originalLen} to ${charLen(adaptedText)} characters.`,
      );
      warnings.push(
        `The original caption exceeded the Instagram limit of ${limit} characters.`,
      );
    }
    const hashtagCount = countHashtags(adaptedText);
    if (hashtagCount > 30) {
      warnings.push(
        `Found ${hashtagCount} hashtags. Instagram allows up to 30.`,
      );
    }
    if (!changes.length) {
      changes.push(
        `Ready for Instagram (${charLen(adaptedText)}/${limit} characters).`,
      );
    }
  } else if (channelId === 'TikTok') {
    const limit = CHANNEL_LIMITS.TikTok;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the TikTok description from ${originalLen} to ${charLen(adaptedText)} characters.`,
      );
      warnings.push(
        `The original description exceeded the TikTok limit of ${limit} characters.`,
      );
    }
    if (charLen(adaptedText) > 2000) {
      warnings.push(
        'This description exceeds the Postiz limit of 2,000 characters for TikTok.',
      );
    }
    if (!changes.length) {
      changes.push(
        `Ready for TikTok (${charLen(adaptedText)}/${limit} characters).`,
      );
    }
  } else if (
    channelId === 'Hashnode' ||
    channelId === 'Medium' ||
    channelId === 'Ghost'
  ) {
    if (!adaptedText.trim() && title) {
      adaptedText = `# ${title}`;
      changes.push(
        `Created a Markdown draft for ${channelId} from the title.`,
      );
    }
    suggestedTags = extractDevtoTags(title, adaptedText, 5);
    changes.push(
      `Suggested ${channelId} tags (${suggestedTags.length}/5): ${suggestedTags.join(', ')}.`,
    );
    if (!title) {
      warnings.push(
        `Add an internal title for your ${channelId} draft.`,
      );
    }
    if (!adaptedText.trim()) {
      warnings.push(`Add Markdown content for ${channelId}.`);
    }
  } else if (channelId === 'Substack') {
    if (!title) {
      warnings.push(
        'Use a single-line internal title as your Substack subject.',
      );
    } else if (/[\r\n]/.test(title)) {
      warnings.push('Remove line breaks from the Substack subject.');
    }
    if (!adaptedText.trim()) {
      warnings.push(
        'Add Markdown content for the Substack newsletter draft.',
      );
    }
    if (!changes.length) {
      changes.push(
        `Substack draft ready (${charLen(adaptedText)} Markdown characters).`,
      );
    }
  } else if (channelId === 'ProductHunt') {
    const limit = CHANNEL_LIMITS.ProductHunt;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the Product Hunt description from ${originalLen} to ${charLen(adaptedText)} characters (limit ${limit}).`,
      );
      warnings.push(
        `The original description exceeded the Product Hunt limit of ${limit} characters.`,
      );
    }
    suggestedTags = extractDevtoTags(title, adaptedText, 3);
    changes.push(
      `Suggested Product Hunt topics (${suggestedTags.length}/3): ${suggestedTags.join(', ')}.`,
    );
    if (!title) {
      warnings.push(
        'Add the product name and a tagline of up to 60 characters for Product Hunt.',
      );
    }
  } else if (channelId === 'HackerNews') {
    const hn = analyzeHackerNewsTitle(title);
    if (countHashtags(adaptedText) > 0) {
      adaptedText = normalizeBlockWhitespace(
        adaptedText.replace(/(^|\s)#([a-zA-Z0-9_\u00C0-\u024F]{2,40})/g, '$1$2'),
      );
      changes.push(
        'Removed hashtag symbols to match the tone of Hacker News.',
      );
    }
    if (!hn.title) {
      warnings.push(
        'Write a factual Hacker News title of up to 80 characters (e.g. "Show HN: ...").',
      );
    } else {
      if (hn.tooLong) {
        warnings.push(
          `The Hacker News title has ${hn.charCount} characters and exceeds the limit of 80.`,
        );
      }
      if (hn.hasExclamation) {
        warnings.push(
          'Remove exclamation marks from the Hacker News title.',
        );
      }
      if (hn.hasExcessiveCaps) {
        warnings.push(
          'Avoid all caps in the Hacker News title.',
        );
      }
      if (hn.hasClickbait) {
        warnings.push(
          'The Hacker News title contains promotional or clickbait language.',
        );
      }
    }
    if (!changes.length) {
      changes.push(
        `Hacker News text checked (${charLen(adaptedText)} characters).`,
      );
    }
  } else if (channelId === 'Email') {
    if (!title) {
      warnings.push('Add an internal title to use as the email subject.');
    } else if (/[\r\n]/.test(title)) {
      warnings.push('Remove line breaks from the email subject.');
    }
    if (!changes.length) {
      changes.push(
        `Email checked (${charLen(adaptedText)} characters in the body).`,
      );
    }
  } else {
    const limit = CHANNEL_LIMITS[channelId];
    const originalLen = charLen(adaptedText);
    if (limit && originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Shortened the ${channelId} text from ${originalLen} to ${charLen(adaptedText)} characters.`,
      );
      warnings.push(
        `The original text exceeded the ${channelId} limit of ${limit} characters.`,
      );
    } else if (!changes.length) {
      changes.push(
        `${channelId} text checked (${originalLen} characters).`,
      );
    }
  }

  if (OTHER_PLACEHOLDER_RE.test([adaptedText, title].join('\n'))) {
    warnings.push(
      'Replace remaining placeholders ([todo], [tbd], [link] or {{...}}) before simulating.',
    );
  }

  return {
    channelId,
    adaptedText,
    ...(threadParts ? { threadParts } : {}),
    ...(suggestedTags ? { suggestedTags } : {}),
    changes,
    warnings,
  };
}
