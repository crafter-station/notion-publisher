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
import {
  analyzeHackerNewsTitle,
  validateChannelCaption,
} from '../lib/caption-validator';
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

function FirstCommentBlock({
  text,
  max,
}: {
  text: string;
  max: number | null;
}) {
  if (!text) return null;
  const count = Array.from(text).length;
  const over = Boolean(max && count > max);
  return (
    <div className="op-pv-first-comment" data-first-comment-preview="true">
      <div className="op-pv-first-comment-head">
        <span className="op-tag route">
          <MessageSquare size={12} /> Primer comentario / Auto-plug
        </span>
        {max && (
          <small className={over ? 'op-pv-over' : ''}>
            {count} / {max} car.
          </small>
        )}
      </div>
      <p className="op-pv-text">{text}</p>
      {over && max && (
        <div className="op-pv-alert error" role="alert">
          <AlertTriangle size={14} />
          El primer comentario supera el limite de {max} caracteres.
        </div>
      )}
    </div>
  );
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
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} />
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
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} />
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
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} />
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
        <FirstCommentBlock text={firstComment} max={firstCommentLimit} />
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

  if (
    channelId === 'Hashnode' ||
    channelId === 'Medium' ||
    channelId === 'Ghost'
  ) {
    const coverImage =
      selectedImages[0] ?? media.find((m) => m.mime.startsWith('image/'));
    const maxTags = channelId === 'Ghost' ? null : 5;
    const tooManyTags = maxTags !== null && tagsList.length > maxTags;
    const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;
    const readMinutes = Math.max(1, Math.ceil(wordCount / 220));
    const subtitle =
      channelId === 'Medium' ? settings.medium_subtitle?.trim() || '' : '';
    const pubLabel =
      channelId === 'Hashnode'
        ? settings.hashnode_publication?.trim() || '{{HASHNODE_PUBLICATION_ID}}'
        : channelId === 'Ghost'
          ? 'status: draft · Admin API'
          : `publishStatus: draft · ~${readMinutes} min`;
    return (
      <article
        className={`op-pv op-pv-article ${channelId.toLowerCase()} ${compact ? 'compact' : ''}`}
        data-preview-channel={channelId}
        aria-label={`Vista previa de ${channelDisplayName(channelId)}`}
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            {channelDisplayName(channelId)} · Borrador
          </span>
          <div className="op-row">
            <span className="op-tag">{pubLabel}</span>
            {routePill}
          </div>
        </div>
        {(channelId === 'Hashnode' || channelId === 'Ghost') && (
          <div className="op-pv-cover">
            {coverImage ? (
              <div className="op-pv-cover-ready">
                <ImageIcon size={18} />
                <span>
                  Portada · {coverImage.fileName || coverImage.id.slice(0, 10)}{' '}
                  ({formatBytes(coverImage.bytes)})
                </span>
              </div>
            ) : (
              <div className="op-pv-cover-empty">
                <ImageIcon size={18} />
                <span>Portada opcional (solo imagen, hasta 5 MB)</span>
              </div>
            )}
          </div>
        )}
        <h3 className="op-pv-article-title">
          {title || `Título del borrador en ${channelDisplayName(channelId)}`}
        </h3>
        {subtitle && <p className="op-pv-subtitle">{subtitle}</p>}
        <div className="op-row">
          {tagsList.length > 0 ? (
            tagsList.map((tag) => (
              <span key={tag} className="op-tag route">
                <Tag size={11} /> #{tag.replace(/^#/, '')}
              </span>
            ))
          ) : (
            <small>
              {maxTags ? `Sin etiquetas (máx. ${maxTags})` : 'Sin etiquetas'}
            </small>
          )}
        </div>
        <p className="op-pv-text">
          {body || `Añade el contenido en Markdown para ${channelDisplayName(channelId)}.`}
        </p>
        {(tooManyTags || !title.trim() || !body.trim() || hasVideo) && (
          <div className="op-pv-alerts">
            {!title.trim() && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Define un título para el borrador en {channelDisplayName(channelId)}.
              </div>
            )}
            {tooManyTags && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                {channelDisplayName(channelId)} permite hasta {maxTags}{' '}
                etiquetas por artículo.
              </div>
            )}
            {hasVideo && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Solo se admiten imágenes como portada o adjunto en{' '}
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
        aria-label="Vista previa de Substack"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            <Mail size={13} /> Substack · Newsletter (draft: true)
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
            <dt>Subtítulo</dt>
            <dd>{subtitle || 'Subtítulo opcional del envío'}</dd>
          </div>
          <div>
            <dt>Estado</dt>
            <dd>Solo borrador · {'{{SUBSTACK_PUBLICATION_URL}}'}</dd>
          </div>
        </dl>
        <div className="op-pv-email-body">
          <p className="op-pv-text">
            {body || 'Escribe el cuerpo en Markdown para el borrador de Substack.'}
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

  if (channelId === 'ProductHunt') {
    const tagline = settings.producthunt_tagline?.trim() ?? '';
    const makerComment = settings.producthunt_maker_comment?.trim() ?? '';
    const tooManyTopics = tagsList.length > 3;
    return (
      <article
        className={`op-pv op-pv-ph ${compact ? 'compact' : ''}`}
        data-preview-channel="ProductHunt"
        aria-label="Vista previa de Product Hunt"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">Product Hunt · Lanzamiento</span>
          {routePill}
        </div>
        <header className="op-pv-author">
          <span className="op-pv-avatar ph">P</span>
          <div>
            <strong>{title || 'Nombre del producto'}</strong>
            <small>{tagline || 'Añade un tagline de hasta 60 caracteres'}</small>
          </div>
        </header>
        <div className="op-row">
          {tagsList.length > 0 ? (
            tagsList.map((topic) => (
              <span key={topic} className="op-tag route">
                <Tag size={11} /> {topic}
              </span>
            ))
          ) : (
            <small>Hasta 3 temas de Product Hunt</small>
          )}
        </div>
        <p className="op-pv-text">
          {body || 'Añade la descripción del lanzamiento (máx. 260 caracteres).'}
        </p>
        {makerComment && (
          <div className="op-pv-maker">
            <small>Comentario del maker</small>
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
          label="caracteres en tagline"
        />
        <CharMeter
          count={Array.from(body).length}
          max={260}
          label="caracteres en descripción"
        />
        {(!tagline || Array.from(tagline).length > 60 || tooManyTopics) && (
          <div className="op-pv-alerts">
            {(!tagline || Array.from(tagline).length > 60) && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Define un tagline de 1 a 60 caracteres para Product Hunt.
              </div>
            )}
            {tooManyTopics && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Product Hunt permite como máximo 3 temas por lanzamiento.
              </div>
            )}
          </div>
        )}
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
        aria-label="Vista previa de Hacker News"
      >
        <div className="op-pv-top">
          <span className="op-pv-badge">
            Hacker News · {hn.isShowHn ? 'Show HN' : 'Envío'}
          </span>
          {routePill}
        </div>
        <div className="op-pv-hn-row">
          <span className="op-pv-hn-arrow" aria-hidden="true">
            ▲
          </span>
          <div className="op-pv-hn-main">
            <h3 className="op-pv-article-title">
              {hn.title || 'Show HN: Título sobrio de hasta 80 caracteres'}
            </h3>
            <small>
              {domain ? `(${domain}) · ` : 'publicación de texto · '}por{' '}
              {accountLabel || '{{HN_USERNAME}}'} · modo simulación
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
          label="caracteres en título"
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
                El título supera el límite de 80 caracteres de Hacker News.
              </div>
            )}
            {(hn.hasExclamation || hn.hasExcessiveCaps || hn.hasClickbait) && (
              <div className="op-pv-alert warn">
                <AlertTriangle size={15} />
                Revisa el tono del título: evita exclamaciones (!), mayúsculas
                excesivas o lenguaje promocional.
              </div>
            )}
            {hnUrl && body.trim() && (
              <div className="op-pv-alert warn">
                <AlertTriangle size={15} />
                Hacker News acepta URL o cuerpo de texto, no ambos en el mismo
                envío.
              </div>
            )}
            {media.length > 0 && (
              <div className="op-pv-alert error" role="alert">
                <AlertTriangle size={15} />
                Hacker News no admite archivos multimedia adjuntos.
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
      <FirstCommentBlock text={firstComment} max={firstCommentLimit} />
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
