import { NO_DATA, type ChannelFormat } from './formats';

export type DisplayLimitKind = 'chars' | 'media' | 'duration';
export type FormatDataFilter = '' | 'missing' | 'chars' | 'media' | 'duration' | 'required' | 'complete' | 'archived';

export const displayLimitKinds: DisplayLimitKind[] = ['chars', 'media', 'duration'];

type NotApplicable = {
  channel: string;
  format: string;
  kind: DisplayLimitKind;
  reason: string;
  source: string;
  checked: string;
};

// Only formats whose definition excludes the type of content are listed here.
const notApplicable: NotApplicable[] = [
  {
    channel: 'LinkedIn',
    format: 'document',
    kind: 'duration',
    reason: 'Document posts display pages; videos and animations are rendered as static images.',
    source: 'https://www.linkedin.com/help/linkedin/answer/a518909',
    checked: '2026-12-31',
  },
  {
    channel: 'TikTok',
    format: 'photo',
    kind: 'duration',
    reason: 'This format uploads photos only; there is no uploaded video duration.',
    source: 'https://developers.tiktok.com/docs/en/content-posting-api-reference-photo-post',
    checked: '2026-12-31',
  },
];

export function formatLimitState(channel: string, format: ChannelFormat, kind: DisplayLimitKind) {
  const value = format.limits[kind];
  if (value !== undefined && value !== NO_DATA) return { state: 'known' as const };
  const exception = notApplicable.find((n) => n.channel === channel && n.format === format.id && n.kind === kind);
  if (exception) return { state: 'na' as const, exception };
  return { state: 'unknown' as const };
}

export function requiredUnknown(format: ChannelFormat) {
  return format.required.length === 0 || format.required.includes(NO_DATA);
}

export function matchesDataFilter(channel: string, format: ChannelFormat, filter: FormatDataFilter) {
  const missing = (kind: DisplayLimitKind) => formatLimitState(channel, format, kind).state === 'unknown';
  switch (filter) {
    case 'missing': return displayLimitKinds.some(missing) || requiredUnknown(format);
    case 'chars':
    case 'media':
    case 'duration': return missing(filter);
    case 'required': return requiredUnknown(format);
    case 'complete': return !displayLimitKinds.some(missing);
    case 'archived': return displayLimitKinds.some((kind) => Boolean(format.archived?.[kind]));
    default: return true;
  }
}
