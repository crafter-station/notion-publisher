// Run 29 and run 30: per-channel format matrix. Limits come only from official sources checked on 2026-12-30.
// Unknown limits are 'no hallado'. Composer formats stay in lib/destination-formats.ts; this file documents them.
import { formatsFor } from './destination-formats';

export const NO_DATA = 'no hallado';

export type FormatLimit = {
  chars?: number | typeof NO_DATA;
  media?: string;
  duration?: string;
};

export type ChannelFormat = {
  id: string;
  label: string;
  required: string[];
  limits: FormatLimit;
  source: string;
  checked: string;
  note?: string;
};

export type ChannelFormats = { channel: string; formats: ChannelFormat[] };

const CHECKED = '2026-12-30';
const X_COUNT = 'https://docs.x.com/fundamentals/counting-characters';
const YT_SHORTS = 'https://support.google.com/youtube/answer/15424877';
const IG_PUBLISH = 'https://developers.facebook.com/docs/instagram-platform/content-publishing';
const TIKTOK_VIDEO = 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post';
const TIKTOK_PHOTO = 'https://developers.tiktok.com/doc/content-posting-api-reference-photo-post';
const LINKEDIN_POST = 'https://www.linkedin.com/help/linkedin/answer/a528176';
const BSKY_POST = 'https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/feed/post.json';
const BSKY_IMAGES = 'https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/embed/images.json';

export const formatMatrix: ChannelFormats[] = [
  {
    channel: 'X',
    formats: [
      { id: 'standard', label: 'Post', required: ['text or media'], limits: { chars: 280, media: NO_DATA }, source: X_COUNT, checked: CHECKED },
      { id: 'thread', label: 'Thread', required: ['2 or more posts'], limits: { chars: 280, media: NO_DATA }, source: X_COUNT, checked: CHECKED, note: 'Per post.' },
      { id: 'long', label: 'Long post', required: ['text'], limits: { chars: 25000 }, source: 'https://web.archive.org/web/2026/https://help.x.com/en/using-x/types-of-posts', checked: CHECKED, note: 'X Help Center, read from an archived copy because the live page refused access.' },
      { id: 'article', label: 'Article', required: ['title', 'body'], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'YouTube',
    formats: [
      { id: 'video', label: 'Long video', required: ['video', 'title'], limits: { chars: 5000, duration: NO_DATA }, source: 'https://developers.google.com/youtube/v3/docs/videos', checked: CHECKED, note: 'Title max 100 characters; description max 5,000 characters; tags total 500 characters.' },
      { id: 'short', label: 'Short', required: ['vertical or square video', 'title'], limits: { duration: 'Up to 3 minutes' }, source: YT_SHORTS, checked: CHECKED },
      { id: 'community', label: 'Community post', required: ['text or media'], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
      { id: 'live', label: 'Live', required: ['title'], limits: { chars: 5000, duration: NO_DATA }, source: 'https://developers.google.com/youtube/v3/live/docs/liveBroadcasts', checked: CHECKED, note: 'Broadcast title max 100 characters; description max 5,000 characters.' },
    ],
  },
  {
    channel: 'Instagram',
    formats: [
      { id: 'post', label: 'Feed post', required: ['image or video'], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
      { id: 'carousel', label: 'Carousel', required: ['2 or more images or videos'], limits: { chars: NO_DATA, media: 'Up to 20 images, videos or a mix' }, source: IG_PUBLISH, checked: CHECKED },
      { id: 'reel', label: 'Reel', required: ['video'], limits: { chars: NO_DATA, duration: NO_DATA }, source: NO_DATA, checked: CHECKED },
      { id: 'story', label: 'Story', required: ['image or video'], limits: { duration: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'TikTok',
    formats: [
      { id: 'video', label: 'Video', required: ['video'], limits: { chars: 2200, duration: NO_DATA }, source: TIKTOK_VIDEO, checked: CHECKED, note: 'Caption, max 2,200 UTF-16 runes.' },
      { id: 'photo', label: 'Photo post', required: ['1 or more images'], limits: { chars: 4000, media: 'Up to 35 image URLs' }, source: TIKTOK_PHOTO, checked: CHECKED, note: 'Title max 90 UTF-16 runes; description max 4,000 UTF-16 runes.' },
    ],
  },
  {
    channel: 'LinkedIn',
    formats: [
      { id: 'post', label: 'Post', required: ['text or media'], limits: { chars: 3000, media: NO_DATA }, source: LINKEDIN_POST, checked: CHECKED },
      { id: 'document', label: 'Document', required: ['document file', 'title'], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
      { id: 'article', label: 'Article', required: ['title', 'body'], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Bluesky',
    formats: [
      { id: 'post', label: 'Post', required: ['text or embed'], limits: { chars: 300, media: 'Up to 4 images' }, source: BSKY_POST + ' and ' + BSKY_IMAGES, checked: CHECKED, note: '300 graphemes (maxGraphemes), 3,000 maxLength.' },
      { id: 'thread', label: 'Thread', required: ['2 or more posts'], limits: { chars: 300 }, source: BSKY_POST, checked: CHECKED, note: 'Per post.' },
    ],
  },
  {
    channel: 'Threads',
    formats: [
      { id: 'post', label: 'Post', required: ['text or media'], limits: { chars: 500, media: 'Carousel up to 20 images, videos or a mix' }, source: 'https://developers.facebook.com/docs/threads/posts', checked: CHECKED, note: 'Text posts are limited to 500 characters.' },
    ],
  },
  {
    channel: 'Mastodon',
    formats: [
      { id: 'post', label: 'Post', required: ['text or media'], limits: { chars: 500, media: 'Up to 4 images' }, source: 'https://docs.joinmastodon.org/user/posting/', checked: CHECKED, note: 'Default character limit is 500; server admins can change it. Links count as 23 characters.' },
    ],
  },
  {
    channel: 'Facebook',
    formats: [
      { id: 'post', label: 'Page post', required: ['text or media'], limits: { chars: NO_DATA, media: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Reddit',
    formats: [
      { id: 'post', label: 'Post', required: ['title', 'subreddit'], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, note: 'Composer shows 40,000 for the body; official source not confirmed on the check date.' },
    ],
  },
  {
    channel: 'Devto',
    formats: [
      { id: 'article', label: 'Article', required: ['title', 'body_markdown'], limits: { chars: NO_DATA }, source: 'https://developers.forem.com/api/v1', checked: CHECKED, note: 'The Forem API lists title and body_markdown and up to 4 tags; no character limit found.' },
    ],
  },
  {
    channel: 'dailydev',
    formats: [
      { id: 'post', label: 'Squad post', required: ['text or link'], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Pinterest',
    formats: [
      { id: 'pin', label: 'Pin', required: ['image or video', 'board'], limits: { chars: 800 }, source: 'https://developers.pinterest.com/docs/api/v5/pins-create', checked: CHECKED, note: 'API maxLength: title 100, description 800, alt text 500.' },
    ],
  },
];

export function matrixFor(channel: string): ChannelFormat[] {
  return formatMatrix.find((c) => c.channel === channel)?.formats ?? [];
}

/** Composer format ids for a channel, to compare the matrix with the composer. */
export function composerFormatIds(channel: string): string[] {
  return formatsFor(channel).map((f) => f.id);
}
