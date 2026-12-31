// Runs 29 to 36, consensus pass 2026-12-31: official first; else ≥3 independent 2025–2026 sources.
// Unknown limits are 'no hallado'. Composer formats stay in lib/destination-formats.ts; this file documents them.
import { formatsFor } from './destination-formats';

export const NO_DATA = 'no hallado';

export type FormatLimitField = 'chars' | 'media' | 'duration';
export type LimitEvidenceKind = 'official' | 'consensus';

export type LimitEvidence = {
  value: number | string | null;
  kind: LimitEvidenceKind | 'unknown';
  sources: { url: string; checked: string }[];
  conflict?: string;
};

export type FormatLimit = {
  chars?: number | string;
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
  /** Official or consensus source for an individual limit when it differs from the format source. */
  limitSources?: Partial<Record<FormatLimitField, string>>;
  /** official (default when a value exists) or consensus (≥3 independent sources). */
  limitKinds?: Partial<Record<FormatLimitField, LimitEvidenceKind>>;
  /** Visible disagreement between sources for a filled consensus value. */
  conflict?: Partial<Record<FormatLimitField, string>>;
  /** Additional source for information in the note. */
  noteSource?: string;
  /** Limits documented only by an archived official source. */
  archived?: Partial<Record<FormatLimitField, string>>;
  /** Current official pages checked for an archived limit. */
  archiveSearches?: string[];
  /** Official pages searched when no value was found. */
  searched?: Partial<Record<FormatLimitField, string[]>>;
};

export function formatLimitKind(format: ChannelFormat, field: FormatLimitField): LimitEvidenceKind | 'unknown' {
  const value = format.limits[field];
  if (value === undefined || value === NO_DATA) return 'unknown';
  return format.limitKinds?.[field] ?? 'official';
}

export type ChannelFormats = { channel: string; formats: ChannelFormat[] };

const CHECKED = '2026-12-30';
const CONSENSUS_CHECKED = '2026-12-31';
const HOOTSUITE_FB = 'https://help.hootsuite.com/articles/en_US/Knowledge/create-fb';
const LATER_FB = 'https://help.later.com/en/articles/14682817';
const SPROUT_PUBLISH = 'https://support.sproutsocial.com/hc/en-us/articles/38041398251021-Troubleshooting-Guide-for-Sprout-Social-Publishing-Workflows';
const BUFFER_LIMITS = 'https://support.buffer.com/articles/character-limits-for-each-social-network-mNDqsEV9Nf';
const BUFFER_API_LIMITS = 'https://developers.buffer.com/guides/character-limits.md';
const METRICOOL_LIMITS = 'https://help.metricool.com/character-limit-for-each-social-network-6e93w';
const POSTBOOST_GBP = 'https://postboost.co/learn/google-business-profile-post-character-limit.md';
const GH_RELEASE_NCIPOLLO = 'https://github.com/ncipollo/release-action/issues/493';
const GH_RELEASE_SKYPILOT = 'https://github.com/skypilot-org/skypilot/pull/7079';
const GH_RELEASE_GLYPH = 'https://raw.githubusercontent.com/akira-toriyama/glyph/v8.0.1/internal/cli/bodylimit.go';
const MOLTBOOK_SKILL = 'https://www.moltbook.com/skill.md';
const X_COUNT = 'https://docs.x.com/fundamentals/counting-characters';
const YT_SHORTS = 'https://support.google.com/youtube/answer/15424877';
const YT_VIDEOS = 'https://developers.google.com/youtube/v3/docs/videos';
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
      { id: 'standard', label: 'Post', required: ['text or media'], limits: { chars: 280, media: 'Up to 20 photos, 1 animated GIF or 1 video', duration: 'Video 0.5 seconds to 20 minutes; up to 6 hours with Premium' }, source: X_COUNT, checked: CHECKED, limitSources: { media: 'https://docs.x.com/x-api/media/quickstart/best-practices', duration: 'https://docs.x.com/x-api/media/quickstart/best-practices' } },
      { id: 'thread', label: 'Thread', required: ['2 or more posts'], limits: { chars: 280, media: 'Up to 20 photos, 1 animated GIF or 1 video per post', duration: 'Video 0.5 seconds to 20 minutes; up to 6 hours with Premium' }, source: X_COUNT, checked: CHECKED, limitSources: { media: 'https://docs.x.com/x-api/media/quickstart/best-practices', duration: 'https://docs.x.com/x-api/media/quickstart/best-practices' }, note: 'Per post.' },
      { id: 'long', label: 'Long post', required: ['text'], limits: { chars: 25000, media: 'Up to 20 photos, 1 animated GIF or 1 video', duration: 'Video 0.5 seconds to 20 minutes; up to 6 hours with Premium' }, source: 'https://web.archive.org/web/2026/https://help.x.com/en/using-x/types-of-posts', checked: CHECKED, limitSources: { media: 'https://docs.x.com/x-api/media/quickstart/best-practices', duration: 'https://docs.x.com/x-api/media/quickstart/best-practices' }, note: 'Archived official source. No current X source confirming this limit was found on 2026-12-30; this value may no longer be current.', archived: { chars: 'Archived official source. No current X source confirming this limit was found on 2026-12-30; this value may no longer be current.' }, archiveSearches: ['https://help.x.com/en/using-x/types-of-posts', 'https://help.x.com/en/using-x/x-premium', 'https://docs.x.com/x-api/posts/manage-tweets/integrate', 'https://docs.x.com/fundamentals/counting-characters'] },
      { id: 'article', label: 'Article', required: ['title', 'body'], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://help.x.com/en/using-x/articles', 'https://docs.x.com/x-api/articles/create-draft-article', 'https://docs.x.com/x-api/articles/introduction'], media: ['https://docs.x.com/x-api/media/quickstart/best-practices', 'https://docs.x.com/x-api/articles/create-draft-article', 'https://docs.x.com/x-api/articles/introduction'], duration: ['https://docs.x.com/x-api/media/quickstart/best-practices', 'https://docs.x.com/x-api/articles/create-draft-article', 'https://docs.x.com/x-api/articles/introduction'] } },
    ],
  },
  {
    channel: 'YouTube',
    formats: [
      { id: 'video', label: 'Long video', required: ['video', 'title'], limits: { chars: 5000, duration: 'Up to 15 minutes by default; verified accounts up to 12 hours', media: 'Video file up to 256 GB' }, source: 'https://developers.google.com/youtube/v3/docs/videos', checked: CHECKED, limitSources: { duration: 'https://support.google.com/youtube/answer/71673?hl=en', media: 'https://support.google.com/youtube/answer/71673?hl=en' }, note: 'Title max 100 characters; description max 5,000 characters; tags total 500 characters.' },
      { id: 'short', label: 'Short', required: ['vertical or square video', 'title'], limits: { chars: 5000, duration: 'Up to 3 minutes' }, source: YT_SHORTS, checked: CHECKED, limitSources: { chars: YT_VIDEOS, duration: YT_SHORTS }, note: 'Title max 100 characters (YouTube Help). Description max 5,000 characters, same as other YouTube videos.', noteSource: 'https://support.google.com/youtube/answer/10059070?hl=en', searched: { media: ['https://support.google.com/youtube/answer/71673?hl=en', 'https://support.google.com/youtube/answer/7124474?hl=en', 'https://support.google.com/youtube/answer/2907883?hl=en', 'https://support.google.com/youtube/answer/10059070?hl=en', 'https://support.google.com/youtube/answer/12779649?hl=en', 'https://support.google.com/youtube/answer/1722171?hl=en'] } },
      { id: 'community', label: 'Community post', required: ['text or media'], limits: { chars: NO_DATA, media: 'Up to 10 images, 16 MB each' }, source: 'https://support.google.com/youtube/answer/7124474?hl=en', checked: CHECKED, limitSources: { media: 'https://support.google.com/youtube/answer/7124474?hl=en' }, searched: { chars: ['https://support.google.com/youtube/answer/7124474?hl=en'], duration: ['https://support.google.com/youtube/answer/71673?hl=en', 'https://support.google.com/youtube/answer/7124474?hl=en', 'https://support.google.com/youtube/answer/2907883?hl=en'] } },
      { id: 'live', label: 'Live', required: ['title'], limits: { chars: 5000, duration: NO_DATA }, source: 'https://developers.google.com/youtube/v3/live/docs/liveBroadcasts', checked: CHECKED, note: 'Broadcast title max 100 characters; description max 5,000 characters.', searched: { duration: ['https://support.google.com/youtube/answer/2907883?hl=en', 'https://developers.google.com/youtube/v3/live/docs/liveBroadcasts'], media: ['https://support.google.com/youtube/answer/71673?hl=en', 'https://support.google.com/youtube/answer/7124474?hl=en', 'https://support.google.com/youtube/answer/2907883?hl=en'] } },
    ],
  },
  {
    channel: 'Instagram',
    formats: [
      { id: 'post', label: 'Feed post', required: ['image or video'], limits: { chars: 2200, media: 'Image file size up to 8 MB' }, source: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', checked: CHECKED, limitSources: { chars: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', media: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media' }, note: 'Caption: maximum 2,200 characters, 30 hashtags and 20 @ mentions.', searched: { duration: ['https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', IG_PUBLISH, 'https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-container/'] } },
      { id: 'carousel', label: 'Carousel', required: ['2 or more images or videos'], limits: { chars: 2200, media: 'Up to 20 images, videos or a mix' }, source: IG_PUBLISH, checked: CHECKED, limitSources: { chars: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media' }, searched: { duration: ['https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', IG_PUBLISH, 'https://help.instagram.com/269314186824048'] } },
      { id: 'reel', label: 'Reel', required: ['video'], limits: { chars: 2200, duration: '3 seconds to 15 minutes', media: 'Video up to 300 MB' }, source: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', checked: CHECKED, limitSources: { chars: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', duration: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', media: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media' } },
      { id: 'story', label: 'Story', required: ['image or video'], limits: { media: 'Image up to 8 MB; video up to 100 MB', duration: 'Video 3 to 60 seconds' }, source: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', checked: CHECKED, limitSources: { media: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', duration: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media' }, searched: { chars: ['https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media', IG_PUBLISH] } },
    ],
  },
  {
    channel: 'TikTok',
    formats: [
      { id: 'video', label: 'Video', required: ['video'], limits: { chars: 2200, media: 'Video file up to 4 GB', duration: 'Up to 10 minutes; all creators can post 3 minutes, some 5 or 10' }, source: TIKTOK_VIDEO, checked: CHECKED, limitSources: { media: 'https://developers.tiktok.com/docs/en/content-posting-api-media-requirements', duration: 'https://developers.tiktok.com/docs/en/content-posting-api-media-requirements' }, note: 'Caption, max 2,200 UTF-16 runes.' },
      { id: 'photo', label: 'Photo post', required: ['1 or more images'], limits: { chars: 4000, media: 'Up to 35 photos; WebP or JPEG; up to 20 MB per photo; picture size up to 1080p; transfer by PULL_FROM_URL from a verified domain or URL prefix' }, source: TIKTOK_PHOTO, checked: CHECKED, limitSources: { media: 'https://developers.tiktok.com/docs/en/content-posting-api-media-requirements' }, note: 'Title max 90 UTF-16 runes; description max 4,000 UTF-16 runes.', searched: { duration: ['https://developers.tiktok.com/docs/en/content-posting-api-media-requirements', TIKTOK_PHOTO] } },
    ],
  },
  {
    channel: 'LinkedIn',
    formats: [
      { id: 'post', label: 'Post', required: ['text or media'], limits: { chars: 3000, media: 'Up to 20 photos', duration: 'Video 3 seconds to 30 minutes' }, source: LINKEDIN_POST, checked: CHECKED, limitSources: { media: 'https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en', duration: 'https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api' } },
      { id: 'document', label: 'Document', required: ['document file', 'title'], limits: { chars: 3000, media: 'Document file, up to 100 MB and 300 pages' }, source: 'https://www.linkedin.com/help/linkedin/answer/a518909', checked: CHECKED, limitSources: { chars: LINKEDIN_POST, media: 'https://www.linkedin.com/help/linkedin/answer/a518909' }, note: 'Post text: up to 3,000 characters. A LinkedIn document is added to a post from the same share box. Document title limit: no hallado.', searched: { duration: ['https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en', 'https://www.linkedin.com/help/linkedin/answer/a518909', LINKEDIN_POST] } },
      { id: 'article', label: 'Article', required: ['title', 'body'], limits: { chars: 125000 }, source: 'https://www.linkedin.com/help/linkedin/answer/a522483', checked: CHECKED, note: 'LinkedIn Help: articles are limited to 125,000 characters.', searched: { media: ['https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en', 'https://www.linkedin.com/help/linkedin/answer/a518909', LINKEDIN_POST], duration: ['https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en', 'https://www.linkedin.com/help/linkedin/answer/a518909', LINKEDIN_POST] } },
    ],
  },
  {
    channel: 'Bluesky',
    formats: [
      { id: 'post', label: 'Post', required: ['text or embed'], limits: { chars: 300, media: 'Up to 4 images', duration: 'Video up to 10 minutes' }, source: BSKY_POST + ' and ' + BSKY_IMAGES, checked: CHECKED, limitSources: { chars: BSKY_POST, media: BSKY_IMAGES, duration: 'https://github.com/bluesky-social/social-app/blob/main/src/lib/constants.ts' }, note: '300 graphemes (maxGraphemes), 3,000 maxLength.' },
      { id: 'thread', label: 'Thread', required: ['2 or more posts'], limits: { chars: 300, media: 'Up to 4 images per post', duration: 'Video up to 10 minutes' }, source: BSKY_POST, checked: CHECKED, limitSources: { media: BSKY_IMAGES, duration: 'https://github.com/bluesky-social/social-app/blob/main/src/lib/constants.ts' }, note: 'Per post.' },
    ],
  },
  {
    channel: 'Threads',
    formats: [
      { id: 'post', label: 'Post', required: ['text or media'], limits: { chars: 500, media: 'Carousel up to 20 images, videos or a mix; video up to 1 GB', duration: 'Video up to 300 seconds (5 minutes)' }, source: 'https://developers.facebook.com/docs/threads/posts', checked: CHECKED, limitSources: { duration: 'https://developers.facebook.com/documentation/threads/posts', media: 'https://developers.facebook.com/documentation/threads/posts' }, note: 'Text posts are limited to 500 characters.' },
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
      { id: 'post', label: 'Page post', required: ['text or media'], limits: { chars: 63206, media: 'Photo file up to 10 MB (Page Photos API)' }, source: 'https://developers.facebook.com/docs/graph-api/reference/page/photos/', limitSources: { chars: HOOTSUITE_FB + ' and ' + LATER_FB + ' and ' + SPROUT_PUBLISH, media: 'https://developers.facebook.com/docs/graph-api/reference/page/photos/' }, limitKinds: { chars: 'consensus' }, conflict: { chars: 'Native-platform consensus is 63,206 (Hootsuite 2026-12-15, Later 2026-11-26, Sprout Social publishing guide). Buffer help/API caps Facebook at 5,000 when scheduling; Metricool composer lists 16,192. No Meta official page states a number.' }, note: 'Consensus body limit. Buffer ' + BUFFER_LIMITS + ' and Buffer API ' + BUFFER_API_LIMITS + ' use 5,000; Metricool ' + METRICOOL_LIMITS + ' uses 16,192.', checked: CONSENSUS_CHECKED, searched: { chars: ['https://developers.facebook.com/documentation/pages-api/posts', 'https://www.facebook.com/business/help/1231615505304698', 'https://developers.facebook.com/docs/graph-api/reference/page/feed/', 'https://www.facebook.com/business/help/942827662903020', 'https://www.facebook.com/help/196388487708234', 'https://www.facebook.com/help/175534758557103'], duration: ['https://developers.facebook.com/documentation/pages-api/posts', 'https://www.facebook.com/business/help/1231615505304698', 'https://developers.facebook.com/docs/graph-api/reference/page/videos/', 'https://developers.facebook.com/docs/graph-api/reference/video/', 'https://developers.facebook.com/docs/video-api/overview/'] } },
    ],
  },
  {
    channel: 'Reddit',
    formats: [
      { id: 'post', label: 'Post', required: ['title', 'subreddit'], limits: { chars: 40000 }, source: 'https://support.reddithelp.com/hc/en-us/articles/360043034412-What-is-a-Reddit-Premium-subscription', checked: CHECKED, limitSources: { chars: 'https://support.reddithelp.com/hc/en-us/articles/360043034412-What-is-a-Reddit-Premium-subscription' }, note: 'Body: 40,000 characters for non-Premium users, 80,000 for Reddit Premium. Title: up to 300 characters according to the current Reddit API.', noteSource: 'https://www.reddit.com/dev/api#POST_api_submit' },
    ],
  },
  {
    channel: 'Devto',
    formats: [
      { id: 'article', label: 'Article', required: ['title', 'body_markdown'], limits: { chars: '800 KB (body bytes)' }, source: 'https://developers.forem.com/api/v1', checked: CHECKED, limitSources: { chars: 'https://github.com/forem/forem/blob/main/app/models/article.rb' }, note: 'Official Forem implementation: body_markdown maximum 800 kilobytes. This is a byte limit, not a character limit. Full article title: maximum 128 characters, excluding whitespace.', noteSource: 'https://github.com/forem/forem/blob/main/app/models/article.rb' },
    ],
  },
  {
    channel: 'dailydev',
    formats: [
      { id: 'post', label: 'Squad post', required: ['text or link'], limits: { chars: 20000 }, source: 'https://api.daily.dev/public/v1/docs/json', checked: CHECKED, note: 'Public API: written post body up to 20,000 characters of markdown; title up to 250 characters; commentary on a shared link up to 250 characters.' },
    ],
  },
  {
    channel: 'Pinterest',
    formats: [
      { id: 'pin', label: 'Pin', required: ['image or video', 'board'], limits: { chars: 800 }, source: 'https://developers.pinterest.com/docs/api/v5/pins-create', checked: CHECKED, note: 'API maxLength: title 100, description 800, alt text 500.' },
    ],
  },
  {
    channel: 'Substack',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 1000000 }, source: 'https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor', checked: CHECKED, limitSources: { chars: 'https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor' }, note: 'Substack says there is no word limit, but posts over 1,000,000 characters cannot be saved.', searched: { media: ['https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor'], duration: ['https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor'] } },
      { id: 'note', label: 'Note', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://support.substack.com/hc/en-us/articles/14564821756308-Getting-started-on-Substack-Notes'], media: ['https://support.substack.com/hc/en-us/articles/14564821756308-Getting-started-on-Substack-Notes'], duration: ['https://support.substack.com/hc/en-us/articles/14564821756308-Getting-started-on-Substack-Notes'] } },
    ],
  },
  {
    channel: 'GoogleBusinessProfile',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 1500 }, source: BUFFER_API_LIMITS + ' and ' + METRICOOL_LIMITS + ' and ' + POSTBOOST_GBP, checked: CONSENSUS_CHECKED, limitSources: { chars: BUFFER_API_LIMITS + ' and ' + METRICOOL_LIMITS + ' and ' + POSTBOOST_GBP }, limitKinds: { chars: 'consensus' }, note: 'Consensus: Buffer, Metricool and PostBoost (2026) agree on 1,500 characters. Google Help does not print the number.', searched: { chars: ['https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts', 'https://support.google.com/business/answer/7342169?hl=en'], media: ['https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts', 'https://support.google.com/business/answer/7342169?hl=en'], duration: ['https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts', 'https://support.google.com/business/answer/7342169?hl=en'] } },
    ],
  },
  {
    channel: 'Telegram',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 4096, media: 'Bot API multipart upload: photos up to 10 MB, other files up to 50 MB; by URL: photos up to 5 MB, other content up to 20 MB' }, source: 'https://core.telegram.org/bots/api#sendmessage', checked: CHECKED, limitSources: { media: 'https://core.telegram.org/bots/api' }, note: 'Text is 1 to 4,096 characters after entity parsing.', searched: { duration: ['https://core.telegram.org/bots/api'] } },
    ],
  },
  {
    channel: 'Snapchat',
    formats: [
      { id: 'spotlight', label: 'Spotlight', required: ['image or video'], limits: { chars: 160, media: '1 JPEG or PNG up to 20 MB, or 1 MP4 up to 500 MB', duration: 'Video 5 to 60 seconds' }, source: 'https://docs.zernio.com/platforms/snapchat', checked: '2026-12-31', limitSources: { media: 'https://docs.zernio.com/platforms/snapchat', duration: 'https://docs.zernio.com/platforms/snapchat' }, note: 'Zernio posts Snapchat Spotlight, stories and saved stories. Description up to 160 characters for Spotlight. Title up to 45 characters for saved stories.' },
      { id: 'story', label: 'Story', required: ['image or video'], limits: { media: '1 JPEG or PNG up to 20 MB, or 1 MP4 up to 500 MB', duration: 'Video 5 to 60 seconds' }, source: 'https://docs.zernio.com/platforms/snapchat', checked: '2026-12-31', limitSources: { media: 'https://docs.zernio.com/platforms/snapchat', duration: 'https://docs.zernio.com/platforms/snapchat' } },
      { id: 'saved_story', label: 'Saved story', required: ['image or video', 'title'], limits: { chars: 45, media: '1 JPEG or PNG up to 20 MB, or 1 MP4 up to 500 MB', duration: 'Video 5 to 60 seconds' }, source: 'https://docs.zernio.com/platforms/snapchat', checked: '2026-12-31', limitSources: { media: 'https://docs.zernio.com/platforms/snapchat', duration: 'https://docs.zernio.com/platforms/snapchat' }, note: 'Saved story title up to 45 characters.' },
    ],
  },
  {
    channel: 'WhatsApp',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 4096, media: 'Cloud API: JPEG, PNG or static WebP images up to 5 MB; MP4 or 3GPP video up to 16 MB; audio up to 16 MB; PDF and other documents up to 100 MB' }, source: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/text-messages', checked: CHECKED, limitSources: { media: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media' }, note: 'Text message body maximum is 4,096 characters.', searched: { duration: ['https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media', 'https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/image-messages'] } },
    ],
  },
  {
    channel: 'WordPress',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { media: 'WordPress.com: reliable uploads up to 2 GB; VideoPress block up to 6 GB; self-hosted limits no hallado', chars: NO_DATA }, source: 'https://wordpress.com/support/accepted-filetypes/', checked: CHECKED, limitSources: { media: 'https://wordpress.com/support/accepted-filetypes/' }, searched: { chars: ['https://wordpress.com/support/accepted-filetypes/', 'https://developer.wordpress.org/rest-api/reference/posts/'], duration: ['https://wordpress.com/support/accepted-filetypes/', 'https://developer.wordpress.org/rest-api/reference/posts/'] } },
    ],
  },
  {
    channel: 'Ghost',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { media: 'Ghost(Pro) video, audio and other files, per file: free trial and Starter 5 MB; Publisher 100 MB; Business 250 MB; Custom 1 GB', chars: NO_DATA }, source: 'https://ghost.org/help/media-file-size-limits/', checked: CHECKED, limitSources: { media: 'https://ghost.org/help/media-file-size-limits/' }, searched: { chars: ['https://ghost.org/help/media-file-size-limits/', 'https://docs.ghost.org/admin-api/posts', 'https://docs.ghost.org/content-api/posts'], duration: ['https://ghost.org/help/media-file-size-limits/', 'https://docs.ghost.org/admin-api/posts', 'https://docs.ghost.org/content-api/posts'] } },
    ],
  },
  {
    channel: 'Hashnode',
    formats: [
      { id: 'article', label: 'Article', required: [NO_DATA], limits: { media: 'API image upload: up to 8 MB per image; SVG rejected', chars: NO_DATA }, source: 'https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md', checked: CHECKED, limitSources: { media: 'https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md' }, searched: { chars: ['https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md'], duration: ['https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md'] } },
    ],
  },
  {
    channel: 'Blogger',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://support.google.com/blogger/answer/41641?hl=en', 'https://developers.google.com/blogger/docs/3.0/reference/posts'], media: ['https://support.google.com/blogger/answer/41641?hl=en', 'https://developers.google.com/blogger/docs/3.0/reference/posts'], duration: ['https://support.google.com/blogger/answer/41641?hl=en', 'https://developers.google.com/blogger/docs/3.0/reference/posts'] } },
    ],
  },
  {
    channel: 'Email',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { media: 'Personal Gmail attachments up to 25 MB; other email providers no hallado', chars: NO_DATA }, source: 'https://support.google.com/mail/answer/6584?hl=en', checked: CHECKED, limitSources: { media: 'https://support.google.com/mail/answer/6584?hl=en' }, searched: { chars: ['https://support.google.com/mail/answer/6584?hl=en', 'https://developers.google.com/workspace/gmail/api/guides/sending'], duration: ['https://support.google.com/mail/answer/6584?hl=en', 'https://developers.google.com/workspace/gmail/api/guides/sending'] } },
    ],
  },
  {
    channel: 'Medium',
    formats: [
      { id: 'story', label: 'Story', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://github.com/Medium/medium-api-docs', 'https://help.medium.com/hc/en-us/articles/215262517-Image-requirements-alt-text-and-captions-in-posts'], media: ['https://github.com/Medium/medium-api-docs', 'https://help.medium.com/hc/en-us/articles/215262517-Image-requirements-alt-text-and-captions-in-posts'], duration: ['https://github.com/Medium/medium-api-docs', 'https://help.medium.com/hc/en-us/articles/215262517-Image-requirements-alt-text-and-captions-in-posts'] } },
    ],
  },
  {
    channel: 'Discord',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 2000, media: 'Files up to 20 MiB each by default (may be higher with Nitro or server boosts); up to 10 rich embeds' }, source: 'https://docs.discord.com/developers/resources/message', checked: CHECKED, limitSources: { media: 'https://docs.discord.com/developers/reference and https://docs.discord.com/developers/resources/message' }, note: 'Message content is up to 2,000 characters.', searched: { duration: ['https://docs.discord.com/developers/reference', 'https://docs.discord.com/developers/resources/message'] } },
    ],
  },
  {
    channel: 'Slack',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 40000, media: 'Files up to 1 GB each; drag and drop up to 10 files into the message field' }, source: 'https://docs.slack.dev/reference/methods/chat.postMessage/', checked: CHECKED, limitSources: { media: 'https://slack.com/help/articles/201330736-Add-files-to-Slack' }, note: 'Slack truncates messages over 40,000 characters and recommends limiting text to 4,000.', searched: { duration: ['https://slack.com/help/articles/201330736-Add-files-to-Slack'] } },
    ],
  },
  {
    channel: 'Twitch',
    formats: [
      { id: 'live', label: 'Live', required: [NO_DATA], limits: { chars: 'Title 140 characters' }, source: 'https://dev.twitch.tv/docs/api/reference/channels', checked: CHECKED, limitSources: { chars: 'https://dev.twitch.tv/docs/api/reference/channels' }, note: 'Twitch API Modify Channel Information: title up to 140 characters; up to 10 tags of up to 25 characters each.', searched: { media: ['https://dev.twitch.tv/docs/api/reference/channels', 'https://dev.twitch.tv/docs/api/reference/#modify-channel-information'], duration: ['https://dev.twitch.tv/docs/api/reference/channels', 'https://dev.twitch.tv/docs/api/reference/#modify-channel-information'] } },
    ],
  },
  {
    channel: 'LumaEventPage',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://docs.luma.com/reference/post_v1-events-create', 'https://help.luma.com/p/creating-an-event'], media: ['https://docs.luma.com/reference/post_v1-events-create', 'https://help.luma.com/p/creating-an-event'], duration: ['https://docs.luma.com/reference/post_v1-events-create', 'https://help.luma.com/p/creating-an-event'] } },
    ],
  },
  {
    channel: 'Eventbrite',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 'Summary 140 characters' }, source: 'https://www.eventbrite.com/platform/docs/create-events', checked: CHECKED, limitSources: { chars: 'https://www.eventbrite.com/platform/docs/create-events' }, note: 'API: event summary limited to 140 characters. Event name and description limits: no hallado.', searched: { media: ['https://www.eventbrite.com/platform/docs/create-events', 'https://www.eventbrite.com/platform/api#/reference/event/create/create-an-event'], duration: ['https://www.eventbrite.com/platform/docs/create-events', 'https://www.eventbrite.com/platform/api#/reference/event/create/create-an-event'] } },
    ],
  },
  {
    channel: 'GumroadStorefront',
    formats: [
      { id: 'product', label: 'Product', required: [NO_DATA], limits: { media: 'Free products: 250 MB total; products priced above $0.99: up to 20 GB per file', chars: NO_DATA }, source: 'https://gumroad.com/help/article/289-file-size-limits-on-gumroad', checked: CHECKED, limitSources: { media: 'https://gumroad.com/help/article/289-file-size-limits-on-gumroad' }, searched: { chars: ['https://gumroad.com/help/article/289-file-size-limits-on-gumroad'], duration: ['https://gumroad.com/help/article/289-file-size-limits-on-gumroad'] } },
    ],
  },
  {
    channel: 'GitHubReleases',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { media: 'Up to 1,000 release assets; each file under 2 GiB', chars: 125000 }, source: 'https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases', checked: CONSENSUS_CHECKED, limitSources: { chars: GH_RELEASE_NCIPOLLO + ' and ' + GH_RELEASE_SKYPILOT + ' and ' + GH_RELEASE_GLYPH, media: 'https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases' }, limitKinds: { chars: 'consensus' }, note: 'Consensus body limit. GitHub REST docs do not print a body max. Three independent 2025–2026 sources quote the same API 422: body is too long (maximum is 125000 characters).', searched: { chars: ['https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases', 'https://docs.github.com/en/rest/releases/releases#create-a-release'], duration: ['https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases', 'https://docs.github.com/en/rest/releases/releases#create-a-release'] } },
    ],
  },
  {
    channel: 'Skool',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://help.skool.com/article/67-how-to-setup-categories', 'https://myskool.xyz/'], media: ['https://help.skool.com/article/67-how-to-setup-categories', 'https://myskool.xyz/'], duration: ['https://help.skool.com/article/67-how-to-setup-categories', 'https://myskool.xyz/'] } },
    ],
  },
  {
    channel: 'Spotify',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { media: 'Cover art: TIFF, PNG or JPG; 640 to 10,000 px wide and tall; 1:1 aspect ratio; sRGB', chars: NO_DATA }, source: 'https://support.spotify.com/us/artists/article/cover-art-requirements/', checked: CHECKED, limitSources: { media: 'https://support.spotify.com/us/artists/article/cover-art-requirements/' }, searched: { chars: ['https://support.spotify.com/us/artists/article/cover-art-requirements/', 'https://support.spotify.com/us/artists/article/audio-file-delivery/'], duration: ['https://support.spotify.com/us/artists/article/cover-art-requirements/', 'https://support.spotify.com/us/artists/article/audio-file-delivery/'] } },
    ],
  },
  {
    channel: 'AppleMusic',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { media: 'Cover art: JPG, PNG or GIF; perfect square; at least 4,000 x 4,000 px', chars: NO_DATA }, source: 'https://artists.apple.com/support/1120-cover-art', checked: CHECKED, limitSources: { media: 'https://artists.apple.com/support/1120-cover-art' }, searched: { chars: ['https://artists.apple.com/support/1120-cover-art'], duration: ['https://artists.apple.com/support/1120-cover-art'] } },
    ],
  },
  {
    channel: 'YouTubeMusic',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { media: 'Partner delivery: FLAC or uncompressed WAV preferred, 320 kbps MP3 accepted; square album artwork up to 4,098 x 4,098 px', chars: NO_DATA }, source: 'https://support.google.com/youtube/answer/3506725?hl=en', checked: CHECKED, limitSources: { media: 'https://support.google.com/youtube/answer/3506725?hl=en' }, searched: { chars: ['https://support.google.com/youtube/answer/3506725?hl=en'], duration: ['https://support.google.com/youtube/answer/3506725?hl=en'] } },
    ],
  },
  {
    channel: 'AmazonMusic',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://artists.amazonmusic.com/faqs', 'https://artists.amazonmusic.com/brand-guidelines'], media: ['https://artists.amazonmusic.com/faqs', 'https://artists.amazonmusic.com/brand-guidelines'], duration: ['https://artists.amazonmusic.com/faqs', 'https://artists.amazonmusic.com/brand-guidelines'] } },
    ],
  },
  {
    channel: 'Tidal',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://support.tidal.com/hc/en-us/articles/17412130162961-HiRes-FLAC-audio'], media: ['https://support.tidal.com/hc/en-us/articles/17412130162961-HiRes-FLAC-audio'], duration: ['https://support.tidal.com/hc/en-us/articles/17412130162961-HiRes-FLAC-audio'] } },
    ],
  },
  {
    channel: 'Deezer',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { media: 'Audio: FLAC preferred, MP3 from 128 kbps; cover PNG or JPEG, 500 x 500 to 4,096 x 4,096 px, up to 32 MB', chars: NO_DATA }, source: 'https://creatorsupport.deezer.com/hc/en-us/articles/5928712530077-How-To-Add-Music-To-Deezer-Through-A-Label', checked: CHECKED, limitSources: { media: 'https://creatorsupport.deezer.com/hc/en-us/articles/5928712530077-How-To-Add-Music-To-Deezer-Through-A-Label' }, searched: { chars: ['https://creatorsupport.deezer.com/hc/en-us/articles/5928712530077-How-To-Add-Music-To-Deezer-Through-A-Label'], duration: ['https://creatorsupport.deezer.com/hc/en-us/articles/5928712530077-How-To-Add-Music-To-Deezer-Through-A-Label'] } },
    ],
  },
  {
    channel: 'Pandora',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://delivery.pandora.com/s/'], media: ['https://delivery.pandora.com/s/'], duration: ['https://delivery.pandora.com/s/'] } },
    ],
  },
  {
    channel: 'Tumblr',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 524288, media: 'Image or GIF blocks: 30 on web, 10 in apps; 1 uploaded video plus up to 9 embedded videos; 10 audio blocks' }, source: 'https://help.tumblr.com/knowledge-base/writing-posts/', checked: CHECKED, limitSources: { chars: 'https://help.tumblr.com/knowledge-base/writing-posts/', media: 'https://help.tumblr.com/knowledge-base/writing-posts/' }, note: 'Whole post, including its full reblog trail: 524,288 characters. One text block: 4,096 characters.', searched: { duration: ['https://help.tumblr.com/knowledge-base/writing-posts/', 'https://www.tumblr.com/docs/en/api/v2'] } },
    ],
  },
  {
    channel: 'VK',
    formats: [
      { id: 'post', label: 'Post', required: ['text, photos, videos, snippet links or an article'], limits: { media: 'Up to 10 photos or videos; one file; one link', chars: NO_DATA }, source: 'https://dev.vk.com/en/method/wall.post', checked: CHECKED, limitSources: { media: 'https://dev.vk.com/en/method/wall.post' }, searched: { chars: ['https://dev.vk.com/en/method/wall.post', 'https://dev.vk.com/ru/method/wall.post'], duration: ['https://dev.vk.com/en/method/wall.post', 'https://dev.vk.com/ru/method/wall.post'] } },
    ],
  },
  {
    channel: 'MeWe',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://support.mewe.com/hc/en-us/articles/360053043193-What-content-can-I-post-on-MeWe'], media: ['https://support.mewe.com/hc/en-us/articles/360053043193-What-content-can-I-post-on-MeWe'], duration: ['https://support.mewe.com/hc/en-us/articles/360053043193-What-content-can-I-post-on-MeWe'] } },
    ],
  },
  {
    channel: 'Lemmy',
    formats: [
      { id: 'post', label: 'Post', required: ['title'], limits: { chars: 'Title 200 characters; body 50,000 UTF-16 units' }, source: 'https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs', checked: CHECKED, limitSources: { chars: 'https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs' }, note: 'Official Lemmy source code on main. Servers running older releases may differ.', searched: { media: ['https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs'], duration: ['https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs'] } },
    ],
  },
  {
    channel: 'Whop',
    formats: [
      { id: 'product', label: 'Product', required: ['title'], limits: { chars: 'Title 80 characters; headline 80 characters; description 1,500 characters' }, source: 'https://docs.whop.com/api-reference/products/create-product', checked: CHECKED, limitSources: { chars: 'https://docs.whop.com/api-reference/products/create-product' }, searched: { media: ['https://docs.whop.com/api-reference/products/create-product'], duration: ['https://docs.whop.com/api-reference/products/create-product'] } },
    ],
  },
  {
    channel: 'Farcaster',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: '1,024 UTF-8 bytes', media: 'Up to 2 embeds per cast' }, source: 'https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md', checked: CHECKED, limitSources: { chars: 'https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md', media: 'https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md' }, note: 'Protocol limit is 1,024 UTF-8 bytes for cast text; no character limit is stated.', searched: { duration: ['https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md'] } },
    ],
  },
  {
    channel: 'Nostr',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://github.com/nostr-protocol/nips/blob/master/01.md'], media: ['https://github.com/nostr-protocol/nips/blob/master/01.md'], duration: ['https://github.com/nostr-protocol/nips/blob/master/01.md'] } },
    ],
  },
  {
    channel: 'Kick',
    formats: [
      { id: 'live', label: 'Live', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://docs.kick.com/apis/channels'], media: ['https://docs.kick.com/apis/channels'], duration: ['https://docs.kick.com/apis/channels'] } },
    ],
  },
  {
    channel: 'Dribbble',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://developer.dribbble.com/v2/shots/', 'https://developer.dribbble.com/v2/attachments/'], media: ['https://developer.dribbble.com/v2/shots/', 'https://developer.dribbble.com/v2/attachments/'], duration: ['https://developer.dribbble.com/v2/shots/', 'https://developer.dribbble.com/v2/attachments/'] } },
    ],
  },
  {
    channel: 'Listmonk',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://listmonk.app/docs/apis/campaigns/'], media: ['https://listmonk.app/docs/apis/campaigns/'], duration: ['https://listmonk.app/docs/apis/campaigns/'] } },
    ],
  },
  {
    channel: 'Moltbook',
    formats: [
      { id: 'post', label: 'Post', required: ['title'], limits: { chars: 40000 }, source: MOLTBOOK_SKILL, checked: CONSENSUS_CHECKED, limitSources: { chars: MOLTBOOK_SKILL }, note: 'Official Posts API: title max 300 characters (required); content max 40,000 characters.', searched: { media: [MOLTBOOK_SKILL, 'https://postiz.com'], duration: [MOLTBOOK_SKILL, 'https://postiz.com'] } },
    ],
  },
  {
    channel: 'ProductHunt',
    formats: [
      { id: 'launch', label: 'Launch', required: [NO_DATA], limits: { chars: 'Name 40 characters; tagline 60 characters; description 500 characters', media: 'Thumbnail: JPG, PNG or GIF up to 2 MB' }, source: 'https://www.producthunt.com/launch/preparing-for-launch', checked: CHECKED, limitSources: { chars: 'https://www.producthunt.com/launch/preparing-for-launch', media: 'https://www.producthunt.com/launch/preparing-for-launch' }, note: 'Launch tags are required, up to 3. Other required fields: no hallado.', searched: { duration: ['https://www.producthunt.com/launch/preparing-for-launch'] } },
    ],
  },
  {
    channel: 'Quora',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://business.quora.com/resources/writing-on-quora-as-a-business'], media: ['https://business.quora.com/resources/writing-on-quora-as-a-business'], duration: ['https://business.quora.com/resources/writing-on-quora-as-a-business'] } },
    ],
  },
  {
    channel: 'HackerNews',
    formats: [
      { id: 'submission', label: 'Submission', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://news.ycombinator.com/newsfaq.html', 'https://news.ycombinator.com/newsguidelines.html'], media: ['https://news.ycombinator.com/newsfaq.html', 'https://news.ycombinator.com/newsguidelines.html'], duration: ['https://news.ycombinator.com/newsfaq.html', 'https://news.ycombinator.com/newsguidelines.html'] } },
    ],
  },
  {
    channel: 'LemonSqueezy',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://docs.lemonsqueezy.com/api/files'], media: ['https://docs.lemonsqueezy.com/api/files'], duration: ['https://docs.lemonsqueezy.com/api/files'] } },
    ],
  },
  {
    channel: 'itchio',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { media: 'HTML5 game default: up to 1,000 files, 500 MB total after extraction, 200 MB per file', chars: NO_DATA }, source: 'https://itch.io/docs/creators/html5', checked: CHECKED, limitSources: { media: 'https://itch.io/docs/creators/html5' }, searched: { chars: ['https://itch.io/docs/creators/html5', 'https://itch.io/docs/creators/getting-started'], duration: ['https://itch.io/docs/creators/html5', 'https://itch.io/docs/creators/getting-started'] } },
    ],
  },
  {
    channel: 'Steam',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { media: 'Store page guidance: description images smaller than 5 MB; screenshots and GIFs below 15 MB in total (performance guidance)', chars: NO_DATA }, source: 'https://partner.steamgames.com/doc/store/page/description', checked: CHECKED, limitSources: { media: 'https://partner.steamgames.com/doc/store/page/description' }, searched: { chars: ['https://partner.steamgames.com/doc/store/page/description', 'https://partner.steamgames.com/doc/store/application/description'], duration: ['https://partner.steamgames.com/doc/store/page/description', 'https://partner.steamgames.com/doc/store/application/description'] } },
    ],
  },
  {
    channel: 'IndieHackers',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://www.indiehackers.com/about'], media: ['https://www.indiehackers.com/about'], duration: ['https://www.indiehackers.com/about'] } },
    ],
  },
  {
    channel: 'Kit',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://developers.kit.com/api-reference/broadcasts/create-a-broadcast'], media: ['https://developers.kit.com/api-reference/broadcasts/create-a-broadcast'], duration: ['https://developers.kit.com/api-reference/broadcasts/create-a-broadcast'] } },
    ],
  },
  {
    channel: 'beehiiv',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://developers.beehiiv.com/api-reference/posts/create'], media: ['https://developers.beehiiv.com/api-reference/posts/create'], duration: ['https://developers.beehiiv.com/api-reference/posts/create'] } },
    ],
  },
  {
    channel: 'Meetup',
    formats: [
      { id: 'post', label: 'Event', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://www.meetup.com/api/guide'], media: ['https://www.meetup.com/api/guide'], duration: ['https://www.meetup.com/api/guide'] } },
    ],
  },
  {
    channel: 'Partiful',
    formats: [
      { id: 'post', label: 'Event', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://partiful.com/'], media: ['https://partiful.com/'], duration: ['https://partiful.com/'] } },
    ],
  },
  {
    channel: 'ApplePodcasts',
    formats: [
      { id: 'podcast', label: 'Podcast episode', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://transistor.fm/features/distribution'], media: ['https://transistor.fm/features/distribution'], duration: ['https://transistor.fm/features/distribution'] } },
    ],
  },
  {
    channel: 'CrazyGames',
    formats: [
      { id: 'game', label: 'Game', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://docs.gamepush.com/docs/distribution/'], media: ['https://docs.gamepush.com/docs/distribution/'], duration: ['https://docs.gamepush.com/docs/distribution/'] } },
    ],
  },
  {
    channel: 'Poki',
    formats: [
      { id: 'post', label: 'Game', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://docs.gamepush.com/docs/distribution/'], media: ['https://docs.gamepush.com/docs/distribution/'], duration: ['https://docs.gamepush.com/docs/distribution/'] } },
    ],
  },
  {
    channel: 'Newgrounds',
    formats: [
      { id: 'post', label: 'Game', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://docs.gamepush.com/docs/distribution/'], media: ['https://docs.gamepush.com/docs/distribution/'], duration: ['https://docs.gamepush.com/docs/distribution/'] } },
    ],
  },
  {
    channel: 'EpicGames',
    formats: [
      { id: 'game', label: 'Game', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED, searched: { chars: ['https://www.deskifier.com/solutions/renpy'], media: ['https://www.deskifier.com/solutions/renpy'], duration: ['https://www.deskifier.com/solutions/renpy'] } },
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
