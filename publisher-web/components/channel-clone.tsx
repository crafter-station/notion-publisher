'use client';
// #187: presentational pieces of the channel clones shared by the composer
// editor (the editor IS the post) and the preview drawer (ChannelPreviewCard).
// Every measured value lives in app/channel-clone.css as --ccl-* tokens;
// sources and dates are in docs/open-publisher/channel-render-tokens.md.
import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from 'react';
import {
  BadgeCheck,
  BarChart2,
  Bookmark,
  Earth,
  Film,
  Heart,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Music,
  Repeat2,
  Send,
  Share,
  ThumbsUp,
} from 'lucide-react';

export const CLONE_CHANNELS = ['Facebook', 'Instagram', 'LinkedIn', 'Threads', 'TikTok', 'X', 'Bluesky', 'Mastodon'] as const;
export type CloneChannel = (typeof CLONE_CHANNELS)[number];
export const isCloneChannel = (id: string): id is CloneChannel => (CLONE_CHANNELS as readonly string[]).includes(id);

type Family = 'rail' | 'card' | 'visual';
const FAMILY: Record<CloneChannel, Family> = {
  X: 'rail', Threads: 'rail', Bluesky: 'rail', Mastodon: 'rail',
  LinkedIn: 'card', Facebook: 'card',
  Instagram: 'visual', TikTok: 'visual',
};
export const cloneFamily = (channel: CloneChannel) => FAMILY[channel];

// ── Identity ───────────────────────────────────────────────────────────────

export function initialsFrom(label: string | null | undefined, fallback = 'CS'): string {
  const clean = (label ?? '').replace(/^[@/u]+/, '').trim();
  if (!clean) return fallback;
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export function handleFrom(label: string | null | undefined, fallback = 'crafterstation'): string {
  const clean = (label ?? '').trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '');
  return clean || fallback;
}

export type CloneIdentity = { name: string; handle: string; initials: string };

/** Same fallbacks as the preview drawer so editor and preview always agree. */
export function cloneIdentity(label?: string | null, handle?: string | null): CloneIdentity {
  return {
    name: label || 'Crafter Station',
    handle: handleFrom(handle || label, 'crafterstation'),
    initials: initialsFrom(label, 'CS'),
  };
}

/** The handle exactly as each platform prints it. */
export function platformHandle(channel: CloneChannel, handle: string): string {
  if (channel === 'Bluesky') return '@' + (handle.includes('.') ? handle : handle + '.bsky.social');
  if (channel === 'Mastodon') return '@' + handle + '@mastodon.social';
  if (channel === 'Threads' || channel === 'Instagram') return handle;
  return '@' + handle;
}

// ── "See more" folds ───────────────────────────────────────────────────────

/** Where the platform cuts the text behind "see more"/"...more" (null = never). */
export function foldIndex(channel: string, text: string): number | null {
  const limit = channel === 'LinkedIn' ? 210 : channel === 'Instagram' ? 125 : channel === 'Facebook' ? 477 : channel === 'X' ? 280 : 0;
  if (!limit) return null;
  if (channel === 'LinkedIn' || channel === 'Instagram') {
    // Three visible lines, or the character limit, whichever comes first.
    let at = -1;
    for (let line = 0; line < 3; line++) {
      at = text.indexOf('\n', at + 1);
      if (at < 0) break;
    }
    if (at >= 0 && Array.from(text.slice(0, at)).length <= limit) return at;
  }
  const chars = Array.from(text);
  if (chars.length <= limit) return null;
  const cut = chars.slice(0, limit).join('').length;
  // The platforms never cut a word in half: back up to the last space when one is close.
  const space = text.slice(0, cut + 1).search(/\s\S*$/);
  return space > 0 && cut - space <= 24 ? space : cut;
}

export const FOLD_LABEL: Record<string, string> = {
  LinkedIn: '…more',
  Instagram: '… more',
  Facebook: 'See more',
  X: 'Show more',
};

export function splitFold(channel: string, text: string): { above: string; below: string } {
  const at = foldIndex(channel, text);
  if (at === null) return { above: text, below: '' };
  return { above: text.slice(0, at), below: text.slice(at) };
}

// ── Rich text: links, mentions and hashtags in platform colors ─────────────

type Token = { kind: 'text' | 'link' | 'mention' | 'tag'; value: string };
const TOKEN = /(https?:\/\/[^\s<>]+|www\.[^\s<>]+)|(@[\w.-]+(?:@[\w.-]+\.[a-z]{2,})?)|(#[\p{L}\p{N}_]+)/giu;

// Which entities each platform colors in a plain published text. Instagram
// does not link URLs in captions; LinkedIn and Facebook only link tagged
// people (plain "@name" stays text).
const COLORED: Record<CloneChannel, Token['kind'][]> = {
  X: ['link', 'mention', 'tag'],
  Threads: ['link', 'mention', 'tag'],
  Bluesky: ['link', 'mention', 'tag'],
  Mastodon: ['link', 'mention', 'tag'],
  LinkedIn: ['link', 'tag'],
  Facebook: ['link', 'tag'],
  Instagram: ['mention', 'tag'],
  TikTok: ['mention', 'tag'],
};

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const start = match.index ?? 0;
    const before = start > 0 ? text[start - 1] : '';
    if ((match[2] || match[3]) && before && /[\p{L}\p{N}_]/u.test(before)) continue;
    let value = match[0];
    if (match[1]) value = value.replace(/[.,!?;:)\]]+$/, '');
    if (start > last) out.push({ kind: 'text', value: text.slice(last, start) });
    out.push({ kind: match[1] ? 'link' : match[2] ? 'mention' : 'tag', value });
    last = start + value.length;
  }
  if (last < text.length) out.push({ kind: 'text', value: text.slice(last) });
  return out;
}

export function CloneRichText({ channel, text }: { channel: CloneChannel; text: string }) {
  const colored = COLORED[channel];
  return (
    <>
      {tokenize(text).map((token, i) =>
        token.kind !== 'text' && colored.includes(token.kind)
          ? <span key={i} className={'ccl-' + token.kind} data-ccl-entity={token.kind}>{token.value}</span>
          : token.value,
      )}
    </>
  );
}

/** Read-only post text with the platform's fold ("...more" expands it). */
export function CloneText({ channel, text, placeholder, prefix }: { channel: CloneChannel; text: string; placeholder: string; prefix?: string }) {
  const [expanded, setExpanded] = useState(false);
  const { above, below } = splitFold(channel, text);
  return (
    <p className="ccl-text op-pv-text" data-ccl-text="true">
      {prefix && <strong className="ccl-prefix">{prefix} </strong>}
      {text ? <CloneRichText channel={channel} text={expanded ? text : above} /> : <span className="ccl-placeholder">{placeholder}</span>}
      {below && !expanded && (
        <button type="button" className="ccl-more op-pv-li-more" onClick={() => setExpanded(true)}>{FOLD_LABEL[channel]}</button>
      )}
    </p>
  );
}

// ── Editable text that sits exactly where the post text is ─────────────────

export type CloneTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> };

/**
 * A transparent textarea over a mirror of the same text. The mirror paints the
 * platform colors for links, mentions and hashtags and dims the part hidden
 * behind the platform's "see more"; both layers share every typography token,
 * so the caret lands exactly on the rendered glyphs.
 */
export function CloneEditor({ channel, value, textarea, prefix }: {
  channel: CloneChannel;
  value: string;
  textarea: CloneTextareaProps;
  /** Inline bold prefix (Instagram caption username). */
  prefix?: string;
}) {
  const fold = foldIndex(channel, value);
  const prefixRef = useRef<HTMLElement>(null);
  const [indent, setIndent] = useState(0);
  useLayoutEffect(() => {
    const node = prefixRef.current;
    if (!node) return;
    const measure = () => setIndent(node.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [prefix]);
  const { ref, className, style, ...rest } = textarea;
  return (
    <div className="ccl-edit" data-ccl-editor={channel} data-fold={fold === null ? undefined : fold}>
      <div className="ccl-edit-mirror ccl-text" aria-hidden="true">
        {prefix && <strong className="ccl-prefix" ref={prefixRef}>{prefix}{' '}</strong>}
        <CloneRichText channel={channel} text={fold === null ? value : value.slice(0, fold)} />
        {fold !== null && (
          <>
            <span className="ccl-fold" data-ccl-fold={FOLD_LABEL[channel]}><span className="ccl-fold-label">{FOLD_LABEL[channel]}</span></span>
            <span className="ccl-folded"><CloneRichText channel={channel} text={value.slice(fold)} /></span>
          </>
        )}
        {'\u200b'}
      </div>
      <textarea
        {...rest}
        ref={ref}
        value={value}
        className={'ccl-edit-input ccl-text' + (className ? ' ' + className : '')}
        style={prefix ? { ...style, textIndent: indent } : style}
        spellCheck={rest.spellCheck ?? true}
      />
    </div>
  );
}

// ── Avatar, header, actions, media ─────────────────────────────────────────

export function CloneAvatar({ channel, identity, src }: { channel: CloneChannel; identity: CloneIdentity; src?: string }) {
  return (
    <span className="ccl-avatar" data-ccl-avatar={channel} aria-hidden="true">
      {src
        // oxlint-disable-next-line nextjs/no-img-element -- brand logos are local or data URLs
        ? <img src={src} alt="" />
        : identity.initials}
    </span>
  );
}

function Verified() {
  return <BadgeCheck className="ccl-verified op-pv-verified" aria-label="Verified" />;
}

export function CloneHeader({ channel, identity, time = 'now', index, count, verified = channel === 'X', end }: {
  channel: CloneChannel;
  identity: CloneIdentity;
  time?: string;
  index?: number;
  count?: number;
  verified?: boolean;
  end?: ReactNode;
}) {
  const position = count && count > 1 && index !== undefined ? index + 1 + '/' + count : null;
  const handle = platformHandle(channel, identity.handle);
  if (channel === 'LinkedIn' || channel === 'Facebook') {
    return (
      <header className="ccl-head" data-ccl-head={channel}>
        <div className="ccl-head-meta">
          <span className="ccl-name-row"><strong className="ccl-name">{identity.name}</strong>{verified && <Verified />}{channel === 'LinkedIn' && <span className="ccl-muted ccl-degree"> • You</span>}</span>
          {channel === 'LinkedIn' && <small className="ccl-sub">{handle}</small>}
          <small className="ccl-sub ccl-time">{channel === 'LinkedIn' ? time : 'Just now'}{position ? ' · ' + position : ''} · <Earth className="ccl-globe" aria-hidden="true" /></small>
        </div>
        <MoreHorizontal className="ccl-more-icon" aria-hidden="true" />
        {end}
      </header>
    );
  }
  if (channel === 'Mastodon') {
    return (
      <header className="ccl-head" data-ccl-head={channel}>
        <div className="ccl-head-meta">
          <span className="ccl-name-row"><strong className="ccl-name">{identity.name}</strong><span className="ccl-muted ccl-dot">•</span><span className="ccl-muted ccl-time">{position ?? time}</span></span>
          <small className="ccl-sub ccl-handle">{handle}</small>
        </div>
        {end}
      </header>
    );
  }
  if (channel === 'Instagram') {
    return (
      <header className="ccl-head" data-ccl-head={channel}>
        <span className="ccl-name-row"><strong className="ccl-name">{identity.handle}</strong>{verified && <Verified />}<span className="ccl-muted ccl-dot">•</span><span className="ccl-muted ccl-time">{time}</span></span>
        <MoreHorizontal className="ccl-more-icon" aria-hidden="true" />
        {end}
      </header>
    );
  }
  // X, Threads, Bluesky: one line.
  return (
    <header className="ccl-head" data-ccl-head={channel}>
      <span className="ccl-name-row">
        <strong className="ccl-name">{channel === 'Threads' ? identity.handle : identity.name}</strong>
        {verified && <Verified />}
        {channel !== 'Threads' && <span className="ccl-muted ccl-handle">{handle}</span>}
        <span className="ccl-muted ccl-dot">·</span>
        <span className="ccl-muted ccl-time">{position ?? time}</span>
      </span>
      {channel === 'Threads' && <MoreHorizontal className="ccl-more-icon" aria-hidden="true" />}
      {end}
    </header>
  );
}

const LEGACY_ACTIONS: Partial<Record<CloneChannel, string>> = {
  X: 'op-pv-native-actions op-pv-x-actions',
  Threads: 'op-pv-native-actions op-pv-threads-actions',
  Bluesky: 'op-pv-native-actions op-pv-bsky-actions',
  LinkedIn: 'op-pv-li-actions',
};

/** The platform's action row, as decoration (never interactive). */
export function CloneActions({ channel }: { channel: CloneChannel }) {
  const cls = 'ccl-actions ' + (LEGACY_ACTIONS[channel] ?? '');
  const a = (icon: ReactNode, label?: string) => <span className="ccl-action">{icon}{label && <span className="ccl-action-label">{label}</span>}</span>;
  if (channel === 'LinkedIn')
    return <div className={cls} aria-hidden="true" data-ccl-actions={channel}>{a(<ThumbsUp />, 'Like')}{a(<MessageCircle />, 'Comment')}{a(<Repeat2 />, 'Repost')}{a(<Send />, 'Send')}</div>;
  if (channel === 'Facebook')
    return <div className={cls} aria-hidden="true" data-ccl-actions={channel}>{a(<ThumbsUp />, 'Like')}{a(<MessageCircle />, 'Comment')}{a(<Share />, 'Share')}</div>;
  if (channel === 'Instagram')
    return (
      <div className={cls} aria-hidden="true" data-ccl-actions={channel}>
        <span className="ccl-actions-group">{a(<Heart />)}{a(<MessageCircle />)}{a(<Send />)}</span>
        {a(<Bookmark />)}
      </div>
    );
  if (channel === 'TikTok')
    return <div className={cls} aria-hidden="true" data-ccl-actions={channel}>{a(<Heart />)}{a(<MessageCircle />)}{a(<Bookmark />)}{a(<Share />)}</div>;
  if (channel === 'Threads')
    return <div className={cls} aria-hidden="true" data-ccl-actions={channel}>{a(<Heart />)}{a(<MessageCircle />)}{a(<Repeat2 />)}{a(<Send />)}</div>;
  if (channel === 'Mastodon')
    return (
      <div className={cls} aria-hidden="true" data-ccl-actions={channel}>
        <span className="ccl-actions-group">{a(<MessageCircle />)}{a(<Repeat2 />)}{a(<Heart />)}</span>
        <span className="ccl-actions-group">{a(<Link2 />)}{a(<Bookmark />)}{a(<MoreHorizontal />)}</span>
      </div>
    );
  if (channel === 'Bluesky')
    return (
      <div className={cls} aria-hidden="true" data-ccl-actions={channel}>
        <span className="ccl-actions-group">{a(<MessageCircle />)}{a(<Repeat2 />)}{a(<Heart />)}</span>
        <span className="ccl-actions-group">{a(<Bookmark />)}{a(<Share />)}{a(<MoreHorizontal />)}</span>
      </div>
    );
  return (
    <div className={cls} aria-hidden="true" data-ccl-actions={channel}>
      {a(<MessageCircle />)}{a(<Repeat2 />)}{a(<Heart />)}{a(<BarChart2 />)}
      <span className="ccl-actions-group">{a(<Bookmark />)}{a(<Share />)}</span>
    </div>
  );
}

export type CloneAttrs = HTMLAttributes<HTMLElement> & { [key: `data-${string}`]: string | number | boolean | undefined };

export type CloneMediaItem = { id: string; mime: string; src?: string; fileName?: string; bytes?: number };

function MediaTile({ item }: { item: CloneMediaItem }) {
  const isVideo = item.mime.startsWith('video/');
  const label = item.fileName || item.id.slice(0, 8);
  return (
    <div className={'ccl-media-tile' + (item.src ? ' has-media' : '')} data-ccl-media-item={item.id}>
      {item.src && item.mime.startsWith('image/') ? (
        // oxlint-disable-next-line nextjs/no-img-element -- local blob:/data: preview URLs cannot use next/image
        <img src={item.src} alt={label} data-preview-media-image="true" />
      ) : item.src && isVideo ? (
        <video src={item.src} muted playsInline preload="metadata" data-preview-media-video="true" />
      ) : (
        <span className="ccl-media-empty">{isVideo ? <Film aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}<small>{label}</small></span>
      )}
    </div>
  );
}

/** Media laid out the way each platform shows it (grid, carousel or 9:16). */
export function CloneMedia({ channel, items, attrs }: { channel: CloneChannel; items: CloneMediaItem[]; attrs?: CloneAttrs }) {
  const [slide, setSlide] = useState(0);
  if (!items.length) return null;
  if (channel === 'Instagram') {
    const active = Math.min(slide, items.length - 1);
    return (
      <div className="ccl-media ccl-carousel" data-ccl-media={channel} data-count={items.length} {...attrs}>
        <div className="ccl-carousel-frame"><MediaTile item={items[active]} />
          {items.length > 1 && <span className="ccl-carousel-count" aria-hidden="true">{active + 1}/{items.length}</span>}
        </div>
        {items.length > 1 && (
          <div className="ccl-dots op-pv-ig-dots" role="tablist" aria-label="Carousel slides">
            {items.slice(0, 10).map((item, i) => (
              <button key={item.id} type="button" role="tab" aria-selected={i === active} aria-label={'Show slide ' + (i + 1)}
                className={i === active ? 'active' : ''} onClick={() => setSlide(i)} />
            ))}
          </div>
        )}
      </div>
    );
  }
  const shown = channel === 'Threads' ? items : items.slice(0, 4);
  return (
    <div className={'ccl-media op-pv-media-strip' + (channel === 'Threads' && shown.length > 1 ? ' ccl-row' : ' ccl-grid')}
      data-ccl-media={channel} data-count={shown.length} {...attrs}>
      {shown.map((item) => <MediaTile key={item.id} item={item} />)}
    </div>
  );
}

// ── Post and frame ─────────────────────────────────────────────────────────

/**
 * One post as the platform renders it. `body` is either read-only text
 * (CloneText) or the in-place editor (CloneEditor); `footer` carries studio
 * chrome (counter, per-post tools) that is not part of the platform render.
 */
export function ClonePost({ channel, identity, avatarSrc, index = 0, count = 1, time, body, media = [], mediaAttrs, afterMedia, footer, headEnd, attrs }: {
  channel: CloneChannel;
  identity: CloneIdentity;
  avatarSrc?: string;
  index?: number;
  count?: number;
  time?: string;
  body: ReactNode;
  media?: CloneMediaItem[];
  mediaAttrs?: CloneAttrs;
  /** Shown where media goes when there is none (link card). */
  afterMedia?: ReactNode;
  footer?: ReactNode;
  headEnd?: ReactNode;
  attrs?: CloneAttrs;
}) {
  const family = FAMILY[channel];
  const { className: extraClass, ...rest } = attrs ?? {};
  const postProps = { ...rest, className: 'ccl-post' + (extraClass ? ' ' + extraClass : ''), 'data-ccl-post': index };
  const connector = index < count - 1;
  const header = <CloneHeader channel={channel} identity={identity} time={time} index={index} count={count} end={headEnd} />;
  const avatar = <CloneAvatar channel={channel} identity={identity} src={avatarSrc} />;
  if (family === 'rail') {
    return (
      <article {...postProps}>
        <div className="ccl-rail">
          {avatar}
          {connector && <span className="ccl-connector" data-ccl-connector={channel} aria-hidden="true" />}
        </div>
        <div className="ccl-main">
          {header}
          <div className="ccl-body">{body}</div>
          <CloneMedia channel={channel} items={media} attrs={mediaAttrs} />
          {!media.length && afterMedia}
          <CloneActions channel={channel} />
          {footer}
        </div>
      </article>
    );
  }
  if (channel === 'TikTok') {
    const cover = media[0];
    return (
      <article {...postProps}>
        <div className="ccl-tiktok-frame" data-preview-visual-frame="TikTok">
          {cover && <div className="ccl-tiktok-cover" {...mediaAttrs}><MediaTile item={cover} /></div>}
          {media.length > 1 && <span className="ccl-carousel-count" aria-hidden="true">1/{media.length}</span>}
          <div className="ccl-tiktok-side">
            {avatar}
            <CloneActions channel={channel} />
          </div>
          <div className="ccl-tiktok-caption">
            <strong className="ccl-name">{platformHandle(channel, identity.handle)}</strong>
            <div className="ccl-body">{body}</div>
            <span className="ccl-tiktok-sound" aria-hidden="true"><Music /> original sound - {identity.name}</span>
          </div>
        </div>
        {footer}
      </article>
    );
  }
  if (channel === 'Instagram') {
    return (
      <article {...postProps}>
        <div className="ccl-ig-head">{avatar}{header}</div>
        {media.length ? <CloneMedia channel={channel} items={media} attrs={mediaAttrs} /> : <div className="ccl-ig-empty" data-preview-visual-frame="Instagram"><ImageIcon aria-hidden="true" /></div>}
        <CloneActions channel={channel} />
        <div className="ccl-body">{body}</div>
        {footer}
      </article>
    );
  }
  // LinkedIn, Facebook
  return (
    <article {...postProps}>
      <div className="ccl-card-head">{avatar}{header}</div>
      <div className="ccl-body">{body}</div>
      <CloneMedia channel={channel} items={media} attrs={mediaAttrs} />
      {!media.length && afterMedia}
      <CloneActions channel={channel} />
      {footer}
      {connector && <span className="ccl-connector" data-ccl-connector={channel} aria-hidden="true" />}
    </article>
  );
}

/** Root of a clone: carries the channel's tokens (colors, fonts, sizes). */
export function CloneFrame({ channel, children, className, attrs }: {
  channel: CloneChannel;
  children: ReactNode;
  className?: string;
  attrs?: CloneAttrs;
}) {
  return (
    <div className={'ccl' + (className ? ' ' + className : '')} data-ccl={channel} data-ccl-family={FAMILY[channel]} {...attrs}>
      {children}
    </div>
  );
}

// Link cards moved from channel-preview-card.tsx so the editor clone and the preview drawer share one card (#187).
export function extractFirstUrl(text: string): string | null {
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

export function CloneLinkCard({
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
