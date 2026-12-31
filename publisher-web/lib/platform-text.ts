// X weighted counting: https://raw.githubusercontent.com/twitter/twitter-text/master/config/v3.json
// and https://github.com/twitter/twitter-text/blob/master/config/README.md (checked 2026-12-31).
import { extractXLinks } from './x-links';

export type PlatformTextUnit = 'X weighted characters' | 'graphemes' | 'Mastodon characters' | 'UTF-16 units' | 'UTF-8 bytes' | 'characters';

export function graphemes(text: string): string[] {
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment);
}

// Keep explicit web links together. Punctuation after a link is counted separately.
export function textTokens(text: string): string[] {
  const out: string[] = [];
  const links = /https?:\/\/[^\s<>]+/giu;
  let end = 0;
  for (const match of text.matchAll(links)) {
    const start = match.index ?? 0;
    let url = match[0];
    while (url.length) {
      const last = url[url.length - 1];
      const unbalanced =
        (last === ')' && (url.match(/\)/g)?.length ?? 0) > (url.match(/\(/g)?.length ?? 0)) ||
        (last === ']' && (url.match(/\]/g)?.length ?? 0) > (url.match(/\[/g)?.length ?? 0));
      if (/[.,!?;:'"]/.test(last) || unbalanced) url = url.slice(0, -1);
      else break;
    }
    if (!/^https?:\/\/.+/i.test(url)) continue;
    out.push(...graphemes(text.slice(end, start)), url);
    end = start + url.length;
  }
  out.push(...graphemes(text.slice(end)));
  return out;
}

function xSingle(code: number) {
  return code <= 4351 ||
    (code >= 8192 && code <= 8205) ||
    (code >= 8208 && code <= 8223) ||
    (code >= 8242 && code <= 8247);
}

function xTokenWeight(token: string): number {
  const points = Array.from(token, (c) => c.codePointAt(0) ?? 0);
  const first = points[0] ?? 0;
  const flag = points.length === 2 && points.every((p) => p >= 0x1f1e6 && p <= 0x1f1ff);
  const keycap = points.includes(0x20e3);
  const pictographic = /\p{Extended_Pictographic}/u.test(token) &&
    (!xSingle(first) || points.includes(0xfe0f));
  if (flag || keycap || pictographic) return 2;
  return points.reduce((sum, p) => sum + (xSingle(p) ? 1 : 2), 0);
}

type XToken = { text: string; link: boolean };

function xTokens(text: string): XToken[] {
  const out: XToken[] = [];
  let end = 0;
  for (const link of extractXLinks(text)) {
    if (link.start < end) continue;
    out.push(...graphemes(text.slice(end, link.start)).map((part) => ({ text: part, link: false })));
    out.push({ text: text.slice(link.start, link.end), link: true });
    end = link.end;
  }
  out.push(...graphemes(text.slice(end)).map((part) => ({ text: part, link: false })));
  return out;
}

export function countPlatformText(text: string, unit: PlatformTextUnit): number {
  switch (unit) {
    case 'X weighted characters':
      return xTokens(text.normalize('NFC')).reduce((sum, t) => sum + (t.link ? 23 : xTokenWeight(t.text)), 0);
    case 'graphemes':
      return graphemes(text).length;
    case 'UTF-8 bytes':
      return new TextEncoder().encode(text).length;
    case 'UTF-16 units':
      return text.length;
    case 'Mastodon characters':
      return Array.from(text.replace(/https?:\/\/[^\s]+/giu, 'x'.repeat(23))).length;
    default:
      return Array.from(text).length;
  }
}

/** Split a post without breaking emoji sequences or detected web links. */
export function splitPlatformText(text: string, max: number, unit: PlatformTextUnit): string[] {
  if (!Number.isFinite(max) || max < 1) return [text];
  if (countPlatformText(text, unit) <= max) return [text];
  const input = text.replace(/\r\n/g, '\n').trim();
  let tokens = unit === 'X weighted characters' ? xTokens(input).map((t) => t.text) : textTokens(input);
  const result: string[] = [];
  while (tokens.length) {
    let low = 0;
    let high = tokens.length;
    // Find the longest fitting prefix. Counts grow as text is appended.
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (countPlatformText(tokens.slice(0, mid).join('').trim(), unit) <= max) low = mid;
      else high = mid - 1;
    }
    if (low === tokens.length) {
      const rest = tokens.join('').trim();
      if (rest) result.push(rest);
      break;
    }
    let cut = Math.max(1, low);
    // Prefer a paragraph, then a sentence, then a word boundary near the end.
    let paragraph = 0;
    let sentence = 0;
    let word = 0;
    for (let i = 1; i <= low; i++) {
      if (i < tokens.length && /\s/u.test(tokens[i])) {
        const previous = tokens[i - 1];
        if (tokens[i] === '\n' && tokens[i + 1] === '\n') paragraph = i;
        if (/[.!?。！？]/u.test(previous)) sentence = i;
        word = i;
      } else if (/[。！？]/u.test(tokens[i - 1])) {
        sentence = i;
      }
    }
    const minimum = Math.floor(low / 2);
    if (paragraph >= minimum && paragraph > 0) cut = paragraph;
    else if (sentence >= minimum && sentence > 0) cut = sentence;
    else if (word >= minimum && word > 0) cut = word;
    const chunk = tokens.slice(0, cut).join('').trim();
    if (chunk) result.push(chunk);
    tokens = tokens.slice(cut);
    while (tokens.length && /^\s+$/u.test(tokens[0])) tokens = tokens.slice(1);
  }
  return result.length ? result : [text];
}
