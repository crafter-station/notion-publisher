import {
  DeliveryError,
  jsonRequest,
  record,
  uploadBytes,
} from '../delivery-transport';
import { ZERNIO_API_BASE } from './register';

export type ZernioMediaItem = { type: 'image' | 'video' | 'gif'; url: string };

function mediaType(mime: string): ZernioMediaItem['type'] {
  if (mime === 'image/gif') return 'gif';
  if (mime.startsWith('video/')) return 'video';
  return 'image';
}

export async function uploadZernioMedia(
  key: string,
  file: { file_name: string; type: string; size: number; body: BodyInit },
): Promise<ZernioMediaItem> {
  const headers = { Authorization: 'Bearer ' + key };
  const started = record(
    await jsonRequest(ZERNIO_API_BASE + '/media/uploads', headers, {
      filename: file.file_name,
      contentType: file.type,
      size: file.size,
    }),
  );
  const uploadId = typeof started.id === 'string' ? started.id : '';
  const uploadUrl = started.uploadUrl ?? started.upload_url;
  if (!uploadId || typeof uploadUrl !== 'string')
    throw new DeliveryError('Invalid Zernio upload session.', true);
  await uploadBytes(uploadUrl, file.body, file.type);
  const finished = record(
    await jsonRequest(
      ZERNIO_API_BASE + '/media/uploads/' + encodeURIComponent(uploadId) + '/complete',
      headers,
      { id: uploadId },
    ),
  );
  const url =
    typeof finished.url === 'string'
      ? finished.url
      : typeof started.url === 'string'
        ? started.url
        : '';
  if (!url.startsWith('https://'))
    throw new DeliveryError('Zernio has not confirmed the upload.', true);
  return { type: mediaType(file.type), url };
}
