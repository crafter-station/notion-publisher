import { assertPostMedia, POST_MEDIA_KEY, POST_MEDIA_MAX } from './post-media';

export const FIRST_COMMENT_CHANNELS = [
  'X',
  'LinkedIn',
  'Instagram',
  'Threads',
  'Bluesky',
  'YouTube',
  'Mastodon',
] as const;

export type FirstCommentChannel = (typeof FIRST_COMMENT_CHANNELS)[number];

export const FIRST_COMMENT_LIMITS: Record<FirstCommentChannel, number> = {
  X: 280,
  Bluesky: 300,
  Threads: 500,
  Mastodon: 500,
  Instagram: 2200,
  LinkedIn: 1250,
  YouTube: 10000,
};

export function supportsFirstComment(
  channelId: string,
): channelId is FirstCommentChannel {
  return (FIRST_COMMENT_CHANNELS as readonly string[]).includes(channelId);
}

export function firstCommentSettingKey(channelId: string): string {
  return `first_comment_${channelId}`;
}

export function resolveFirstComment(
  settings: Record<string, string> | undefined,
  channelId: string,
): string {
  if (!settings || !supportsFirstComment(channelId)) return '';
  const perChannel = settings[firstCommentSettingKey(channelId)]?.trim();
  if (perChannel) return perChannel;
  return (settings.first_comment || settings.firstComment || '').trim();
}

export const redditSettings = {
  reddit_title: { notion: 'Reddit Title', type: 'rich_text', max: 300 },
  reddit_subreddit: { notion: 'Reddit Subreddit', type: 'rich_text', max: 100 },
  reddit_kind: { notion: 'Reddit Post Type', type: 'select', max: 4 },
  reddit_link: { notion: 'Reddit Link URL', type: 'url', max: 2000 },
  reddit_flair: { notion: 'Reddit Flair ID', type: 'rich_text', max: 100 },
} as const;
// Local preview metadata is never projected onto unrelated Notion properties.
const previewFields: Record<string, number> = {
  first_comment: 10000,
  // #187: per-post media assignment (JSON, see lib/post-media.ts).
  [POST_MEDIA_KEY]: POST_MEDIA_MAX,
  firstComment: 10000,
  first_comment_X: 2000,
  first_comment_LinkedIn: 3000,
  first_comment_Instagram: 3000,
  first_comment_Threads: 2000,
  first_comment_Bluesky: 2000,
  first_comment_YouTube: 10000,
  first_comment_Mastodon: 2000,
  mastodon_visibility: 12,
  linkedin_author_urn: 120,
  linkedin_visibility: 16,
  threads_user_id: 80,
  threads_reply_control: 24,
  devto_tags: 300,
  postiz_variant_LinkedIn: 32,
  postiz_variant_Instagram: 32,
  tiktok_method: 20,
  tiktok_privacy: 40,
  tiktok_ai: 3,
  medium_subtitle: 250,
  medium_tags: 300,
  hashnode_tags: 300,
  hashnode_publication: 120,
  ghost_tags: 300,
  substack_subtitle: 250,
  producthunt_tagline: 120,
  producthunt_topics: 200,
  producthunt_maker_comment: 2000,
  producthunt_makers: 500,
  producthunt_launch_day: 10,
  hn_url: 2000,
  lemmy_community: 120,
  discord_channel: 120,
  slack_channel: 120,
  pinterest_board: 120,
  listmonk_list: 120,
  listmonk_preview: 300,
  gumroad_price_cents: 10,
  gumroad_tags: 500,
  github_repo: 140,
  github_tag: 128,
  event_start: 40,
  event_end: 40,
  event_location: 500,
  content_type: 16,
  destinations: 2000,
  shared_title: 300,
  shared_description: 5000,
  shared_tags: 500,
  shared_thumbnail: 500,
  dailydev_url: 500,
  dailydev_image_url: 500,
  game_platforms: 200,
  game_store_links: 1000,
  game_trailer: 500,
  game_genre: 120,
  game_release_date: 10,
  stream_start: 40,
  stream_title: 140,
  stream_category: 120,
  stream_platforms: 200,
  music_release_title: 200,
  music_artist: 200,
  music_isrc: 20,
  music_upc: 20,
  music_release_date: 10,
  podcast_episode: 10,
  launch_links: 1000,
  stream_thumbnail_url: 500,
  restream_file_id: 100,
  music_track: 200,
  music_platform_links: 1000,
  music_cover_url: 500,
};
export function parseChannelSettings(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Los campos de canal deben ser un objeto.');
  const entries = Object.entries(value);
  for (const [key, field] of entries) {
    if (
      Object.hasOwn(previewFields, key) &&
      typeof field === 'string' &&
      field.length <= previewFields[key]
    ) {
      if (key === POST_MEDIA_KEY && field) {
        try {
          assertPostMedia(field);
        } catch {
          throw new Error('Campo de canal desconocido o demasiado largo: ' + key);
        }
      }
      continue;
    }
    const spec = redditSettings[key as keyof typeof redditSettings];
    if (
      !Object.hasOwn(redditSettings, key) ||
      typeof field !== 'string' ||
      Array.from(field).length > spec.max
    )
      throw new Error('Campo de canal desconocido o demasiado largo: ' + key);
    if (key === 'reddit_kind' && !['', 'self', 'link'].includes(field))
      throw new Error('El tipo de Reddit debe ser self o link.');
    if (key === 'reddit_link' && field) {
      let url: URL;
      try {
        url = new URL(field);
      } catch {
        throw new Error('El enlace de Reddit debe ser una URL HTTP(S).');
      }
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password
      )
        throw new Error(
          'El enlace de Reddit debe ser una URL HTTP(S) sin credenciales.',
        );
    }
  }
  return Object.fromEntries(
    entries.filter(([, field]) => field !== ''),
  ) as Record<string, string>;
}
