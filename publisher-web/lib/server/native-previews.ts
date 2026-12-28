import {
  analyzeHackerNewsTitle,
  isValidHttpUrl,
} from '../caption-validator';
import { resolveFirstComment } from '../channel-settings';
import type { MediaItem } from '../media-preflight';

// Only public request structures belong here. Account credentials, upload URLs
// and recipient lists are intentionally absent from persisted previews.
export const nativeRoutes = {
  native_x: ['social', ['X'], ['X_USER_ACCESS_TOKEN']],
  native_telegram: [
    'social',
    ['Telegram'],
    ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'],
  ],
  native_bluesky: [
    'social',
    ['Bluesky'],
    ['BLUESKY_IDENTIFIER', 'BLUESKY_APP_PASSWORD'],
  ],
  native_mastodon: [
    'social',
    ['Mastodon'],
    ['MASTODON_BASE_URL', 'MASTODON_ACCESS_TOKEN'],
  ],
  native_devto: ['social', ['Devto'], ['DEVTO_API_KEY']],
  native_hashnode: [
    'social',
    ['Hashnode'],
    ['HASHNODE_TOKEN', 'HASHNODE_PUBLICATION_ID'],
  ],
  native_medium: [
    'social',
    ['Medium'],
    ['MEDIUM_INTEGRATION_TOKEN', 'MEDIUM_AUTHOR_ID'],
  ],
  native_ghost: [
    'social',
    ['Ghost'],
    ['GHOST_ADMIN_URL', 'GHOST_ADMIN_API_KEY'],
  ],
  native_substack: [
    'social',
    ['Substack'],
    ['SUBSTACK_PUBLICATION_URL', 'SUBSTACK_SESSION_TOKEN'],
  ],
  native_producthunt: [
    'products',
    ['ProductHunt'],
    ['PRODUCTHUNT_DEVELOPER_TOKEN'],
  ],
  native_hackernews: ['social', ['HackerNews'], ['HN_USERNAME']],
  resend_email: [
    'social',
    ['Email'],
    ['RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'RESEND_AUDIENCE_ID'],
  ],
} satisfies Record<string, [string, string[], string[]]>;

function parseCommaList(raw?: string): {
  items: string[];
  hasEmptySegment: boolean;
  hasDuplicates: boolean;
} {
  if (!raw?.trim())
    return { items: [], hasEmptySegment: false, hasDuplicates: false };
  const parts = raw.split(',').map((item) => item.trim());
  const hasEmptySegment = parts.some((item) => !item);
  const items = parts.filter(Boolean);
  const normalized = items.map((item) => item.toLowerCase());
  const hasDuplicates = new Set(normalized).size !== normalized.length;
  return { items, hasEmptySegment, hasDuplicates };
}

export function nativePreview(
  id: keyof typeof nativeRoutes,
  title: string,
  text: string,
  settings: Record<string, string>,
  media: MediaItem[],
  label?: string,
) {
  const issues: string[] = [];
  const length = Array.from(text).length;
  const hasHnUrl = id === 'native_hackernews' && Boolean(settings.hn_url?.trim());
  if (!text.trim() && !media.length && !hasHnUrl)
    issues.push('content_required');
  if (media.length) issues.push('media_upload_required');
  function result(endpoint: string, body: object) {
    return { payload: { endpoint, ...body }, issues };
  }
  const videos = media.filter((m) => m.mime.startsWith('video/')).length;
  switch (id) {
    case 'native_x': {
      const firstComment = resolveFirstComment(settings, 'X');
      if (media.length > 4 || (videos && media.length !== 1))
        issues.push('invalid_x_media');
      return result('/2/tweets', {
        text,
        ...(media.length
          ? { media: { media_ids: media.map((m) => m.id) } }
          : {}),
        ...(firstComment ? { firstComment } : {}),
      });
    }
    case 'native_telegram': {
      const chat = label
        ?.replace(/^https?:\/\/t\.me\//, '@')
        .replace(/^t\.me\//, '@');
      if (chat && !/^(@[a-zA-Z0-9_]{5,32}|-?\d+)$/.test(chat))
        issues.push('invalid_chat_id');
      const chat_id = chat || '{{TELEGRAM_CHAT_ID}}';
      if (media.length > 1) issues.push('single_attachment_required');
      if (length > (media.length ? 1024 : 4096))
        issues.push('telegram_caption_too_long');
      if (media.length === 0) return result('sendMessage', { chat_id, text });
      const video = videos === 1;
      return result(video ? 'sendVideo' : 'sendPhoto', {
        chat_id,
        caption: text,
        [video ? 'video' : 'photo']: media[0].id,
      });
    }
    case 'native_bluesky': {
      const firstComment = resolveFirstComment(settings, 'Bluesky');
      if (media.length > 4) issues.push('too_many_images');
      const collection = 'app.bsky.feed.post';
      const images = media.map((m) => ({
        alt: '',
        image: { $type: 'blob', ref: null, mimeType: m.mime, size: m.bytes },
      }));
      return result('/xrpc/com.atproto.repo.createRecord', {
        repo: '{{ACCOUNT_DID}}',
        collection,
        record: {
          $type: collection,
          text,
          createdAt: new Date().toISOString(),
          ...(images.length
            ? { embed: { $type: 'app.bsky.embed.images', images } }
            : {}),
        },
        ...(firstComment ? { firstComment } : {}),
      });
    }
    case 'native_mastodon': {
      const firstComment = resolveFirstComment(settings, 'Mastodon');
      const visibility = settings.mastodon_visibility || 'private';
      if (!['public', 'unlisted', 'private', 'direct'].includes(visibility))
        issues.push('invalid_visibility');
      if (media.length > 4 || (videos && media.length !== 1))
        issues.push('invalid_mastodon_media');
      return result('/api/v1/statuses', {
        status: text,
        visibility,
        media_ids: media.map((m) => m.id),
        ...(firstComment ? { firstComment } : {}),
      });
    }
    case 'native_devto': {
      const tags = (settings.devto_tags || '')
        .split(',')
        .map((t) => t.trim().toLowerCase());
      if (!title.trim()) issues.push('title_required');
      if (
        tags.length > 4 ||
        tags.some((t) => !t) ||
        new Set(tags).size !== tags.length
      )
        issues.push('invalid_tags');
      if (media.length > 1) issues.push('single_cover_required');
      return result('/api/articles', {
        article: {
          title,
          body_markdown: text,
          published: false,
          tags,
          ...(media.length ? { main_image: null } : {}),
        },
      });
    }
    case 'native_hashnode': {
      const parsed = parseCommaList(settings.hashnode_tags);
      if (!title.trim()) issues.push('title_required');
      if (!text.trim()) issues.push('markdown_required');
      if (
        parsed.items.length > 5 ||
        parsed.hasEmptySegment ||
        parsed.hasDuplicates
      )
        issues.push('invalid_tags');
      if (media.length > 1) issues.push('single_cover_required');
      const tags = parsed.items.map((raw) => {
        const [slugPart, namePart] = raw.split(':');
        const slug = (slugPart ?? '')
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '');
        const name = (namePart ?? slugPart ?? '').trim();
        return { slug: slug || name.toLowerCase(), name };
      });
      return result('https://gql.hashnode.com', {
        operation: 'publishPost',
        query:
          'mutation PublishPost($input: PublishPostInput!) { publishPost(input: $input) { post { id url } } }',
        variables: {
          input: {
            publicationId:
              settings.hashnode_publication?.trim() ||
              '{{HASHNODE_PUBLICATION_ID}}',
            title: title.trim(),
            contentMarkdown: text,
            tags,
            draft: true,
            ...(media.length
              ? { coverImageOptions: { coverImageURL: null } }
              : {}),
          },
        },
      });
    }
    case 'native_medium': {
      const parsed = parseCommaList(settings.medium_tags);
      if (!title.trim()) issues.push('title_required');
      if (!text.trim()) issues.push('markdown_required');
      if (
        parsed.items.length > 5 ||
        parsed.hasEmptySegment ||
        parsed.hasDuplicates
      )
        issues.push('invalid_tags');
      return result('/v1/users/{{MEDIUM_AUTHOR_ID}}/posts', {
        title: title.trim(),
        contentFormat: 'markdown',
        content: text,
        tags: parsed.items,
        publishStatus: 'draft',
        ...(settings.medium_subtitle?.trim()
          ? { subtitle: settings.medium_subtitle.trim() }
          : {}),
      });
    }
    case 'native_ghost': {
      const parsed = parseCommaList(settings.ghost_tags);
      if (!title.trim()) issues.push('title_required');
      if (!text.trim()) issues.push('markdown_required');
      if (parsed.hasEmptySegment || parsed.hasDuplicates)
        issues.push('invalid_tags');
      if (media.length > 1) issues.push('single_cover_required');
      return result('/ghost/api/admin/posts/', {
        posts: [
          {
            title: title.trim(),
            status: 'draft',
            markdown: text,
            tags: parsed.items.map((name) => ({ name })),
            ...(media.length ? { feature_image: null } : {}),
          },
        ],
      });
    }
    case 'native_substack': {
      if (!title.trim() || /[\r\n]/.test(title)) issues.push('invalid_subject');
      if (!text.trim()) issues.push('newsletter_body_required');
      return result('{{SUBSTACK_PUBLICATION_URL}}/api/v1/drafts', {
        subject: title.trim(),
        subtitle: settings.substack_subtitle?.trim() || '',
        body_markdown: text,
        draft: true,
      });
    }
    case 'native_producthunt': {
      const tagline = settings.producthunt_tagline?.trim() ?? '';
      const description = text.trim();
      const topics = parseCommaList(settings.producthunt_topics);
      const makerComment = settings.producthunt_maker_comment?.trim() ?? '';
      if (!title.trim()) issues.push('title_required');
      if (!tagline) issues.push('tagline_required');
      else if (Array.from(tagline).length > 60) issues.push('tagline_too_long');
      if (!description) issues.push('description_required');
      else if (Array.from(description).length > 260)
        issues.push('description_too_long');
      if (
        topics.items.length > 3 ||
        topics.hasEmptySegment ||
        topics.hasDuplicates
      )
        issues.push('too_many_topics');
      if (Array.from(makerComment).length > 2000)
        issues.push('maker_comment_too_long');
      return result('/v2/api/graphql', {
        operation: 'createPostDraft',
        draft: true,
        name: title.trim(),
        tagline,
        description,
        topics: topics.items,
        maker_comment: makerComment || null,
        media_ids: media.map((m) => m.id),
      });
    }
    case 'native_hackernews': {
      const hn = analyzeHackerNewsTitle(title);
      const url = settings.hn_url?.trim() ?? '';
      const body = text.trim();
      if (!hn.title) issues.push('title_required');
      if (hn.tooLong) issues.push('hn_title_too_long');
      if (hn.hasExclamation) issues.push('hn_exclamation_mark');
      if (hn.hasExcessiveCaps) issues.push('hn_excessive_caps');
      if (hn.hasClickbait) issues.push('hn_clickbait_title');
      if (url && !isValidHttpUrl(url)) issues.push('invalid_hn_url');
      if (!url && !body) issues.push('hn_url_or_text_required');
      if (url && body) issues.push('hn_url_and_text_conflict');
      if (media.length) issues.push('hn_no_media_supported');
      return result('/submit', {
        username: '{{HN_USERNAME}}',
        submission_type: url ? 'url' : 'text',
        is_show_hn: hn.isShowHn,
        title: hn.title,
        ...(url ? { url } : { text: body }),
        dry_run_only: true,
      });
    }
    case 'resend_email':
      if (!title.trim() || /[\r\n]/.test(title)) issues.push('invalid_subject');
      if (!text.trim()) issues.push('email_body_required');
      // /emails is one envelope per subscriber. Never expand an audience in a preview.
      return result('/emails', {
        from: '{{RESEND_FROM_EMAIL}}',
        to: ['{{SUBSCRIBER_EMAIL}}'],
        subject: title,
        text,
        tags: [{ name: 'campaign', value: 'crafter' }],
      });
  }
}
