import {
  analyzeHackerNewsTitle,
  isValidHttpUrl,
} from '../caption-validator';
import { resolveFirstComment } from '../channel-settings';
import { threadPosts } from '../thread-content';
import { env } from 'cloudflare:workers';
import { quoraAnswerText } from '../quora-answer';
import type { MediaItem } from '../media-preflight';

// Only public request structures belong here. Account credentials, upload URLs
// and recipient lists are intentionally absent from persisted previews.
export const nativeRoutes = {
  native_x: ['social', ['X'], ['X_USER_ACCESS_TOKEN']],
  native_linkedin: [
    'social',
    ['LinkedIn'],
    ['LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_AUTHOR_URN'],
  ],
  native_threads: [
    'social',
    ['Threads'],
    ['THREADS_ACCESS_TOKEN', 'THREADS_USER_ID'],
  ],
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
  // Run 23: daily.dev Public API, dry-run only. DAILY_DEV_SQUAD_ID is optional.
  native_dailydev: ['social', ['dailydev'], ['DAILY_DEV_TOKEN']],
  // Run 23: Quora has no publishing API. Manual copy-ready handoff, dry-run only.
  manual_quora: ['social', ['Quora'], []],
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
    case 'native_linkedin': {
      const firstComment = resolveFirstComment(settings, 'LinkedIn');
      const author =
        settings.linkedin_author_urn?.trim() ||
        label?.trim() ||
        '{{LINKEDIN_AUTHOR_URN}}';
      const isPlaceholderAuthor = author === '{{LINKEDIN_AUTHOR_URN}}';
      if (
        !isPlaceholderAuthor &&
        !/^urn:li:(person|organization):[A-Za-z0-9_-]+$/.test(author)
      ) {
        issues.push('invalid_linkedin_author_urn');
      }
      const visibility = (
        settings.linkedin_visibility?.trim() || 'PUBLIC'
      ).toUpperCase();
      if (!['PUBLIC', 'CONNECTIONS'].includes(visibility)) {
        issues.push('invalid_visibility');
      }
      if (length > 3000) issues.push('linkedin_commentary_too_long');
      if (videos > 1 || (videos > 0 && media.length > 1) || media.length > 20) {
        issues.push('invalid_linkedin_media');
      }
      let content: Record<string, unknown> | undefined;
      if (media.length === 1) {
        content = {
          media: {
            id:
              videos === 1
                ? 'urn:li:video:{{UPLOADED_' + media[0].id + '}}'
                : 'urn:li:image:{{UPLOADED_' + media[0].id + '}}',
            ...(title.trim() ? { title: title.trim() } : {}),
          },
        };
      } else if (media.length > 1 && videos === 0 && media.length <= 20) {
        content = {
          multiImage: {
            images: media.map((m) => ({
              id: 'urn:li:image:{{UPLOADED_' + m.id + '}}',
              altText: '',
            })),
          },
        };
      }
      return result('/rest/posts', {
        method: 'POST',
        headers: {
          'LinkedIn-Version': '202501',
          'X-Restli-Protocol-Version': '2.0.0',
        },
        author,
        commentary: text,
        visibility,
        distribution: {
          feedDistribution: 'MAIN_FEED',
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        lifecycleState: 'PUBLISHED',
        isReshareDisabledByAuthor: false,
        ...(content ? { content } : {}),
        ...(firstComment
          ? {
              firstComment,
              firstCommentRequest: {
                method: 'POST',
                endpoint: '/rest/socialActions/{{POST_URN}}/comments',
                body: {
                  actor: author,
                  message: { text: firstComment },
                },
              },
            }
          : {}),
      });
    }
    case 'native_threads': {
      const firstComment = resolveFirstComment(settings, 'Threads');
      const userId =
        settings.threads_user_id?.trim() ||
        label?.trim() ||
        '{{THREADS_USER_ID}}';
      const isPlaceholderUser = userId === '{{THREADS_USER_ID}}';
      if (!isPlaceholderUser && !/^[A-Za-z0-9_.-]+$/.test(userId)) {
        issues.push('invalid_threads_user_id');
      }
      const replyControl =
        settings.threads_reply_control?.trim() || 'everyone';
      if (
        !['everyone', 'accounts_you_follow', 'mentioned_only'].includes(
          replyControl,
        )
      ) {
        issues.push('invalid_reply_control');
      }
      const posts = threadPosts(text);
      if (posts.length > 1 && posts.some((p) => !p.trim())) {
        issues.push('empty_thread_post');
      }
      if (posts.some((p) => Array.from(p).length > 500)) {
        issues.push('threads_post_too_long');
      }
      if (media.length > 20) {
        issues.push('invalid_threads_media');
      }
      const createEndpoint = '/v1.0/' + userId + '/threads';
      const publishEndpoint = '/v1.0/' + userId + '/threads_publish';
      const steps: {
        step: number;
        action: 'create_carousel_item' | 'create_container' | 'publish_container';
        method: 'POST';
        endpoint: string;
        body: Record<string, unknown>;
      }[] = [];
      let stepNum = 1;

      const rootText = posts[0] ?? '';
      if (media.length >= 2 && media.length <= 20) {
        const childRefs: string[] = [];
        for (let idx = 0; idx < media.length; idx++) {
          const item = media[idx];
          const isVideo = item.mime.startsWith('video/');
          const childRef = '{{CAROUSEL_ITEM_' + (idx + 1) + '}}';
          childRefs.push(childRef);
          steps.push({
            step: stepNum++,
            action: 'create_carousel_item',
            method: 'POST',
            endpoint: createEndpoint,
            body: {
              media_type: isVideo ? 'VIDEO' : 'IMAGE',
              [isVideo ? 'video_url' : 'image_url']:
                '{{UPLOADED_MEDIA_' + item.id + '}}',
              is_carousel_item: true,
            },
          });
        }
        steps.push({
          step: stepNum++,
          action: 'create_container',
          method: 'POST',
          endpoint: createEndpoint,
          body: {
            media_type: 'CAROUSEL',
            children: childRefs,
            text: rootText,
            reply_control: replyControl,
          },
        });
      } else if (media.length === 1) {
        const item = media[0];
        const isVideo = item.mime.startsWith('video/');
        steps.push({
          step: stepNum++,
          action: 'create_container',
          method: 'POST',
          endpoint: createEndpoint,
          body: {
            media_type: isVideo ? 'VIDEO' : 'IMAGE',
            [isVideo ? 'video_url' : 'image_url']:
              '{{UPLOADED_MEDIA_' + item.id + '}}',
            text: rootText,
            reply_control: replyControl,
          },
        });
      } else {
        steps.push({
          step: stepNum++,
          action: 'create_container',
          method: 'POST',
          endpoint: createEndpoint,
          body: {
            media_type: 'TEXT',
            text: rootText,
            reply_control: replyControl,
          },
        });
      }
      steps.push({
        step: stepNum++,
        action: 'publish_container',
        method: 'POST',
        endpoint: publishEndpoint,
        body: {
          creation_id: '{{THREAD_CONTAINER_1}}',
        },
      });

      for (let i = 1; i < posts.length; i++) {
        steps.push({
          step: stepNum++,
          action: 'create_container',
          method: 'POST',
          endpoint: createEndpoint,
          body: {
            media_type: 'TEXT',
            text: posts[i],
            reply_to_id: '{{THREAD_PUBLISHED_' + i + '}}',
            reply_control: replyControl,
          },
        });
        steps.push({
          step: stepNum++,
          action: 'publish_container',
          method: 'POST',
          endpoint: publishEndpoint,
          body: {
            creation_id: '{{THREAD_CONTAINER_' + (i + 1) + '}}',
          },
        });
      }

      if (firstComment) {
        steps.push({
          step: stepNum++,
          action: 'create_container',
          method: 'POST',
          endpoint: createEndpoint,
          body: {
            media_type: 'TEXT',
            text: firstComment,
            reply_to_id: '{{THREAD_PUBLISHED_' + posts.length + '}}',
            reply_control: replyControl,
          },
        });
        steps.push({
          step: stepNum++,
          action: 'publish_container',
          method: 'POST',
          endpoint: publishEndpoint,
          body: {
            creation_id: '{{THREAD_FIRST_COMMENT_CONTAINER}}',
          },
        });
      }

      return result(createEndpoint, {
        publishEndpoint,
        userId,
        replyControl,
        isThread: posts.length > 1,
        postCount: posts.length,
        steps,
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
      // Product launch route: official Product Hunt MCP (Bring your own MCP preset).
      // Dry-run only mirrors start_launch, update_launch and schedule_launch fields.
      // Write tools are never called. The MCP does not post comments, reply or vote.
      const tagline = settings.producthunt_tagline?.trim() ?? '';
      const description = text.trim();
      const topics = parseCommaList(settings.producthunt_topics);
      const makerComment = settings.producthunt_maker_comment?.trim() ?? '';
      const makers = parseCommaList(settings.producthunt_makers);
      const launchDay = settings.producthunt_launch_day?.trim() ?? '';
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
      if (makers.hasEmptySegment || makers.hasDuplicates)
        issues.push('invalid_makers');
      if (launchDay && !/^\d{4}-\d{2}-\d{2}$/.test(launchDay))
        issues.push('invalid_launch_day');
      const images = media.filter((m) => m.mime.startsWith('image/'));
      const thumbnail = images[0]?.id ?? null;
      const gallery = images.slice(thumbnail ? 1 : 0).map((m) => m.id);
      const launchFields = {
        name: title.trim(),
        tagline,
        description,
        topics: topics.items,
        thumbnail,
        gallery,
        makers: makers.items,
      };
      return result('mcp:producthunt', {
        operation: 'mcp_launch_dry_run',
        route: 'bring_your_own_mcp',
        preset: 'product_hunt_official_mcp',
        draft: true,
        dryRun: true,
        liveAllowed: false,
        writeToolsCalled: false,
        ...launchFields,
        launch_day: launchDay || null,
        maker_comment: makerComment || null,
        maker_comment_route: 'manual_handoff',
        media_ids: media.map((m) => m.id),
        mcp_calls: [
          { tool: 'start_launch', arguments: launchFields, called: false },
          {
            tool: 'update_launch',
            arguments: launchFields,
            called: false,
          },
          {
            tool: 'schedule_launch',
            arguments: { launch_day: launchDay || null },
            called: false,
          },
        ],
        unsupported_by_mcp: ['comment', 'reply', 'vote'],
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
    case 'native_dailydev': {
      // Shaped to the daily.dev Public API:
      //   POST /profile/posts and POST /squads/{id}/posts
      // Link post: { url, commentary? }. Written post: { title, content?, imageUrl? }.
      // The request is only described. Nothing is sent.
      const bindings = env as unknown as Record<string, unknown>;
      const squad =
        typeof bindings.DAILY_DEV_SQUAD_ID === 'string'
          ? bindings.DAILY_DEV_SQUAD_ID.trim()
          : '';
      const bodyUrl = text.match(/https?:\/\/[^\s)]+/)?.[0] ?? '';
      const link = settings.dailydev_url?.trim() || bodyUrl;
      const image = settings.dailydev_image_url?.trim() ?? '';
      const isLink = Boolean(link);
      if (isLink && !/^https?:\/\//.test(link)) issues.push('invalid_dailydev_url');
      if (!isLink && !title.trim()) issues.push('title_required');
      if (!isLink && Array.from(title.trim()).length > 250)
        issues.push('dailydev_title_too_long');
      if (isLink && Array.from(text).length > 250)
        issues.push('dailydev_commentary_too_long');
      if (!isLink && Array.from(text).length > 20000)
        issues.push('dailydev_content_too_long');
      if (image && !/^https?:\/\//.test(image)) issues.push('invalid_dailydev_image_url');
      const postBody = isLink
        ? { url: link, ...(text.trim() ? { commentary: text.trim() } : {}) }
        : {
            title: title.trim(),
            ...(text.trim() ? { content: text } : {}),
            ...(image ? { imageUrl: image } : {}),
          };
      const endpoint = squad
        ? '/squads/' + encodeURIComponent(squad) + '/posts'
        : '/profile/posts';
      return result('https://api.daily.dev/public/v1' + endpoint, {
        method: 'POST',
        route: 'native_dry_run',
        label: 'Native · dry-run',
        target: squad ? 'squad' : 'profile',
        available_endpoints: ['POST /profile/posts', 'POST /squads/{id}/posts'],
        headers: {
          authorization: 'Bearer {{DAILY_DEV_TOKEN}}',
          'content-type': 'application/json',
        },
        body: postBody,
        post_kind: isLink ? 'link' : 'written',
        dryRun: true,
        liveAllowed: false,
        sent: false,
      });
    }
    case 'manual_quora': {
      const answer = quoraAnswerText(title, text);
      if (!answer.trim()) issues.push('content_required');
      return result('manual:quora', {
        route: 'copy_ready_handoff',
        label: 'Copy-ready handoff',
        handoff: 'manual',
        answer_markdown: answer,
        open_url: 'https://www.quora.com/',
        dryRun: true,
        liveAllowed: false,
        sent: false,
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
