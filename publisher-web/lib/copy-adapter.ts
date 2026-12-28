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
  ProductHunt: 260,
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
        ? 'Se elimino el marcador literal [embed video].'
        : `Se eliminaron ${stripped.removed} marcadores literales [embed video].`,
    );
  }

  const preserveThreads = channelId === 'X';
  const normalized = normalizeWhitespace(stripped.text, preserveThreads);
  if (normalized.changed && stripped.removed === 0) {
    changes.push('Se normalizaron saltos de linea y espacios sobrantes.');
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
        `Se conservo el hilo de ${existingParts.length} partes dentro del limite de 280 caracteres.`,
      );
    } else {
      const flat =
        existingParts.length > 1 ? existingParts.join('\n\n') : adaptedText;
      if (charLen(flat) > limit) {
        threadParts = splitIntoNumberedThread(flat, limit);
        adaptedText = joinThreadParts(threadParts);
        changes.push(
          `Se dividio el texto largo en un hilo numerado de ${threadParts.length} partes (<=280 caracteres cada una).`,
        );
        warnings.push(
          `Texto dividido en hilo (${threadParts.length} partes). Usa Typefully para publicar hilos de X; los conectores de una sola publicacion requieren <=280 caracteres.`,
        );
      } else {
        adaptedText = flat;
        if (!changes.length) {
          changes.push(
            `Texto listo para X (${charLen(adaptedText)}/${limit} caracteres).`,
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
        `Se condenso el texto de ${originalLen} a ${charLen(adaptedText)} caracteres para ${channelId} (limite ${limit}).`,
      );
      warnings.push(
        `El texto superaba el limite de ${limit} caracteres de ${channelId} y se recorto al limite de frase.`,
      );
    } else if (!changes.length) {
      changes.push(
        `Texto dentro del limite de ${channelId} (${originalLen}/${limit} caracteres).`,
      );
    }
  } else if (channelId === 'LinkedIn') {
    const limit = CHANNEL_LIMITS.LinkedIn;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Se condenso el texto de ${originalLen} a ${charLen(adaptedText)} caracteres para LinkedIn (limite ${limit}).`,
      );
      warnings.push(
        `El texto superaba los ${limit} caracteres de LinkedIn y fue condensado.`,
      );
    }
    const firstParagraph = adaptedText.split(/\n{2,}/)[0] ?? adaptedText;
    const hookLen = charLen(firstParagraph);
    changes.push(
      `Gancho inicial de LinkedIn: ${hookLen} caracteres (pliegue aproximado en ${LINKEDIN_FOLD_CHARS} caracteres).`,
    );
    if (hookLen > LINKEDIN_FOLD_CHARS) {
      warnings.push(
        `El primer parrafo mide ${hookLen} caracteres y supera el pliegue de ~${LINKEDIN_FOLD_CHARS} caracteres en LinkedIn.`,
      );
    }
  } else if (channelId === 'Devto') {
    if (!adaptedText.trim() && title) {
      adaptedText = `# ${title}`;
      changes.push('Se genero un cuerpo Markdown inicial desde el titulo.');
    }
    suggestedTags = extractDevtoTags(title, adaptedText);
    changes.push(
      `Etiquetas sugeridas para Dev.to (${suggestedTags.length}): ${suggestedTags.join(', ')}.`,
    );
    if (!title) {
      warnings.push(
        'Agrega un titulo interno para completar el articulo en Dev.to.',
      );
    }
    if (!adaptedText.trim()) {
      warnings.push('Agrega contenido Markdown para publicar en Dev.to.');
    }
  } else if (channelId === 'Reddit') {
    const limit = CHANNEL_LIMITS.Reddit;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Se condenso el cuerpo de Reddit de ${originalLen} a ${charLen(adaptedText)} caracteres.`,
      );
      warnings.push(
        `El texto superaba los ${limit} caracteres de Reddit y fue condensado.`,
      );
    }
    if (countHashtags(adaptedText) > 0) {
      warnings.push(
        'Se detectaron hashtags en el texto; Reddit no indexa hashtags como otras redes.',
      );
    }
    if (!title || charLen(title) > 300) {
      warnings.push(
        'Define un titulo de 1 a 300 caracteres y un subreddit valido para Reddit.',
      );
    }
    if (!changes.length) {
      changes.push(
        `Texto limpio para Reddit (${charLen(adaptedText)} caracteres).`,
      );
    }
  } else if (channelId === 'Telegram') {
    const limit = CHANNEL_LIMITS.Telegram;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Se condenso el mensaje de Telegram de ${originalLen} a ${charLen(adaptedText)} caracteres.`,
      );
      warnings.push(
        `El texto superaba el limite de ${limit} caracteres de Telegram.`,
      );
    }
    if (charLen(adaptedText) > 1024) {
      warnings.push(
        'Si adjuntas foto o video en Telegram, el pie de foto tiene un limite de 1024 caracteres.',
      );
    }
    if (!changes.length) {
      changes.push(
        `Texto listo para Telegram (${charLen(adaptedText)}/${limit} caracteres).`,
      );
    }
  } else if (channelId === 'Discord') {
    const limit = CHANNEL_LIMITS.Discord;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Se condenso el mensaje de Discord de ${originalLen} a ${charLen(adaptedText)} caracteres.`,
      );
      warnings.push(
        `El texto superaba el limite de ${limit} caracteres de Discord y fue condensado.`,
      );
    } else if (!changes.length) {
      changes.push(
        `Texto listo para Discord (${originalLen}/${limit} caracteres).`,
      );
    }
  } else if (channelId === 'Instagram') {
    const limit = CHANNEL_LIMITS.Instagram;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Se condenso el pie de foto de Instagram de ${originalLen} a ${charLen(adaptedText)} caracteres.`,
      );
      warnings.push(
        `El texto superaba el limite de ${limit} caracteres de Instagram.`,
      );
    }
    const hashtagCount = countHashtags(adaptedText);
    if (hashtagCount > 30) {
      warnings.push(
        `Se detectaron ${hashtagCount} hashtags; Instagram permite como maximo 30.`,
      );
    }
    if (!changes.length) {
      changes.push(
        `Texto listo para Instagram (${charLen(adaptedText)}/${limit} caracteres).`,
      );
    }
  } else if (channelId === 'TikTok') {
    const limit = CHANNEL_LIMITS.TikTok;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Se condenso la descripcion de TikTok de ${originalLen} a ${charLen(adaptedText)} caracteres.`,
      );
      warnings.push(
        `El texto superaba el limite de ${limit} caracteres de TikTok.`,
      );
    }
    if (charLen(adaptedText) > 2000) {
      warnings.push(
        'La descripcion supera 2000 caracteres; Postiz exige <=2000 caracteres para TikTok.',
      );
    }
    if (!changes.length) {
      changes.push(
        `Texto listo para TikTok (${charLen(adaptedText)}/${limit} caracteres).`,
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
        `Se genero un cuerpo Markdown inicial desde el titulo para ${channelId}.`,
      );
    }
    suggestedTags = extractDevtoTags(title, adaptedText, 5);
    changes.push(
      `Etiquetas sugeridas para ${channelId} (${suggestedTags.length}/5): ${suggestedTags.join(', ')}.`,
    );
    if (!title) {
      warnings.push(
        `Agrega un titulo interno para completar el borrador en ${channelId}.`,
      );
    }
    if (!adaptedText.trim()) {
      warnings.push(`Agrega contenido Markdown para publicar en ${channelId}.`);
    }
  } else if (channelId === 'Substack') {
    if (!title) {
      warnings.push(
        'Agrega un asunto de una linea en el titulo interno para Substack.',
      );
    } else if (/[\r\n]/.test(title)) {
      warnings.push('El asunto de Substack no puede contener saltos de linea.');
    }
    if (!adaptedText.trim()) {
      warnings.push(
        'Agrega el cuerpo en Markdown para el borrador de newsletter en Substack.',
      );
    }
    if (!changes.length) {
      changes.push(
        `Borrador de Substack listo (${charLen(adaptedText)} caracteres en Markdown).`,
      );
    }
  } else if (channelId === 'ProductHunt') {
    const limit = CHANNEL_LIMITS.ProductHunt;
    const originalLen = charLen(adaptedText);
    if (originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Se condenso la descripcion de Product Hunt de ${originalLen} a ${charLen(adaptedText)} caracteres (limite ${limit}).`,
      );
      warnings.push(
        `La descripcion superaba los ${limit} caracteres de Product Hunt y fue condensada.`,
      );
    }
    suggestedTags = extractDevtoTags(title, adaptedText, 3);
    changes.push(
      `Temas sugeridos para Product Hunt (${suggestedTags.length}/3): ${suggestedTags.join(', ')}.`,
    );
    if (!title) {
      warnings.push(
        'Agrega el nombre del producto y un tagline <= 60 caracteres para Product Hunt.',
      );
    }
  } else if (channelId === 'HackerNews') {
    const hn = analyzeHackerNewsTitle(title);
    if (countHashtags(adaptedText) > 0) {
      adaptedText = normalizeBlockWhitespace(
        adaptedText.replace(/(^|\s)#([a-zA-Z0-9_\u00C0-\u024F]{2,40})/g, '$1$2'),
      );
      changes.push(
        'Se limpiaron simbolos # de hashtags para ajustar el tono sobrio de Hacker News.',
      );
    }
    if (!hn.title) {
      warnings.push(
        'Define un titulo sobrio de hasta 80 caracteres (p. ej. "Show HN: ...") para Hacker News.',
      );
    } else {
      if (hn.tooLong) {
        warnings.push(
          `El titulo de Hacker News mide ${hn.charCount} caracteres y excede el limite de 80.`,
        );
      }
      if (hn.hasExclamation) {
        warnings.push(
          'Elimina signos de exclamacion (!) del titulo de Hacker News.',
        );
      }
      if (hn.hasExcessiveCaps) {
        warnings.push(
          'Evita mayusculas sostenidas en el titulo de Hacker News.',
        );
      }
      if (hn.hasClickbait) {
        warnings.push(
          'Se detecto frase promocional o clickbait en el titulo de Hacker News.',
        );
      }
    }
    if (!changes.length) {
      changes.push(
        `Texto revisado para Hacker News (${charLen(adaptedText)} caracteres).`,
      );
    }
  } else if (channelId === 'Email') {
    if (!title) {
      warnings.push('Agrega un titulo interno para usarlo como asunto del correo.');
    } else if (/[\r\n]/.test(title)) {
      warnings.push('El asunto del correo no puede contener saltos de linea.');
    }
    if (!changes.length) {
      changes.push(
        `Correo limpio (${charLen(adaptedText)} caracteres de cuerpo).`,
      );
    }
  } else {
    const limit = CHANNEL_LIMITS[channelId];
    const originalLen = charLen(adaptedText);
    if (limit && originalLen > limit) {
      adaptedText = condenseToLimit(adaptedText, limit);
      changes.push(
        `Se condenso el texto de ${originalLen} a ${charLen(adaptedText)} caracteres para ${channelId}.`,
      );
      warnings.push(
        `El texto superaba el limite de ${limit} caracteres de ${channelId}.`,
      );
    } else if (!changes.length) {
      changes.push(
        `Texto revisado para ${channelId} (${originalLen} caracteres).`,
      );
    }
  }

  if (OTHER_PLACEHOLDER_RE.test([adaptedText, title].join('\n'))) {
    warnings.push(
      'Quedan marcadores pendientes ([todo], [tbd], [link] o {{...}}) por reemplazar antes de simular.',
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
