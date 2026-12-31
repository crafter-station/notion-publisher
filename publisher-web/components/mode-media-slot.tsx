'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Upload, X } from 'lucide-react';
import { abortWithReason } from '../lib/abort';

export type ModeMediaItem = {
  id: string;
  fileName?: string;
  mime: string;
  previewUrl?: string;
  url?: string;
};

// Loads private media files as object URLs for thumbnails, reusing any direct local/remote URLs immediately.
export function useMediaThumbnails(items: ModeMediaItem[]) {
  const [fetched, setFetched] = useState<{
    key: string;
    urls: Record<string, string>;
  }>({ key: '', urls: {} });
  const directUrls = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of items) {
      const direct = item.previewUrl || item.url;
      if (direct) map[item.id] = direct;
    }
    return map;
  }, [items]);
  const toFetch = useMemo(
    () =>
      items.filter(
        (m) =>
          !(m.previewUrl || m.url) &&
          (m.mime.startsWith('image/') || m.mime.startsWith('video/')),
      ),
    [items],
  );
  const latest = useRef(toFetch);
  useEffect(() => {
    latest.current = toFetch;
  });
  const key = toFetch.map((m) => m.id + ':' + m.mime).join(',');
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const controller = new AbortController();
    const created: string[] = [];
    void Promise.all(
      latest.current.map(async (m) => {
        try {
          const response = await fetch(
            '/api/v1/media/' + encodeURIComponent(m.id) + '?download=1',
            { signal: controller.signal },
          );
          if (!response.ok) return null;
          const buffer = await response.arrayBuffer();
          if (cancelled || controller.signal.aborted) return null;
          const url = URL.createObjectURL(new Blob([buffer], { type: m.mime }));
          created.push(url);
          return [m.id, url] as const;
        } catch {
          return null;
        }
      }),
    ).then((pairs) => {
      if (cancelled || controller.signal.aborted) {
        for (const url of created) URL.revokeObjectURL(url);
        return;
      }
      const next: Record<string, string> = {};
      for (const pair of pairs) if (pair) next[pair[0]] = pair[1];
      setFetched({ key, urls: next });
    });
    return () => {
      cancelled = true;
      abortWithReason(controller, 'Cancelled');
      for (const url of created) URL.revokeObjectURL(url);
    };
  }, [key]);
  return useMemo(
    () => ({ ...(fetched.key === key ? fetched.urls : {}), ...directUrls }),
    [fetched, key, directUrls],
  );
}

export function ModeMediaSlot({
  mode,
  label,
  items,
  disabled,
  onFiles,
  onRemove,
  onMove,
}: {
  mode: string;
  label: string;
  items: ModeMediaItem[];
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}) {
  const urls = useMediaThumbnails(items);
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const gallery = mode === 'launch';

  return (
    <div
      className={'mode-media-slot' + (drag ? ' is-drag' : '')}
      data-mode-media={mode}
      onDragOver={(event) => {
        if (disabled) return;
        event.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDrag(false);
        if (disabled) return;
        const files = [...event.dataTransfer.files];
        if (files.length) onFiles(files);
      }}
    >
      <div className="mode-media-head">
        <span className="mode-media-label">{label}</span>
        <span className="mode-media-count" data-mode-media-count={items.length}>
          {items.length === 0 ? 'Drop a file here or upload' : items.length + (items.length === 1 ? ' file' : ' files')}
        </span>
        <button type="button" className="mode-media-upload" data-mode-media-upload={mode} disabled={disabled} onClick={() => input.current?.click()}>
          <Upload size={12} aria-hidden="true" /> Upload
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          data-mode-media-input={mode}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            if (files.length) onFiles(files);
            event.target.value = '';
          }}
        />
      </div>
      {items.length > 0 && (
        <ul className="mode-media-thumbs" data-mode-media-thumbs={mode}>
          {items.map((item, index) => (
            <li key={item.id} className={'mode-media-thumb' + (!gallery && index === 0 ? ' is-primary' : '')} data-mode-media-item={item.id}>
              {urls[item.id] && item.mime.startsWith('image/') ? (
                <span className="mode-media-image" role="presentation" style={{ backgroundImage: 'url(' + JSON.stringify(urls[item.id]) + ')' }} />
              ) : urls[item.id] ? (
                <video className="mode-media-image" src={urls[item.id]} muted preload="metadata" />
              ) : (
                <span className="mode-media-image is-loading" />
              )}
              {!gallery && index === 0 && <span className="mode-media-badge">{mode === 'music' ? 'Cover' : 'Thumbnail'}</span>}
              <span className="mode-media-name" title={item.fileName}>{item.fileName || item.id.slice(0, 8)}</span>
              <span className="mode-media-controls">
                <button type="button" aria-label={'Move ' + (item.fileName || 'media') + ' left'} data-mode-media-left={item.id} disabled={disabled || index === 0} onClick={() => onMove(item.id, -1)}>
                  <ChevronLeft size={12} aria-hidden="true" />
                </button>
                <button type="button" aria-label={'Move ' + (item.fileName || 'media') + ' right'} data-mode-media-right={item.id} disabled={disabled || index === items.length - 1} onClick={() => onMove(item.id, 1)}>
                  <ChevronRight size={12} aria-hidden="true" />
                </button>
                <button type="button" aria-label={'Remove ' + (item.fileName || 'media')} data-mode-media-remove={item.id} disabled={disabled} onClick={() => onRemove(item.id)}>
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Cover or thumbnail shown inside the matching channel preview.
export function ModePreviewCover({
  item,
  url,
  label,
  shape,
}: {
  item: ModeMediaItem;
  url?: string;
  label: string;
  shape: 'square' | 'wide';
}) {
  return (
    <figure className={'mode-preview-cover is-' + shape} data-mode-preview-cover={label}>
      {url && item.mime.startsWith('image/') ? (
        <span className="mode-preview-cover-image" style={{ backgroundImage: 'url(' + JSON.stringify(url) + ')' }} />
      ) : (
        <span className="mode-preview-cover-image is-loading" />
      )}
      <figcaption>{label}</figcaption>
    </figure>
  );
}
