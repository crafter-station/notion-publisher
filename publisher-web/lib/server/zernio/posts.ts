import { parseDestinations } from '../../destination-formats';
import type { DeliveryTarget } from '../delivery-target';
import {
  DeliveryError,
  identifier,
  jsonRequest,
  record,
} from '../delivery-transport';
import { uploadZernioMedia, type ZernioMediaItem } from './media';
import {
  snapchatContentType,
  zernioPlatformFor,
} from './platforms';
import { ZERNIO_API_BASE } from './register';

export type ZernioPostContent = {
  title: string;
  text: string;
  mediaIds: string[];
  settings?: Record<string, string>;
  scheduledAt?: string | null;
};

type MediaFile = {
  file_name: string;
  type: string;
  size: number;
  body: BodyInit;
};

export type ZernioMediaLoader = (
  workspace: string,
  id: string,
) => Promise<MediaFile>;

async function idempotencyKey(parts: string[]): Promise<string> {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(parts.join('\0')),
  );
  const hex = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return (
    hex.slice(0, 8) +
    '-' +
    hex.slice(8, 12) +
    '-4' +
    hex.slice(13, 16) +
    '-a' +
    hex.slice(17, 20) +
    '-' +
    hex.slice(20, 32)
  );
}

function selectedFormat(channel: string, settings?: Record<string, string>) {
  return (
    parseDestinations(settings?.destinations).find((d) => d.channel === channel)
      ?.format ?? ''
  );
}

export async function publishZernioPost(
  workspace: string,
  target: DeliveryTarget,
  content: ZernioPostContent,
  key: string,
  loadMedia: ZernioMediaLoader,
): Promise<string> {
  const platform = zernioPlatformFor(target.channel);
  if (!platform)
    throw new DeliveryError('Zernio does not support ' + target.channel + '.');
  if (
    !content.mediaIds.length &&
    ['Instagram', 'TikTok', 'YouTube', 'Pinterest', 'Snapchat'].includes(
      target.channel,
    )
  )
    throw new DeliveryError(target.channel + ' requires attached media.');
  if (
    target.channel === 'YouTube' &&
    (content.mediaIds.length !== 1 || !content.title.trim())
  )
    throw new DeliveryError('YouTube requires one video and a title.');
  if (target.channel === 'Snapchat' && content.mediaIds.length !== 1)
    throw new DeliveryError('Snapchat requires one image or video.');
  const mediaItems: ZernioMediaItem[] = [];
  for (const id of content.mediaIds) {
    const file = await loadMedia(workspace, id);
    if (target.channel === 'YouTube' && !file.type.startsWith('video/'))
      throw new DeliveryError('YouTube requires a video.');
    if (
      target.channel === 'Snapchat' &&
      !file.type.startsWith('image/') &&
      !file.type.startsWith('video/')
    )
      throw new DeliveryError('Snapchat requires an image or video.');
    mediaItems.push(await uploadZernioMedia(key, file));
  }
  const scheduledAt = content.scheduledAt;
  const body: Record<string, unknown> = {
    content: content.text,
    mediaItems,
    platforms: [
      {
        platform,
        accountId: target.accountId,
        ...(target.channel === 'Snapchat'
          ? {
              platformOptions: {
                contentType: snapchatContentType(
                  selectedFormat(target.channel, content.settings),
                ),
              },
            }
          : {}),
      },
    ],
  };
  if (scheduledAt) body.scheduledFor = scheduledAt;
  else body.publishNow = true;
  if (content.title.trim() && ['YouTube', 'Snapchat'].includes(target.channel))
    body.title = content.title.trim();
  const keyId = await idempotencyKey([
    workspace,
    target.envVarName,
    target.channel,
    target.accountId,
    content.text,
    scheduledAt ?? '',
    content.mediaIds.join(','),
  ]);
  body.idempotencyKey = keyId;
  const result = record(
    await jsonRequest(
      ZERNIO_API_BASE + '/posts',
      {
        Authorization: 'Bearer ' + key,
        'Idempotency-Key': keyId,
      },
      body,
    ),
  );
  const id = identifier(result.id ?? record(result.data).id);
  if (!id)
    throw new DeliveryError(
      'No receipt returned. Check the provider account.',
      true,
    );
  return id;
}
