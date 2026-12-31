// Official sources checked 2026-12-31:
// https://developers.restream.io/events/event-create
// https://developers.restream.io/storage/storage-files
// https://developers.restream.io/events/thumbnail-create
// https://developers.restream.io/events/thumbnail
// https://developers.restream.io/events/event-thumbnail
export const RESTREAM_THUMBNAIL_SOURCE = 'https://developers.restream.io/events/thumbnail-create';
export const RESTREAM_STORAGE_SOURCE = 'https://developers.restream.io/storage/storage-files';

export type RestreamLocalMedia = {
  id: string;
  fileName?: string;
  mime: string;
  bytes: number;
};

export type RestreamMediaOptions = {
  storageFileId?: string;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function typeOf(media: RestreamLocalMedia) {
  return (media.mime || '').toLowerCase().split(';')[0].trim();
}

export function mapRestreamMedia(
  media: RestreamLocalMedia[],
  source: 'encoder' | 'studio' | 'file',
  options: RestreamMediaOptions = {},
) {
  const issues: string[] = [];
  const mapped: {
    mediaId: string;
    fileName: string | null;
    role: 'video' | 'thumbnail' | 'unused';
    steps: Record<string, unknown>[];
    note?: string;
  }[] = [];
  const videos = media.filter((m) => typeOf(m).startsWith('video/'));
  const images = media.filter((m) => typeOf(m).startsWith('image/'));
  const supplied = options.storageFileId?.trim() ?? '';
  let fileId: string | undefined;

  if (source === 'file') {
    if (supplied) {
      if (uuid.test(supplied)) fileId = supplied;
      else {
        fileId = '<Restream Video Storage file UUID>';
        issues.push('Enter the Restream Video Storage file UUID, not a local file ID or URL.');
      }
    } else {
      fileId = '<Restream Video Storage file UUID>';
      issues.push('Add the video to Restream Video Storage and enter its file UUID. Find files there with GET /v2/user/storage/files.');
    }
    if (videos.length !== 1 && !(supplied && videos.length === 0)) {
      issues.push(videos.length === 0
        ? 'Attach one video for a Restream prerecorded event.'
        : 'Restream plays one video per file event. Keep one video attached.');
    }
  }

  for (const item of media) {
    const base = { mediaId: item.id, fileName: item.fileName ?? null };
    const name = item.fileName || item.id;
    const type = typeOf(item);
    if (type.startsWith('video/') && source === 'file' && videos.length === 1) {
      mapped.push({
        ...base,
        role: 'video',
        steps: [],
        note: supplied && fileId === supplied
          ? 'The event uses the supplied Restream Video Storage file. Open Publisher has not checked it with Restream.'
          : 'The local file is not uploaded. Upload it to Restream Video Storage and use the resulting file ID once its status is Ready.',
      });
    } else if (type.startsWith('image/') && images[0]?.id === item.id) {
      const oversized = item.bytes > 20 * 1024 * 1024;
      const uncertain = item.bytes > 20 * 1000 * 1000 && !oversized;
      const note = 'Wait until the thumbnail status is uploaded before setting it as the event cover.';
      if (oversized) {
        issues.push(name + ' exceeds the Restream thumbnail limit of 20 MB.');
        mapped.push({ ...base, role: 'unused', steps: [], note: 'This file exceeds the Restream thumbnail limit of 20 MB.' });
        continue;
      }
      if (uncertain || !item.bytes) {
        issues.push(item.bytes
          ? name + ' is close to the Restream thumbnail limit of 20 MB. Use a smaller file.'
          : 'The size of ' + name + ' is unknown. Check that it is at most 20 MB before using it as a Restream thumbnail.');
      }
      mapped.push({
        ...base,
        role: 'thumbnail',
        steps: [
          {
            method: 'POST',
            url: 'https://api.restream.io/v2/user/events-thumbnails',
            headers: { 'Content-Type': type },
            body: { localMediaId: item.id, sendAs: 'raw file bytes' },
            source: RESTREAM_THUMBNAIL_SOURCE,
            checked: '2026-12-31',
          },
          {
            method: 'GET',
            url: 'https://api.restream.io/v2/user/events-thumbnails/{thumbnailId}',
            until: 'status is uploaded or failed',
            source: 'https://developers.restream.io/events/thumbnail',
            checked: '2026-12-31',
          },
          {
            method: 'PUT',
            url: 'https://api.restream.io/v2/user/events/{eventId}/thumbnail',
            body: { thumbnailId: '{thumbnailId}' },
            when: 'The event exists and the thumbnail status is uploaded.',
            source: 'https://developers.restream.io/events/event-thumbnail',
            checked: '2026-12-31',
          },
        ],
        note,
      });
    } else {
      let note = name + ' is not included in the Restream preview.';
      if (type.startsWith('video/')) note = name + ' is a video. Choose Pre-recorded video as the Restream stream source to use it.';
      else if (type.startsWith('image/')) note = name + ' is not used. The first attached image is the Restream cover.';
      else if (!type) note = 'File type for ' + name + ' is unknown.';
      issues.push(note);
      mapped.push({ ...base, role: 'unused', steps: [], note });
    }
  }
  return { fileId, mapped, issues };
}
