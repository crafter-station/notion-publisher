import { postizIntegrations } from '../postiz-integrations';
import type { MediaItem } from '../media-preflight';

type Inventory = {
  id: string;
  name: string;
  identifier: string;
  disabled: boolean;
}[];
type Discovery =
  | { configured: false }
  | { configured: true; accounts: Inventory; failed?: number };
export async function readPostizIntegrations(
  env: Record<string, unknown>,
): Promise<Discovery> {
  const key = env.POSTIZ_API_KEY,
    raw = env.POSTIZ_BASE_URL || env.POSTIZ_API_BASE_URL;
  if (
    typeof key !== 'string' ||
    !key.trim() ||
    typeof raw !== 'string' ||
    !URL.canParse(raw)
  )
    return { configured: false };
  const url = new URL(raw);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
  )
    return { configured: false };
  const prefix = url.href.replace(/\/$/, '').replace(/\/api\/public\/v1$/, '');
  try {
    const res = await fetch(prefix + '/api/public/v1/integrations', {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(4500),
      headers: { Authorization: key, Accept: 'application/json' },
    });
    if (!res.ok) return { configured: true, accounts: [], failed: res.status };
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error();
    const accounts = rows.map(({ id, name, identifier, disabled }) => {
      if (
        [id, name, identifier].some(
          (v) => typeof v !== 'string' || !v.trim() || v.includes(key),
        ) ||
        typeof disabled !== 'boolean'
      )
        throw new Error();
      return { id, name, identifier, disabled };
    });
    return { configured: true, accounts };
  } catch {
    return { configured: true, accounts: [], failed: 502 };
  }
}

type Input = {
  channelId: string;
  integrationId?: string;
  title: string;
  text: string;
  media?: MediaItem[];
  settings?: Record<string, string>;
  date?: string;
};
// Local media references have no uploaded path. Never substitute a private URL.
export function compilePostizDryRunPayload({
  channelId,
  integrationId,
  title,
  text,
  media = [],
  settings: s = {},
  date,
}: Input) {
  const issues: string[] = [];
  const variants = postizIntegrations.filter((v) => v.channelId === channelId);
  const variant =
    variants.find((v) => v.id === s['postiz_variant_' + channelId]) ??
    (variants.length === 1 ? variants[0] : undefined);
  if (!variant) issues.push('integration_variant_required');
  if (!integrationId?.trim()) issues.push('account_required');
  if (!text.trim() && !media.length) issues.push('content_required');
  if (media.length) issues.push('postiz_upload_required');
  const settings: Record<string, unknown> = {
    __type: variant?.id === 'wrapcast' ? 'warpcast' : (variant?.id ?? null),
  };
  const videos = media.filter((m) => m.mime.startsWith('video/')).length;
  const photos =
    media.length > 0 && media.every((m) => m.mime.startsWith('image/'));
  const tags = (s.devto_tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  function required(key: string, value?: string) {
    if (!value?.trim()) issues.push(key + '_required');
    settings[key] = value?.trim() || null;
  }
  switch (channelId) {
    case 'Skool':
      issues.push('discover_only');
      break;
    case 'TikTok': {
      const method = s.tiktok_method,
        privacy = s.tiktok_privacy;
      if (!['UPLOAD', 'DIRECT_POST'].includes(method))
        issues.push('posting_method_required');
      if (
        ![
          'SELF_ONLY',
          'MUTUAL_FOLLOW_FRIENDS',
          'FOLLOWER_OF_CREATOR',
          'PUBLIC_TO_EVERYONE',
        ].includes(privacy)
      )
        issues.push('privacy_required');
      if (!(photos || (videos === 1 && media.length === 1)))
        issues.push('single_video_or_photos_required');
      if (Array.from(text).length > 2000) issues.push('caption_too_long');
      if (photos && Array.from(title).length > 90)
        issues.push('photo_title_too_long');
      Object.assign(settings, {
        content_posting_method: method || null,
        comment: false,
        duet: false,
        stitch: false,
        brand_content_toggle: false,
        brand_organic_toggle: false,
        video_made_with_ai: s.tiktok_ai === 'yes',
        autoAddMusic: 'no',
        privacy_level: privacy || null,
        ...(photos ? { title } : {}),
      });
      break;
    }
    case 'Devto':
      if (
        !tags.length ||
        tags.length > 4 ||
        s.devto_tags?.split(',').some((t) => !t.trim())
      )
        issues.push('invalid_tags');
      if (!text.trim()) issues.push('markdown_required');
      settings.tags = tags.map((value) => ({ value, label: value }));
      required('title', title);
      break;
    case 'Dribbble':
      required('title', title);
      if (!photos) issues.push('image_required');
      break;
    case 'Medium':
      required('title', title);
      required('subtitle', s.medium_subtitle);
      break;
    case 'WordPress':
      required('title', title);
      settings.type = 'post';
      break;
    case 'Hashnode': {
      required('title', title);
      required('publicationId', s.hashnode_publication);
      const labels = (s.hashnode_tags ?? '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);
      if (!labels.length) issues.push('tags_required');
      settings.tags = labels.map((tag) => {
        const [value, label] = tag.split(':');
        if (!value || !label) issues.push('tag_id_and_label_required');
        return { value, label };
      });
      break;
    }
    case 'Reddit':
    case 'Lemmy': {
      const community = (
        channelId === 'Reddit' ? s.reddit_subreddit : s.lemmy_community
      )?.replace(/^r\//, '');
      const headline = channelId === 'Reddit' ? s.reddit_title || title : title;
      if (!community || !headline.trim())
        issues.push('community_and_title_required');
      settings.subreddit = [
        {
          value: {
            subreddit: community,
            title: headline,
            ...(channelId === 'Reddit'
              ? { flair: s.reddit_flair, url: s.reddit_link }
              : { id: community }),
          },
        },
      ];
      break;
    }
    case 'Slack':
    case 'Discord':
      required('channel', s[channelId.toLowerCase() + '_channel']);
      break;
    case 'YouTube':
      required('title', title);
      settings.type = 'private';
      if (videos !== 1 || media.length !== 1)
        issues.push('single_video_required');
      break;
    case 'Instagram':
      settings.post_type = 'post';
      if (!media.length) issues.push('media_required');
      break;
    case 'Pinterest':
      required('board', s.pinterest_board);
      if (!media.length) issues.push('media_required');
      break;
    case 'Twitch':
      settings.messageType = 'message';
      break;
    case 'Listmonk':
      required('subject', title);
      required('list', s.listmonk_list);
      required('preview', s.listmonk_preview);
      break;
    case 'X':
      settings.who_can_reply_post = 'everyone';
      break;
  }
  const blocks = ['X', 'Threads', 'Mastodon', 'Bluesky'].includes(channelId)
    ? text.split(/\n{4}/)
    : [text];
  if (blocks.length > 1 && blocks.some((b) => !b.trim()))
    issues.push('empty_thread_post');
  const value = blocks.map((content, i) => ({
    content,
    image: i ? [] : media.map((m) => ({ id: m.id, path: null })),
  }));
  const payload = {
    type: 'draft' as const,
    date: date ?? new Date().toISOString(),
    shortLink: false,
    tags: [],
    posts:
      channelId === 'Skool' || !variants.length
        ? []
        : [{ integration: { id: integrationId ?? null }, settings, value }],
  };
  return { payload, issues };
}
