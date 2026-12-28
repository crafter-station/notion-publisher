'use client';
import {
  AlertTriangle,
  AtSign,
  CheckCircle2,
  Eye,
  Film,
  Image as ImageIcon,
  Link2,
  Mail,
  MessageSquare,
  Repeat2,
  Sparkles,
  Tag,
  ThumbsUp,
} from 'lucide-react';
import { validateChannelCaption } from '../lib/caption-validator';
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
import type { Diagnostics, Item } from './dispatch-ui';

export type ChannelPreviewMedia = MediaItem & {
  fileName?: string;
};

export type ChannelPreviewProps = {
  channelId: string;
  connectorId?: string;
  accountLabel?: string | null;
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

function CharMeter({
  count,
  max,
  label = 'caracteres',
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
          <strong>Excede por {count - max}</strong>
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

export function ChannelPreviewCard({
  channelId,
  connectorId,
  accountLabel,
  title = '',
  body,
  settings = {},
  media = [],
  diagnostics,
  compact = false,
}: ChannelPreviewProps) {
  const effectiveConnector = connectorId || 'postly';
  const tagsList = (settings.devto_tags ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const captionCheck =
    diagnostics?.captionValidation ??
    validateChannelCaption(channelId, body, {
      connectorId: effectiveConnector,
      title: channelId === 'Reddit' ? settings.reddit_title || title : title,
      subreddit: settings.reddit_subreddit,
      tags: tagsList,
    });

  const mediaCheck =
    diagnostics?.mediaPreflight ??
    selectMediaVariantsForChannel(media, channelId, effectiveConnector);

  const profile = mediaProfile(channelId, effectiveConnector);
  const selectedMedia = media.filter((m) =>
    mediaCheck.selectedIds.includes(m.id),
  );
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

  const routePill = (
    <span className="op-tag route">
      Ruta · {providerName(effectiveConnector)}
    </span>
  );

  if (channelId === 'X') {
    const posts = threadPosts(body);
    return (
      <div
        className={`op-pv op-pv-x ${compact ? 'compact' : ''}`}
        data-preview-channel="X"
        aria-label="Vista previa de X / Twitter"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">X / Twitter · Hilo ({posts.length})</span>
          {routePill}
        </div>
        <div className="op-pv-thread">
          {posts.map((post, index) => {
            const count = Array.from(post).length;
            return (
              <article className="op-pv-x-post" key={index}>
                <div className="op-pv-rail">
                  <span className="op-pv-avatar">X</span>
                  {index < posts.length - 1 && <span className="op-pv-line" />}
                </div>
                <div className="op-pv-x-content">
                  <header className="op-pv-author">
                    <strong>{accountLabel || 'Crafter Station'}</strong>
                    <small>
                      @{accountLabel?.replace(/^@/, '') || 'crafterstation'} ·{' '}
                      {index + 1}/{posts.length}
                    </small>
                  </header>
                  <p className="op-pv-text">
                    {post || 'Publicación vacía en este bloque del hilo.'}
                  </p>
                  {index === 0 && selectedMedia.length > 0 && (
                    <div className="op-pv-media-strip">
                      {selectedMedia.map((m) => (
                        <span key={m.id} className="op-tag">
                          {m.mime.startsWith('video/') ? (
                            <Film size={12} />
                          ) : (
                            <ImageIcon size={12} />
                          )}{' '}
                          {m.fileName || m.id.slice(0, 8)} ·{' '}
                          {formatBytes(m.bytes)}
                        </span>
                      ))}
                    </div>
                  )}
                  <CharMeter count={count} max={280} />
                  <div className="op-pv-actions" aria-hidden="true">
                    <span>
                      <MessageSquare size={13} /> Responder
                    </span>
                    <span>
                      <Repeat2 size={13} /> Repostear
                    </span>
                    <span>
                      <ThumbsUp size={13} /> Me gusta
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
            El vídeo en X vía Typefully requiere plan Pro. Alternativa sugerida:
            Postly o Postiz.
          </div>
        )}
      </div>
    );
  }

  if (channelId === 'LinkedIn') {
    const { above, below } = splitFold(body);
    const charCount = Array.from(body).length;
    const isComposio = effectiveConnector === 'composio_linkedin';
    const hasMention = /@[\w.-]+/.test(body);
    return (
      <article
        className={`op-pv op-pv-linkedin ${compact ? 'compact' : ''}`}
        data-preview-channel="LinkedIn"
        aria-label="Vista previa de LinkedIn"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">LinkedIn · Feed</span>
          <div className="op-row">
            {isComposio && (
              <span className="op-tag pending">
                <AtSign size={12} /> Menciones en texto plano (Composio)
              </span>
            )}
            {routePill}
          </div>
        </div>
        <header className="op-pv-author">
          <span className="op-pv-avatar li">in</span>
          <div>
            <strong>{accountLabel || 'Crafter Station'}</strong>
            <small>Publicación profesional · Simulación local</small>
          </div>
        </header>
        <div className="op-pv-li-body">
          <p className="op-pv-text">
            {above || 'Escribe el texto de LinkedIn para ver la vista previa.'}
          </p>
          {below && (
            <>
              <div className="op-pv-fold">
                <span>Pliegue del feed · ...ver más</span>
              </div>
              <p className="op-pv-text op-pv-below">{below}</p>
            </>
          )}
        </div>
        {isComposio && hasMention && (
          <div className="op-pv-alert warn">
            <AlertTriangle size={15} />
            Detectamos menciones (@) con Composio LinkedIn: se enviarán como
            texto plano sin etiquetar perfiles.
          </div>
        )}
        <CharMeter count={charCount} max={3000} />
      </article>
    );
  }

  if (
    channelId === 'Threads' ||
    channelId === 'Bluesky' ||
    channelId === 'Mastodon'
  ) {
    const cap = channelId === 'Bluesky' ? 300 : 500;
    const count = Array.from(body).length;
    const autoVariant = mediaCheck.status === 'auto_selected_variant';
    const visibility = settings.mastodon_visibility || 'private';
    const visibilityNames: Record<string, string> = {
      private: 'Solo seguidores',
      unlisted: 'Sin listar',
      public: 'Pública',
      direct: 'Directa',
    };
    return (
      <article
        className={`op-pv op-pv-micro ${channelId.toLowerCase()} ${compact ? 'compact' : ''}`}
        data-preview-channel={channelId}
        aria-label={`Vista previa de ${channelDisplayName(channelId)}`}
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            {channelDisplayName(channelId)} · Máx. {cap}
          </span>
          <div className="op-row">
            {channelId === 'Mastodon' && (
              <span className="op-tag">
                <Eye size={12} /> {visibilityNames[visibility] ?? visibility}
              </span>
            )}
            {autoVariant ? (
              <span className="op-tag approved_once">
                <Sparkles size={12} /> Variante automática seleccionada
              </span>
            ) : (
              <span className="op-tag">
                {selectedMedia.length
                  ? `${selectedMedia.length} variante${selectedMedia.length === 1 ? '' : 's'} (${formatBytes(selectedMedia.reduce((sum, m) => sum + m.bytes, 0))})`
                  : `Límite ${formatBytes(profile.maxBytes)}`}
              </span>
            )}
            {routePill}
          </div>
        </div>
        <header className="op-pv-author">
          <span className="op-pv-avatar">{channelId.slice(0, 2)}</span>
          <div>
            <strong>{accountLabel || 'Crafter Station'}</strong>
            <small>
              {channelId === 'Bluesky'
                ? '@crafter.bsky.social'
                : channelId === 'Mastodon'
                  ? '@crafter@mastodon.social'
                  : '@crafterstation'}
            </small>
          </div>
        </header>
        <p className="op-pv-text">
          {body || `Escribe el contenido para ${channelDisplayName(channelId)}.`}
        </p>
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
        <CharMeter count={count} max={cap} />
      </article>
    );
  }

  if (channelId === 'Devto' || channelId === 'Dev.to') {
    const coverImage = selectedImages[0] ?? media.find((m) => m.mime.startsWith('image/'));
    const videoRejected =
      hasVideo ||
      mediaCheck.rejected.some((r) =>
        r.reason.includes('does not support this media type'),
      );
    const missingTags = tagsList.length === 0 || tagsList.length > 4;
    return (
      <article
        className={`op-pv op-pv-devto ${compact ? 'compact' : ''}`}
        data-preview-channel="Devto"
        aria-label="Vista previa de Dev.to"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">Dev.to · Artículo</span>
          {routePill}
        </div>
        <div className="op-pv-cover">
          {coverImage ? (
            <div className="op-pv-cover-ready">
              <ImageIcon size={18} />
              <span>
                Portada lista · {coverImage.fileName || coverImage.id.slice(0, 10)}{' '}
                ({formatBytes(coverImage.bytes)})
              </span>
            </div>
          ) : (
            <div className="op-pv-cover-empty">
              <ImageIcon size={18} />
              <span>Espacio de portada 16:9 (opcional, solo imagen)</span>
            </div>
          )}
        </div>
        <h3 className="op-pv-article-title">
          {title || 'Título del artículo en Dev.to'}
        </h3>
        <div className="op-row">
          {tagsList.length > 0 ? (
            tagsList.map((tag) => (
              <span key={tag} className="op-tag route">
                <Tag size={11} /> #{tag.replace(/^#/, '')}
              </span>
            ))
          ) : (
            <span className="op-tag error">Sin etiquetas</span>
          )}
        </div>
        <p className="op-pv-text">
          {body || 'Añade el cuerpo en Markdown del artículo.'}
        </p>
        {(missingTags || videoRejected || hasLiteralEmbedVideo) && (
          <div className="op-pv-alerts">
            {missingTags && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Etiquetas obligatorias: añade entre 1 y 4 etiquetas válidas para
                Dev.to.
              </div>
            )}
            {videoRejected && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Vídeo no admitido: Dev.to rechaza vídeos adjuntos, usa solo
                imágenes.
              </div>
            )}
            {hasLiteralEmbedVideo && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Marcador literal [embed video] detectado: reemplázalo antes de
                publicar.
              </div>
            )}
          </div>
        )}
      </article>
    );
  }

  if (channelId === 'Instagram' || channelId === 'TikTok') {
    const maxCap =
      channelId === 'TikTok' && effectiveConnector === 'postiz' ? 2000 : 2200;
    const count = Array.from(body).length;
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
    return (
      <article
        className={`op-pv op-pv-visual ${isTikTok ? 'tiktok' : 'instagram'} ${compact ? 'compact' : ''}`}
        data-preview-channel={channelId}
        aria-label={`Vista previa de ${channelId}`}
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            {channelId} · {isTikTok ? '9:16 Vertical' : 'Feed visual'}
          </span>
          {routePill}
        </div>
        <div className="op-pv-visual-frame">
          <div className="op-pv-visual-meta">
            {selectedVideos.length > 0 ? (
              <Film size={22} />
            ) : (
              <ImageIcon size={22} />
            )}
            <strong>
              {selectedMedia.length > 0
                ? `${selectedMedia.length} ${selectedVideos.length ? 'vídeo' : selectedMedia.length === 1 ? 'foto' : 'fotos'} · ${formatBytes(totalSelectedBytes)}`
                : 'Sin archivo seleccionado'}
            </strong>
            <small>
              Límite del conector: {formatBytes(profile.maxBytes)} por archivo
            </small>
          </div>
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
                  ? 'TikTok: un vídeo o solo fotos (sin mezclar)'
                  : 'Archivo bloqueado por preflight'}
              </>
            ) : selectedMedia.length === 0 ? (
              <>
                <AlertTriangle size={12} /> Requiere vídeo o foto
              </>
            ) : selectedVideos.length === 1 && selectedImages.length === 0 ? (
              <>
                <CheckCircle2 size={12} /> Vídeo único válido
              </>
            ) : (
              <>
                <CheckCircle2 size={12} /> Solo fotos válidas (
                {selectedImages.length})
              </>
            )}
          </span>
          {mediaCheck.status === 'auto_selected_variant' && (
            <span className="op-tag approved_once">
              <Sparkles size={12} /> Variante comprimida elegida
            </span>
          )}
        </div>
        <p className="op-pv-text">
          {body || `Añade la descripción para ${channelId}.`}
        </p>
        <CharMeter count={count} max={maxCap} />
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
    return (
      <article
        className={`op-pv op-pv-reddit ${compact ? 'compact' : ''}`}
        data-preview-channel="Reddit"
        aria-label="Vista previa de Reddit"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            r/{community || 'comunidad'} · {kind === 'link' ? 'Enlace' : 'Texto'}
          </span>
          {routePill}
        </div>
        <div className="op-row">
          <strong className="op-pv-reddit-sub">
            r/{community || 'sin_subreddit'}
          </strong>
          {flair && <span className="op-tag route">Flair · {flair}</span>}
          <small>{accountLabel || 'u/cuenta'}</small>
        </div>
        <h3 className="op-pv-article-title">
          {redditTitle || 'Título de la publicación en Reddit'}
        </h3>
        {kind === 'link' && linkUrl ? (
          <div className="op-pv-link-box">
            <Link2 size={15} />
            <span>{linkUrl}</span>
          </div>
        ) : (
          <p className="op-pv-text">
            {body || 'El cuerpo de la publicación aparecerá aquí.'}
          </p>
        )}
        <CharMeter count={Array.from(redditTitle).length} max={300} label="caracteres en título" />
        {!captionCheck.valid && (
          <div className="op-pv-alert error" role="alert">
            <AlertTriangle size={15} />
            Completa un subreddit válido y un título de 1 a 300 caracteres.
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
        aria-label="Vista previa de Email (Resend)"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            <Mail size={13} /> Email · Boletín Resend
          </span>
          {routePill}
        </div>
        <dl className="op-pv-email-meta">
          <div>
            <dt>Asunto</dt>
            <dd>
              <strong>{subject || 'Sin asunto definido'}</strong>
            </dd>
          </div>
          <div>
            <dt>Segmento</dt>
            <dd>
              {accountLabel || 'Audiencia Crafter ({{SUBSCRIBER_EMAIL}})'}
            </dd>
          </div>
          <div>
            <dt>Remitente</dt>
            <dd>{'{{RESEND_FROM_EMAIL}}'} · Envío Dry-Run sin expandir lista</dd>
          </div>
        </dl>
        <div className="op-pv-email-body">
          <p className="op-pv-text">
            {body || 'Escribe el contenido del correo para previsualizarlo.'}
          </p>
        </div>
        {(!subject || /[\r\n]/.test(subject)) && (
          <div className="op-pv-alert error" role="alert">
            <AlertTriangle size={15} />
            Define un asunto de una sola línea en el título interno del borrador.
          </div>
        )}
      </article>
    );
  }

  return (
    <article
      className={`op-pv op-pv-generic ${compact ? 'compact' : ''}`}
      data-preview-channel={channelId}
      aria-label={`Vista previa de ${channelDisplayName(channelId)}`}
    >
      <div className="op-pv-top">
        <span className="op-pv-badge">{channelDisplayName(channelId)}</span>
        {routePill}
      </div>
      {title && <h3 className="op-pv-article-title">{title}</h3>}
      <p className="op-pv-text">
        {body || `Contenido pendiente para ${channelDisplayName(channelId)}.`}
      </p>
      <CharMeter
        count={Array.from(body).length}
        max={captionCheck.maxChars}
      />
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
  else if (typeof payload.caption === 'string') body = payload.caption;
  else if (typeof payload.status === 'string') body = payload.status;
  else if (typeof payload.description === 'string') body = payload.description;
  else if (typeof payload.descriptionMarkdown === 'string')
    body = payload.descriptionMarkdown;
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

  // Postiz posts[0].value[].content
  if (Array.isArray(payload.posts) && payload.posts.length > 0) {
    const first = payload.posts[0] as {
      value?: { content?: string }[];
    };
    if (Array.isArray(first?.value)) {
      body = first.value.map((v) => v.content ?? '').join('\n\n\n\n');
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
  if (typeof payload.visibility === 'string')
    settings.mastodon_visibility = payload.visibility;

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
