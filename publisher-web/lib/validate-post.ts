import { capabilityFor, supportsComposerThread, type ChannelCapability } from './channel-capabilities';
import { validateChannelCaption } from './caption-validator';
import { FIRST_COMMENT_LIMITS, resolveFirstComment, supportsFirstComment } from './channel-settings';
import { formatsFor, type DestinationSelection } from './destination-formats';
import { bodyRuleFor, countText, textRulesFor } from './draft-limit-validation';
import { mediaKind, validateDraftMedia, type DraftMedia } from './draft-media-validation';
import { NO_DATA } from './formats';
import { countPlatformText } from './platform-text';
import { threadPosts } from './thread-content';

export type PostInput = {
  body: string;
  title?: string;
  format?: string;
  settings?: Record<string, string>;
  media?: DraftMedia[];
  tags?: string[];
  firstComment?: string;
  url?: string;
  tagline?: string;
  subtitle?: string;
  connectorId?: string;
};

export type ValidationIssue = {
  code: string;
  message: string;
  severity: 'error' | 'warning';
  field?: string;
};

export type ValidationResult = {
  channelId: string;
  format: string;
  capability: ChannelCapability;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  blocking: boolean;
};

function destinationOf(post: PostInput, channel: string | DestinationSelection): DestinationSelection {
  if (typeof channel !== 'string') return channel;
  return { channel, format: post.format ?? formatsFor(channel)[0]?.id ?? 'post' };
}

function issue(code: string, message: string, severity: 'error' | 'warning', field?: string): ValidationIssue {
  return { code, message, severity, field };
}

function hasKind(media: DraftMedia[] | undefined, kind: 'image' | 'gif' | 'video' | 'document'): boolean {
  return (media ?? []).some((item) => mediaKind(item.mime) === kind);
}

function imageOrVideoCount(media: DraftMedia[] | undefined): number {
  return (media ?? []).filter((item) => {
    const kind = mediaKind(item.mime);
    return kind === 'image' || kind === 'gif' || kind === 'video';
  }).length;
}

function resolveTitle(post: PostInput, dest: DestinationSelection): string {
  const settings = post.settings ?? {};
  if (dest.channel === 'Reddit' && settings.reddit_title?.trim()) return settings.reddit_title;
  const usesTitle = formatsFor(dest.channel).find((item) => item.id === dest.format)?.uses.includes('title');
  if (usesTitle && settings.shared_title?.trim()) return settings.shared_title;
  return post.title ?? '';
}

function resolveTags(post: PostInput, dest: DestinationSelection): string[] {
  if (post.tags?.length) return post.tags;
  const settings = post.settings ?? {};
  const raw =
    dest.channel === 'Devto' ? settings.devto_tags
      : dest.channel === 'Hashnode' ? settings.hashnode_tags
        : dest.channel === 'Medium' ? settings.medium_tags
          : dest.channel === 'Ghost' ? settings.ghost_tags
            : dest.channel === 'ProductHunt' ? settings.producthunt_topics
              : settings.shared_tags;
  if (!raw?.trim()) return [];
  return raw.split(/[,\s]+/).map((item) => item.trim()).filter(Boolean);
}

function requiredErrors(post: PostInput, dest: DestinationSelection, cap: ChannelCapability): ValidationIssue[] {
  if (cap.required.kind === 'not_found') return [];
  const body = post.body ?? '';
  const media = post.media ?? [];
  const settings = post.settings ?? {};
  const title = resolveTitle(post, dest);
  const out: ValidationIssue[] = [];
  for (const raw of cap.required.value) {
    const req = raw.trim().toLowerCase();
    if (!req || req === NO_DATA) continue;
    if (req === 'text or media' || req === 'text or embed') {
      if (!body.trim() && !media.length) {
        out.push(issue('required_content', 'Add text or attach media.', 'error', 'body'));
      }
      continue;
    }
    if (req === 'text or link') {
      const link = post.url?.trim() || settings.dailydev_url?.trim();
      if (!body.trim() && !link) {
        out.push(issue('required_content', 'Add text or a link.', 'error', 'body'));
      }
      continue;
    }
    if (req === 'text') {
      if (!body.trim()) out.push(issue('required_text', 'Add text.', 'error', 'body'));
      continue;
    }
    if (req === 'title' || req === 'product name' || req === 'body_markdown') {
      if (req === 'body_markdown' && !body.trim()) {
        out.push(issue('required_body', 'Add a Markdown body.', 'error', 'body'));
      } else if (req !== 'body_markdown' && !title.trim()) {
        out.push(issue('required_title', 'Provide a title.', 'error', 'title'));
      }
      continue;
    }
    if (req === 'body') {
      if (!body.trim()) out.push(issue('required_body', 'Add a body.', 'error', 'body'));
      continue;
    }
    if (req === 'subreddit') {
      const sub = (settings.reddit_subreddit ?? '').trim().replace(/^\/?r\//i, '');
      if (!/^\w+$/.test(sub)) out.push(issue('required_subreddit', 'Choose a valid subreddit.', 'error', 'reddit_subreddit'));
      continue;
    }
    if (req === 'board') {
      if (!settings.pinterest_board?.trim()) {
        out.push(issue('required_board', 'Choose a Pinterest board.', 'error', 'pinterest_board'));
      }
      continue;
    }
    if (req === 'video' || req === 'vertical or square video') {
      if (!hasKind(media, 'video')) {
        out.push(issue('required_video', 'Attach a video.', 'error', 'media'));
      } else if (req === 'vertical or square video') {
        const video = media.find((item) => mediaKind(item.mime) === 'video');
        if (video && video.width && video.height && video.width > video.height) {
          out.push(issue('shorts_aspect', 'YouTube Shorts need a vertical or square video.', 'error', 'media'));
        }
      }
      continue;
    }
    if (req === 'image or video') {
      if (!imageOrVideoCount(media)) {
        out.push(issue('required_media', 'Attach an image or video.', 'error', 'media'));
      }
      continue;
    }
    if (req === '2 or more images or videos') {
      if (imageOrVideoCount(media) < 2) {
        out.push(issue('required_carousel', 'Attach at least two images or videos.', 'error', 'media'));
      }
      continue;
    }
    if (req === '1 or more images') {
      if (!hasKind(media, 'image') && !hasKind(media, 'gif')) {
        out.push(issue('required_images', 'Attach at least one image.', 'error', 'media'));
      }
      continue;
    }
    if (req === '2 or more posts') {
      const parts = threadPosts(body).filter((part) => part.trim());
      if (parts.length < 2) {
        out.push(issue('required_thread', 'A thread needs two or more posts.', 'error', 'body'));
      }
      continue;
    }
    if (req === 'document file') {
      if (!hasKind(media, 'document')) {
        out.push(issue('required_document', 'Attach a document file.', 'error', 'media'));
      }
      continue;
    }
    if (req.includes('cover')) {
      if (!settings.shared_thumbnail?.trim() && !hasKind(media, 'image')) {
        out.push(issue('required_cover', 'Add cover art.', 'error', 'media'));
      }
    }
  }
  return out;
}

function textLimitErrors(post: PostInput, dest: DestinationSelection, cap: ChannelCapability): ValidationIssue[] {
  const media = post.media ?? [];
  const rule = bodyRuleFor(dest, media.length > 0, media.map((item) => item.mime));
  const max = rule?.max ?? cap.text.value;
  if (!max || (cap.text.kind === 'not_found' && !rule?.max)) return [];
  const unit = rule?.unit ?? cap.text.unit;
  const body = post.body ?? '';
  const parts = supportsComposerThread(dest.channel, dest.format) ? threadPosts(body) : [body];
  const out: ValidationIssue[] = [];
  if (parts.length > 1 && parts.some((part) => !part.trim())) {
    out.push(issue('empty_thread_post', 'Remove empty thread posts.', 'error', 'body'));
  }
  parts.forEach((part, index) => {
    const count = rule ? countText(part, rule) : countPlatformText(part, unit);
    if (count > max) {
      const prefix = parts.length > 1 ? 'Post ' + (index + 1) + ': ' : '';
      const severity = cap.text.kind === 'consensus' ? 'warning' : 'error';
      out.push(issue(
        'text_limit',
        prefix + count.toLocaleString('en-US') + ' / ' + max.toLocaleString('en-US') + ' ' + unit + '. Exceeds the limit.',
        severity,
        'body',
      ));
    }
  });
  const rules = textRulesFor(dest);
  if (rules.title) {
    const title = resolveTitle(post, dest);
    const count = countText(title, rules.title);
    if (title.trim() && count > rules.title.max) {
      out.push(issue(
        'title_limit',
        (rules.title.label ?? 'Title') + ': ' + count + ' / ' + rules.title.max + '. Exceeds the limit.',
        'error',
        'title',
      ));
    }
  }
  if (rules.tagline) {
    const tagline = post.tagline ?? post.settings?.producthunt_tagline ?? '';
    const count = countText(tagline, rules.tagline);
    if (tagline.trim() && count > rules.tagline.max) {
      out.push(issue('tagline_limit', 'Tagline: ' + count + ' / ' + rules.tagline.max + '. Exceeds the limit.', 'error', 'tagline'));
    }
  }
  if (rules.description && (post.settings?.shared_description || dest.channel === 'YouTube' || dest.channel === 'Pinterest')) {
    const description = post.settings?.shared_description ?? (rules.description && dest.channel === 'Pinterest' ? body : '');
    if (description) {
      const count = countText(description, rules.description);
      if (count > rules.description.max) {
        out.push(issue(
          'description_limit',
          'Description: ' + count + ' / ' + rules.description.max + '. Exceeds the limit.',
          'error',
          'description',
        ));
      }
    }
  }
  return out;
}

function optionErrors(post: PostInput, cap: ChannelCapability): ValidationIssue[] {
  const settings = post.settings ?? {};
  const out: ValidationIssue[] = [];
  for (const option of cap.options) {
    if (option.kind !== 'enum' || !option.values?.length) continue;
    const value = settings[option.id]?.trim();
    if (!value) continue;
    if (!option.values.includes(value)) {
      out.push(issue(
        'invalid_option',
        option.label + ' must be one of: ' + option.values.join(', ') + '.',
        'error',
        option.id,
      ));
    }
  }
  return out;
}

function mediaErrors(dest: DestinationSelection, media: DraftMedia[]): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  for (const check of validateDraftMedia(dest, media)) {
    if (check.status !== 'warning') continue;
    if (/Exceeds|Shorter than the minimum|not a combination|must be/.test(check.message)) {
      out.push(issue(check.id, check.message, 'error', 'media'));
    }
  }
  return out;
}

export function validate(post: PostInput, channel: string | DestinationSelection): ValidationResult {
  const dest = destinationOf(post, channel);
  const cap = capabilityFor(dest.channel, dest.format);
  const settings = post.settings ?? {};
  const firstComment = post.firstComment ?? resolveFirstComment(settings, dest.channel);
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  errors.push(...requiredErrors(post, dest, cap));
  for (const item of textLimitErrors(post, dest, cap)) {
    if (item.severity === 'warning') warnings.push(item);
    else errors.push(item);
  }
  errors.push(...optionErrors(post, cap));
  errors.push(...mediaErrors(dest, post.media ?? []));

  const caption = validateChannelCaption(dest.channel, post.body ?? '', {
    title: resolveTitle(post, dest),
    subreddit: settings.reddit_subreddit,
    tags: resolveTags(post, dest),
    connectorId: post.connectorId,
    tagline: post.tagline ?? settings.producthunt_tagline,
    subtitle: post.subtitle ?? settings.medium_subtitle ?? settings.substack_subtitle,
    url: post.url ?? settings.hn_url ?? settings.reddit_link ?? settings.dailydev_url,
    firstComment,
    format: dest.format,
  });
  for (const message of caption.errors) {
    if (/Shorten (each post|the Postiz TikTok caption)/.test(message)) continue;
    const lengthIssue = /shorten|character/i.test(message);
    if (lengthIssue && cap.text.kind === 'consensus') {
      warnings.push(issue('caption', message, 'warning'));
      continue;
    }
    if (lengthIssue && errors.some((item) => item.code === 'text_limit')) continue;
    if (!errors.some((item) => item.message === message)) {
      errors.push(issue('caption', message, 'error'));
    }
  }
  for (const message of caption.warnings) {
    warnings.push(issue('caption', message, 'warning'));
  }
  if (firstComment && supportsFirstComment(dest.channel)) {
    const max = FIRST_COMMENT_LIMITS[dest.channel];
    if (countPlatformText(firstComment, cap.text.unit) > max) {
      const message = 'Shorten the first comment to ' + max + ' characters or fewer.';
      if (!errors.some((item) => item.message === message)) {
        errors.push(issue('first_comment_limit', message, 'error', 'first_comment'));
      }
    }
  }

  const unique = errors.filter((item, index) => errors.findIndex((other) => other.code === item.code && other.message === item.message) === index);
  return {
    channelId: dest.channel,
    format: dest.format,
    capability: cap,
    errors: unique,
    warnings,
    blocking: unique.length > 0,
  };
}

export function validationByChannel(
  destinations: DestinationSelection[],
  postFor: (channel: string, format: string) => PostInput,
): Record<string, ValidationResult> {
  return Object.fromEntries(
    destinations.map((dest) => [dest.channel, validate(postFor(dest.channel, dest.format), dest)]),
  );
}
