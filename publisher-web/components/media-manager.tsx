'use client';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Film, Image as ImageIcon, Music, Paperclip, Upload, X } from 'lucide-react';
import { abortWithReason, isAbortError } from '../lib/abort';
import { selectMediaVariantsForChannel } from '../lib/media-preflight';
const comparisons = [
  ['Postly · 5 MB', 'Instagram', 'postly'],
  ['Typefully without Pro · 10 MB', 'Bluesky', 'typefully'],
  ['Dev.to · images only', 'Devto', 'native_devto'],
  ['Telegram · photos 10 MB, video 50 MB', 'Telegram', 'native_telegram'],
];
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
function MediaTypeIcon({ mime }: { mime?: string }) {
  if (mime?.startsWith('video/')) return <Film size={14} aria-hidden="true" />;
  if (mime?.startsWith('audio/')) return <Music size={14} aria-hidden="true" />;
  return <ImageIcon size={14} aria-hidden="true" />;
}
type Media = {
  declaredType: string;
  variantGroup?: string;
  id: string;
  fileName: string;
  size: number;
  state: string;
  partBytes: number;
  parts: { partNumber: number; uploaded: number }[];
};
export type AttachedMediaPreview = {
  id: string;
  fileName: string;
  bytes: number;
  mime: string;
  variantGroup?: string;
  previewUrl?: string;
};
type Attempt = { variantGroup?: string; file: File; key: string; id?: string };
export function MediaManager({
  draftId,
  onEnsureDraft,
  groups,
  onGroup,
  revision,
  mediaIds,
  disabled,
  onAttach,
  onRemove,
  externalDragActive = false,
  droppedFile = null,
  onClearDroppedFile,
}: {
  draftId: string | null;
  onEnsureDraft?: () => Promise<string | null>;
  groups: Record<string, string>;
  onGroup: (id: string, value: string) => void;
  revision?: number;
  mediaIds: string[];
  disabled: boolean;
  /** `file` is the uploaded File (#187: lets the composer attach it to a specific post). */
  onAttach: (id: string, media?: AttachedMediaPreview, file?: File) => void;
  onRemove: (id: string) => void;
  externalDragActive?: boolean;
  droppedFile?: { file: File; seq: number } | null;
  onClearDroppedFile?: () => void;
}) {
  const [group, setGroup] = useState('');
  const [items, setItems] = useState<Record<string, Media>>({});
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const lastDroppedSeqRef = useRef<number | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => abortWithReason(active.current, 'Cancelled'), []);
  useEffect(() => {
    const controller = new AbortController();
    for (const id of mediaIds) {
      fetch('/api/v1/media/' + encodeURIComponent(id), {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok)
            throw new Error('Could not load file details.');
          const data: Media = await response.json();
          if (!controller.signal.aborted) {
            setItems((previous) => ({ ...previous, [id]: data }));
          }
        })
        .catch((error) => {
          if (!isAbortError(error, controller.signal))
            setMessage(
              'Could not load all attachments. Reopen the draft.',
            );
        });
    }
    return () => abortWithReason(controller, 'Cancelled');
  }, [mediaIds, revision]);
  async function upload(next: Attempt, explicitDraftId?: string) {
    const targetDraftId = explicitDraftId ?? draftId;
    if (!targetDraftId || busy || (disabled && !explicitDraftId)) return;
    setAttempt(next);
    setBusy(true);
    setMessage('');
    setProgress(0);
    abortWithReason(active.current, 'Superseded');
    const controller = new AbortController();
    active.current = controller;
    async function request(path: string, method = 'GET', body?: BodyInit) {
      const response = await fetch(path, {
        method,
        body,
        signal: controller.signal,
        ...(method === 'POST'
          ? { headers: { 'Content-Type': 'application/json' } }
          : {}),
      });
      const data = (await response.json()) as Media & {
        error?: { message?: string };
      };
      if (!response.ok)
        throw new Error(data.error?.message || 'Upload failed.');
      return data as Media;
    }
    try {
      let session: Media;
      if (next.id) session = await request('/api/v1/media/' + next.id);
      else {
        session = await request(
          '/api/v1/media',
          'POST',
          JSON.stringify({
            draftId: targetDraftId,
            idempotencyKey: next.key,
            variantGroup: next.variantGroup,
            fileName: next.file.name,
            size: next.file.size,
            declaredType: next.file.type,
          }),
        );
        next = { ...next, id: session.id };
        setAttempt(next);
      }
      if (session.state === 'creating')
        throw new Error(
          'Session unconfirmed. Check this attempt again before starting another upload.',
        );
      if (!['uploading', 'completing', 'ready'].includes(session.state))
        throw new Error('This upload cannot continue.');
      const count = Math.ceil(next.file.size / session.partBytes);
      if (session.state === 'uploading')
        for (let part = 1; part <= count; part++) {
          if (!session.parts.some((p) => p.partNumber === part && p.uploaded)) {
            await request(
              '/api/v1/media/' + session.id + '?part=' + part,
              'PUT',
              next.file.slice(
                (part - 1) * session.partBytes,
                Math.min(part * session.partBytes, next.file.size),
              ),
            );
          }
          setProgress(Math.round((part / count) * 100));
        }
      if (session.state !== 'ready')
        session = await request('/api/v1/media/' + session.id, 'POST', '{}');
      setItems((previous) => ({ ...previous, [session.id]: session }));
      const previewUrl =
        (next.file.type.startsWith('image/') ||
          next.file.type.startsWith('video/')) &&
        typeof URL !== 'undefined' &&
        typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(next.file)
          : undefined;
      onAttach(session.id, {
        id: session.id,
        fileName: session.fileName,
        bytes: session.size,
        mime: session.declaredType,
        variantGroup: session.variantGroup,
        previewUrl,
      }, next.file);
      setAttempt(null);
      setProgress(100);
      setMessage(
        'File uploaded privately. Save the draft to keep the attachment.',
      );
    } catch (error) {
      if (!isAbortError(error, controller.signal))
        setMessage(
          error instanceof Error
            ? error.message
            : 'Could not upload the file.',
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function queueFileForUpload(file: File) {
    if (disabled || busy || !!attempt) {
      setMessage('Finish or resume the active upload before adding another file.');
      return;
    }
    if (
      !file.size ||
      file.size > 5 * 1024 * 1024 * 1024 ||
      !file.type.match(/^(image|video|audio)\//)
    ) {
      setMessage(
        'Choose a supported image, video or audio file up to 5 GiB.',
      );
      return;
    }
    if (!/^[a-zA-Z0-9_-]{0,100}$/.test(group.trim())) {
      setMessage(
        'Use letters, numbers, hyphens or underscores in the group name.',
      );
      return;
    }
    let targetDraftId = draftId;
    if (!targetDraftId && onEnsureDraft) {
      targetDraftId = await onEnsureDraft();
    }
    if (!targetDraftId) {
      setMessage('Save the draft first to attach files.');
      return;
    }
    await upload(
      {
        file,
        variantGroup: group.trim() || undefined,
        key: 'editor:' + crypto.randomUUID(),
      },
      targetDraftId,
    );
  }
  const consumeDroppedFile = useEffectEvent((entry: { file: File; seq: number }) => {
    void queueFileForUpload(entry.file).finally(() => onClearDroppedFile?.());
  });
  useEffect(() => {
    if (!droppedFile || lastDroppedSeqRef.current === droppedFile.seq) return;
    lastDroppedSeqRef.current = droppedFile.seq;
    consumeDroppedFile(droppedFile);
  }, [droppedFile]);
  const files = mediaIds.flatMap((id) =>
    items[id]
      ? [
          {
            id,
            bytes: items[id].size,
            mime: items[id].declaredType,
            variantGroup: groups[id] ?? items[id].variantGroup,
          },
        ]
      : [],
  );
  return (
    <section
      className="media-manager"
      aria-label="Draft files"
      data-media-dropzone="true"
      data-drag-active={externalDragActive ? 'true' : undefined}
    >
      <div className="media-heading op-media-tray-head">
        <h3>Media</h3>
        <span>Private storage</span>
      </div>
      <div
        className="op-media-dropzone-bar"
        data-media-tray="true"
        data-drag-active={externalDragActive ? 'true' : undefined}
      >
        <div className="op-media-dropzone-copy">
          <Upload size={15} aria-hidden="true" />
          <span>
            {externalDragActive || draftId || onEnsureDraft
              ? 'Drop images or video to attach'
              : 'Save the draft to attach files.'}
          </span>
        </div>
        {(draftId || onEnsureDraft) && (
          <label className="media-picker op-media-attach-btn">
            <Paperclip size={14} aria-hidden="true" />
            Attach media
            <input
              aria-label="Add image, video or audio"
              type="file"
              accept="image/*,video/*,audio/*"
              disabled={disabled || busy || !!attempt}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                void queueFileForUpload(file);
              }}
            />
          </label>
        )}
      </div>
      {(draftId || onEnsureDraft) && (
        <details className="op-media-options" data-media-options="true">
          <summary>Options{group ? ' · ' + group : ''}</summary>
        <div className="op-media-group-row">
          <label className="media-group">
            Variant group for new file
            <input
              value={group}
              disabled={disabled || busy || !!attempt}
              maxLength={100}
              placeholder="e.g. cover"
              onChange={(e) => setGroup(e.target.value)}
            />
          </label>
          <small>
            Group different sizes of the same file. Leave blank for separate attachments.
          </small>
        </div>
        </details>
      )}
      {busy && (
        <div className="op-media-progress" aria-live="polite">
          <span>
            Uploading {attempt?.file.name} · {progress}%
          </span>
          <progress max={100} value={progress} />
        </div>
      )}
      {attempt && !busy && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => void upload(attempt)}
        >
          Resume {attempt.file.name}
        </button>
      )}
      {!!mediaIds.length && (
        <ul className="op-media-chips" data-media-chips="true">
          {mediaIds.map((id) => (
            <li key={id} className="op-media-chip" data-media-chip={id}>
              <div className="op-media-chip-main">
                <div className="op-media-chip-title">
                  <MediaTypeIcon mime={items[id]?.declaredType} />
                  <strong>{items[id]?.fileName || 'Checking file…'}</strong>
                </div>
                <small className="op-media-chip-meta">
                  {items[id]
                    ? `${items[id].declaredType} · ${formatFileSize(items[id].size)}`
                    : 'Private attachment'}
                </small>
                {items[id] && (
                  <label className="media-group op-media-chip-group">
                    Variant group
                    <input
                      aria-label={'Group for ' + items[id].fileName}
                      placeholder="No group"
                      maxLength={100}
                      disabled={disabled || busy}
                      value={groups[id] ?? items[id].variantGroup ?? ''}
                      onChange={(e) => onGroup(id, e.target.value)}
                    />
                  </label>
                )}
              </div>
              <div className="op-media-chip-actions">
                <a
                  href={'/api/v1/media/' + encodeURIComponent(id) + '?download=1'}
                >
                  Download
                </a>
                <button
                  type="button"
                  className="op-media-chip-remove"
                  aria-label={'Remove ' + (items[id]?.fileName || 'attachment')}
                  disabled={disabled || busy}
                  onClick={() => onRemove(id)}
                >
                  <X size={13} aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && files.length === mediaIds.length && (
        <table className="media-variants">
          <caption>Selected variant by connector</caption>
          <tbody>
            {comparisons.map(([name, channel, connector]) => {
              const check = selectMediaVariantsForChannel(
                files,
                channel,
                connector,
              );
              return (
                <tr key={connector}>
                  <th scope="row">{name}</th>
                  <td>
                    {check.status === 'blocked'
                      ? 'Blocked by size or format'
                      : check.selectedIds
                          .map(
                            (id) =>
                              items[id].fileName +
                              ' · ' +
                              (items[id].size / 1048576).toFixed(2) +
                              ' MB',
                          )
                          .join(', ')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {message && <output>{message}</output>}
    </section>
  );
}
