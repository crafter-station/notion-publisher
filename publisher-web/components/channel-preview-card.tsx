'use client';
import { ModePreviewCover, useMediaThumbnails } from './mode-media-slot';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ArrowBigDown,
  ArrowBigUp,
  AtSign,
  BadgeCheck,
  BarChart2,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  Film,
  Globe,
  Heart,
  Image as ImageIcon,
  Link2,
  Mail,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Repeat2,
  Send,
  Share,
  Share2,
  Sparkles,
  Tag,
  ThumbsUp,
  ThumbsDown,
  ChevronUp,
} from 'lucide-react';
import {
  analyzeHackerNewsTitle,
  validateChannelCaption,
} from '../lib/caption-validator';
import { parseDestinations } from '../lib/destination-formats';
import { previewCount } from '../lib/preview-count';
import { countPlatformText } from '../lib/platform-text';
import {
  FIRST_COMMENT_LIMITS,
  firstCommentSettingKey,
  resolveFirstComment,
  supportsFirstComment,
  type FirstCommentChannel,
} from '../lib/channel-settings';
import {
  mediaProfile,
  selectMediaVariantsForChannel,
  type MediaItem,
} from '../lib/media-preflight';
import { threadPosts } from '../lib/thread-content';
import {
  channel as channelDisplayName,
  provider as providerName,
} from '../lib/channel-labels';
import { ChannelLogo } from './brand-logo';
import { getLatestBrandContext, getServerBrandContext, subscribeBrandContext } from './draft-brand-bar';
import { brandConnector, brandPreviewRouteLabel } from '../lib/destination-route';
import type { Diagnostics, Item } from './dispatch-ui';

export type ChannelPreviewMedia = MediaItem & {
  fileName?: string;
  previewUrl?: string;
  url?: string;
};

export type ChannelPreviewProps = {
  channelId: string;
  connectorId?: string;
  accountLabel?: string | null;
  brandDraftId?: string | null;
  keepConnectorRoute?: boolean;
  instanceRoute?: string | null;
  title?: string;
  body: string;
  settings?: Record<string, string>;
  media?: ChannelPreviewMedia[];
  diagnostics?: Diagnostics;
  compact?: boolean;
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function initialsFrom(label: string | null | undefined, fallback = 'CS'): string {
  const clean = (label ?? '').replace(/^[@/u]+/, '').trim();
  if (!clean) return fallback;
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function handleFrom(label: string | null | undefined, fallback = 'crafterstation'): string {
  const clean = (label ?? '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '');
  return clean || fallback;
}

function estimateReadMinutes(body: string): number {
  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;
  return Math.max(1, Math.ceil(wordCount / 220));
}

function CompactCharRing({
  count,
  max,
  label,
}: {
  count: number;
  max: number | null;
  label?: string;
}) {
  const ratio = max ? Math.min(1, count / max) : 0;
  const tone =
    max && count > max
      ? 'over'
      : max && count >= max * 0.85
        ? 'near'
        : 'ok';
  const remaining = max ? max - count : null;
  return (
    <span
      className={`op-pv-ring ${tone}`}
      title={
        max
          ? `${count} / ${max}${label ? ` ${label}` : ' characters'}`
          : `${count} characters`
      }
    >
      {max && (
        <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
          <circle
            cx="10"
            cy="10"
            r="7.5"
            fill="none"
            stroke="var(--op-line)"
            strokeWidth="2.4"
          />
          <circle
            cx="10"
            cy="10"
            r="7.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={100 * (1 - ratio)}
            transform="rotate(-90 10 10)"
          />
        </svg>
      )}
      <span className="op-pv-ring-num">
        {max && remaining !== null && remaining < 0
          ? `-${Math.abs(remaining)}`
          : max
            ? `${count}/${max}`
            : count}
      </span>
    </span>
  );
}

function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>()]+/i);
  if (!match) return null;
  return match[0].replace(/[.,!?;:]+$/, '');
}

type LinkPreviewData = {
  host: string;
  title: string | null;
  description: string | null;
  image: string | null;
  source: 'open_graph' | 'fallback';
};

const linkPreviewCache = new Map<string, Promise<LinkPreviewData | null>>();

function loadLinkPreview(url: string): Promise<LinkPreviewData | null> {
  let pending = linkPreviewCache.get(url);
  if (!pending) {
    pending = fetch('/api/v1/link-preview?url=' + encodeURIComponent(url), {
      credentials: 'same-origin',
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: unknown) => {
        const d = data as LinkPreviewData | null;
        return d && d.source === 'open_graph' ? d : null;
      })
      .catch(() => null);
    linkPreviewCache.set(url, pending);
  }
  return pending;
}

function useLinkPreview(url: string): LinkPreviewData | null {
  const [loaded, setLoaded] = useState<{
    url: string;
    data: LinkPreviewData | null;
  } | null>(null);
  useEffect(() => {
    let active = true;
    void loadLinkPreview(url).then((data) => {
      if (active) setLoaded({ url, data });
    });
    return () => {
      active = false;
    };
  }, [url]);
  return loaded && loaded.url === url ? loaded.data : null;
}

function PreviewLinkCard({
  url,
  variant = 'x',
}: {
  url: string;
  variant?: 'x' | 'linkedin' | 'threads' | 'bluesky';
}) {
  let host = url;
  let pathLabel = '';
  try {
    const parsed = new URL(url);
    host = parsed.hostname.replace(/^www\./, '');
    const cleanPath = parsed.pathname.replace(/\/$/, '');
    pathLabel = cleanPath && cleanPath !== '/' ? cleanPath.slice(0, 56) : host;
  } catch {
    host = url.slice(0, 40);
    pathLabel = host;
  }
  const preview = useLinkPreview(url);
  const showImage = Boolean(preview?.image);
  const cardHost = preview?.host || host;
  return (
    <div
      className={'op-pv-link-card op-pv-link-card-' + variant}
      data-link-card-preview="true"
      data-link-card-source={preview ? 'open_graph' : 'fallback'}
    >
      <div
        className={'op-pv-link-card-thumb' + (showImage ? ' has-image' : '')}
        aria-hidden="true"
      >
        {showImage ? (
          <span
            className="op-pv-link-card-image"
            style={{
              backgroundImage:
                'url(' + JSON.stringify(preview?.image ?? '') + ')',
            }}
          />
        ) : (
          <>
            <Link2 size={16} />
            <span>{host}</span>
          </>
        )}
      </div>
      <div className="op-pv-link-card-meta">
        {preview?.title ? (
          <>
            <small>{cardHost}</small>
            <strong>{preview.title}</strong>
            {variant === 'linkedin' && preview.description ? (
              <span className="op-pv-link-card-desc">{preview.description}</span>
            ) : null}
          </>
        ) : variant === 'x' ? (
          <small>From {host}</small>
        ) : (
          <>
            <small>{host}</small>
            <strong>{pathLabel}</strong>
          </>
        )}
      </div>
    </div>
  );
}

function PreviewMediaGrid({
  items,
  urls = {},
  bleed = false,
}: {
  items: ChannelPreviewMedia[];
  urls?: Record<string, string>;
  bleed?: boolean;
}) {
  if (!items.length) return null;
  const shown = items.slice(0, 4);
  const countClass = shown.length === 1 ? 'single grid-1' : shown.length === 2 ? 'multi grid-2' : shown.length === 3 ? 'multi grid-3' : 'multi grid-4';
  return (
    <div
      className={`op-pv-media-strip op-pv-media-grid ${countClass}${bleed ? ' bleed' : ''}`}
    >
      {shown.map((m) => {
        const isVideo = m.mime.startsWith('video/');
        const isImage = m.mime.startsWith('image/');
        const label = m.fileName || m.id.slice(0, 8);
        const src = m.previewUrl || m.url || urls[m.id];
        return (
          <div key={m.id} className={`op-pv-media-tile${src && (isImage || isVideo) ? ' has-media' : ''}`}>
            {src && isImage ? (
              // oxlint-disable-next-line nextjs/no-img-element -- local blob:/data: preview URLs cannot use next/image
              <img
                className="op-pv-media-img"
                src={src}
                alt={label}
                data-preview-media-image="true"
              />
            ) : src && isVideo ? (
              <video
                className="op-pv-media-video"
                src={src}
                muted
                playsInline
                preload="metadata"
                data-preview-media-video="true"
              />
            ) : (
              <>
                <div className="op-pv-media-tile-icon" aria-hidden="true">
                  {isVideo ? <Film size={18} /> : <ImageIcon size={18} />}
                </div>
                <div className="op-pv-media-tile-meta">
                  <strong title={label}>{label}</strong>
                  <small>
                    {isVideo ? 'Video' : 'Image'} · {formatBytes(m.bytes)}
                  </small>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CharMeter({
  count,
  max,
  label = 'characters',
}: {
  count: number;
  max: number | null;
  label?: string;
}) {
  const ratio = max ? Math.min(1, count / max) : 0;
  const tone =
    max && count > max
      ? 'over'
      : max && count >= max * 0.85
        ? 'near'
        : 'ok';
  return (
    <div className={`op-meter ${tone}`}>
      <div className="op-meter-row">
        <span>
          {count}
          {max ? ` / ${max}` : ''} {label}
        </span>
        {max && count > max && (
          <strong>Over by {count - max}</strong>
        )}
      </div>
      {max && (
        <div className="op-meter-track" aria-hidden="true">
          <span style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
      )}
    </div>
  );
}

function splitFold(text: string, limit = 210): { above: string; below: string } {
  const lines = text.split('\n');
  if (lines.length > 3) {
    const above = lines.slice(0, 3).join('\n');
    const below = lines.slice(3).join('\n');
    if (Array.from(above).length <= limit) return { above, below };
  }
  const chars = Array.from(text);
  if (chars.length <= limit) return { above: text, below: '' };
  return {
    above: chars.slice(0, limit).join(''),
    below: chars.slice(limit).join(''),
  };
}

function FirstCommentBlock({
  text,
  max,
  channel,
}: {
  text: string;
  max: number | null;
  channel: string;
}) {
  if (!text) return null;
  const count = countPlatformText(
    text,
    channel === 'X' ? 'X weighted characters' : channel === 'Bluesky' ? 'graphemes' : channel === 'Mastodon' ? 'Mastodon characters' : 'characters',
  );
  const over = Boolean(max && count > max);
  return (
    <div className="op-pv-first-comment" data-first-comment-preview="true">
      <div className="op-pv-first-comment-head">
        <span className="op-tag route">
          <MessageSquare size={12} /> First comment / Auto-plug
        </span>
        {max && (
          <small className={over ? 'op-pv-over' : ''}>
            {count} / {max} chars.
          </small>
        )}
      </div>
      <p className="op-pv-text">{text}</p>
      {over && max && (
        <div className="op-pv-alert error" role="alert">
          <AlertTriangle size={14} />
          First comment exceeds the limit of {max} characters.
        </div>
      )}
    </div>
  );
}

export function ChannelPreviewCard({
  channelId,
  connectorId,
  accountLabel: suppliedAccountLabel,
  brandDraftId,
  keepConnectorRoute = false,
  instanceRoute,
  title = '',
  body,
  settings = {},
  media = [],
  diagnostics,
  compact = false,
}: ChannelPreviewProps) {
  const storedBrand = useSyncExternalStore(subscribeBrandContext, getLatestBrandContext, getServerBrandContext);
  const brand = brandDraftId && storedBrand && (brandDraftId === 'unsaved-composer-draft' ? storedBrand.draftId === null : storedBrand.draftId === brandDraftId) ? storedBrand : null;
  const resolvedBrand = brand?.complete ? brand : null;
  const accountLabel = suppliedAccountLabel || resolvedBrand?.brand || null;
  const accountHandle = suppliedAccountLabel ? null : resolvedBrand?.handle || null;
  const [liExpanded, setLiExpanded] = useState(false);
  const [igExpanded, setIgExpanded] = useState(false);
  const [igSlideIndex, setIgSlideIndex] = useState(0);
  const routedConnector = brand && !keepConnectorRoute ? brandConnector(channelId, brand) : null;
  const effectiveConnector = routedConnector || connectorId || 'postly';
  const rawTagsSetting =
    channelId === 'Hashnode'
      ? settings.hashnode_tags
      : channelId === 'Medium'
        ? settings.medium_tags
        : channelId === 'Ghost'
          ? settings.ghost_tags
          : channelId === 'ProductHunt'
            ? settings.producthunt_topics
            : settings.devto_tags;
  const tagsList = (rawTagsSetting ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const firstComment = resolveFirstComment(settings, channelId);
  const firstCommentLimit = supportsFirstComment(channelId)
    ? FIRST_COMMENT_LIMITS[channelId as FirstCommentChannel]
    : null;

  const captionCheck =
    diagnostics?.captionValidation ??
    validateChannelCaption(channelId, body, {
      format: parseDestinations(settings.destinations).find((d) => d.channel === channelId)?.format,
      connectorId: effectiveConnector,
      title: channelId === 'Reddit' ? settings.reddit_title || title : title,
      subreddit: settings.reddit_subreddit,
      tags: tagsList,
      tagline: settings.producthunt_tagline,
      subtitle:
        channelId === 'Substack'
          ? settings.substack_subtitle
          : settings.medium_subtitle,
      url: settings.hn_url,
      firstComment: firstComment || undefined,
    });

  const preview = (id: string, text: string) =>
    previewCount(id, text, settings, media.map((item) => item.mime));
  const mediaCheck =
    diagnostics?.mediaPreflight ??
    selectMediaVariantsForChannel(media, channelId, effectiveConnector);

  const profile = mediaProfile(channelId, effectiveConnector);
  const selectedMedia = media.filter((m) =>
    mediaCheck.selectedIds.includes(m.id),
  );
  const modeCoverItems =
    (channelId === 'Spotify' && settings.content_type === 'music') ||
    (channelId === 'Twitch' && settings.content_type === 'stream') ||
    (channelId === 'ProductHunt' && settings.content_type === 'launch')
      ? media.filter((m) => m.mime.startsWith('image/')).slice(0, 1)
      : [];
  const visualThumbnailItems = media.filter(
    (m) => m.mime.startsWith('image/') || m.mime.startsWith('video/'),
  );
  const mediaUrls = useMediaThumbnails(visualThumbnailItems);
  const modeCoverUrls = mediaUrls;
  const hasVideo = media.some((m) => m.mime.startsWith('video/'));
  const hasImage = media.some((m) => m.mime.startsWith('image/'));
  const selectedVideos = selectedMedia.filter((m) =>
    m.mime.startsWith('video/'),
  );
  const selectedImages = selectedMedia.filter((m) =>
    m.mime.startsWith('image/'),
  );
  const hasLiteralEmbedVideo = /\[\s*embed\s+video\s*\]/i.test(
    [title, body, settings.devto_tags ?? ''].join('\n'),
  );

  const brandRoute = brand && !keepConnectorRoute ? brandPreviewRouteLabel(channelId, brand) : null;
  const selectedRoutePill = brandRoute ? (
    <span className="op-tag route" title={brandRoute.title} data-preview-brand-route={channelId}>
      {brandRoute.text}
    </span>
  ) : (
    <span className="op-tag route" title={'Route · ' + providerName(effectiveConnector) + (instanceRoute ? ' · ' + instanceRoute : '')}>
      Route · {providerName(effectiveConnector)}
      {instanceRoute ? (
        <span data-preview-instance-route={channelId}>{' · ' + instanceRoute}</span>
      ) : null}
    </span>
  );
  const mediaRejected = mediaCheck.rejected.filter((item) => item.reason !== 'larger_compatible_variant_selected');
  const routePill = routedConnector && media.length > 0 ? (
    <span className="op-pv-route-media">
      {selectedRoutePill}
      <span
        className={'op-tag ' + (mediaCheck.status === 'blocked' ? 'error' : mediaCheck.status === 'warning' ? 'pending' : 'approved_once')}
        data-preview-media-check={channelId}
        data-preview-media-connector={effectiveConnector}
        data-preview-media-status={mediaCheck.status}
        title={'Local preflight for ' + providerName(effectiveConnector) + ': ' + formatBytes(profile.maxBytes) + ' per file. This is a planning value recorded in Open Publisher.'}
      >
        {mediaCheck.status === 'blocked'
          ? (mediaRejected.some((item) => item.reason === 'exceeds_upload_limit') ? 'Media too large' : 'Media blocked')
          : 'Media ' + selectedMedia.length + '/' + media.length}
        {' · '}{formatBytes(profile.maxBytes)} limit
      </span>
    </span>
  ) : selectedRoutePill;

  if (channelId === 'X') {
    const posts = threadPosts(body);
    const displayName = accountLabel || 'Crafter Station';
    const handle = handleFrom(accountHandle || accountLabel, 'crafterstation');
    const avatarText = initialsFrom(accountLabel, 'CS');
    return (
      <div
        className={`op-pv op-pv-x ${compact ? 'compact' : ''}`}
        data-preview-channel="X"
        aria-label="X / Twitter preview"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            <ChannelLogo id="X" size={14} />
            X · {posts.length > 1 ? `Thread (${posts.length})` : 'Post'}
          </span>
          {routePill}
        </div>
        <div className="op-pv-thread op-pv-x-thread">
          {posts.map((post, index) => {
            const xCount = preview('X', post);
            const count = xCount.count;
            return (
              <article className="op-pv-x-post" key={index}>
                <div className="op-pv-rail">
                  <span className="op-pv-avatar op-pv-avatar-x" aria-hidden="true">
                    {avatarText}
                  </span>
                  {index < posts.length - 1 && (
                    <span className="op-pv-line op-pv-line-x" aria-hidden="true" />
                  )}
                </div>
                <div className="op-pv-x-content">
                  <header className="op-pv-native-head">
                    <div className="op-pv-native-identity">
                      <strong>{displayName}</strong>
                      <BadgeCheck
                        size={15}
                        className="op-pv-verified"
                        aria-hidden="true"
                      />
                      <span className="op-pv-handle">@{handle}</span>
                      <span className="op-pv-dot" aria-hidden="true">
                        ·
                      </span>
                      <span className="op-pv-time">
                        {posts.length > 1 ? `${index + 1}/${posts.length}` : 'now'}
                      </span>
                    </div>
                    <CompactCharRing count={count} max={xCount.max} label={xCount.unit} />
                  </header>
                  <p className="op-pv-text">
                    {post || 'Start writing your post for X.'}
                  </p>
                  {index === 0 && familyMetaLines('X', settings).length > 0 && (
                    <dl className="op-pv-family-meta" data-preview-family-meta="X">
                      {familyMetaLines('X', settings).map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {index === 0 && selectedMedia.length > 0 ? (
                    <PreviewMediaGrid items={selectedMedia} urls={mediaUrls} />
                  ) : (() => {
                    const cardUrl = extractFirstUrl(post);
                    return cardUrl ? <PreviewLinkCard url={cardUrl} variant="x" /> : null;
                  })()}
                  <div className="op-pv-native-actions op-pv-x-actions" aria-hidden="true">
                    <span>
                      <MessageCircle size={15} />
                    </span>
                    <span>
                      <Repeat2 size={16} />
                    </span>
                    <span>
                      <Heart size={15} />
                    </span>
                    <span>
                      <BarChart2 size={15} />
                    </span>
                    <span className="op-pv-x-actions-end">
                      <Bookmark size={15} />
                      <Share size={14} />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {mediaCheck.warnings.includes('requires_pro') && (
          <div className="op-pv-alert warn">
            <AlertTriangle size={15} />
            Typefully requires Pro for video on X. Try Postly or Postiz.
          </div>
        )}
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} channel={channelId} />
      </div>
    );
  }

  if (channelId === 'LinkedIn') {
    const { above, below } = splitFold(body);
    const linkedinCount = preview('LinkedIn', body);
    const charCount = linkedinCount.count;
    const isComposio = effectiveConnector === 'composio_linkedin';
    const hasMention = /@[\w.-]+/.test(body);
    const displayName = accountLabel || 'Crafter Station';
    const avatarText = initialsFrom(accountLabel, 'CS');
    return (
      <article
        className={`op-pv op-pv-linkedin ${compact ? 'compact' : ''}`}
        data-preview-channel="LinkedIn"
        aria-label="LinkedIn preview"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge"><ChannelLogo id="LinkedIn" size={14} /> LinkedIn · Feed</span>
          <div className="op-row">
            {isComposio && (
              <span className="op-tag pending">
                <AtSign size={12} /> Plain text mentions (Composio)
              </span>
            )}
            {routePill}
          </div>
        </div>
        <header className="op-pv-li-header">
          <span className="op-pv-avatar op-pv-avatar-li" aria-hidden="true">
            {avatarText}
          </span>
          <div className="op-pv-li-meta">
            <div className="op-pv-li-name-row">
              <strong>{displayName}</strong>
              <span className="op-pv-li-degree">· 1st</span>
            </div>
            <small className="op-pv-li-headline">
              {resolvedBrand && !suppliedAccountLabel ? 'Publishing Studio · ' + resolvedBrand.brand : 'Publishing Studio · Crafter Station'}
            </small>
            <small className="op-pv-li-time">
              Just now · <Globe size={11} aria-hidden="true" />
            </small>
          </div>
          <CompactCharRing count={charCount} max={linkedinCount.max} label={linkedinCount.unit} />
        </header>
        <div className="op-pv-li-body">
          <p className="op-pv-text">
            {above || 'Write your LinkedIn post to preview it.'}
            {below && !liExpanded && (
              <button
                type="button"
                className="op-pv-li-more"
                onClick={() => setLiExpanded(true)}
              >
                ...see more
              </button>
            )}
          </p>
          {below && (
            <>
              {liExpanded && (
                <>
                  <p className="op-pv-text op-pv-below expanded">{below}</p>
                  <button
                    type="button"
                    className="op-pv-li-more op-pv-li-less"
                    onClick={() => setLiExpanded(false)}
                  >
                    show less
                  </button>
                </>
              )}
            </>
          )}
        </div>
        {selectedMedia.length > 0 ? (
          <PreviewMediaGrid items={selectedMedia} urls={mediaUrls} bleed />
        ) : (() => {
          const cardUrl = extractFirstUrl(body);
          return cardUrl ? (
            <div className="op-pv-li-double-card" data-linkedin-double-card="true">
              <PreviewLinkCard url={cardUrl} variant="linkedin" />
            </div>
          ) : null;
        })()}
        <div className="op-pv-li-reactions" aria-hidden="true">
          <span className="op-pv-li-reaction-dots">
            <span className="li-dot like" />
          </span>
        </div>
        <div className="op-pv-li-actions" aria-hidden="true">
          <span>
            <ThumbsUp size={20} /> Like
          </span>
          <span>
            <MessageCircle size={20} /> Comment
          </span>
          <span>
            <Repeat2 size={20} /> Repost
          </span>
          <span>
            <Send size={20} /> Share
          </span>
        </div>
        {isComposio && hasMention && (
          <div className="op-pv-alert warn">
            <AlertTriangle size={15} />
            Composio sends LinkedIn @mentions as plain text without tagging profiles.
          </div>
        )}
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} channel={channelId} />
      </article>
    );
  }

  if (channelId === 'Threads') {
    const posts = threadPosts(body);
    const autoVariant = mediaCheck.status === 'auto_selected_variant';
    const handle = handleFrom(accountHandle || accountLabel, 'crafterstation');
    const avatarText = initialsFrom(accountLabel, 'CS');
    return (
      <article
        className={`op-pv op-pv-threads ${compact ? 'compact' : ''}`}
        data-preview-channel="Threads"
        aria-label="Preview for Threads"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            <ChannelLogo id="Threads" size={14} />
            Threads · {posts.length > 1 ? `Thread (${posts.length})` : 'Feed'}
          </span>
          <div className="op-row">
            {autoVariant ? (
              <span className="op-tag approved_once">
                <Sparkles size={12} /> Variant selected automatically
              </span>
            ) : (
              <span className="op-tag">
                {selectedMedia.length
                  ? `${selectedMedia.length} variant${selectedMedia.length === 1 ? '' : 's'} (${formatBytes(selectedMedia.reduce((sum, m) => sum + m.bytes, 0))})`
                  : `Connector limit ${formatBytes(profile.maxBytes)}`}
              </span>
            )}
            {routePill}
          </div>
        </div>
        <div className="op-pv-thread op-pv-threads-list">
          {posts.map((post, index) => {
            const count = preview('Threads', post).count;
            return (
              <div className="op-pv-x-post" key={index}>
                <div className="op-pv-rail">
                  <span
                    className="op-pv-avatar op-pv-avatar-threads"
                    aria-hidden="true"
                  >
                    {avatarText}
                  </span>
                  {index < posts.length - 1 && (
                    <span
                      className="op-pv-line op-pv-line-threads"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="op-pv-x-content">
                  <header className="op-pv-native-head">
                    <div className="op-pv-native-identity">
                      <strong>{handle}</strong>
                      {posts.length > 1 && (
                        <span className="op-pv-time">
                          {index + 1}/{posts.length}
                        </span>
                      )}
                    </div>
                    <div className="op-pv-head-right">
                      <CompactCharRing count={count} max={preview('Threads', post).max} />
                      <MoreHorizontal
                        size={15}
                        className="op-pv-muted-icon"
                        aria-hidden="true"
                      />
                    </div>
                  </header>
                  <p className="op-pv-text">
                    {post || 'Start writing for Threads.'}
                  </p>
                  {index === 0 && selectedMedia.length > 0 ? (
                    <PreviewMediaGrid items={selectedMedia} urls={mediaUrls} />
                  ) : (() => {
                    const cardUrl = extractFirstUrl(post);
                    return cardUrl ? <PreviewLinkCard url={cardUrl} variant="threads" /> : null;
                  })()}
                  <div className="op-pv-threads-timestamp">Just now</div>
                  <div
                    className="op-pv-native-actions op-pv-threads-actions"
                    aria-hidden="true"
                  >
                    <span>
                      <Heart size={16} />
                    </span>
                    <span>
                      <MessageCircle size={16} />
                    </span>
                    <span>
                      <Repeat2 size={17} />
                    </span>
                    <span>
                      <Send size={15} />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} channel={channelId} />
      </article>
    );
  }

  if (channelId === 'Bluesky') {
    const posts = threadPosts(body);
    const autoVariant = mediaCheck.status === 'auto_selected_variant';
    const displayName = accountLabel || 'Crafter Station';
    const handle = handleFrom(accountHandle || accountLabel, 'crafter');
    const avatarText = initialsFrom(accountLabel, 'CS');
    return (
      <article
        className={'op-pv op-pv-bluesky ' + (compact ? 'compact' : '')}
        data-preview-channel="Bluesky"
        aria-label="Preview for Bluesky"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            <ChannelLogo id="Bluesky" size={14} />
            Bluesky · {posts.length > 1 ? 'Thread (' + posts.length + ')' : 'Post'}
          </span>
          <div className="op-row">
            {autoVariant ? (
              <span className="op-tag approved_once">
                <Sparkles size={12} /> Variant selected automatically
              </span>
            ) : (
              <span className="op-tag">
                {selectedMedia.length
                  ? selectedMedia.length + ' variant' + (selectedMedia.length === 1 ? '' : 's') + ' (' + formatBytes(selectedMedia.reduce((sum, m) => sum + m.bytes, 0)) + ')'
                  : 'Connector limit ' + formatBytes(profile.maxBytes)}
              </span>
            )}
            {routePill}
          </div>
        </div>
        <div className="op-pv-bsky-embed" data-bsky-embed="true">
          {posts.map((post, index) => {
            const count = preview('Bluesky', post).count;
            return (
              <div className="op-pv-bsky-post" key={index} data-bsky-post={index}>
                <header className="op-pv-bsky-head">
                  <span className="op-pv-avatar op-pv-avatar-bsky" aria-hidden="true">
                    {avatarText}
                  </span>
                  <div className="op-pv-bsky-identity">
                    <div className="op-pv-bsky-name-row">
                      <strong className="op-pv-bsky-name">{displayName}</strong>
                    </div>
                    <div className="op-pv-bsky-handle-row">
                      <span className="op-pv-bsky-handle">@{handle}.bsky.social</span>
                      {posts.length > 1 && (
                        <span className="op-pv-bsky-index">
                          · {index + 1}/{posts.length}
                        </span>
                      )}
                    </div>
                  </div>
                  <CompactCharRing count={count} max={preview('Bluesky', post).max} label="graphemes" />
                </header>
                <p className="op-pv-text op-pv-bsky-text">
                  {post || 'Start writing for Bluesky.'}
                </p>
                {index === 0 && selectedMedia.length > 0 ? (
                  <PreviewMediaGrid items={selectedMedia} urls={mediaUrls} />
                ) : (() => {
                  const cardUrl = extractFirstUrl(post);
                  return cardUrl ? <PreviewLinkCard url={cardUrl} variant="bluesky" /> : null;
                })()}
                <div className="op-pv-bsky-foot">
                  <div className="op-pv-bsky-foot-left">
                    <div
                      className="op-pv-native-actions op-pv-bsky-actions"
                      aria-hidden="true"
                    >
                      <span>
                        <MessageCircle size={22} />
                      </span>
                      <span>
                        <Repeat2 size={22} />
                      </span>
                      <span>
                        <Heart size={22} />
                      </span>
                    </div>
                    <span className="op-pv-bsky-time">
                      {posts.length > 1 && index < posts.length - 1
                        ? 'Thread continues below'
                        : 'now'}
                    </span>
                  </div>
                  {index === posts.length - 1 && (
                    <span className="op-pv-bsky-logo" aria-hidden="true">
                      <ChannelLogo id="Bluesky" size={26} />
                      <span>Bluesky</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} channel={channelId} />
      </article>
    );
  }

  if (channelId === 'Mastodon') {
    const mastodonCount = preview('Mastodon', body);
    const cap = mastodonCount.max;
    const count = mastodonCount.count;
    const autoVariant = mediaCheck.status === 'auto_selected_variant';
    const visibility = settings.mastodon_visibility || 'private';
    const visibilityNames: Record<string, string> = {
      private: 'Followers only',
      unlisted: 'Unlisted',
      public: 'Public',
      direct: 'Direct',
    };
    const displayName = accountLabel || 'Crafter Station';
    const handle = handleFrom(accountHandle || accountLabel, 'crafter');
    return (
      <article
        className={`op-pv op-pv-micro mastodon ${compact ? 'compact' : ''}`}
        data-preview-channel="Mastodon"
        aria-label="Preview for Mastodon"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">Mastodon{cap ? ' · Max. ' + cap : ''}</span>
          <div className="op-row">
            <span className="op-tag">
              <Eye size={12} /> {visibilityNames[visibility] ?? visibility}
            </span>
            {autoVariant ? (
              <span className="op-tag approved_once">
                <Sparkles size={12} /> Variant selected automatically
              </span>
            ) : (
              <span className="op-tag">
                {selectedMedia.length
                  ? `${selectedMedia.length} variant${selectedMedia.length === 1 ? '' : 's'} (${formatBytes(selectedMedia.reduce((sum, m) => sum + m.bytes, 0))})`
                  : `Connector limit ${formatBytes(profile.maxBytes)}`}
              </span>
            )}
            {routePill}
          </div>
        </div>
        <header className="op-pv-native-head">
          <div className="op-pv-author">
            <span className="op-pv-avatar">{initialsFrom(accountLabel, 'MA')}</span>
            <div>
              <strong>{displayName}</strong>
              <small>@{handle}@mastodon.social · now</small>
            </div>
          </div>
          <CompactCharRing count={count} max={cap} label={mastodonCount.unit} />
        </header>
        <p className="op-pv-text">
          {body || 'Start writing for Mastodon.'}
        </p>
        {selectedMedia.length > 0 && <PreviewMediaGrid items={selectedMedia} urls={mediaUrls} />}
        <div className="op-pv-native-actions" aria-hidden="true">
          <span>
            <MessageCircle size={15} />
          </span>
          <span>
            <Repeat2 size={16} />
          </span>
          <span>
            <Heart size={15} />
          </span>
          <span>
            <Bookmark size={15} />
          </span>
        </div>
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} channel={channelId} />
      </article>
    );
  }

  if (channelId === 'Devto' || channelId === 'Dev.to') {
    const coverImage =
      selectedImages[0] ?? media.find((m) => m.mime.startsWith('image/'));
    const videoRejected =
      hasVideo ||
      mediaCheck.rejected.some((r) =>
        r.reason.includes('does not support this media type'),
      );
    const missingTags = tagsList.length === 0 || tagsList.length > 4;
    const readMinutes = estimateReadMinutes(body);
    const displayName = accountLabel || 'Crafter Station';
    return (
      <article
        className={`op-pv op-pv-editorial op-pv-devto ${compact ? 'compact' : ''}`}
        data-preview-channel="Devto"
        aria-label="Dev.to preview"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">Dev.to · Article</span>
          {routePill}
        </div>
        <div className={`op-pv-cover${coverImage ? ' has-image' : ''}${coverImage && (coverImage.previewUrl || coverImage.url || mediaUrls[coverImage.id]) ? ' has-media' : ''}`}>
          {coverImage ? (
            (coverImage.previewUrl || coverImage.url || mediaUrls[coverImage.id]) ? (
              // oxlint-disable-next-line nextjs/no-img-element -- local blob:/data: preview URLs cannot use next/image
              <img
                className="op-pv-cover-img"
                src={coverImage.previewUrl || coverImage.url || mediaUrls[coverImage.id]}
                alt={coverImage.fileName || 'Dev.to cover image'}
                data-preview-media-image="true"
              />
            ) : (
              <div className="op-pv-cover-ready">
                <ImageIcon size={18} />
                <span>
                  Cover ready · {coverImage.fileName || coverImage.id.slice(0, 10)}{' '}
                  ({formatBytes(coverImage.bytes)})
                </span>
              </div>
            )
          ) : (
            <div className="op-pv-cover-empty">
              <ImageIcon size={16} />
              <span>16:9 cover image slot (optional, images only)</span>
            </div>
          )}
        </div>
        <div className="op-pv-editorial-body">
          <header className="op-pv-editorial-author">
            <span className="op-pv-avatar op-pv-avatar-sm" aria-hidden="true">
              {initialsFrom(accountLabel, 'CS')}
            </span>
            <div>
              <strong>{displayName}</strong>
              <small>Just now · {readMinutes} min read</small>
            </div>
          </header>
          <h3 className="op-pv-editorial-title">
            {title || 'Dev.to article title'}
          </h3>
          <div className="op-pv-hashtag-row">
            {tagsList.length > 0 ? (
              tagsList.map((tag) => (
                <span key={tag} className="op-pv-hashtag">
                  #{tag.replace(/^#/, '')}
                </span>
              ))
            ) : (
              <span className="op-tag error">No tags</span>
            )}
          </div>
          <p className="op-pv-text op-pv-editorial-excerpt">
            {body || 'Write your article in Markdown.'}
          </p>
          <footer className="op-pv-editorial-footer" aria-hidden="true">
            <div className="op-pv-editorial-metrics">
              <span>
                <Heart size={14} /> Reactions
              </span>
              <span>
                <MessageCircle size={14} /> Comments
              </span>
            </div>
            <div className="op-pv-editorial-metrics">
              <span className="op-pv-read-time">
                <Clock size={13} /> {readMinutes} min read
              </span>
              <span>
                <Bookmark size={14} />
              </span>
            </div>
          </footer>
        </div>
        {(missingTags || videoRejected || hasLiteralEmbedVideo) && (
          <div className="op-pv-alerts">
            {missingTags && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Add 1 to 4 valid Dev.to tags.
              </div>
            )}
            {videoRejected && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Dev.to only accepts image attachments. Remove the video.
              </div>
            )}
            {hasLiteralEmbedVideo && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Replace the [embed video] placeholder before publishing.
              </div>
            )}
          </div>
        )}
      </article>
    );
  }

  if (channelId === 'Instagram' || channelId === 'TikTok') {
    const visualCount = preview(channelId, body);
    const maxCap =
      channelId === 'TikTok' && effectiveConnector === 'postiz' ? 2000 : visualCount.max;
    const count = visualCount.count;
    const isTikTok = channelId === 'TikTok';
    const mixedMedia = hasVideo && hasImage;
    const mediaRuleOk = isTikTok
      ? selectedMedia.length > 0 &&
        ((selectedVideos.length === 1 && selectedMedia.length === 1) ||
          (selectedImages.length === selectedMedia.length &&
            selectedImages.length > 0))
      : selectedMedia.length > 0;
    const totalSelectedBytes = selectedMedia.reduce(
      (sum, item) => sum + item.bytes,
      0,
    );
    const visualMedia =
      selectedMedia.length > 0
        ? selectedMedia
        : media.filter(
            (m) => m.mime.startsWith('image/') || m.mime.startsWith('video/'),
          );
    const activeSlideIndex = visualMedia.length
      ? Math.min(igSlideIndex, visualMedia.length - 1)
      : 0;
    const activeVisual = visualMedia[activeSlideIndex];
    const activeVisualSrc = activeVisual
      ? activeVisual.previewUrl || activeVisual.url || mediaUrls[activeVisual.id]
      : undefined;
    const activeIsVideo = Boolean(activeVisual?.mime.startsWith('video/'));
    return (
      <article
        className={`op-pv op-pv-visual ${isTikTok ? 'tiktok' : 'instagram'} ${compact ? 'compact' : ''}`}
        data-preview-channel={channelId}
        aria-label={`Preview for ${channelId}`}
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            <ChannelLogo id={channelId} size={14} />
            {channelId} · {isTikTok ? '9:16 portrait' : '1:1 Square Feed'}
          </span>
          {routePill}
        </div>
        {!isTikTok && (
          <header className="op-pv-ig-header">
            <div className="op-pv-ig-author">
              <span className="op-pv-avatar op-pv-avatar-ig" aria-hidden="true">
                {initialsFrom(accountLabel, 'CS')}
              </span>
              <strong>{handleFrom(accountHandle || accountLabel, 'crafterstation')}</strong>
            </div>
            <MoreHorizontal size={16} className="op-pv-muted-icon" aria-hidden="true" />
          </header>
        )}
        <div
          className={`op-pv-visual-frame${!isTikTok ? ' op-pv-ig-square' : ''}${activeVisual && activeVisualSrc ? ' has-media' : ''}`}
          data-preview-visual-frame={channelId}
        >
          {activeVisual && activeVisualSrc ? (
            <>
              {activeIsVideo ? (
                <video
                  className="op-pv-visual-video"
                  src={activeVisualSrc}
                  muted
                  playsInline
                  preload="metadata"
                  data-preview-media-video="true"
                />
              ) : (
                // oxlint-disable-next-line nextjs/no-img-element -- local blob:/data: preview URLs cannot use next/image
                <img
                  className="op-pv-visual-img"
                  src={activeVisualSrc}
                  alt={activeVisual.fileName || `${channelId} uploaded media`}
                  data-preview-media-image="true"
                />
              )}
              {visualMedia.length > 1 && (
                <span className="op-pv-visual-count" aria-hidden="true">
                  {activeSlideIndex + 1}/{visualMedia.length}
                </span>
              )}
            </>
          ) : (
            <div className="op-pv-visual-meta">
              {selectedVideos.length > 0 ? (
                <Film size={22} />
              ) : (
                <ImageIcon size={22} />
              )}
              <strong>
                {visualMedia.length > 0
                  ? `${visualMedia.length} ${selectedVideos.length ? 'video' : visualMedia.length === 1 ? 'photo' : 'photos'} · ${formatBytes(totalSelectedBytes || visualMedia.reduce((sum, item) => sum + item.bytes, 0))}`
                  : 'No file selected'}
              </strong>
              <small>
                Connector limit: {formatBytes(profile.maxBytes)} per file
              </small>
            </div>
          )}
        </div>
        <div className="op-row">
          <span
            className={
              'op-tag ' +
              (mediaCheck.status === 'blocked' || (isTikTok && !mediaRuleOk)
                ? 'error'
                : 'approved_once')
            }
          >
            {mediaCheck.status === 'blocked' || mixedMedia ? (
              <>
                <AlertTriangle size={12} />{' '}
                {isTikTok
                  ? 'TikTok accepts one video or photos, but not both'
                  : 'File blocked during preflight'}
              </>
            ) : selectedMedia.length === 0 ? (
              <>
                <AlertTriangle size={12} /> Add a video or photo
              </>
            ) : selectedVideos.length === 1 && selectedImages.length === 0 ? (
              <>
                <CheckCircle2 size={12} /> Valid video
              </>
            ) : (
              <>
                <CheckCircle2 size={12} /> Valid photos (
                {selectedImages.length})
              </>
            )}
          </span>
          {mediaCheck.status === 'auto_selected_variant' && (
            <span className="op-tag approved_once">
              <Sparkles size={12} /> Compressed variant selected
            </span>
          )}
        </div>
        {!isTikTok && (
          <>
            {visualMedia.length > 1 && (
              <div className="op-pv-ig-dots" role="tablist" aria-label="Instagram carousel slides">
                {visualMedia.slice(0, 6).map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeSlideIndex}
                    aria-label={`Show slide ${idx + 1}`}
                    className={idx === activeSlideIndex ? 'active' : ''}
                    onClick={() => setIgSlideIndex(idx)}
                  />
                ))}
              </div>
            )}
            <div className="op-pv-ig-actions" aria-hidden="true">
              <div className="op-pv-ig-actions-left">
                <Heart size={18} />
                <MessageCircle size={18} />
                <Send size={17} />
              </div>
              <Bookmark size={18} />
            </div>
          </>
        )}
        {(() => {
          const igFold = !isTikTok ? splitFold(body, 125) : { above: body, below: '' };
          const igHandle = handleFrom(accountHandle || accountLabel, 'crafterstation');
          return (
            <p className="op-pv-text op-pv-ig-caption">
              {!isTikTok && <strong className="op-pv-ig-caption-handle">{igHandle} </strong>}
              {igFold.above || `Add a caption for ${channelId}.`}
              {igFold.below && !igExpanded && (
                <button
                  type="button"
                  className="op-pv-li-more"
                  onClick={() => setIgExpanded(true)}
                >
                  ... more
                </button>
              )}
              {igFold.below && igExpanded && (
                <>
                  {igFold.below}
                  <button
                    type="button"
                    className="op-pv-li-more"
                    onClick={() => setIgExpanded(false)}
                  >
                    {' '}less
                  </button>
                </>
              )}
            </p>
          );
        })()}
        <CharMeter count={count} max={maxCap} label={visualCount.unit} />
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} channel={channelId} />
      </article>
    );
  }

  if (channelId === 'Reddit') {
    const community = (settings.reddit_subreddit || '')
      .trim()
      .replace(/^\/?r\//i, '');
    const redditTitle = settings.reddit_title || title;
    const flair = settings.reddit_flair?.trim() || '';
    const linkUrl = settings.reddit_link?.trim() || '';
    const kind =
      settings.reddit_kind || (linkUrl ? 'link' : 'self');
    const authorName = accountLabel?.replace(/^u\//i, '') || 'crafterstation';
    return (
      <article
        className={`op-pv op-pv-reddit ${compact ? 'compact' : ''}`}
        data-preview-channel="Reddit"
        aria-label="Reddit preview"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            r/{community || 'community'} · {kind === 'link' ? 'Link' : 'Text'}
          </span>
          {routePill}
        </div>
        <header className="op-pv-reddit-head">
          <span className="op-pv-reddit-emblem" aria-hidden="true">
            r/
          </span>
          <div className="op-pv-reddit-meta">
            <div className="op-pv-native-identity">
              <strong className="op-pv-reddit-sub">
                r/{community || 'community'}
              </strong>
              <span className="op-pv-dot" aria-hidden="true">
                ·
              </span>
              <span className="op-pv-time">u/{authorName} · Just now</span>
            </div>
            {flair && <span className="op-pv-reddit-flair">{flair}</span>}
          </div>
          <CompactCharRing
            count={Array.from(redditTitle).length}
            max={300}
            label="title characters"
          />
        </header>
        <h3 className="op-pv-article-title">
          {redditTitle || 'Reddit post title'}
        </h3>
        {kind === 'link' && linkUrl ? (
          <div className="op-pv-link-box">
            <Link2 size={15} />
            <span>{linkUrl}</span>
          </div>
        ) : (
          <p className="op-pv-text">
            {body || 'Your post will appear here.'}
          </p>
        )}
        <div className="op-pv-reddit-pills" aria-hidden="true">
          <span className="op-pv-reddit-pill op-pv-reddit-vote">
            <ArrowBigUp size={16} />
            <span>1</span>
            <ArrowBigDown size={16} />
          </span>
          <span className="op-pv-reddit-pill">
            <MessageCircle size={14} /> Comments
          </span>
          <span className="op-pv-reddit-pill">
            <Share2 size={14} /> Share
          </span>
        </div>
        {!captionCheck.valid && (
          <div className="op-pv-alert error" role="alert">
            <AlertTriangle size={15} />
            Enter a valid subreddit and a title of 1 to 300 characters.
          </div>
        )}
      </article>
    );
  }

  if (
    channelId === 'Hashnode' ||
    channelId === 'Medium' ||
    channelId === 'Ghost'
  ) {
    const coverImage =
      selectedImages[0] ?? media.find((m) => m.mime.startsWith('image/'));
    const maxTags = channelId === 'Ghost' ? null : 5;
    const tooManyTags = maxTags !== null && tagsList.length > maxTags;
    const readMinutes = estimateReadMinutes(body);
    const subtitle =
      channelId === 'Medium' ? settings.medium_subtitle?.trim() || '' : '';
    const pubLabel =
      channelId === 'Hashnode'
        ? settings.hashnode_publication?.trim() || '{{HASHNODE_PUBLICATION_ID}}'
        : channelId === 'Ghost'
          ? 'status: draft · Admin API'
          : `publishStatus: draft · ~${readMinutes} min`;
    const displayName = accountLabel || 'Crafter Station';
    return (
      <article
        className={`op-pv op-pv-editorial op-pv-article ${channelId.toLowerCase()} ${compact ? 'compact' : ''}`}
        data-preview-channel={channelId}
        aria-label={`Preview for ${channelDisplayName(channelId)}`}
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            {channelDisplayName(channelId)} · Draft
          </span>
          <div className="op-row">
            <span className="op-tag">{pubLabel}</span>
            {routePill}
          </div>
        </div>
        {(coverImage || channelId === 'Hashnode' || channelId === 'Ghost') && (
          <div className={`op-pv-cover${coverImage ? ' has-image' : ''}${coverImage && (coverImage.previewUrl || coverImage.url || mediaUrls[coverImage.id]) ? ' has-media' : ''}`}>
            {coverImage ? (
              (coverImage.previewUrl || coverImage.url || mediaUrls[coverImage.id]) ? (
                // oxlint-disable-next-line nextjs/no-img-element -- local blob:/data: preview URLs cannot use next/image
                <img
                  className="op-pv-cover-img"
                  src={coverImage.previewUrl || coverImage.url || mediaUrls[coverImage.id]}
                  alt={coverImage.fileName || `${channelDisplayName(channelId)} cover image`}
                  data-preview-media-image="true"
                />
              ) : (
                <div className="op-pv-cover-ready">
                  <ImageIcon size={18} />
                  <span>
                    Cover · {coverImage.fileName || coverImage.id.slice(0, 10)}{' '}
                    ({formatBytes(coverImage.bytes)})
                  </span>
                </div>
              )
            ) : (
              <div className="op-pv-cover-empty">
                <ImageIcon size={16} />
                <span>Optional cover image (up to 5 MB)</span>
              </div>
            )}
          </div>
        )}
        <div className="op-pv-editorial-body">
          <header className="op-pv-editorial-author">
            <span className="op-pv-avatar op-pv-avatar-sm" aria-hidden="true">
              {initialsFrom(accountLabel, 'CS')}
            </span>
            <div>
              <strong>{displayName}</strong>
              <small>
                Just now · {readMinutes} min read
              </small>
            </div>
          </header>
          <h3 className="op-pv-editorial-title">
            {title || `Draft title for ${channelDisplayName(channelId)}`}
          </h3>
          {subtitle && <p className="op-pv-subtitle">{subtitle}</p>}
          <div className="op-pv-hashtag-row">
            {tagsList.length > 0 ? (
              tagsList.map((tag) => (
                <span key={tag} className="op-pv-hashtag">
                  #{tag.replace(/^#/, '')}
                </span>
              ))
            ) : (
              <small>
                {maxTags ? `No tags (max. ${maxTags})` : 'No tags'}
              </small>
            )}
          </div>
          <p className="op-pv-text op-pv-editorial-excerpt">
            {body || `Add Markdown content for ${channelDisplayName(channelId)}.`}
          </p>
          <footer className="op-pv-editorial-footer" aria-hidden="true">
            <div className="op-pv-editorial-metrics">
              <span>
                <Heart size={14} /> Likes
              </span>
              <span>
                <MessageCircle size={14} /> Comments
              </span>
            </div>
            <div className="op-pv-editorial-metrics">
              <span className="op-pv-read-time">
                <BookOpen size={13} /> {readMinutes} min read
              </span>
              <span>
                <Bookmark size={14} />
              </span>
            </div>
          </footer>
        </div>
        {(tooManyTags || !title.trim() || !body.trim() || hasVideo) && (
          <div className="op-pv-alerts">
            {!title.trim() && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Add a draft title for {channelDisplayName(channelId)}.
              </div>
            )}
            {tooManyTags && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                {channelDisplayName(channelId)} allows up to {maxTags}{' '}
                tags per article.
              </div>
            )}
            {hasVideo && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Only images can be used as covers or attachments on{' '}
                {channelDisplayName(channelId)}.
              </div>
            )}
          </div>
        )}
      </article>
    );
  }

  if (channelId === 'Substack') {
    const subject = title.trim();
    const subtitle = settings.substack_subtitle?.trim() || '';
    return (
      <article
        className={`op-pv op-pv-email op-pv-substack ${compact ? 'compact' : ''}`}
        data-preview-channel="Substack"
        aria-label="Substack preview"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            <Mail size={13} /> Substack · Newsletter (draft: true)
          </span>
          {routePill}
        </div>
        <dl className="op-pv-email-meta">
          <div>
            <dt>Subject</dt>
            <dd>
              <strong>{subject || 'No subject'}</strong>
            </dd>
          </div>
          <div>
            <dt>Subtitle</dt>
            <dd>{subtitle || 'Optional subtitle'}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>Draft only · {'{{SUBSTACK_PUBLICATION_URL}}'}</dd>
          </div>
        </dl>
        <div className="op-pv-email-body">
          <p className="op-pv-text">
            {body || 'Write your Substack draft in Markdown.'}
          </p>
        </div>
        {(!subject || /[\r\n]/.test(subject)) && (
          <div className="op-pv-alert error" role="alert">
            <AlertTriangle size={15} />
            Use the internal title as a single-line subject.
          </div>
        )}
      </article>
    );
  }

  if (channelId === 'ProductHunt') {
    const tagline = settings.producthunt_tagline?.trim() ?? '';
    const makerComment = settings.producthunt_maker_comment?.trim() ?? '';
    const tooManyTopics = tagsList.length > 3;
    return (
      <article
        className={`op-pv op-pv-ph ${compact ? 'compact' : ''}`}
        data-preview-channel="ProductHunt"
        aria-label="Product Hunt preview"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">Product Hunt · Launch</span>
          {routePill}
        </div>
        <div className="ph-row" data-ph-feed-row="true">
          <span className="ph-thumb" aria-hidden="true">
            {selectedMedia.find((m) => m.mime.startsWith('image/')) ? (
              <PreviewMediaGrid items={selectedMedia.filter((m) => m.mime.startsWith('image/')).slice(0, 1)} urls={mediaUrls} />
            ) : (
              'P'
            )}
          </span>
          <div className="ph-copy">
            <strong>{title || 'Product name'}</strong>
            <small>{tagline || 'Add a tagline of up to 60 characters'}</small>
            {tagsList.length > 0 && <span className="ph-topics">{tagsList.slice(0, 3).join(' · ')}</span>}
          </div>
          <span className="ph-vote" aria-hidden="true">
            <ChevronUp size={14} />
            <span>-</span>
          </span>
        </div>
        <div className="op-row">
          {tagsList.length > 0 ? (
            tagsList.map((topic) => (
              <span key={topic} className="op-tag route">
                <Tag size={11} /> {topic}
              </span>
            ))
          ) : (
            <small>Up to 3 Product Hunt topics</small>
          )}
        </div>
        <p className="op-pv-text">
          {body || 'Describe your launch in up to 500 characters.'}
        </p>
        {makerComment && (
          <div className="op-pv-maker">
            <small>Maker comment</small>
            <p className="op-pv-text">{makerComment}</p>
          </div>
        )}
        {selectedMedia.length > 0 && (
          <div className="op-pv-media-strip">
            {selectedMedia.map((m) => (
              <span key={m.id} className="op-tag">
                {m.mime.startsWith('video/') ? (
                  <Film size={12} />
                ) : (
                  <ImageIcon size={12} />
                )}{' '}
                {m.fileName || m.id.slice(0, 8)} · {formatBytes(m.bytes)}
              </span>
            ))}
          </div>
        )}
        <CharMeter
          count={Array.from(tagline).length}
          max={60}
          label="tagline characters"
        />
        <CharMeter
          count={Array.from(body).length}
          max={500}
          label="description characters"
        />
        {(!tagline || Array.from(tagline).length > 60 || tooManyTopics) && (
          <div className="op-pv-alerts">
            {(!tagline || Array.from(tagline).length > 60) && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Enter a Product Hunt tagline of 1 to 60 characters.
              </div>
            )}
            {tooManyTopics && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Product Hunt allows up to 3 topics per launch.
              </div>
            )}
          </div>
        )}
      </article>
    );
  }

  if (channelId === 'YouTube') {
    const communityName = accountLabel?.trim() || 'Crafter Station';
    return (
      <article
        className={'op-pv op-pv-yt' + (compact ? ' compact' : '')}
        data-preview-channel="YouTube"
        data-youtube-community="true"
        aria-label="YouTube community post preview"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge"><ChannelLogo id="YouTube" size={14} /> YouTube · Community</span>
          {routePill}
        </div>
        <div className="yt-post">
          <div className="yt-avatar" aria-hidden="true">{communityName.slice(0, 1).toUpperCase()}</div>
          <div className="yt-main">
            <div className="yt-head">
              <span className="yt-name">{communityName}</span>
              <span className="yt-time">Just now</span>
            </div>
            {title.trim() && <p className="yt-title">{title}</p>}
            <p className="yt-text">{body || 'Share a post with your community.'}</p>
            {selectedMedia.length > 0 && <PreviewMediaGrid items={selectedMedia} urls={mediaUrls} />}
            <div className="yt-actions" aria-hidden="true">
              <span><ThumbsUp size={18} /></span>
              <span><ThumbsDown size={18} /></span>
              <span className="yt-comment"><MessageCircle size={18} /></span>
            </div>
          </div>
        </div>
      </article>
    );
  }

  if (channelId === 'dailydev') {
    // Run 24: daily.dev grid post card, measured from the official web app source
    // (dailydotdev/apps: cards/article/ArticleGrid.tsx, cards/common/Card.tsx,
    // CardCover, PostMetadata, ActionButtons, styles/base.css, tailwind config).
    const ddTitle = title.trim() || body.trim().split('\n')[0] || '';
    const ddLink = settings.dailydev_url?.trim() || body.match(/https?:\/\/[^\s)]+/)?.[0] || '';
    let ddDomain = '';
    try {
      ddDomain = ddLink ? new URL(ddLink).hostname.replace(/^www\./, '') : '';
    } catch {
      ddDomain = '';
    }
    const ddImage = settings.dailydev_image_url?.trim() ?? '';
    const sourceName = accountLabel || 'Your profile';
    return (
      <article
        className={`op-pv op-pv-dailydev ${compact ? 'compact' : ''}`}
        data-preview-channel="dailydev"
        aria-label="daily.dev preview"
      >
        <div className="op-pv-top op-pv-dailydev-route">
          <span className="op-pv-badge">
            <ChannelLogo id="dailydev" size={14} /> daily.dev
          </span>
          {routePill}
        </div>
        <div className="dd-card" data-dailydev-card="true">
          <div className="dd-text">
            <div className="dd-header">
              <span className="dd-source">
                <ChannelLogo id="dailydev" size={16} />
              </span>
              <span className="dd-source-name">{sourceName}</span>
              <span className="dd-read">{ddLink ? 'Read post' : 'Read article'}</span>
            </div>
            <h3 className="dd-title">{ddTitle || 'Your daily.dev post title'}</h3>
          </div>
          <div className="dd-space" />
          <div className="dd-meta">
            <span>now</span>
            {ddDomain && (
              <>
                <span className="dd-sep" aria-hidden="true">·</span>
                <span>{ddDomain}</span>
              </>
            )}
          </div>
          {ddImage && /^https?:\/\//.test(ddImage) ? (
            <div className="dd-cover" aria-hidden="true" style={{ backgroundImage: `url(${JSON.stringify(ddImage)})` }} />
          ) : (
            <div className="dd-cover dd-cover-empty" aria-hidden="true" />
          )}
          {body.trim() && !ddLink && <p className="dd-content">{body}</p>}
          {body.trim() && ddLink && body.trim() !== ddLink && (
            <p className="dd-content">{body}</p>
          )}
          <div className="dd-actions" aria-hidden="true">
            <span>Upvote</span>
            <span>Comment</span>
            <span>Downvote</span>
            <span className="dd-actions-right">Copy link</span>
          </div>
        </div>
      </article>
    );
  }

  if (channelId === 'HackerNews') {
    const hn = analyzeHackerNewsTitle(title);
    const hnUrl = settings.hn_url?.trim() ?? '';
    let domain = '';
    if (hnUrl) {
      try {
        domain = new URL(hnUrl).hostname.replace(/^www\./, '');
      } catch {
        domain = '';
      }
    }
    return (
      <article
        className={`op-pv op-pv-hn ${compact ? 'compact' : ''}`}
        data-preview-channel="HackerNews"
        aria-label="Hacker News preview"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            Hacker News · {hn.isShowHn ? 'Show HN' : 'Submission'}
          </span>
          {routePill}
        </div>
        <div className="op-pv-hn-row">
          <span className="op-pv-hn-arrow" aria-hidden="true">
            ▲
          </span>
          <div className="op-pv-hn-main">
            <h3 className="op-pv-article-title">
              {hn.title || 'Show HN: A factual title of up to 80 characters'}
            </h3>
            <small>
              {domain ? `(${domain}) · ` : 'text post · '}by{' '}
              {accountLabel || '{{HN_USERNAME}}'}
            </small>
          </div>
        </div>
        {hnUrl && (
          <div className="op-pv-link-box">
            <Link2 size={15} />
            <span>{hnUrl}</span>
          </div>
        )}
        {body.trim() && <p className="op-pv-text">{body}</p>}
        <CharMeter
          count={hn.charCount}
          max={80}
          label="title characters"
        />
        {(hn.tooLong ||
          hn.hasExclamation ||
          hn.hasExcessiveCaps ||
          hn.hasClickbait ||
          (hnUrl && Boolean(body.trim())) ||
          media.length > 0) && (
          <div className="op-pv-alerts">
            {hn.tooLong && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Hacker News titles cannot exceed 80 characters.
              </div>
            )}
            {(hn.hasExclamation || hn.hasExcessiveCaps || hn.hasClickbait) && (
              <div className="op-pv-alert warn">
                <AlertTriangle size={15} />
                Avoid exclamation marks, excessive capitalization and promotional language.
              </div>
            )}
            {hnUrl && body.trim() && (
              <div className="op-pv-alert warn">
                <AlertTriangle size={15} />
                Hacker News accepts either a URL or text per submission.
              </div>
            )}
            {media.length > 0 && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Hacker News does not support media attachments.
              </div>
            )}
          </div>
        )}
      </article>
    );
  }

  if (channelId === 'Email') {
    const subject = title.trim();
    return (
      <article
        className={`op-pv op-pv-email ${compact ? 'compact' : ''}`}
        data-preview-channel="Email"
        aria-label="Email preview (Resend)"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            <Mail size={13} /> Email · Resend newsletter
          </span>
          {routePill}
        </div>
        <dl className="op-pv-email-meta">
          <div>
            <dt>Subject</dt>
            <dd>
              <strong>{subject || 'No subject'}</strong>
            </dd>
          </div>
          <div>
            <dt>Segment</dt>
            <dd>
              {accountLabel || 'Crafter audience ({{SUBSCRIBER_EMAIL}})'}
            </dd>
          </div>
          <div>
            <dt>Sender</dt>
            <dd>{'{{RESEND_FROM_EMAIL}}'} without expanding the list</dd>
          </div>
        </dl>
        <div className="op-pv-email-body">
          <p className="op-pv-text">
            {body || 'Write your email to preview it.'}
          </p>
        </div>
        {(!subject || /[\r\n]/.test(subject)) && (
          <div className="op-pv-alert error" role="alert">
            <AlertTriangle size={15} />
            Use the internal title as a single-line subject.
          </div>
        )}
      </article>
    );
  }

  return (
    <article
      className={`op-pv op-pv-generic ${compact ? 'compact' : ''}`}
      data-preview-channel={channelId}
      aria-label={`Preview for ${channelDisplayName(channelId)}`}
    >
      <div className="op-pv-top">
        <span className="op-pv-badge">{channelDisplayName(channelId)}</span>
        {routePill}
      </div>
      {modeCoverItems.length > 0 && (
        <ModePreviewCover
          item={modeCoverItems[0]}
          url={modeCoverUrls[modeCoverItems[0].id]}
          label={channelId === 'Spotify' ? 'Cover' : channelId === 'Twitch' ? 'Thumbnail' : 'Gallery image'}
          shape={channelId === 'Spotify' ? 'square' : 'wide'}
        />
      )}
      {title && <h3 className="op-pv-article-title">{title}</h3>}
      {(channelId === 'LumaEventPage' || channelId === 'Eventbrite') &&
        (settings.event_start?.trim() || settings.event_end?.trim() || settings.event_location?.trim()) && (
          <p className="op-pv-event-meta" data-preview-event-meta="true">
            {[settings.event_start?.trim(), settings.event_end?.trim()].filter(Boolean).join(' to ')}
            {(settings.event_start?.trim() || settings.event_end?.trim()) && settings.event_location?.trim() ? ' · ' : ''}
            {settings.event_location?.trim()}
          </p>
        )}
      {familyMetaLines(channelId, settings).length > 0 && (
        <dl className="op-pv-family-meta" data-preview-family-meta={channelId}>
          {familyMetaLines(channelId, settings).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="op-pv-text">
        {body || `Waiting for content for ${channelDisplayName(channelId)}.`}
      </p>
      <CharMeter
        count={preview(channelId, body).count}
        max={preview(channelId, body).max}
        label={preview(channelId, body).unit}
      />
      <FirstCommentBlock text={firstComment} max={firstCommentLimit} channel={channelId} />
    </article>
  );
}

export function extractPreviewFromQueueItem(
  detailItem: {
    channelId: string;
    connectorId: string;
    accountLabel: string | null;
    payloadPreview: unknown;
  },
  runItem?: Item,
  draftTitle = '',
): ChannelPreviewProps {
  const payload =
    detailItem.payloadPreview &&
    typeof detailItem.payloadPreview === 'object'
      ? (detailItem.payloadPreview as Record<string, unknown>)
      : {};
  let title = draftTitle;
  let body = '';
  const settings: Record<string, string> = {};

  if (typeof payload.text === 'string') body = payload.text;
  else if (typeof payload.commentary === 'string') body = payload.commentary;
  else if (typeof payload.caption === 'string') body = payload.caption;
  else if (typeof payload.status === 'string') body = payload.status;
  else if (typeof payload.description === 'string') body = payload.description;
  else if (typeof payload.descriptionMarkdown === 'string')
    body = payload.descriptionMarkdown;
  else if (typeof payload.content === 'string') body = payload.content;
  else if (typeof payload.body_markdown === 'string')
    body = payload.body_markdown;
  else if (typeof payload.body === 'string') body = payload.body;

  if (typeof payload.subject === 'string') title = payload.subject;
  else if (typeof payload.title === 'string') title = payload.title;
  else if (typeof payload.name === 'string') title = payload.name;
  else if (typeof payload.draft_title === 'string') title = payload.draft_title;

  // Typefully platforms.{platform}.posts[].text
  if (payload.platforms && typeof payload.platforms === 'object') {
    const platforms = payload.platforms as Record<
      string,
      { posts?: { text?: string }[] }
    >;
    const firstPlatform = Object.values(platforms)[0];
    if (firstPlatform?.posts?.length) {
      body = firstPlatform.posts.map((p) => p.text ?? '').join('\n\n\n\n');
    }
  }

  // Postiz posts[0].value[].content or Ghost Admin posts[0]
  if (Array.isArray(payload.posts) && payload.posts.length > 0) {
    const first = payload.posts[0] as {
      value?: { content?: string }[];
      title?: string;
      markdown?: string;
      tags?: { name?: string }[];
    };
    if (Array.isArray(first?.value)) {
      body = first.value.map((v) => v.content ?? '').join('\n\n\n\n');
    } else if (typeof first?.markdown === 'string') {
      body = first.markdown;
      if (typeof first.title === 'string') title = first.title;
      if (Array.isArray(first.tags))
        settings.ghost_tags = first.tags
          .map((t) => t.name ?? '')
          .filter(Boolean)
          .join(', ');
    }
  }

  // Hashnode GraphQL variables.input
  if (payload.variables && typeof payload.variables === 'object') {
    const vars = payload.variables as {
      input?: {
        title?: string;
        contentMarkdown?: string;
        publicationId?: string;
        tags?: { name?: string; slug?: string }[];
      };
    };
    const input = vars.input;
    if (input) {
      if (typeof input.title === 'string') title = input.title;
      if (typeof input.contentMarkdown === 'string')
        body = input.contentMarkdown;
      if (typeof input.publicationId === 'string')
        settings.hashnode_publication = input.publicationId;
      if (Array.isArray(input.tags))
        settings.hashnode_tags = input.tags
          .map((t) => t.name || t.slug || '')
          .filter(Boolean)
          .join(', ');
    }
  }

  // Medium / Substack / Product Hunt / Hacker News native fields
  if (detailItem.channelId === 'Medium') {
    if (typeof payload.subtitle === 'string')
      settings.medium_subtitle = payload.subtitle;
    if (Array.isArray(payload.tags))
      settings.medium_tags = payload.tags
        .filter((t): t is string => typeof t === 'string')
        .join(', ');
  }
  if (
    detailItem.channelId === 'Substack' &&
    typeof payload.subtitle === 'string'
  ) {
    settings.substack_subtitle = payload.subtitle;
  }
  if (detailItem.channelId === 'ProductHunt') {
    if (typeof payload.tagline === 'string')
      settings.producthunt_tagline = payload.tagline;
    if (typeof payload.maker_comment === 'string')
      settings.producthunt_maker_comment = payload.maker_comment;
    if (Array.isArray(payload.topics))
      settings.producthunt_topics = payload.topics
        .filter((t): t is string => typeof t === 'string')
        .join(', ');
  }
  if (detailItem.channelId === 'HackerNews' && typeof payload.url === 'string') {
    settings.hn_url = payload.url;
  }

  // Native Threads Graph API two-step flow (create_container -> publish_container)
  if (Array.isArray(payload.steps) && payload.steps.length > 0) {
    const containerTexts = (
      payload.steps as {
        action?: string;
        body?: { text?: string };
      }[]
    )
      .filter(
        (s) => s.action === 'create_container' && typeof s.body?.text === 'string',
      )
      .map((s) => s.body!.text!);
    const postCount =
      typeof payload.postCount === 'number' && payload.postCount > 0
        ? payload.postCount
        : containerTexts.length;
    if (containerTexts.length > 0) {
      body = containerTexts.slice(0, postCount).join('\n\n\n\n');
    }
  }

  // Native Bluesky record.text
  if (payload.record && typeof payload.record === 'object') {
    const rec = payload.record as { text?: string };
    if (typeof rec.text === 'string') body = rec.text;
  }

  // Native Dev.to article
  if (payload.article && typeof payload.article === 'object') {
    const article = payload.article as {
      title?: string;
      body_markdown?: string;
      tags?: string[];
    };
    if (typeof article.title === 'string') title = article.title;
    if (typeof article.body_markdown === 'string') body = article.body_markdown;
    if (Array.isArray(article.tags))
      settings.devto_tags = article.tags.join(', ');
  }

  // Postly Dev.to tags
  if (Array.isArray(payload.tags) && detailItem.channelId === 'Devto') {
    settings.devto_tags = payload.tags
      .filter((t): t is string => typeof t === 'string')
      .join(', ');
  }

  // Reddit fields
  if (typeof payload.subreddit === 'string')
    settings.reddit_subreddit = payload.subreddit;
  if (typeof payload.flair_id === 'string')
    settings.reddit_flair = payload.flair_id;
  if (typeof payload.kind === 'string') settings.reddit_kind = payload.kind;
  if (typeof payload.url === 'string') settings.reddit_link = payload.url;
  if (detailItem.channelId === 'Reddit' && typeof payload.title === 'string')
    settings.reddit_title = payload.title;

  // Mastodon visibility
  if (
    detailItem.channelId === 'Mastodon' &&
    typeof payload.visibility === 'string'
  )
    settings.mastodon_visibility = payload.visibility;

  // First comment / auto-plug
  if (
    typeof payload.firstComment === 'string' &&
    payload.firstComment.trim() &&
    supportsFirstComment(detailItem.channelId)
  ) {
    settings[firstCommentSettingKey(detailItem.channelId)] =
      payload.firstComment.trim();
  }

  return {
    channelId: detailItem.channelId,
    connectorId: detailItem.connectorId,
    accountLabel: detailItem.accountLabel,
    title,
    body,
    settings,
    diagnostics: runItem?.diagnostics,
    compact: true,
  };
}

// Run 22: Game, Stream and Music/Podcast fields shown on the family's lead channel preview.
function familyMetaLines(
  channelId: string,
  settings: Record<string, string>,
): [string, string][] {
  const pick = (pairs: [string, string | undefined][]) =>
    pairs
      .map(([label, value]) => [label, value?.trim() ?? ''] as [string, string])
      .filter(([, value]) => value);
  // Run 23: family fields only show while the draft's content type matches.
  const type = settings.content_type?.trim() || 'social';
  if (channelId === 'X' && type === 'game')
    return pick([
      ['Platforms', settings.game_platforms],
      ['Genre', settings.game_genre],
      ['Release date', settings.game_release_date],
      ['Store', settings.game_store_links],
      ['Trailer', settings.game_trailer],
    ]);
  if (channelId === 'Twitch' && type === 'stream')
    return pick([
      ['Stream', settings.stream_title],
      ['Starts', settings.stream_start],
      ['Category', settings.stream_category],
      ['Platforms via Restream', settings.stream_platforms],
    ]);
  if (channelId === 'Spotify' && type === 'music')
    return pick([
      ['Release', settings.music_release_title],
      ['Artist', settings.music_artist],
      ['Release date', settings.music_release_date],
      ['ISRC', settings.music_isrc],
      ['UPC', settings.music_upc],
      ['Episode', settings.podcast_episode],
    ]);
  return [];
}
