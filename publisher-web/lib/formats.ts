// Runs 29 to 35: per-channel format matrix. Limits come only from official sources checked on 2026-12-30.
// Unknown limits are 'no hallado'. Composer formats stay in lib/destination-formats.ts; this file documents them.
import { formatsFor } from './destination-formats';

export const NO_DATA = 'no hallado';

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
  /** Official source for an individual limit when it differs from the format source. */
  limitSources?: Partial<Record<'chars' | 'media' | 'duration', string>>;
  /** Additional source for information in the note. */
  noteSource?: string;
  /** Limits documented only by an archived official source. */
  archived?: Partial<Record<'chars' | 'media' | 'duration', string>>;
  /** Current official pages checked for an archived limit. */
  archiveSearches?: string[];
  /** Official pages searched when no value was found. */
  searched?: Partial<Record<'chars' | 'media' | 'duration', string[]>>;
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
      { id: 'short', label: 'Short', required: ['vertical or square video', 'title'], limits: { chars: 'Title 100 characters', duration: 'Up to 3 minutes' }, source: YT_SHORTS, checked: CHECKED, limitSources: { chars: 'https://support.google.com/youtube/answer/10059070?hl=en' }, searched: { media: ['https://support.google.com/youtube/answer/71673?hl=en', 'https://support.google.com/youtube/answer/7124474?hl=en', 'https://support.google.com/youtube/answer/2907883?hl=en', 'https://support.google.com/youtube/answer/10059070?hl=en', 'https://support.google.com/youtube/answer/12779649?hl=en', 'https://support.google.com/youtube/answer/1722171?hl=en'] } },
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
      { id: 'post', label: 'Page post', required: ['text or media'], limits: { chars: NO_DATA, media: 'Photo file up to 10 MB (Page Photos API)' }, source: 'https://developers.facebook.com/docs/graph-api/reference/page/photos/', limitSources: { media: 'https://developers.facebook.com/docs/graph-api/reference/page/photos/' }, checked: CHECKED, searched: { chars: ['https://developers.facebook.com/documentation/pages-api/posts', 'https://www.facebook.com/business/help/1231615505304698', 'https://developers.facebook.com/docs/graph-api/reference/page/feed/', 'https://www.facebook.com/business/help/942827662903020', 'https://www.facebook.com/help/196388487708234', 'https://www.facebook.com/help/175534758557103'], duration: ['https://developers.facebook.com/documentation/pages-api/posts', 'https://www.facebook.com/business/help/1231615505304698', 'https://developers.facebook.com/docs/graph-api/reference/page/videos/', 'https://developers.facebook.com/docs/graph-api/reference/video/', 'https://developers.facebook.com/docs/video-api/overview/'] } },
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
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
      { id: 'note', label: 'Note', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'GoogleBusinessProfile',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Telegram',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 4096 }, source: 'https://core.telegram.org/bots/api#sendmessage', checked: CHECKED, note: 'Text is 1 to 4,096 characters after entity parsing.' },
    ],
  },
  {
    channel: 'WhatsApp',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 4096 }, source: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/text-messages', checked: CHECKED, note: 'Text message body maximum is 4,096 characters.' },
    ],
  },
  {
    channel: 'WordPress',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Ghost',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Hashnode',
    formats: [
      { id: 'article', label: 'Article', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Blogger',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Email',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Medium',
    formats: [
      { id: 'story', label: 'Story', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Discord',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 2000 }, source: 'https://docs.discord.com/developers/resources/message', checked: CHECKED, note: 'Message content is up to 2,000 characters.' },
    ],
  },
  {
    channel: 'Slack',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: 40000 }, source: 'https://docs.slack.dev/reference/methods/chat.postMessage/', checked: CHECKED, note: 'Slack truncates messages over 40,000 characters and recommends limiting text to 4,000.' },
    ],
  },
  {
    channel: 'Twitch',
    formats: [
      { id: 'live', label: 'Live', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'LumaEventPage',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Eventbrite',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'GumroadStorefront',
    formats: [
      { id: 'product', label: 'Product', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'GitHubReleases',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Skool',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Spotify',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'AppleMusic',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'YouTubeMusic',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'AmazonMusic',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Tidal',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Deezer',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Pandora',
    formats: [
      { id: 'post', label: 'Music release', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Tumblr',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'VK',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'MeWe',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Lemmy',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Whop',
    formats: [
      { id: 'product', label: 'Product', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Farcaster',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: 'https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md', checked: CHECKED, note: 'Protocol limit is 1,024 UTF-8 bytes for cast text; no character limit is stated.' },
    ],
  },
  {
    channel: 'Nostr',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Kick',
    formats: [
      { id: 'live', label: 'Live', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Dribbble',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Listmonk',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'ProductHunt',
    formats: [
      { id: 'launch', label: 'Launch', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Quora',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'HackerNews',
    formats: [
      { id: 'submission', label: 'Submission', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'LemonSqueezy',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'itchio',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Steam',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'IndieHackers',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'Kit',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
    ],
  },
  {
    channel: 'beehiiv',
    formats: [
      { id: 'post', label: 'Post', required: [NO_DATA], limits: { chars: NO_DATA }, source: NO_DATA, checked: CHECKED },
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
