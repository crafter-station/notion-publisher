// Run 24: generic RSS / Atom / JSON Feed parser.
// Turns a public feed document into items that can become drafts.

export type FeedItem = {
  id: string;
  title: string;
  url: string;
  summary: string;
  publishedAt: string | null;
};

export type ParsedFeed = {
  format: 'rss' | 'atom' | 'jsonfeed' | 'json';
  title: string;
  items: FeedItem[];
};

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

function stripTags(html: string) {
  return decodeEntities(
    html
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

function tag(block: string, name: string) {
  const m = block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i'));
  if (!m) return '';
  return decodeEntities(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')).trim();
}

function attr(block: string, name: string, attribute: string) {
  const re = new RegExp('<' + name + '\\b([^>]*)>', 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(block))) {
    const a = m[1].match(new RegExp(attribute + '\\s*=\\s*["\']([^"\']+)["\']', 'i'));
    const rel = m[1].match(/rel\s*=\s*["']([^"']+)["']/i);
    if (a && (!rel || rel[1] === 'alternate')) return decodeEntities(a[1]).trim();
  }
  return '';
}

function isoDate(raw: string) {
  if (!raw) return null;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function blocks(xml: string, name: string) {
  return [...xml.matchAll(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'gi'))].map((m) => m[1]);
}

export function parseFeed(text: string, limit = 25): ParsedFeed {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const data = JSON.parse(trimmed) as unknown;
    const root = Array.isArray(data) ? { items: data } : (data as Record<string, unknown>);
    const list = (Array.isArray(root.items) ? root.items : Array.isArray(root.entries) ? root.entries : []) as Record<string, unknown>[];
    const isJsonFeed = typeof root.version === 'string' && root.version.includes('jsonfeed.org');
    const items = list.slice(0, limit).map((raw, index) => {
      const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
      const url = str(raw.url) || str(raw.link) || str(raw.external_url);
      const summary = stripTags(str(raw.summary) || str(raw.content_text) || str(raw.description) || str(raw.content_html) || str(raw.content));
      return {
        id: str(raw.id) || url || String(index),
        title: stripTags(str(raw.title)) || url || 'Untitled item',
        url,
        summary: summary.slice(0, 2000),
        publishedAt: isoDate(str(raw.date_published) || str(raw.published) || str(raw.pubDate) || str(raw.date)),
      };
    });
    return {
      format: isJsonFeed ? 'jsonfeed' : 'json',
      title: typeof root.title === 'string' ? root.title : '',
      items,
    };
  }
  const isAtom = /<feed[\s>]/i.test(trimmed) && !/<rss[\s>]/i.test(trimmed);
  const entries = isAtom ? blocks(trimmed, 'entry') : blocks(trimmed, 'item');
  const head = trimmed.split(isAtom ? /<entry[\s>]/i : /<item[\s>]/i)[0];
  const items = entries.slice(0, limit).map((entry, index) => {
    const url = isAtom ? attr(entry, 'link', 'href') || tag(entry, 'link') : tag(entry, 'link') || attr(entry, 'link', 'href');
    const summary = stripTags(
      tag(entry, 'description') || tag(entry, 'summary') || tag(entry, 'content:encoded') || tag(entry, 'content'),
    );
    return {
      id: tag(entry, 'guid') || tag(entry, 'id') || url || String(index),
      title: stripTags(tag(entry, 'title')) || url || 'Untitled item',
      url,
      summary: summary.slice(0, 2000),
      publishedAt: isoDate(tag(entry, 'pubDate') || tag(entry, 'published') || tag(entry, 'updated') || tag(entry, 'dc:date')),
    };
  });
  return { format: isAtom ? 'atom' : 'rss', title: stripTags(tag(head, 'title')), items };
}

export function draftFromFeedItem(item: FeedItem) {
  const body = [item.summary, item.url].filter(Boolean).join('\n\n');
  return { title: item.title.slice(0, 300), body: body.slice(0, 20000) };
}
