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
  resend_email: [
    'social',
    ['Email'],
    ['RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'RESEND_AUDIENCE_ID'],
  ],
} satisfies Record<string, [string, string[], string[]]>;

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
  if (!text.trim() && !media.length) issues.push('content_required');
  if (media.length) issues.push('media_upload_required');
  function result(endpoint: string, body: object) {
    return { payload: { endpoint, ...body }, issues };
  }
  const videos = media.filter((m) => m.mime.startsWith('video/')).length;
  switch (id) {
    case 'native_x':
      if (media.length > 4 || (videos && media.length !== 1))
        issues.push('invalid_x_media');
      return result('/2/tweets', {
        text,
        ...(media.length
          ? { media: { media_ids: media.map((m) => m.id) } }
          : {}),
      });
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
      });
    }
    case 'native_mastodon': {
      const visibility = settings.mastodon_visibility || 'private';
      if (!['public', 'unlisted', 'private', 'direct'].includes(visibility))
        issues.push('invalid_visibility');
      if (media.length > 4 || (videos && media.length !== 1))
        issues.push('invalid_mastodon_media');
      return result('/api/v1/statuses', {
        status: text,
        visibility,
        media_ids: media.map((m) => m.id),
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
