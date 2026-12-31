import { formatLimitKind, matrixFor, NO_DATA, type ChannelFormat } from './formats';
import { formatFor, type DestinationSelection } from './destination-formats';
import { threadChannels, threadPosts } from './thread-content';
import { countPlatformText, type PlatformTextUnit } from './platform-text';

export type CheckStatus = 'ok' | 'warning' | 'unknown' | 'na';
export type TextUnit = PlatformTextUnit;
export type LimitCheck = {
  id: string;
  label: string;
  status: CheckStatus;
  message: string;
  sources: string[];
  checked?: string;
  archived?: boolean;
  kind?: 'official' | 'consensus';
};
export type DestinationChecks = {
  channel: string;
  format: string;
  formatLabel: string;
  checks: LimitCheck[];
};

export function sourceUrls(value: string | undefined): string[] {
  return (value ?? '').split(' and ').filter((url) => url.startsWith('https://'));
}
export function knownLimit(value: unknown): boolean {
  return value !== undefined && value !== NO_DATA;
}
export function formatLimitSources(format: ChannelFormat, kind: 'chars' | 'media' | 'duration'): string[] {
  const specific = format.limitSources?.[kind];
  if (specific) return sourceUrls(specific);
  const links = sourceUrls(format.source);
  if (links.length === 2) return kind === 'media' ? [links[1]] : [links[0]];
  return links;
}

type Rule = {
  max: number;
  unit?: TextUnit;
  source?: string;
  excludeWhitespace?: boolean;
  trim?: boolean;
  note?: string;
  label?: string;
};
type TextRules = {
  body?: Rule | 'inline' | 'description';
  title?: Rule;
  description?: Rule;
  tagline?: Rule;
};

const REDDIT_TITLE = 'https://www.reddit.com/dev/api#POST_api_submit';
const FOREM = 'https://github.com/forem/forem/blob/main/app/models/article.rb';

// Field-specific values transcribed from the sourced format matrix.
const special: Record<string, TextRules> = {
  'X/standard': {
    body: { max: 280, unit: 'X weighted characters', note: 'X counts most Latin characters as 1, emoji and many other characters as 2, and each detected link, with or without http:// or https://, as 23.' } },
  'X/thread': {
    body: { max: 280, unit: 'X weighted characters', note: 'X counts most Latin characters as 1, emoji and many other characters as 2, and each detected link, with or without http:// or https://, as 23.' } },
  'X/long': { body: 'inline' },
  'YouTube/video': { body: 'description', title: { max: 100 }, description: { max: 5000 } },
  'YouTube/live': { body: 'description', title: { max: 100 }, description: { max: 5000 } },
  'YouTube/short': {
    body: 'description', title: { max: 100 }, description: { max: 5000 } },
  'TikTok/video': { body: { max: 2200, unit: 'UTF-16 units' } },
  'TikTok/photo': { body: { max: 4000, unit: 'UTF-16 units' }, title: { max: 90, unit: 'UTF-16 units' }, description: { max: 4000, unit: 'UTF-16 units' } },
  'Bluesky/post': { body: { max: 300, unit: 'graphemes' } },
  'Bluesky/thread': { body: { max: 300, unit: 'graphemes' } },
  'Mastodon/post': { body: { max: 500, unit: 'Mastodon characters', note: 'Default server limit; server admins can change it. Each link counts as 23 characters.' } },
  'Reddit/post': { body: { max: 40000, note: 'Standard account limit; Reddit Premium allows 80,000 characters.' }, title: { max: 300, source: REDDIT_TITLE } },
  'Devto/article': { body: { max: 800 * 1024, unit: 'UTF-8 bytes' }, title: { max: 128, source: FOREM, excludeWhitespace: true, note: 'Whitespace is not counted.' } },
  'dailydev/post': { body: 'inline', title: { max: 250 } },
  'Pinterest/pin': { body: 'description', title: { max: 100 }, description: { max: 800 } },
  'Slack/post': { body: { max: 40000, note: 'Slack truncates longer messages and recommends up to 4,000 characters.' } },
  'Twitch/live': {
    title: { max: 140 } },
  'Lemmy/post': { body: { max: 50000, unit: 'UTF-16 units' }, title: { max: 200, trim: true } },
  'Whop/product': { body: 'description', title: { max: 80 }, description: { max: 1500 } },
  'Farcaster/post': { body: { max: 1024, unit: 'UTF-8 bytes' } },
  'ProductHunt/launch': { body: 'description', title: { max: 40, label: 'Product name' }, description: { max: 500 }, tagline: { max: 60, label: 'Tagline' } },
  'Moltbook/post': { body: { max: 40000 }, title: { max: 300 } },
};

export function countText(text: string, rule: Pick<Rule, 'unit' | 'excludeWhitespace' | 'trim'> = {}): number {
  const value = rule.excludeWhitespace ? text.replace(/\s/gu, '') : rule.trim ? text.trim() : text;
  switch (rule.unit) {
    case 'X weighted characters': return countPlatformText(value, rule.unit);
    case 'UTF-8 bytes': return new TextEncoder().encode(value).length;
    case 'UTF-16 units': return value.length;
    case 'graphemes':
      return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)).length;
    case 'Mastodon characters':
      return Array.from(value.replace(/https?:\/\/[^\s]+/giu, 'x'.repeat(23))).length;
    default: return Array.from(value).length;
  }
}

export type TextDraft = {
  title: string;
  bodyFor: (channel: string) => string;
  settings: Record<string, string>;
  hasMedia?: boolean | ((channel: string) => boolean);
  mediaTypes?: string[];
};

const num = (n: number) => n.toLocaleString('en-US');
function singularUnit(unit: TextUnit, count: number): string {
  if (count !== 1) return unit;
  const singular: Record<TextUnit, string> = {
    characters: 'character',
    graphemes: 'grapheme',
    'UTF-16 units': 'UTF-16 unit',
    'UTF-8 bytes': 'UTF-8 byte',
    'Mastodon characters': 'Mastodon character',
    'X weighted characters': 'X weighted character',
  };
  return singular[unit];
}

export function unknownCheck(id: string, label: string, format: ChannelFormat | undefined, detail?: string): LimitCheck {
  return {
    id,
    label,
    status: 'unknown',
    message: 'Unknown limit (no hallado). Not checked.' + (detail ? ' ' + detail : ''),
    sources: [],
    checked: format?.checked,
  };
}

export function findMatrixFormat(d: DestinationSelection): ChannelFormat | undefined {
  return matrixFor(d.channel).find((f) => f.id === d.format);
}

export function textRulesFor(d: DestinationSelection): { body?: Rule; title?: Rule; description?: Rule; tagline?: Rule } {
  const f = findMatrixFormat(d);
  const s = special[d.channel + '/' + d.format];
  if (!f) return {};
  const inline = typeof f.limits.chars === 'number' && formatLimitSources(f, 'chars').length > 0
    ? { max: f.limits.chars }
    : undefined;
  if (!s) return inline ? { body: inline } : {};
  return {
    body: s.body === 'inline' ? inline : s.body === 'description' ? s.description : s.body,
    title: s.title,
    description: s.description,
    tagline: s.tagline,
  };
}

export function bodyRuleFor(d: DestinationSelection, media: boolean, mediaTypes?: string[]): Rule | undefined {
  if (d.channel === 'Eventbrite') return undefined;
  let rule = textRulesFor(d).body;
  if (media && d.channel === 'Telegram') {
    rule = { max: 1024, source: 'https://core.telegram.org/bots/api', note: 'Caption limit for a message with attached media.' };
  } else if (media && d.channel === 'WhatsApp') {
    const imagesOnly = !mediaTypes || (mediaTypes.length > 0 && mediaTypes.every((mime) => mime.startsWith('image/')));
    rule = imagesOnly ? { max: 1024, source: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/image-messages', note: 'Caption limit for an image message.' } : undefined;
  }
  const f = findMatrixFormat(d);
  if (rule && !(rule.source || (f && formatLimitSources(f, 'chars').length))) return undefined;
  return rule;
}

export function validateDraftText(destinations: DestinationSelection[], draft: TextDraft): DestinationChecks[] {
  return destinations.map((d) => {
    const f = findMatrixFormat(d);
    const display = formatFor(d.channel, d.format);
    const rules = textRulesFor(d);
    const checks: LimitCheck[] = [];
    const body = draft.bodyFor(d.channel);

    function add(id: string, label: string, values: string[], rule: Rule | undefined, field: 'title' | 'body' | 'description' | 'tagline') {
      if (!f || !rule) {
        checks.push(unknownCheck(id, label, f));
        return;
      }
      const sources = rule.source ? [rule.source] : formatLimitSources(f, 'chars');
      if (!sources.length) {
        checks.push(unknownCheck(id, label, f));
        return;
      }
      const counts = (values.length ? values : ['']).map((v) => countText(v, rule));
      const over = counts.map((c, i) => ({ c, i })).filter((x) => x.c > rule.max);
      const count = Math.max(...counts);
      const unit = rule.unit ?? 'characters';
      const details = [
        counts.length > 1
          ? (over.length ? over.map((x) => 'Post ' + (x.i + 1) + ': ' + num(x.c)).join(', ') : 'Longest post: ' + num(count)) + ' / ' + num(rule.max) + ' ' + unit
          : num(count) + ' / ' + num(rule.max) + ' ' + unit,
      ];
      if (over.length) details.push('Exceeds the limit by ' + num(count - rule.max) + ' ' + singularUnit(unit, count - rule.max) + '.');
      if (rule.note) {
        if (rule.unit !== 'X weighted characters' || values.some((value) => /https?:\/\//i.test(value) || Array.from(value).some((c) => (c.codePointAt(0) ?? 0) > 127))) details.push(rule.note);
      }
        if (d.channel === 'X' && field === 'body' && rule.unit !== 'X weighted characters' && (Array.from(values.join(' ')).some((c) => (c.codePointAt(0) ?? 0) > 127) || values.join(' ').includes('http'))) {
        details.push('X may count links and some Unicode characters differently.');
      }
      const archived = field === 'body' || field === 'description' ? f.archived?.chars : undefined;
      if (archived) details.push('Archived official source; this limit may no longer be current.');
      const evidence = formatLimitKind(f, 'chars');
      checks.push({
        id,
        label,
        status: over.length ? 'warning' : 'ok',
        message: details.join(' ').replace(/(\S) (Exceeds)/, '$1. $2'),
        sources,
        checked: f.checked,
        archived: Boolean(archived),
        kind: evidence === 'unknown' ? undefined : evidence,
      });
    }

    const parts = threadChannels.includes(d.channel) ? threadPosts(body) : [body];
    const media = typeof draft.hasMedia === 'function' ? draft.hasMedia(d.channel) : Boolean(draft.hasMedia);
    const bodyRule = bodyRuleFor(d, media, draft.mediaTypes);
    let bodyLabel = parts.length > 1 ? 'Thread posts' : 'Text';
    const s = special[d.channel + '/' + d.format];
    if (s?.body === 'description') bodyLabel = 'Text (description)';
    if (d.channel === 'Eventbrite') {
      add('body', 'Text', parts, undefined, 'body');
    } else {
      add('body', bodyLabel, parts, bodyRule, 'body');
    }

    if (rules.title || display.uses.includes('title')) {
      const reddit = d.channel === 'Reddit' ? draft.settings.reddit_title : '';
      const title = reddit || draft.settings.shared_title && display.uses.includes('title')
        ? reddit || draft.settings.shared_title
        : draft.title;
      const origin = reddit ? 'Reddit title field' : draft.settings.shared_title && display.uses.includes('title') ? 'shared title field' : 'draft title';
      add('title', rules.title?.label ?? 'Title', [title], rules.title, 'title');
      const last = checks[checks.length - 1];
      last.message += ' Checked value: ' + origin + '.';
      // The preview and some adapters use the draft title, so check it as well when the fields differ.
      if (rules.title && title !== draft.title && draft.title.trim()) {
        add('draft-title', (rules.title?.label ?? 'Title') + ' (draft title)', [draft.title], rules.title, 'title');
      }
      if (d.format === 'live' && draft.settings.stream_title) {
        add('stream-title', 'Stream title', [draft.settings.stream_title], rules.title ?? undefined, 'title');
      }
    }

    const streamOnly = d.format === 'live' && !display.uses.includes('title') && draft.settings.stream_title;
    if (streamOnly) add('stream-title', 'Stream title', [draft.settings.stream_title], rules.title, 'title');

    if (d.channel === 'Eventbrite' && f) {
      if (draft.settings.shared_description) {
        add('summary', 'Shared description compared with event summary', [draft.settings.shared_description], { max: 140, note: 'Eventbrite documents this limit for the event summary, not for the full description.' }, 'description');
      }
      add('description', 'Description', [draft.settings.shared_description ?? ''], undefined, 'description');
    } else if (display.uses.includes('description') || (rules.description && draft.settings.shared_description)) {
      add('description', 'Description', [draft.settings.shared_description ?? ''], rules.description, 'description');
    }
    if (rules.tagline) add('tagline', 'Tagline', [draft.settings.producthunt_tagline ?? ''], rules.tagline, 'tagline');

    if (d.channel === 'Tumblr' && f) {
      const paragraphs = body.split(/\r?\n/);
      const longest = paragraphs.reduce((a, b) => (countText(b) > countText(a) ? b : a), '');
      add('paragraph', 'Tumblr paragraph', [longest], { max: 4096, note: 'Each text block can contain up to 4,096 characters.' }, 'body');
    }

    return { channel: d.channel, format: d.format, formatLabel: f?.label ?? display.label, checks };
  });
}

export function checkTotals(results: DestinationChecks[]) {
  const all = results.flatMap((r) => r.checks);
  return {
    warnings: all.filter((c) => c.status === 'warning').length,
    unknown: all.filter((c) => c.status === 'unknown').length,
    ok: all.filter((c) => c.status === 'ok').length,
  };
}
