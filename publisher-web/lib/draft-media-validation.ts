import { formatLimitState } from './format-display';
import type { ChannelFormat } from './formats';
import type { DestinationSelection } from './destination-formats';
import { findMatrixFormat, formatLimitSources, unknownCheck, type CheckStatus, type LimitCheck } from './draft-limit-validation';

export type DraftMedia = {
  id: string;
  fileName?: string;
  mime: string;
  bytes: number;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
};
type Kind = 'image' | 'gif' | 'video' | 'audio' | 'document' | 'unknown';
type Field = 'media' | 'duration';
type Part = { status: CheckStatus; message: string };

const still: Kind[] = ['image'];
const pictures: Kind[] = ['image', 'gif'];
const allImagesVideos: Kind[] = ['image', 'gif', 'video'];
const every: Kind[] = ['image', 'gif', 'video', 'audio', 'document'];

export function mediaKind(mime: string): Kind {
  const m = (mime || '').toLowerCase().split(';')[0].trim();
  if (m === 'image/gif') return 'gif';
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m.startsWith('application/') || m.startsWith('text/')) return 'document';
  return 'unknown';
}

type Count = { min?: number; max: number; kinds: Kind[]; label: string; note?: string; advisory?: boolean };
type Size = {
  kinds: Kind[];
  amount: number;
  unit: 'MB' | 'GB' | 'MiB' | 'GiB';
  exclusive?: boolean;
  total?: boolean;
  higher?: { amount: number; unit: 'MB' | 'GB' | 'MiB' | 'GiB' };
  higherKinds?: Kind[];
  condition?: string;
  /** The documented value applies only to some accounts or roles. */
  scoped?: boolean;
};
type Duration = { min?: number; max: number; higher?: number; condition?: string };
type Dimensions = { square?: boolean; min?: number; max?: number };
type Rule = {
  counts?: Count[];
  exclusive?: boolean;
  sizes?: Size[];
  mimes?: { kinds: Kind[]; allowed: string[]; label: string; rejectOnly?: boolean };
  dimensions?: Dimensions;
  duration?: Duration;
};

const x: Rule = {
  counts: [
    { max: 20, kinds: still, label: 'photos' },
    { max: 1, kinds: ['gif'], label: 'GIFs' },
    { max: 1, kinds: ['video'], label: 'videos' },
  ],
  exclusive: true,
  duration: { min: 0.5, max: 1200, higher: 21600, condition: 'Premium allows up to 6 hours.' },
};
const bluesky: Rule = { counts: [{ max: 4, kinds: pictures, label: 'images' }], duration: { max: 600 } };

// Numeric values transcribed from the sourced format matrix.
const rules: Record<string, Rule> = {
  'X/standard': x,
  'X/thread': x,
  'X/long': x,
  'YouTube/video': {
    sizes: [{ kinds: ['video'], amount: 256, unit: 'GB' }],
    duration: { max: 900, higher: 43200, condition: 'Verified accounts can upload up to 12 hours.' },
  },
  'YouTube/short': { duration: { max: 180 } },
  'YouTube/community': {
    counts: [{ max: 10, kinds: pictures, label: 'images' }],
    sizes: [{ kinds: pictures, amount: 16, unit: 'MB' }],
  },
  'Instagram/post': { sizes: [{ kinds: pictures, amount: 8, unit: 'MB' }] },
  'Instagram/carousel': { counts: [{ min: 2, max: 20, kinds: allImagesVideos, label: 'images or videos' }] },
  'Instagram/reel': { sizes: [{ kinds: ['video'], amount: 300, unit: 'MB' }], duration: { min: 3, max: 900 } },
  'Instagram/story': { sizes: [{ kinds: pictures, amount: 8, unit: 'MB' }, { kinds: ['video'], amount: 100, unit: 'MB' }], duration: { min: 3, max: 60 } },
  'TikTok/video': {
    sizes: [{ kinds: ['video'], amount: 4, unit: 'GB' }],
    duration: { max: 180, higher: 600, condition: 'Some creators can post 5 or 10 minutes.' },
  },
  'TikTok/photo': {
    counts: [{ min: 1, max: 35, kinds: pictures, label: 'photos' }],
    sizes: [{ kinds: pictures, amount: 20, unit: 'MB' }],
    mimes: { kinds: pictures, allowed: ['image/webp', 'image/jpeg', 'image/jpg'], label: 'WebP or JPEG' },
  },
  'LinkedIn/post': { counts: [{ max: 20, kinds: pictures, label: 'photos' }], duration: { min: 3, max: 1800 } },
  'LinkedIn/document': { sizes: [{ kinds: ['document'], amount: 100, unit: 'MB' }] },
  'Bluesky/post': bluesky,
  'Bluesky/thread': bluesky,
  'Threads/post': {
    counts: [{ max: 20, kinds: allImagesVideos, label: 'images or videos' }],
    sizes: [{ kinds: ['video'], amount: 1, unit: 'GB' }],
    duration: { max: 300 },
  },
  'Mastodon/post': { counts: [{ max: 4, kinds: pictures, label: 'images', note: 'Check your server settings if its administrator changed the defaults.' }] },
  'Facebook/post': { sizes: [{ kinds: pictures, amount: 10, unit: 'MB' }] },
  'Telegram/post': {
    sizes: [{ kinds: still, amount: 10, unit: 'MB' }, { kinds: ['video', 'audio', 'document'], amount: 50, unit: 'MB' }],
  },
  'WhatsApp/post': {
    sizes: [
      { kinds: still, amount: 5, unit: 'MB' },
      { kinds: ['video', 'audio'], amount: 16, unit: 'MB' },
      { kinds: ['document'], amount: 100, unit: 'MB' },
    ],
    mimes: { kinds: still, allowed: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'], label: 'JPEG, PNG or static WebP' },
  },
  'WordPress/post': {
    sizes: [{ kinds: every, amount: 2, unit: 'GB', higher: { amount: 6, unit: 'GB' }, higherKinds: ['video'], condition: 'WordPress.com guidance; VideoPress supports videos up to 6 GB. Self-hosted limits: no hallado.', scoped: true }],
  },
  'Ghost/post': {
    sizes: [{ kinds: ['video', 'audio', 'document'], amount: 5, unit: 'MB', higher: { amount: 1, unit: 'GB' }, condition: 'Ghost(Pro): free trial and Starter 5 MB; Publisher 100 MB; Business 250 MB; Custom 1 GB.' }],
  },
  'Hashnode/article': {
    sizes: [{ kinds: pictures, amount: 8, unit: 'MB' }],
    mimes: { kinds: pictures, allowed: ['image/svg+xml'], label: 'SVG is not accepted', rejectOnly: true },
  },
  'Email/post': {
    sizes: [{ kinds: every, amount: 25, unit: 'MB', condition: 'Personal Gmail only; other email providers: no hallado.', scoped: true }],
  },
  'Discord/post': {
    sizes: [{ kinds: every, amount: 20, unit: 'MiB', condition: 'Default limit; Nitro or server boosts may allow larger files.' }],
  },
  'Slack/post': {
    sizes: [{ kinds: every, amount: 1, unit: 'GB' }],
    counts: [{ max: 10, kinds: every, label: 'files', advisory: true, note: 'This limit is documented for files dragged into the message field.' }],
  },
  'GitHubReleases/post': {
    counts: [{ max: 1000, kinds: every, label: 'release assets' }],
    sizes: [{ kinds: every, amount: 2, unit: 'GiB', exclusive: true }],
  },
  'GumroadStorefront/product': {
    sizes: [{ kinds: every, amount: 250, unit: 'MB', total: true, condition: 'Free products allow 250 MB in total; products priced above $0.99 allow up to 20 GB per file.' }],
  },
  'Spotify/post': {
    mimes: { kinds: pictures, allowed: ['image/tiff', 'image/png', 'image/jpeg', 'image/jpg'], label: 'Cover art: TIFF, PNG or JPG' },
    dimensions: { square: true, min: 640, max: 10000 },
  },
  'AppleMusic/post': {
    mimes: { kinds: pictures, allowed: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'], label: 'Cover art: JPG, PNG or GIF' },
    dimensions: { square: true, min: 4000 },
  },
  'YouTubeMusic/post': { dimensions: { square: true, max: 4098 } },
  'Deezer/post': {
    sizes: [{ kinds: pictures, amount: 32, unit: 'MB' }],
    mimes: { kinds: pictures, allowed: ['image/png', 'image/jpeg', 'image/jpg'], label: 'Cover art: PNG or JPEG' },
    dimensions: { square: true, min: 500, max: 4096 },
  },
  'Tumblr/post': {
    counts: [
      { max: 10, kinds: pictures, label: 'images or GIFs', advisory: true, note: 'Up to 30 on web and 10 in apps.' },
      { max: 1, kinds: ['video'], label: 'uploaded videos' },
      { max: 10, kinds: ['audio'], label: 'audio files' },
    ],
  },
  'VK/post': {
    counts: [
      { max: 10, kinds: allImagesVideos, label: 'photos or videos' },
      { max: 1, kinds: ['document'], label: 'files' },
    ],
  },
  'Farcaster/post': { counts: [{ max: 2, kinds: every, label: 'embedded files', note: 'Links also count as embeds.' }] },
  'ProductHunt/launch': {
    sizes: [{ kinds: pictures, amount: 2, unit: 'MB', condition: 'Documented for the Product Hunt thumbnail only.', scoped: true }],
    mimes: { kinds: pictures, allowed: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'], label: 'Thumbnail: JPG, PNG or GIF' },
  },
  'itchio/post': {
    counts: [{ max: 1000, kinds: every, label: 'files', note: 'Default HTML5 game limit.' }],
    sizes: [
      { kinds: every, amount: 200, unit: 'MB', condition: 'Default HTML5 game limit.', scoped: true },
      { kinds: every, amount: 500, unit: 'MB', total: true, condition: 'Default HTML5 game limit after extraction; extracted size is not measured.', scoped: true },
    ],
  },
  'Steam/post': {
    sizes: [{ kinds: pictures, amount: 5, unit: 'MB', exclusive: true, condition: 'Performance guidance for store description images; screenshots and GIFs should total less than 15 MB.', scoped: true }],
  },
};

const name = (m: DraftMedia) => m.fileName || m.id;
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

function bytes(amount: number, unit: Size['unit'], binary = false): number {
  const power = unit === 'GB' || unit === 'GiB' ? 3 : 2;
  return amount * (binary || unit === 'MiB' || unit === 'GiB' ? 1024 : 1000) ** power;
}
function sizeText(n: number) {
  if (n >= 1000 ** 3) return num(n / 1000 ** 3) + ' GB';
  if (n >= 1000 ** 2) return num(n / 1000 ** 2) + ' MB';
  if (n >= 1000) return num(n / 1000) + ' KB';
  return num(n) + ' bytes';
}
function timeText(n: number) {
  if (n < 60) return num(n) + ' s';
  const minutes = Math.floor(n / 60);
  const seconds = n - minutes * 60;
  return minutes + ' min' + (seconds ? ' ' + num(seconds) + ' s' : '');
}

function combine(id: string, label: string, parts: Part[], f: ChannelFormat, field: Field = 'media'): LimitCheck {
  const sources = formatLimitSources(f, field);
  if (!sources.length) return unknownCheck(id, label, f);
  if (!parts.length) return unknownCheck(id, label, f);
  const status: CheckStatus = parts.some((p) => p.status === 'warning')
    ? 'warning'
    : parts.some((p) => p.status === 'unknown')
      ? 'unknown'
      : parts.every((p) => p.status === 'na')
        ? 'na'
        : 'ok';
  const archived = Boolean(f.archived?.[field]);
  const relevant = parts.filter((p) => p.status !== 'na');
  const text = (relevant.length ? relevant : parts).map((p) => p.message);
  if (archived) text.push('Archived official source; this limit may no longer be current.');
  return { id, label, status, message: text.join(' '), sources, checked: f.checked, archived };
}
const na = (id: string, label: string, message: string): LimitCheck => ({ id, label, status: 'na', message, sources: [] });
const end = (s: string) => (/[.!?]$/.test(s) ? s : s + '.');

function countParts(rule: Rule, media: DraftMedia[]): Part[] {
  const counts = rule.counts ?? [];
  const parts: Part[] = [];
  const kinds = new Set(counts.flatMap((c) => c.kinds));
  for (const c of counts) {
    const n = media.filter((m) => c.kinds.includes(mediaKind(m.mime))).length;
    if (!n && c.min === undefined && counts.length > 1) continue;
    let message = n + ' / ' + c.max + ' ' + c.label + '.';
    let status: CheckStatus = 'ok';
    if (n > c.max) {
      status = 'warning';
      message += ' Exceeds the limit by ' + (n - c.max) + '.';
      if (c.label === 'images or GIFs' && c.advisory && n <= 30) message += ' Still within the web limit.';
    }
    if (c.min !== undefined && n < c.min) {
      status = 'warning';
      message += ' Requires at least ' + c.min + '.';
    }
    if (c.note && (status === 'warning' || n > 0)) message += ' ' + c.note;
    parts.push({ status, message });
  }
  if (rule.exclusive) {
    const groups = counts.filter((c) => media.some((m) => c.kinds.includes(mediaKind(m.mime))));
    if (groups.length > 1) parts.push({ status: 'warning', message: 'This format allows photos, one GIF or one video, not a combination.' });
  }
  const uncovered = media.filter((m) => !kinds.has(mediaKind(m.mime)));
  if (uncovered.length) parts.push({ status: 'unknown', message: 'Count limit unknown (no hallado) for ' + uncovered.map(name).join(', ') + '.' });
  if (!parts.length && !media.length) parts.push({ status: 'ok', message: 'No files attached. ' + counts.map((c) => 'Up to ' + c.max + ' ' + c.label).join(', ') + '.' });
  return parts;
}

function compareSize(m: { label: string; bytes: number }, s: Size, kind: Kind): Part {
  if (!positive(m.bytes)) return { status: 'unknown', message: m.label + ': file size unavailable; not checked.' };
  const limit = bytes(s.amount, s.unit);
  const exceeds = s.exclusive ? m.bytes >= limit : m.bytes > limit;
  const described = m.label + ': ' + sizeText(m.bytes) + ' / ' + (s.exclusive ? 'less than ' : '') + num(s.amount) + ' ' + s.unit + (s.total ? ' in total' : '') + '.';
  const condition = s.condition ? ' ' + s.condition : '';
  const anonymousBinary = !s.unit.includes('i');
  if (!exceeds) return { status: s.scoped ? 'unknown' : 'ok', message: described + (s.scoped ? ' Not fully checked.' : '') + condition };
  if (s.higher && (!s.higherKinds || s.higherKinds.includes(kind)) && m.bytes <= bytes(s.higher.amount, s.higher.unit)) {
    return { status: 'warning', message: described + ' May be allowed depending on the account or upload method.' + condition };
  }
  if (anonymousBinary && (s.exclusive ? m.bytes < bytes(s.amount, s.unit, true) : m.bytes <= bytes(s.amount, s.unit, true))) {
    return { status: 'warning', message: described + ' Near the boundary; the recorded source wording does not specify decimal or binary units.' + condition };
  }
  return { status: 'warning', message: described + ' Exceeds the documented limit.' + condition };
}

function sizeParts(rule: Rule, media: DraftMedia[], channel: string): Part[] {
  const parts: Part[] = [];
  const sizes = rule.sizes ?? [];
  for (const m of media) {
    const kind = mediaKind(m.mime);
    const matching = sizes.filter((s) => !s.total && s.kinds.includes(kind));
    if (!matching.length) {
      if (!sizes.some((s) => s.total && s.kinds.includes(kind))) parts.push({ status: 'unknown', message: name(m) + ': file size limit unknown (no hallado).' });
    }
    for (const s of matching) parts.push(compareSize({ label: name(m), bytes: m.bytes }, s, kind));
  }
  for (const s of sizes.filter((r) => r.total)) {
    if (!media.length) continue;
    if (media.some((m) => !positive(m.bytes))) {
      parts.push({ status: 'unknown', message: 'Total file size unavailable; not checked.' });
      continue;
    }
    const total = media.reduce((sum, m) => sum + m.bytes, 0);
    const p = compareSize({ label: 'Total', bytes: total }, s, 'document');
    parts.push(p);
  }
  if (channel === 'GumroadStorefront') {
    for (const m of media) {
      if (positive(m.bytes) && m.bytes > bytes(20, 'GB')) {
        parts.push({ status: 'warning', message: name(m) + ': ' + sizeText(m.bytes) + ' exceeds 20 GB per file.' });
      } else if (!positive(m.bytes)) {
        parts.push({ status: 'unknown', message: name(m) + ': file size unavailable; not checked.' });
      }
    }
  }
  return parts.map((p) => ({ ...p, message: end(p.message) }));
}

export function validateDraftMedia(d: DestinationSelection, media: DraftMedia[]): LimitCheck[] {
  const f = findMatrixFormat(d);
  const rule = rules[d.channel + '/' + d.format] ?? {};
  const checks: LimitCheck[] = [];
  const hasCount = Boolean(rule.counts?.length);
  if (f && hasCount) {
    const parts = countParts(rule, media);
    if (d.format === 'thread' && media.length) {
      checks.push(combine('media-count', 'Media count', parts, f));
      const last = checks[checks.length - 1];
      last.message += ' The limit applies per post; all attached files are counted together here.';
    } else checks.push(combine('media-count', 'Media count', parts, f));
  } else if (!media.length && !f?.required.some((r) => /video|image|document/.test(r) && !r.includes('text or'))) {
    checks.push(na('media-count', 'Media count', 'No files attached.'));
  } else {
    checks.push(unknownCheck('media-count', 'Media count', f, media.length + (media.length === 1 ? ' file attached.' : ' files attached.')));
  }

  if (!media.length) {
    checks.push(na('media-size', 'File size', 'No files attached.'));
    checks.push(na('media-duration', 'Duration', 'No files attached.'));
    return checks;
  }

  checks.push(f && rule.sizes?.length
    ? combine('media-size', 'File size', sizeParts(rule, media, d.channel), f)
    : unknownCheck('media-size', 'File size', f));

  const timed = media.filter((m) => ['video', 'audio', 'unknown'].includes(mediaKind(m.mime)));
  if (!timed.length) {
    checks.push(na('media-duration', 'Duration', 'The attached files are images or documents and have no playback duration.'));
  } else if (f && rule.duration) {
    const r = rule.duration;
    const parts: Part[] = timed.map((m) => {
      const kind = mediaKind(m.mime);
      if (kind !== 'video') return { status: 'unknown', message: name(m) + ': duration limit unknown (no hallado).' };
      if (!positive(m.durationSec)) return { status: 'unknown', message: name(m) + ': video duration unavailable; not checked.' };
      const range = (r.min !== undefined ? timeText(r.min) + ' to ' : 'up to ') + timeText(r.max);
      const message = name(m) + ': ' + timeText(m.durationSec) + ' (' + range + ').';
      if (r.min !== undefined && m.durationSec < r.min) return { status: 'warning', message: message + ' Shorter than the minimum.' };
      if (m.durationSec > r.max) {
        if (r.higher !== undefined && m.durationSec <= r.higher) return { status: 'warning', message: message + ' May be allowed for some accounts. ' + (r.condition ?? '') };
        return { status: 'warning', message: message + ' Exceeds the duration limit.' };
      }
      return { status: 'ok', message };
    });
    checks.push(combine('media-duration', 'Duration', parts.map((p) => ({ ...p, message: p.message.trim() })), f, 'duration'));
  } else {
    const display = f ? formatLimitState(d.channel, f, 'duration') : undefined;
    if (display?.state === 'na') {
      checks.push({ id: 'media-duration', label: 'Duration', status: 'warning', message: display.exception.reason + ' Review the attached timed media.', sources: [display.exception.source], checked: display.exception.checked });
    } else checks.push(unknownCheck('media-duration', 'Duration', f));
  }

  if (f && rule.mimes) {
    const r = rule.mimes;
    const parts: Part[] = media.filter((m) => r.kinds.includes(mediaKind(m.mime))).map((m) => {
      const included = r.allowed.includes(m.mime.toLowerCase());
      const bad = r.rejectOnly ? included : !included;
      const conditional = ['Spotify', 'AppleMusic', 'Deezer', 'ProductHunt'].includes(d.channel);
      return {
        status: bad ? 'warning' : conditional ? 'unknown' : 'ok',
        message: name(m) + ': ' + m.mime + '. ' + end(r.rejectOnly ? r.label : 'Documented types: ' + r.label) + (conditional && !bad ? ' Applies only when this image is used for that purpose.' : ''),
      };
    });
    if (parts.length) checks.push(combine('media-type', 'File type', parts, f));
  }
  if (f && rule.dimensions) {
    const r = rule.dimensions;
    const parts: Part[] = media.filter((m) => pictures.includes(mediaKind(m.mime))).map((m) => {
      if (!positive(m.width) || !positive(m.height)) return { status: 'unknown', message: name(m) + ': image dimensions unavailable; not checked.' };
      const problems: string[] = [];
      if (r.square && m.width !== m.height) problems.push('must be square');
      if (r.min !== undefined && (m.width < r.min || m.height < r.min)) problems.push('must be at least ' + num(r.min) + ' px on each side');
      if (r.max !== undefined && (m.width > r.max || m.height > r.max)) problems.push('must be at most ' + num(r.max) + ' px on each side');
      const message = name(m) + ': ' + m.width + ' x ' + m.height + ' px.';
      return problems.length
        ? { status: 'warning', message: message + ' If used as cover art, it ' + problems.join(' and ') + '.' }
        : { status: 'unknown', message: message + ' The dimensions match the documented cover art requirements; confirm that this image is the cover.' };
    });
    if (parts.length) checks.push(combine('media-dimensions', 'Cover art dimensions', parts, f));
  }
  return checks;
}
