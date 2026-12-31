/** Zernio v2 platform ids. Source: https://docs.zernio.com (checked 2026-12-31). */

export const ZERNIO_CHANNEL_PLATFORMS: Record<string, string> = {
  X: 'twitter',
  Instagram: 'instagram',
  TikTok: 'tiktok',
  LinkedIn: 'linkedin',
  Facebook: 'facebook',
  YouTube: 'youtube',
  Threads: 'threads',
  Pinterest: 'pinterest',
  Bluesky: 'bluesky',
  Reddit: 'reddit',
  Telegram: 'telegram',
  WhatsApp: 'whatsapp',
  GoogleBusinessProfile: 'googlebusiness',
  Snapchat: 'snapchat',
  Discord: 'discord',
  Slack: 'slack',
};

export const ZERNIO_CHANNELS = Object.keys(ZERNIO_CHANNEL_PLATFORMS);

export type SnapchatContentType = 'story' | 'saved_story' | 'spotlight';

const PLATFORM_TO_CHANNEL = Object.fromEntries(
  Object.entries(ZERNIO_CHANNEL_PLATFORMS).map(([channel, platform]) => [
    platform,
    channel,
  ]),
) as Record<string, string>;

export function zernioPlatformFor(channel: string): string {
  return ZERNIO_CHANNEL_PLATFORMS[channel] ?? '';
}

export function zernioChannelFor(platform: string): string {
  const normalized = platform.toLowerCase().replaceAll('_', '');
  if (normalized === 'x' || normalized === 'twitter') return 'X';
  return PLATFORM_TO_CHANNEL[normalized] ?? PLATFORM_TO_CHANNEL[platform] ?? '';
}

export function snapchatContentType(format: string): SnapchatContentType {
  if (format === 'story') return 'story';
  if (format === 'saved_story') return 'saved_story';
  return 'spotlight';
}
