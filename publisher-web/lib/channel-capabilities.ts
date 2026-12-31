// Per-channel capability overlay. Limits stay in formats.ts; this file adds
// counting units, thread support, options, and scheduling with sources.
import { channelCatalog } from './channels';
import { formatsFor } from './destination-formats';
import {
  findMatrixFormat,
  formatLimitSources,
  knownLimit,
  textRulesFor,
} from './draft-limit-validation';
import { formatLimitKind, matrixFor, NO_DATA, type ChannelFormat, type FormatLimitField } from './formats';
import type { PlatformTextUnit } from './platform-text';
import { threadChannels } from './thread-content';

export const CAPABILITY_CHECKED = '2026-12-31';

export type SourceKind = 'official' | 'consensus' | 'not_found';

export type Sourced<T> = {
  value: T;
  kind: SourceKind;
  sources: string[];
  checked: string;
  note?: string;
};

export type ChannelOption = {
  id: string;
  label: string;
  kind: 'boolean' | 'enum' | 'text' | 'id';
  values?: readonly string[];
  sourced: Sourced<true>;
};

export type ChannelCapability = {
  channel: string;
  format: string;
  formatLabel: string;
  required: Sourced<string[]>;
  text: Sourced<number | null> & { unit: PlatformTextUnit };
  media: Sourced<string | null>;
  duration: Sourced<string | null>;
  threads: Sourced<boolean | null>;
  scheduling: Sourced<boolean | null>;
  options: ChannelOption[];
  matrix: ChannelFormat | undefined;
};

type Overlay = {
  unit?: PlatformTextUnit;
  threads?: Sourced<boolean | null>;
  scheduling?: Sourced<boolean | null>;
  options?: ChannelOption[];
  formatOverrides?: Record<string, Partial<Omit<Overlay, 'formatOverrides' | 'options'>> & { options?: ChannelOption[] }>;
};

function official<T>(value: T, sources: string[], note?: string): Sourced<T> {
  return { value, kind: 'official', sources, checked: CAPABILITY_CHECKED, note };
}

function notFound<T>(value: T, searched: string[], note?: string): Sourced<T> {
  return { value, kind: 'not_found', sources: searched, checked: CAPABILITY_CHECKED, note };
}

function independentKey(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'github.com' || host === 'raw.githubusercontent.com') {
      const owner = parsed.pathname.split('/').filter(Boolean)[0];
      return 'github:' + (owner ?? host);
    }
    const parts = host.split('.');
    return parts.slice(-2).join('.');
  } catch {
    return url;
  }
}

function consensus<T>(value: T, sources: string[], note?: string): Sourced<T> {
  const hosts = new Set(sources.map(independentKey));
  if (hosts.size < 3) {
    throw new Error('Consensus requires at least 3 independent sources, got ' + [...hosts].join(', '));
  }
  return { value, kind: 'consensus', sources, checked: CAPABILITY_CHECKED, note };
}

function opt(
  id: string,
  label: string,
  source: string,
  extra: { kind?: ChannelOption['kind']; values?: readonly string[]; note?: string } = {},
): ChannelOption {
  return {
    id,
    label,
    kind: extra.kind ?? (extra.values ? 'enum' : 'text'),
    values: extra.values,
    sourced: official(true, [source], extra.note),
  };
}

const X_CREATE = 'https://docs.x.com/x-api/posts/create-post';
const X_COUNT = 'https://docs.x.com/fundamentals/counting-characters';
const X_ADS_SCHEDULE = 'https://developer.x.com/en/docs/twitter-ads-api/creatives/api-reference/scheduled-tweets';
const THREADS_PUBLISH = 'https://developers.facebook.com/documentation/threads/reference/publishing';
const THREADS_POSTS = 'https://developers.facebook.com/docs/threads/posts';
const MASTODON_POST = 'https://docs.joinmastodon.org/user/posting/';
const MASTODON_SCHEDULE = 'https://docs.joinmastodon.org/methods/scheduled_statuses/';
const FB_FEED = 'https://developers.facebook.com/docs/graph-api/reference/page/feed/';
const IG_MEDIA = 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media';
const IG_PUBLISH = 'https://developers.facebook.com/docs/instagram-platform/content-publishing';
const LI_POST = 'https://www.linkedin.com/help/linkedin/answer/a528176';
const LI_SCHEDULE = 'https://www.linkedin.com/help/linkedin/answer/a1347212';
const LI_POSTS_API = 'https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api';
const BSKY_POST = 'https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/feed/post.json';
const TIKTOK_VIDEO = 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post';
const YT_VIDEOS = 'https://developers.google.com/youtube/v3/docs/videos';
const YT_SHORTS = 'https://support.google.com/youtube/answer/15424877';
const PIN_CREATE = 'https://developers.pinterest.com/docs/api/v5/pins-create';
const REDDIT_SUBMIT = 'https://www.reddit.com/dev/api#POST_api_submit';
const REDDIT_SCHEDULE = 'https://support.reddithelp.com/hc/en-us/articles/15484443169556-Scheduled-and-Recurring-Posts';
const GBP_POSTS = 'https://support.google.com/business/answer/7342763?hl=en';
const SUBSTACK_SCHEDULE = 'https://support.substack.com/hc/en-us/articles/360037870412-How-do-I-schedule-an-article-to-publish-for-a-future-date-on-Substack';
const MOLTBOOK_SKILL = 'https://www.moltbook.com/skill.md';
const SLACK_SCHEDULE = 'https://docs.slack.dev/reference/methods/chat.scheduleMessage/';
const TG_SEND = 'https://core.telegram.org/bots/api#sendmessage';
const WA_TEXT = 'https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/text-messages';
const DISCORD_MSG = 'https://docs.discord.com/developers/resources/message';
const BUFFER_LIMITS = 'https://support.buffer.com/articles/character-limits-for-each-social-network-mNDqsEV9Nf';
const TYPEFULLY_API = 'https://support.typefully.com/en/articles/8718287-typefully-api';
const POSTIZ_CREATE = 'https://docs.postiz.com/public-api/posts/create';
const POSTIZ_PLATFORMS = 'https://docs.postiz.com/general/platforms/overview';
const LATER_SCHEDULE = 'https://help.later.com/hc/en-us/articles/4406048030615-Schedule-and-Publish-Text-Posts-Without-Media-With-Later';

const overlay: Record<string, Overlay> = {
  X: {
    unit: 'X weighted characters',
    threads: official(true, [X_COUNT, X_CREATE], 'Threads are sequential posts; each post uses the same 280 weighted-character limit.'),
    scheduling: official(false, [X_CREATE], 'Organic Posts API create-post has no scheduled time. Ads API scheduled_tweets exists: ' + X_ADS_SCHEDULE),
    options: [
      opt('poll', 'Poll', X_CREATE, { kind: 'text', note: 'poll.options (2–4, 25 characters each) and duration_minutes (5–10080).' }),
      opt('reply_settings', 'Who can reply', X_CREATE, { values: ['following', 'mentionedUsers', 'subscribers', 'verified'] }),
      opt('quote_tweet_id', 'Quote post', X_CREATE, { kind: 'id' }),
      opt('for_super_followers_only', 'Super Followers audience', X_CREATE, { kind: 'boolean' }),
      opt('paid_partnership', 'Paid partnership disclosure', X_CREATE, { kind: 'boolean' }),
      opt('made_with_ai', 'Made with AI disclosure', X_CREATE, { kind: 'boolean' }),
      opt('community_id', 'Community', X_CREATE, { kind: 'id' }),
      opt('in_reply_to_tweet_id', 'Reply to', X_CREATE, { kind: 'id' }),
      opt('first_comment', 'First comment', X_CREATE, { note: 'Composer auto-plug; not a native create-post field.' }),
    ],
    formatOverrides: {
      long: { unit: 'characters' },
      article: { unit: 'characters', threads: official(false, [X_CREATE], 'Articles are a single long-form post, not a thread.') },
    },
  },
  Threads: {
    unit: 'characters',
    threads: official(true, [THREADS_POSTS, THREADS_PUBLISH], 'Replies via reply_to_id; composer treats four-newline posts as a thread.'),
    scheduling: consensus(true, [BUFFER_LIMITS, TYPEFULLY_API, POSTIZ_CREATE], 'Providers that can schedule Threads: Buffer, Typefully, Postiz. Native Threads publishing API has no scheduled_publish_time.'),
    options: [
      opt('threads_reply_control', 'Reply control', THREADS_PUBLISH, { values: ['everyone', 'accounts_you_follow', 'mentioned_only'] }),
      opt('quote_post_id', 'Quote post', THREADS_PUBLISH, { kind: 'id' }),
      opt('poll_attachment', 'Poll', THREADS_PUBLISH),
      opt('topic_tag', 'Topic', THREADS_PUBLISH),
      opt('is_spoiler_media', 'Spoiler media', THREADS_PUBLISH, { kind: 'boolean' }),
      opt('enable_reply_approvals', 'Reply approvals', THREADS_PUBLISH, { kind: 'boolean' }),
      opt('crossreshare_to_ig', 'Reshare to Instagram', THREADS_PUBLISH, { kind: 'boolean' }),
      opt('reply_to_id', 'Reply to', THREADS_PUBLISH, { kind: 'id' }),
      opt('first_comment', 'First comment', THREADS_PUBLISH, { note: 'Composer auto-plug; Threads replies use reply_to_id.' }),
    ],
  },
  Bluesky: {
    unit: 'graphemes',
    threads: official(true, [BSKY_POST], 'Reply chain via reply.root / reply.parent. Composer uses four-newline posts.'),
    scheduling: consensus(true, [BUFFER_LIMITS, TYPEFULLY_API, POSTIZ_CREATE], 'Providers that can schedule Bluesky: Buffer, Typefully, Postiz. Native app.bsky.feed.post createRecord has no scheduled time field.'),
    options: [
      opt('langs', 'Languages', BSKY_POST),
      opt('labels', 'Content labels', BSKY_POST),
      opt('reply', 'Reply', BSKY_POST, { kind: 'id' }),
      opt('embed', 'Embed', BSKY_POST),
      opt('first_comment', 'First comment', BSKY_POST, { note: 'Composer auto-plug; native replies use the reply field.' }),
    ],
  },
  Mastodon: {
    unit: 'Mastodon characters',
    threads: official(true, [MASTODON_POST], 'Replies via in_reply_to_id. Composer uses four-newline posts.'),
    scheduling: official(true, [MASTODON_SCHEDULE]),
    options: [
      opt('mastodon_visibility', 'Visibility', MASTODON_POST, { values: ['public', 'unlisted', 'private', 'direct'] }),
      opt('spoiler_text', 'Content warning', MASTODON_POST),
      opt('poll', 'Poll', MASTODON_POST),
      opt('sensitive', 'Mark media sensitive', MASTODON_POST, { kind: 'boolean' }),
      opt('language', 'Language', MASTODON_POST),
      opt('first_comment', 'First comment', MASTODON_POST, { note: 'Composer auto-plug; native replies use in_reply_to_id.' }),
    ],
  },
  LinkedIn: {
    unit: 'characters',
    threads: notFound(null, [LI_POST, LI_POSTS_API], 'No official thread/carousel-of-posts API documented on the checked pages.'),
    scheduling: official(true, [LI_SCHEDULE], 'LinkedIn Help: schedule a post 10 minutes to 3 months ahead. Providers Buffer, Typefully and Postiz also schedule LinkedIn. Community Management Posts API scheduledAt was not confirmed here.'),
    options: [
      opt('first_comment', 'First comment', LI_POST, { note: 'Composer auto-plug after the post is created.' }),
      opt('linkedin_visibility', 'Visibility', LI_POSTS_API, { values: ['PUBLIC', 'CONNECTIONS'] }),
      opt('linkedin_author_urn', 'Author URN', LI_POSTS_API, { kind: 'id' }),
    ],
  },
  Instagram: {
    unit: 'characters',
    threads: notFound(null, [IG_MEDIA, IG_PUBLISH], 'Feed, carousel, reel and story are formats, not text threads.'),
    scheduling: consensus(true, [BUFFER_LIMITS, LATER_SCHEDULE, POSTIZ_PLATFORMS], 'Providers that can schedule Instagram: Buffer, Later, Postiz. Native Instagram Graph publishing has no scheduled_publish_time. Later cannot schedule Instagram text-only posts.'),
    options: [
      opt('collaborators', 'Collaborators', IG_MEDIA),
      opt('location_id', 'Location', IG_MEDIA, { kind: 'id' }),
      opt('user_tags', 'User tags', IG_MEDIA),
      opt('thumb_offset', 'Cover frame', IG_MEDIA),
      opt('share_to_feed', 'Share reel to feed', IG_MEDIA, { kind: 'boolean' }),
      opt('first_comment', 'First comment', IG_MEDIA, { note: 'Composer auto-plug.' }),
    ],
  },
  Facebook: {
    unit: 'characters',
    threads: notFound(null, [FB_FEED], 'Page feed posts are not threads.'),
    scheduling: official(true, [FB_FEED], 'scheduled_publish_time with published=false.'),
    options: [
      opt('published', 'Publish immediately', FB_FEED, { kind: 'boolean' }),
      opt('scheduled_publish_time', 'Scheduled publish time', FB_FEED),
      opt('targeting', 'Audience targeting', FB_FEED),
    ],
  },
  TikTok: {
    unit: 'UTF-16 units',
    threads: notFound(null, [TIKTOK_VIDEO], 'Direct Post publishes one video or photo post, not a text thread.'),
    scheduling: consensus(true, [BUFFER_LIMITS, LATER_SCHEDULE, POSTIZ_PLATFORMS], 'Providers that can schedule TikTok: Buffer, Later, Postiz. Native Direct Post has no scheduled publish time. Later cannot schedule TikTok text-only posts.'),
    options: [
      opt('tiktok_privacy', 'Privacy level', TIKTOK_VIDEO, {
        values: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'],
      }),
      opt('disable_duet', 'Disable Duet', TIKTOK_VIDEO, { kind: 'boolean' }),
      opt('disable_comment', 'Disable comments', TIKTOK_VIDEO, { kind: 'boolean' }),
      opt('disable_stitch', 'Disable Stitch', TIKTOK_VIDEO, { kind: 'boolean' }),
      opt('tiktok_ai', 'AI-generated content', TIKTOK_VIDEO, { kind: 'boolean' }),
      opt('brand_content_toggle', 'Branded content', TIKTOK_VIDEO, { kind: 'boolean' }),
      opt('brand_organic_toggle', 'Brand organic toggle', TIKTOK_VIDEO, { kind: 'boolean' }),
    ],
  },
  YouTube: {
    unit: 'characters',
    threads: notFound(null, [YT_VIDEOS], 'YouTube uploads are videos, community posts or live broadcasts, not text threads.'),
    scheduling: official(true, [YT_VIDEOS], 'status.publishAt for private uploads that go public at a set time.'),
    options: [
      opt('privacyStatus', 'Privacy', YT_VIDEOS, { values: ['public', 'private', 'unlisted'] }),
      opt('selfDeclaredMadeForKids', 'Made for kids', YT_VIDEOS, { kind: 'boolean' }),
      opt('publishAt', 'Publish at', YT_VIDEOS),
      opt('shorts', 'Shorts', YT_SHORTS, { kind: 'boolean', note: 'Shorts are a format (vertical or square, up to 3 minutes), not a separate API resource.' }),
      opt('first_comment', 'First comment', YT_VIDEOS, { note: 'Composer auto-plug; not a videos.insert field.' }),
    ],
  },
  Pinterest: {
    unit: 'characters',
    threads: notFound(null, [PIN_CREATE], 'Pins are single pins, not threads.'),
    scheduling: consensus(true, [BUFFER_LIMITS, LATER_SCHEDULE, POSTIZ_PLATFORMS], 'Providers that can schedule Pinterest: Buffer, Later, Postiz. Native pins-create has no scheduled publish time. Later cannot schedule Pinterest text-only posts.'),
    options: [
      opt('pinterest_board', 'Board', PIN_CREATE, { kind: 'id', note: 'board_id is required to create a pin.' }),
      opt('link', 'Destination link', PIN_CREATE),
      opt('alt_text', 'Alt text', PIN_CREATE),
    ],
  },
  Reddit: {
    unit: 'characters',
    threads: notFound(null, [REDDIT_SUBMIT], 'api/submit creates one link or self post, not a thread.'),
    scheduling: official(true, [REDDIT_SCHEDULE], 'Reddit Help (updated 6 Oct 2026): moderators with Manage Posts & Comments can schedule and recur posts. api/submit has no scheduled time field. Providers Sprout Social and Postiz also schedule Reddit.'),
    options: [
      opt('reddit_flair', 'Flair', REDDIT_SUBMIT, { kind: 'id', note: 'flair_id / flair_text.' }),
      opt('over_18', 'NSFW', REDDIT_SUBMIT, { kind: 'boolean' }),
      opt('spoiler', 'Spoiler', REDDIT_SUBMIT, { kind: 'boolean' }),
      opt('reddit_kind', 'Post type', REDDIT_SUBMIT, { values: ['self', 'link'] }),
      opt('reddit_link', 'Link URL', REDDIT_SUBMIT),
      opt('reddit_subreddit', 'Subreddit', REDDIT_SUBMIT, { kind: 'id' }),
    ],
  },
  Slack: {
    unit: 'characters',
    threads: official(true, ['https://docs.slack.dev/reference/methods/chat.postMessage/'], 'thread_ts replies. Composer four-newline split is not Slack-native.'),
    scheduling: official(true, [SLACK_SCHEDULE]),
    options: [
      opt('slack_channel', 'Channel', 'https://docs.slack.dev/reference/methods/chat.postMessage/', { kind: 'id' }),
      opt('thread_ts', 'Thread timestamp', 'https://docs.slack.dev/reference/methods/chat.postMessage/', { kind: 'id' }),
    ],
  },
  Discord: {
    unit: 'characters',
    threads: official(true, [DISCORD_MSG], 'Message replies / threads via message_reference. Composer four-newline split is not Discord-native.'),
    scheduling: notFound(null, [DISCORD_MSG], 'Create Message has no scheduled time field.'),
    options: [
      opt('discord_channel', 'Channel', DISCORD_MSG, { kind: 'id' }),
      opt('message_reference', 'Reply to', DISCORD_MSG, { kind: 'id' }),
    ],
  },
  Telegram: {
    unit: 'characters',
    threads: notFound(null, [TG_SEND], 'sendMessage is a single message; forum topics are not composer threads.'),
    scheduling: notFound(null, [TG_SEND], 'sendMessage has no scheduled time field.'),
    options: [
      opt('disable_notification', 'Silent', TG_SEND, { kind: 'boolean' }),
      opt('protect_content', 'Protect content', TG_SEND, { kind: 'boolean' }),
    ],
  },
  WhatsApp: {
    unit: 'characters',
    threads: notFound(null, [WA_TEXT], 'Cloud API sends one message, not a thread.'),
    scheduling: notFound(null, [WA_TEXT], 'Text messages have no scheduled time field.'),
    options: [],
  },
  Farcaster: {
    unit: 'UTF-8 bytes',
    threads: notFound(null, ['https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md'], 'Casts can reply via parent; composer four-newline threads are not protocol-native.'),
    scheduling: notFound(null, ['https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md']),
    options: [],
  },
  Lemmy: {
    unit: 'UTF-16 units',
    threads: notFound(null, ['https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs']),
    scheduling: notFound(null, ['https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs']),
    options: [
      opt('lemmy_community', 'Community', 'https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs', { kind: 'id' }),
      opt('nsfw', 'NSFW', 'https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs', { kind: 'boolean' }),
    ],
  },
  Devto: {
    unit: 'UTF-8 bytes',
    threads: notFound(null, ['https://developers.forem.com/api/v1']),
    scheduling: notFound(null, ['https://developers.forem.com/api/v1']),
    options: [
      opt('devto_tags', 'Tags', 'https://developers.forem.com/api/v1', { note: 'One to four tags.' }),
    ],
  },
  Hashnode: {
    threads: notFound(null, ['https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md']),
    scheduling: notFound(null, ['https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md']),
    options: [
      opt('hashnode_tags', 'Tags', 'https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md'),
      opt('hashnode_publication', 'Publication', 'https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md', { kind: 'id' }),
    ],
  },
  Medium: {
    threads: notFound(null, ['https://github.com/Medium/medium-api-docs']),
    scheduling: notFound(null, ['https://github.com/Medium/medium-api-docs']),
    options: [
      opt('medium_subtitle', 'Subtitle', 'https://github.com/Medium/medium-api-docs'),
      opt('medium_tags', 'Tags', 'https://github.com/Medium/medium-api-docs'),
    ],
  },
  Ghost: {
    threads: notFound(null, ['https://docs.ghost.org/admin-api/posts']),
    scheduling: official(true, ['https://docs.ghost.org/admin-api/posts'], 'status=scheduled with published_at.'),
    options: [
      opt('ghost_tags', 'Tags', 'https://docs.ghost.org/admin-api/posts'),
      opt('published_at', 'Publish at', 'https://docs.ghost.org/admin-api/posts'),
    ],
  },
  Substack: {
    threads: notFound(null, ['https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor']),
    scheduling: official(true, [SUBSTACK_SCHEDULE], 'Substack Help, updated 13 May 2026: schedule articles, podcasts and video on web up to 3 months. Buffer and Typefully schedule Notes only.'),
    options: [
      opt('substack_subtitle', 'Subtitle', 'https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor'),
    ],
  },
  ProductHunt: {
    threads: notFound(null, ['https://www.producthunt.com/launch/preparing-for-launch']),
    scheduling: notFound(null, ['https://www.producthunt.com/launch/preparing-for-launch']),
    options: [
      opt('producthunt_tagline', 'Tagline', 'https://www.producthunt.com/launch/preparing-for-launch'),
      opt('producthunt_topics', 'Topics', 'https://www.producthunt.com/launch/preparing-for-launch'),
      opt('producthunt_maker_comment', 'Maker comment', 'https://www.producthunt.com/launch/preparing-for-launch'),
      opt('producthunt_launch_day', 'Launch day', 'https://www.producthunt.com/launch/preparing-for-launch'),
    ],
  },
  HackerNews: {
    threads: notFound(null, ['https://news.ycombinator.com/newsfaq.html', 'https://news.ycombinator.com/newsguidelines.html']),
    scheduling: notFound(null, ['https://news.ycombinator.com/newsfaq.html']),
    options: [
      opt('hn_url', 'URL', 'https://news.ycombinator.com/newsfaq.html'),
    ],
  },
  WordPress: {
    threads: notFound(null, ['https://developer.wordpress.org/rest-api/reference/posts/']),
    scheduling: official(true, ['https://developer.wordpress.org/rest-api/reference/posts/'], 'status=future with date/date_gmt.'),
    options: [
      opt('status', 'Status', 'https://developer.wordpress.org/rest-api/reference/posts/', { values: ['publish', 'future', 'draft', 'pending', 'private'] }),
    ],
  },
  Kit: {
    threads: notFound(null, ['https://developers.kit.com/api-reference/broadcasts/create-a-broadcast']),
    scheduling: notFound(null, ['https://developers.kit.com/api-reference/broadcasts/create-a-broadcast'], 'Broadcast send_at was not confirmed on this pass.'),
    options: [],
  },
  beehiiv: {
    threads: notFound(null, ['https://developers.beehiiv.com/api-reference/posts/create']),
    scheduling: notFound(null, ['https://developers.beehiiv.com/api-reference/posts/create']),
    options: [],
  },
  Tumblr: {
    threads: notFound(null, ['https://www.tumblr.com/docs/en/api/v2']),
    scheduling: official(true, ['https://www.tumblr.com/docs/en/api/v2'], 'state=queue or publish_on.'),
    options: [
      opt('state', 'State', 'https://www.tumblr.com/docs/en/api/v2', { values: ['published', 'draft', 'queue', 'private'] }),
    ],
  },
  VK: {
    threads: notFound(null, ['https://dev.vk.com/en/method/wall.post']),
    scheduling: official(true, ['https://dev.vk.com/en/method/wall.post'], 'publish_date Unix timestamp.'),
    options: [
      opt('publish_date', 'Publish date', 'https://dev.vk.com/en/method/wall.post'),
    ],
  },
  GoogleBusinessProfile: {
    scheduling: official(
      true,
      [GBP_POSTS],
      'Google Business Profile Help: Schedule this post. Providers Buffer, Metricool and Postiz also schedule GBP. localPosts REST scheduled time field was not confirmed here.',
    ),
  },
  Moltbook: {
    unit: 'characters',
    threads: notFound(null, [MOLTBOOK_SKILL], 'Posts API creates one post, not a thread.'),
    scheduling: notFound(null, [MOLTBOOK_SKILL, POSTIZ_PLATFORMS], 'Posts API has no scheduled time field. Postiz lists Moltbook as one source only.'),
  },
};

function searchedFrom(format: ChannelFormat | undefined): string[] {
  if (!format) return [];
  const fromLimits = [
    ...(format.searched?.chars ?? []),
    ...(format.searched?.media ?? []),
    ...(format.searched?.duration ?? []),
  ];
  if (fromLimits.length) return [...new Set(fromLimits)];
  if (format.source !== NO_DATA && format.source.startsWith('https://')) {
    return format.source.split(' and ').filter((url) => url.startsWith('https://'));
  }
  return [];
}

function sourcedMatrixField(
  format: ChannelFormat | undefined,
  field: FormatLimitField,
): Sourced<number | string | null> {
  if (!format) return notFound(null, []);
  const raw = format.limits[field];
  const sources = formatLimitSources(format, field);
  if (!knownLimit(raw)) {
    return notFound(null, format.searched?.[field] ?? searchedFrom(format));
  }
  const archived = format.archived?.[field];
  const evidence = formatLimitKind(format, field);
  const note = format.conflict?.[field] ?? archived;
  const urls = sources.length ? sources : searchedFrom(format);
  switch (evidence) {
    case 'consensus':
      return consensus(raw as number | string, urls, note);
    case 'official':
      return official(raw as number | string, urls, note);
    case 'unknown':
      return notFound(null, format.searched?.[field] ?? searchedFrom(format));
    default: {
      const exhaustive: never = evidence;
      throw new Error('Unhandled format limit kind: ' + String(exhaustive));
    }
  }
}

function requiredSourced(format: ChannelFormat | undefined): Sourced<string[]> {
  if (!format) return notFound([], []);
  const values = format.required.filter((item) => item !== NO_DATA);
  if (!format.required.length || format.required.every((item) => item === NO_DATA)) {
    return notFound([], searchedFrom(format));
  }
  const sources = format.source !== NO_DATA && format.source.startsWith('https://')
    ? format.source.split(' and ').filter((url) => url.startsWith('https://'))
    : searchedFrom(format);
  return official(values, sources);
}

function defaultUnit(channel: string, format: string): PlatformTextUnit {
  const rule = textRulesFor({ channel, format }).body;
  if (rule?.unit) return rule.unit;
  const extra = overlay[channel];
  const fromFormat = extra?.formatOverrides?.[format]?.unit;
  if (fromFormat) return fromFormat;
  if (extra?.unit) return extra.unit;
  return 'characters';
}

function defaultOverlay(channel: string, formatId: string): Overlay {
  const extra = overlay[channel] ?? {};
  const formatExtra = extra.formatOverrides?.[formatId];
  const matrix = findMatrixFormat({ channel, format: formatId });
  const searched = searchedFrom(matrix);
  return {
    unit: formatExtra?.unit ?? extra.unit ?? 'characters',
    threads: formatExtra?.threads ?? extra.threads ?? notFound(null, searched),
    scheduling: formatExtra?.scheduling ?? extra.scheduling ?? notFound(null, searched),
    options: formatExtra?.options ?? extra.options ?? [],
  };
}

export function capabilityFor(channel: string, format?: string): ChannelCapability {
  const formatId = format ?? formatsFor(channel)[0]?.id ?? 'post';
  const matrix = findMatrixFormat({ channel, format: formatId }) ?? matrixFor(channel)[0];
  const resolved = defaultOverlay(channel, formatId);
  const rule = textRulesFor({ channel, format: formatId }).body;
  const charsField = sourcedMatrixField(matrix, 'chars');
  const numeric = typeof rule?.max === 'number'
    ? rule.max
    : typeof charsField.value === 'number'
      ? charsField.value
      : null;
  const textSources = rule?.source
    ? [rule.source]
    : charsField.sources;
  const textKind: SourceKind = numeric === null
    ? 'not_found'
    : charsField.kind === 'consensus'
      ? 'consensus'
      : charsField.kind === 'not_found' && !rule?.max
        ? 'not_found'
        : 'official';
  const unit = defaultUnit(channel, formatId);
  switch (textKind) {
    case 'official':
    case 'consensus':
    case 'not_found':
      break;
    default: {
      const exhaustive: never = textKind;
      throw new Error('Unhandled source kind: ' + String(exhaustive));
    }
  }
  return {
    channel,
    format: formatId,
    formatLabel: matrix?.label ?? formatsFor(channel).find((item) => item.id === formatId)?.label ?? formatId,
    required: requiredSourced(matrix),
    text: {
      value: numeric,
      kind: numeric === null ? 'not_found' : textKind,
      sources: textSources,
      checked: matrix?.checked ?? CAPABILITY_CHECKED,
      note: charsField.note ?? rule?.note,
      unit,
    },
    media: sourcedMatrixField(matrix, 'media') as Sourced<string | null>,
    duration: sourcedMatrixField(matrix, 'duration') as Sourced<string | null>,
    threads: resolved.threads ?? notFound(null, []),
    scheduling: resolved.scheduling ?? notFound(null, []),
    options: resolved.options ?? [],
    matrix,
  };
}

export function catalogCapabilities(): ChannelCapability[] {
  return channelCatalog.flatMap((entry) => {
    const matrix = matrixFor(entry.id);
    const ids = matrix.length ? matrix.map((item) => item.id) : formatsFor(entry.id).map((item) => item.id);
    return ids.map((id) => capabilityFor(entry.id, id));
  });
}

export function supportsComposerThread(channel: string, format?: string): boolean {
  if (capabilityFor(channel, format).threads.value === true) return true;
  return threadChannels.includes(channel);
}
