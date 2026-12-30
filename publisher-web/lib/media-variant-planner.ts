/**
 * Dry-run media variant planner.
 * Returns per-channel targets and a local ffmpeg or ImageMagick recipe.
 * It does not read bytes, transcode, upload, or publish.
 * X and Threads are separate channels. X Post and Twitter Post are not aliases.
 */

import { formatAspectRatio } from './media-dimensions';

export const POSTLY_MAX_BYTES = 5_242_880;

export const DEFAULT_VARIANT_CHANNELS = [
  'x',
  'threads',
  'instagram',
  'tiktok',
  'linkedin',
  'devto',
  'youtube',
  'bluesky',
] as const;

export type VariantPlanStatus = 'ready' | 'needs_variant' | 'unsupported';

export type MediaVariantPlanItem = {
  channel: string;
  status: VariantPlanStatus;
  reasons: string[];
  targetWidth: number;
  targetHeight: number;
  targetAspect: string;
  maxBytes: number;
  targetMime: string | null;
  localCommand: string;
};

export type VariantAssetInput = {
  fileName?: string | null;
  declaredType?: string | null;
  mime?: string | null;
  size?: number | null;
  bytes?: number | null;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  kind?: string | null;
};

type Frame = { aspect: string; width: number; height: number; ratio: number };

type ChannelSpec = {
  maxBytes: number;
  accepts: 'image' | 'video' | 'both';
  ratioMin: number;
  ratioMax: number;
  minEdge: number;
  fallback: Frame;
  extraAspects?: Frame[];
  videoDuration?: { min: number; max: number };
};

const FRAME_16_9 = frame('16:9', 1280, 720);
const FRAME_9_16 = frame('9:16', 1080, 1920);
const FRAME_4_5 = frame('4:5', 1080, 1350);
const FRAME_1_91 = frame('1.91:1', 1200, 628);
const FRAME_1_1 = frame('1:1', 1080, 1080);

const CHANNELS: Record<string, ChannelSpec> = {
  x: {
    maxBytes: POSTLY_MAX_BYTES,
    accepts: 'both',
    ratioMin: 0.5,
    ratioMax: 2,
    minEdge: 320,
    fallback: FRAME_16_9,
    videoDuration: { min: 0, max: 140 },
  },
  threads: {
    maxBytes: POSTLY_MAX_BYTES,
    accepts: 'both',
    ratioMin: 0.8,
    ratioMax: 1.91,
    minEdge: 320,
    fallback: FRAME_4_5,
  },
  instagram: {
    maxBytes: POSTLY_MAX_BYTES,
    accepts: 'both',
    ratioMin: 0.8,
    ratioMax: 1.91,
    minEdge: 320,
    fallback: FRAME_4_5,
    extraAspects: [FRAME_4_5, FRAME_9_16],
  },
  tiktok: {
    maxBytes: POSTLY_MAX_BYTES,
    accepts: 'both',
    ratioMin: 9 / 16,
    ratioMax: 9 / 16,
    minEdge: 320,
    fallback: FRAME_9_16,
    extraAspects: [FRAME_9_16],
    videoDuration: { min: 3, max: 600 },
  },
  linkedin: {
    maxBytes: POSTLY_MAX_BYTES,
    accepts: 'both',
    ratioMin: 0.8,
    ratioMax: 1.91,
    minEdge: 320,
    fallback: FRAME_1_91,
  },
  devto: {
    maxBytes: POSTLY_MAX_BYTES,
    accepts: 'image',
    ratioMin: 0.5,
    ratioMax: 2,
    minEdge: 1,
    fallback: FRAME_16_9,
  },
  youtube: {
    maxBytes: POSTLY_MAX_BYTES,
    accepts: 'video',
    ratioMin: 16 / 9,
    ratioMax: 16 / 9,
    minEdge: 320,
    fallback: FRAME_16_9,
    extraAspects: [FRAME_16_9],
  },
  bluesky: {
    maxBytes: 1_000_000,
    accepts: 'image',
    ratioMin: 0.5,
    ratioMax: 2,
    minEdge: 1,
    fallback: FRAME_1_1,
  },
};

const SEPARATE_ALIASES = new Set([
  'twitter',
  'x_post',
  'x-post',
  'twitter_post',
  'twitter-post',
]);

export function sanitizeMediaFileName(fileName: string) {
  const base = fileName.split(/[/\\]/).pop() ?? '';
  const cleaned = base
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 80);
  return cleaned || 'asset';
}

export function buildMediaVariantPlan(
  asset: VariantAssetInput,
  channels?: readonly string[],
): MediaVariantPlanItem[] {
  const requested = (channels?.length ? channels : DEFAULT_VARIANT_CHANNELS)
    .map((channel) => channel.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);
  const unique: string[] = [];
  for (const channel of requested) {
    if (!unique.includes(channel)) unique.push(channel);
  }
  return unique.map((channel) => planChannel(asset, channel));
}

function planChannel(asset: VariantAssetInput, channel: string): MediaVariantPlanItem {
  const spec = CHANNELS[channel];
  if (SEPARATE_ALIASES.has(channel) || !spec) {
    const fallback = spec?.fallback ?? FRAME_16_9;
    return item(channel, 'unsupported', [
      SEPARATE_ALIASES.has(channel)
        ? 'X and Threads stay separate. X Post and Twitter Post are not media channels.'
        : 'This channel has no dry-run variant profile.',
    ], fallback, spec?.maxBytes ?? POSTLY_MAX_BYTES, null, '');
  }
  const kind = mediaKind(asset);
  if (kind === 'audio' || kind === 'other') {
    return item(channel, 'unsupported', ['This file type is not a visual variant source.'], spec.fallback, spec.maxBytes, null, '');
  }
  if (kind === 'video' && spec.accepts === 'image') {
    const reason = channel === 'devto'
      ? 'Dev.to rejects video.'
      : 'This channel accepts images only.';
    return item(channel, 'unsupported', [reason], spec.fallback, spec.maxBytes, null, '');
  }
  if (kind === 'image' && spec.accepts === 'video') {
    return item(channel, 'unsupported', ['This channel accepts video only.'], spec.fallback, spec.maxBytes, null, '');
  }
  const width = positive(asset.width);
  const height = positive(asset.height);
  const size = fileBytes(asset);
  const reasons: string[] = [];
  let target = spec.fallback;
  let aspectOk = false;
  if (!width || !height) {
    reasons.push('Width and height are missing.');
  } else {
    const ratio = width / height;
    aspectOk = spec.extraAspects
      ? spec.extraAspects.some((candidate) => near(ratio, candidate.ratio))
      : ratio >= spec.ratioMin && ratio <= spec.ratioMax && Math.min(width, height) >= spec.minEdge;
    target = aspectOk
      ? { aspect: formatAspectRatio(width, height).label, width: even(width), height: even(height), ratio }
      : preferredFrame(spec, kind);
    if (!aspectOk) reasons.push(`Aspect is outside ${target.aspect} for this channel.`);
  }
  if (size == null) reasons.push('File size is missing.');
  else if (size > spec.maxBytes) {
    reasons.push(
      spec.maxBytes === POSTLY_MAX_BYTES
        ? `Exceeds the ${POSTLY_MAX_BYTES}-byte Postly cap.`
        : `Exceeds the ${spec.maxBytes}-byte channel cap.`,
    );
  }
  if (kind === 'video' && spec.videoDuration) {
    const duration = positive(asset.durationSec);
    if (!duration) reasons.push('Video duration is missing.');
    else if (duration < spec.videoDuration.min || duration > spec.videoDuration.max) {
      reasons.push(`Duration is outside ${spec.videoDuration.min}-${spec.videoDuration.max} seconds.`);
    }
  }
  if (channel === 'x' && kind === 'video') {
    reasons.push('Typefully non-Pro cannot publish X video. This caveat does not apply to Threads.');
  }
  const blocking = reasons.filter((reason) => !reason.startsWith('Typefully non-Pro'));
  const status: VariantPlanStatus = blocking.length ? 'needs_variant' : 'ready';
  const mime = status === 'needs_variant'
    ? kind === 'video' ? 'video/mp4' : 'image/jpeg'
    : normalizeMime(asset, kind);
  const command = status === 'needs_variant'
    ? localCommand(asset.fileName ?? 'asset', channel, kind, target, spec.maxBytes)
    : '';
  return item(channel, status, reasons, target, spec.maxBytes, mime, command);
}

function item(
  channel: string,
  status: VariantPlanStatus,
  reasons: string[],
  target: Frame,
  maxBytes: number,
  targetMime: string | null,
  localCommand: string,
): MediaVariantPlanItem {
  return {
    channel,
    status,
    reasons,
    targetWidth: target.width,
    targetHeight: target.height,
    targetAspect: target.aspect,
    maxBytes,
    targetMime,
    localCommand,
  };
}

function preferredFrame(spec: ChannelSpec, kind: 'image' | 'video') {
  if (spec.extraAspects?.length) {
    if (kind === 'video') {
      return spec.extraAspects.find((candidate) => candidate.aspect === '9:16') ?? spec.extraAspects[0];
    }
    return spec.extraAspects.find((candidate) => candidate.aspect === '4:5') ?? spec.extraAspects[0];
  }
  return spec.fallback;
}

function localCommand(
  fileName: string,
  channel: string,
  kind: 'image' | 'video',
  target: Frame,
  maxBytes: number,
) {
  const safe = sanitizeMediaFileName(fileName);
  const output = outputName(safe, channel, kind === 'video' ? '.mp4' : '.jpg');
  if (kind === 'video') {
    return `ffmpeg -y -i '${safe}' -vf scale=${target.width}:${target.height}:force_original_aspect_ratio=increase,crop=${target.width}:${target.height} -c:v libx264 -c:a aac -fs ${maxBytes} '${output}'`;
  }
  return `magick '${safe}' -resize ${target.width}x${target.height}^ -gravity center -extent ${target.width}x${target.height} -strip -define jpeg:extent=${maxBytes}b '${output}'`;
}

function outputName(safe: string, channel: string, extension: string) {
  const stem = safe.replace(/\.[A-Za-z0-9]+$/, '') || 'asset';
  return `${stem}-${channel}${extension}`;
}

function frame(aspect: string, width: number, height: number): Frame {
  return { aspect, width, height, ratio: width / height };
}

function mediaKind(asset: VariantAssetInput): 'image' | 'video' | 'audio' | 'other' {
  const declared = asset.kind?.split('/')[0]?.toLowerCase();
  if (declared === 'image' || declared === 'video' || declared === 'audio') return declared;
  const mime = (asset.declaredType || asset.mime || '').split('/')[0]?.toLowerCase();
  if (mime === 'image' || mime === 'video' || mime === 'audio') return mime;
  return 'other';
}

function fileBytes(asset: VariantAssetInput) {
  const value = asset.size ?? asset.bytes;
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
}

function positive(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function even(value: number) {
  const rounded = Math.max(2, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

function near(ratio: number, target: number) {
  return Math.abs(ratio - target) / target <= 0.03;
}

function normalizeMime(asset: VariantAssetInput, kind: 'image' | 'video') {
  const mime = (asset.declaredType || asset.mime || '').split(';', 1)[0]?.trim().toLowerCase();
  if (mime === 'image/jpg') return 'image/jpeg';
  if (mime.startsWith(`${kind}/`)) return mime;
  return kind === 'video' ? 'video/mp4' : 'image/jpeg';
}
