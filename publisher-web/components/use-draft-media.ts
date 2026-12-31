import { useEffect, useState } from 'react';
import type { DraftMedia } from '../lib/draft-media-validation';

type Metadata = {
  fileName?: string;
  declaredType: string;
  size: number;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  state?: string;
  metadataOnly?: boolean;
};
type Measurement = Pick<DraftMedia, 'width' | 'height' | 'durationSec'>;

const measurements = new Map<string, Promise<Measurement>>();
// Local performance ceiling for measuring files in the browser.
const MAX_MEASURE_BYTES = 200 * 1024 * 1024;

function readBlob(blob: Blob, mime: string): Promise<Measurement> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([blob], { type: mime }));
    let done = false;
    const image = mime.startsWith('image/') ? new Image() : null;
    const player = image ? null : document.createElement(mime.startsWith('audio/') ? 'audio' : 'video');
    const finish = (value: Measurement) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (player) {
        player.removeAttribute('src');
        player.load();
      }
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => finish({}), 10000);
    if (image) {
      image.onload = () => finish({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => finish({});
      image.src = url;
    } else if (player) {
      player.preload = 'metadata';
      player.onloadedmetadata = () => {
        const video = player instanceof HTMLVideoElement ? player : null;
        finish({
          durationSec: Number.isFinite(player.duration) && player.duration > 0 ? player.duration : null,
          width: video?.videoWidth || null,
          height: video?.videoHeight || null,
        });
      };
      player.onerror = () => finish({});
      player.src = url;
    } else finish({});
  });
}

async function load(id: string): Promise<DraftMedia> {
  const response = await fetch('/api/v1/media/' + encodeURIComponent(id));
  if (!response.ok) return { id, mime: '', bytes: 0 };
  const data = (await response.json()) as Metadata;
  return {
    id,
    fileName: data.fileName,
    mime: data.declaredType,
    bytes: data.size,
    width: data.width,
    height: data.height,
    durationSec: data.durationSec,
  };
}

function measure(media: DraftMedia): Promise<Measurement> {
  const existing = measurements.get(media.id);
  if (existing) return existing;
  const promise = (async () => {
    try {
      const response = await fetch('/api/v1/media/' + encodeURIComponent(media.id) + '?download=1');
      if (!response.ok) return {};
      return await readBlob(await response.blob(), media.mime);
    } catch {
      return {};
    }
  })();
  measurements.set(media.id, promise);
  return promise;
}

function needsMeasurement(media: DraftMedia) {
  if (media.bytes > MAX_MEASURE_BYTES) return false;
  if (media.mime.startsWith('video/') || media.mime.startsWith('audio/')) return !media.durationSec;
  if (media.mime.startsWith('image/')) return !media.width || !media.height;
  return false;
}

export function useDraftMedia(mediaIds: string[] | undefined, enabled: boolean): DraftMedia[] {
  const key = JSON.stringify(mediaIds ?? []);
  const [items, setItems] = useState<Record<string, DraftMedia>>({});
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const ids = JSON.parse(key) as string[];
    const update = (id: string, value: DraftMedia) => {
      if (active) setItems((previous) => ({ ...previous, [id]: value }));
    };
    for (const id of ids) {
      void load(id)
        .catch((): DraftMedia => ({ id, mime: '', bytes: 0 }))
        .then(async (media) => {
          update(id, media);
          if (needsMeasurement(media)) {
            const measured = await measure(media);
            update(id, {
              ...media,
              width: media.width || measured.width || null,
              height: media.height || measured.height || null,
              durationSec: media.durationSec || measured.durationSec || null,
            });
          }
        });
    }
    return () => {
      active = false;
    };
  }, [key, enabled]);
  return JSON.parse(key).map((id: string) => items[id] ?? { id, mime: '', bytes: 0 }) as DraftMedia[];
}
