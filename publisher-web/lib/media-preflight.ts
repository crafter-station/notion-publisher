export type MediaItem = {
  fileName?: string;
  id: string;
  bytes: number;
  mime: string;
  variantGroup?: string | null;
  assetId?: string;
};
const MiB = 1048576;
const images = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const videos = ['video/mp4', 'video/quicktime', 'video/webm'];
const visual = [...images, ...videos];
const audio = ['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/ogg'];
// Conservative local planning ceilings. Only the Postly and Typefully
// non-Pro constraints below are based on the project's provider observations.
const profiles: Record<string, [number, string[]]> = {
  native_x: [5, visual],
  native_linkedin: [100, visual],
  native_threads: [100, visual],
  native_telegram: [50, visual],
  native_bluesky: [1, images],
  native_mastodon: [8, visual],
  native_devto: [5, images],
  native_hashnode: [5, images],
  native_medium: [5, images],
  native_ghost: [5, images],
  native_substack: [10, images],
  native_producthunt: [10, visual],
  native_hackernews: [0, []],
  resend_email: [0, []],
  postly: [5, visual],
  typefully: [10, visual],
  zernio: [500, visual],
  postiz: [100, visual],
  composio_linkedin: [100, visual],
  composio_reddit: [20, images],
  composio_telegram: [50, [...visual, ...audio]],
  composio_discord: [10, [...visual, ...audio]],
  composio_youtube: [2048, videos],
  gumroad: [100, [...visual, ...audio]],
  github: [2048, [...visual, ...audio, 'application/zip', 'application/pdf']],
  luma: [5, images],
  composio_eventbrite: [5, images],
  once: [100, audio],
  // Videos map to Restream Video Storage; images are separate event covers.
  restream: [100, visual],
  skool: [5, images],
  buffer: [10, visual],
  metricool: [10, visual],
};
export function mediaProfile(channelId: string, connectorId: string) {
  const [mb, mimes] = Object.hasOwn(profiles, connectorId)
    ? profiles[connectorId]
    : [0, []];
  const imagesOnly = [
    'Devto',
    'Dev.to',
    'Hashnode',
    'Medium',
    'Ghost',
    'Substack',
  ].includes(channelId);
  return {
    maxBytes: mb * MiB,
    allowedMime: imagesOnly ? mimes.filter((m) => images.includes(m)) : mimes,
    requiresProForXVideo: connectorId === 'typefully' && channelId === 'X',
  };
}
export function selectMediaVariantsForChannel(
  mediaItems: MediaItem[],
  channelId: string,
  connectorId: string,
) {
  const profile = mediaProfile(channelId, connectorId);
  const groups = new Map<string, MediaItem[]>();
  const rejected: { id: string; reason: string }[] = [];
  const warnings: string[] = [];
  const selected: MediaItem[] = [];
  let blocked = false;
  for (const item of mediaItems) {
    const key = item.variantGroup || item.assetId;
    const group = key ? 'group:' + key : 'file:' + item.id;
    const variants = groups.get(group) ?? [];
    variants.push(item);
    groups.set(group, variants);
  }
  for (const variants of groups.values()) {
    let winner: MediaItem | undefined;
    for (const item of variants.sort((a, b) => b.bytes - a.bytes)) {
      let reason = '';
      if (!profile.allowedMime.includes(item.mime))
        reason = 'does not support this media type';
      else if (!Number.isSafeInteger(item.bytes) || item.bytes < 1)
        reason = 'invalid_size';
      else if (
        item.bytes > profile.maxBytes ||
        (connectorId === 'native_telegram' &&
          images.includes(item.mime) &&
          item.bytes > 10 * MiB)
      )
        reason = 'exceeds_upload_limit';
      else if (winner) reason = 'larger_compatible_variant_selected';
      if (reason) rejected.push({ id: item.id, reason });
      else winner = item;
    }
    if (winner) selected.push(winner);
    else blocked = true;
  }
  const videoCount = selected.filter((item) =>
    videos.includes(item.mime),
  ).length;
  if (
    channelId === 'TikTok' &&
    !(
      selected.length > 0 &&
      ((videoCount === 1 && selected.length === 1) ||
        selected.every((item) => images.includes(item.mime)))
    )
  ) {
    warnings.push(
      'TikTok requires one video or one or more photos, never both.',
    );
    blocked = true;
  }
  if (connectorId === 'composio_youtube' && videoCount !== 1) {
    warnings.push('YouTube requires a single video.');
    blocked = true;
  }
  if (
    profile.requiresProForXVideo &&
    mediaItems.some((item) => videos.includes(item.mime))
  ) {
    warnings.push('requires_pro');
  }
  const status = blocked
    ? 'blocked'
    : warnings.length
      ? 'warning'
      : rejected.length
        ? 'auto_selected_variant'
        : 'ok';
  const fallback =
    profile.requiresProForXVideo && warnings.includes('requires_pro')
      ? mediaItems.some(
          (item) => item.bytes <= 5 * MiB && videos.includes(item.mime),
        )
        ? 'postly'
        : 'postiz'
      : blocked &&
          connectorId === 'postly' &&
          rejected.some((r) => r.reason === 'exceeds_upload_limit')
        ? 'postiz'
        : undefined;
  return {
    status,
    selectedIds: blocked ? [] : selected.map((i) => i.id),
    rejected,
    warnings,
    ...(fallback ? { recommendedFallbackConnector: fallback } : {}),
  };
}

export function assetPreflight(size: number, declaredType: string) {
  const check = (connector: string) => {
    const { maxBytes, allowedMime } = mediaProfile('', connector);
    return {
      maxBytes,
      compatible: size <= maxBytes && allowedMime.includes(declaredType),
    };
  };
  return {
    postly: check('postly'),
    typefullyNonPro: check('typefully'),
    typefullyXVideoRequiresPro: declaredType.startsWith('video/'),
    devtoVideoWarning: declaredType.startsWith('video/'),
    tiktokNote: 'One video or photos only. Do not mix videos and photos.',
  };
}
