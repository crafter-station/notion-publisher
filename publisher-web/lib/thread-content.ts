// Matches the existing Notion to Typefully adapter's four-newline delimiter.
export const threadChannels = ['X', 'Threads', 'Bluesky', 'Mastodon'];

export function threadPosts(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split('\n\n\n\n');
}

export function threadText(posts: string[]): string {
  return posts.join('\n\n\n\n');
}

function charLen(value: string): number {
  return Array.from(value).length;
}

function splitLongWord(word: string, maxChars: number): string[] {
  const chars = Array.from(word);
  const parts: string[] = [];
  for (let i = 0; i < chars.length; i += maxChars) {
    parts.push(chars.slice(i, i + maxChars).join(''));
  }
  return parts;
}

function splitByWords(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (charLen(word) > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const slices = splitLongWord(word, maxChars);
      chunks.push(...slices.slice(0, -1));
      current = slices.at(-1) ?? '';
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

function splitParagraphOnSentences(paragraph: string, maxChars: number): string[] {
  const trimmed = paragraph.trim();
  if (!trimmed) return [];
  if (charLen(trimmed) <= maxChars) return [trimmed];

  // Split on sentence boundaries while keeping terminal punctuation attached.
  const sentences = trimmed
    .split(/(?<=[.!?])\s+/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    return splitByWords(trimmed, maxChars);
  }

  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (charLen(sentence) > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      chunks.push(...splitByWords(sentence, maxChars));
      continue;
    }
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (charLen(candidate) <= maxChars) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Splits a single over-limit post into sequential thread posts on paragraph,
 * sentence, and word boundaries so every resulting post fits within maxChars.
 */
export function splitPostIntoThread(text: string, maxChars: number): string[] {
  if (!Number.isFinite(maxChars) || maxChars < 1) return [text];
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized || charLen(normalized) <= maxChars) return [text];

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  for (const paragraph of paragraphs) {
    if (charLen(paragraph) <= maxChars) {
      const candidate = current ? `${current}\n\n${paragraph}` : paragraph;
      if (charLen(candidate) <= maxChars) {
        current = candidate;
        continue;
      }
      if (current) {
        chunks.push(current);
        current = '';
      }
      current = paragraph;
      continue;
    }

    if (current) {
      chunks.push(current);
      current = '';
    }
    const parts = splitParagraphOnSentences(paragraph, maxChars);
    if (parts.length) {
      chunks.push(...parts.slice(0, -1));
      current = parts.at(-1) ?? '';
    }
  }

  if (current) chunks.push(current);
  return chunks.length ? chunks : [text];
}

export function computeThreadStats(posts: readonly string[]) {
  const postCount = posts.length;
  const charCount = posts.reduce((sum, part) => sum + charLen(part), 0);
  const combined = posts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  const wordCount = combined ? combined.split(/\s+/).length : 0;
  const readSeconds =
    wordCount === 0 ? 0 : Math.max(1, Math.round((wordCount / 200) * 60));
  const readLabel =
    readSeconds < 60
      ? `~${readSeconds}s read`
      : readSeconds % 60 === 0
        ? `~${Math.floor(readSeconds / 60)}m read`
        : `~${Math.floor(readSeconds / 60)}m ${readSeconds % 60}s read`;

  return {
    postCount,
    wordCount,
    charCount,
    readSeconds,
    readLabel,
  };
}
