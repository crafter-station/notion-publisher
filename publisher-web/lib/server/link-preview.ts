import { providerFetch } from './provider-fetch';
import { ApiError, context, respond } from './context';

// Dry-run link card metadata. Reads public Open Graph tags only.
// Never sends credentials, never follows redirects to private hosts.

export type LinkPreview = {
  url: string;
  host: string;
  title: string | null;
  description: string | null;
  image: string | null;
  source: 'open_graph' | 'fallback';
  reason?: string;
  cached: boolean;
};

const TIMEOUT_MS = 4000;
const MAX_HTML_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;
const TTL_OK_MS = 60 * 60 * 1000;
const TTL_FAIL_MS = 5 * 60 * 1000;

const cache = new Map<string, { at: number; ttl: number; value: LinkPreview }>();

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h === '0.0.0.0' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 10 || a === 127 || a === 0 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

function parseTarget(raw: string | null): URL {
  if (!raw || raw.length > 2048) throw new ApiError(400, 'invalid_url', 'Pass a public http or https url.');
  let url: URL;
  try { url = new URL(raw); } catch { throw new ApiError(400, 'invalid_url', 'Pass a public http or https url.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw new ApiError(400, 'invalid_url', 'Pass a public http or https url.');
  if (isPrivateHost(url.hostname))
    throw new ApiError(400, 'private_url', 'Local and private addresses are not fetched.');
  return url;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
  if (!m) return null;
  return m[2] ?? m[3] ?? m[4] ?? null;
}

export function parseOpenGraph(html: string, base: URL) {
  const meta = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, 'property') ?? attr(tag, 'name'))?.toLowerCase();
    const content = attr(tag, 'content');
    if (key && content !== null && !meta.has(key)) meta.set(key, decodeEntities(content));
  }
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = meta.get('og:title') || meta.get('twitter:title') || (titleTag ? decodeEntities(titleTag) : '') || null;
  const description = meta.get('og:description') || meta.get('twitter:description') || meta.get('description') || null;
  const rawImage = meta.get('og:image:secure_url') || meta.get('og:image') || meta.get('og:image:url') || meta.get('twitter:image') || null;
  let image: string | null = null;
  if (rawImage) {
    try {
      const img = new URL(rawImage, base);
      if (['http:', 'https:'].includes(img.protocol) && !isPrivateHost(img.hostname)) image = img.href;
    } catch { image = null; }
  }
  return {
    title: title ? title.slice(0, 300) : null,
    description: description ? description.slice(0, 500) : null,
    image,
  };
}

async function readLimited(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_HTML_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => undefined);
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) { joined.set(c, offset); offset += c.byteLength; }
  return new TextDecoder('utf-8').decode(joined.subarray(0, MAX_HTML_BYTES));
}

async function fetchHtml(start: URL, signal: AbortSignal): Promise<{ html: string; finalUrl: URL } | { reason: string }> {
  let current = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await providerFetch(current.href, {
      redirect: 'manual',
      signal,
      headers: {
        accept: 'text/html,application/xhtml+xml',
        'user-agent': 'Mozilla/5.0 (compatible; OpenPublisherLinkPreview/1.0; dry-run)',
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => undefined);
      if (!location) return { reason: 'redirect_without_location' };
      const next = new URL(location, current);
      if (!['http:', 'https:'].includes(next.protocol) || next.username || next.password || isPrivateHost(next.hostname))
        return { reason: 'redirect_blocked' };
      current = next;
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return { reason: 'http_' + response.status };
    }
    const type = response.headers.get('content-type') ?? '';
    if (type && !/text\/html|application\/xhtml/i.test(type)) {
      await response.body?.cancel().catch(() => undefined);
      return { reason: 'not_html' };
    }
    return { html: await readLimited(response), finalUrl: current };
  }
  return { reason: 'too_many_redirects' };
}

export async function linkPreview(request: Request) {
  await context(request);
  const target = parseTarget(new URL(request.url).searchParams.get('url'));
  const key = target.href;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return respond({ ...hit.value, cached: true });

  const host = target.hostname.replace(/^www\./, '');
  let value: LinkPreview;
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException('Link preview timed out', 'AbortError')),
    TIMEOUT_MS,
  );
  try {
    const result = await fetchHtml(target, controller.signal);
    if ('reason' in result) {
      value = { url: key, host, title: null, description: null, image: null, source: 'fallback', reason: result.reason, cached: false };
    } else {
      const og = parseOpenGraph(result.html, result.finalUrl);
      value = {
        url: key,
        host: result.finalUrl.hostname.replace(/^www\./, ''),
        ...og,
        source: og.title || og.image ? 'open_graph' : 'fallback',
        ...(og.title || og.image ? {} : { reason: 'no_open_graph' }),
        cached: false,
      };
    }
  } catch (error) {
    const reason = controller.signal.aborted ? 'timeout' : 'fetch_failed';
    void error;
    value = { url: key, host, title: null, description: null, image: null, source: 'fallback', reason, cached: false };
  } finally {
    clearTimeout(timer);
  }
  cache.set(key, { at: Date.now(), ttl: value.source === 'open_graph' ? TTL_OK_MS : TTL_FAIL_MS, value });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  return respond(value);
}
