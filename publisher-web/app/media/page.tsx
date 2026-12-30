'use client';
import { useTranslations } from '../../lib/i18n';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Copy,
  FileAudio,
  FileImage,
  FileVideo,
  Images,
  Paperclip,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MediaVariantPlanItem } from '../../lib/media-variant-planner';
import {
  channel,
  request,
  useList,
  type Draft,
} from '../../components/dispatch-ui';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from '../../components/empty-state-card';
import type { MediaAsset } from '../../lib/server/media-library';

const ORIENTATION_LABEL = {
  landscape: 'Landscape',
  portrait: 'Portrait',
  square: 'Square',
} as const;

function formatDuration(seconds: number) {
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  if (minutes === 0) return `${whole} s`;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}

function AssetCard({
  asset,
  targetDraftId,
  reload,
}: {
  asset: MediaAsset;
  targetDraftId: string;
  reload: () => void;
}) {
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [plan, setPlan] = useState<MediaVariantPlanItem[] | null>(null);
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const Icon =
    asset.kind === 'image'
      ? FileImage
      : asset.kind === 'video'
        ? FileVideo
        : FileAudio;
  const { postly, typefullyNonPro, devtoVideoWarning } = asset.preflight;
  const used = asset.attached || asset.channels.length > 0;

  async function planVariants() {
    setPlanning(true);
    setError('');
    try {
      const body = await request<{ channels: MediaVariantPlanItem[] }>(
        'media/' + encodeURIComponent(asset.id) + '/variant-plan',
      );
      setPlan(body.channels);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPlanning(false);
    }
  }

  async function copyCommand(channelId: string, command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(channelId);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove() {
    if (
      !window.confirm(
        `Remove “${asset.fileName}” from the library? Private content will be kept.`,
      )
    )
      return;
    setRemoving(true);
    try {
      await request('media/' + encodeURIComponent(asset.id), 'DELETE');
      reload();
    } catch (err) {
      setError((err as Error).message);
      setRemoving(false);
    }
  }

  return (
    <article className="op-card op-asset" data-media-asset={asset.id}>
      <header className="op-row">
        <Icon size={42} aria-hidden="true" />
        <div>
          <h2 title={asset.fileName}>{asset.fileName}</h2>
          <small>
            {asset.declaredType} ·{' '}
            {asset.size < 1024
              ? asset.size + ' B'
              : asset.size < 1048576
                ? Math.ceil(asset.size / 1024) + ' KB'
                : (asset.size / 1048576).toLocaleString('en-US', {
                    maximumFractionDigits: 2,
                  }) + ' MB'}
            {asset.metadataOnly && ' · Demo without a file'}
          </small>
          <small className="op-asset-meta">
            {asset.width && asset.height
              ? `${asset.width}×${asset.height}`
              : 'No dimensions'}
            {asset.aspectRatio && ` · ${asset.aspectRatio}`}
            {asset.orientation && ` · ${ORIENTATION_LABEL[asset.orientation]}`}
            {asset.durationSec != null &&
              ` · ${formatDuration(asset.durationSec)}`}
          </small>
        </div>
      </header>
      <div className="op-row op-providers">
        <span
          className={
            'op-tag ' +
            (postly.compatible ? 'dry_run_ready' : 'blocked_by_gate')
          }
        >
          Postly · {postly.compatible ? 'Compatible' : 'Review'} (5 MB)
        </span>
        <span
          className={
            'op-tag ' +
            (typefullyNonPro.compatible ? 'dry_run_ready' : 'blocked_by_gate')
          }
        >
          Typefully without Pro ·{' '}
          {typefullyNonPro.compatible ? 'Compatible' : 'Review'} (10 MB)
        </span>
        {devtoVideoWarning && (
          <span className="op-tag blocked_by_gate">Dev.to · No video</span>
        )}
      </div>
      <details className="op-compatibility">
        <summary>
          Channel compatibility (
          {new Set(asset.dimensionHints.map((hint) => hint.channel)).size})
          <ChevronDown size={14} />
        </summary>
        <ul>
          {asset.dimensionHints.map((hint) => (
            <li key={hint.channel + hint.message} data-level={hint.level}>
              <span>
                <strong>{hint.channel}</strong> · {hint.message}
              </span>
            </li>
          ))}
        </ul>
        <p>
          {asset.preflight.typefullyXVideoRequiresPro &&
            'Posting video to X through Typefully requires Pro. '}
          TikTok accepts one video or photos only.
        </p>
      </details>
      <footer>
        <div className="op-between op-asset-actions">
          <div className="op-row">
            <button
              type="button"
              data-media-attach={asset.id}
              onClick={() => {
                const draftTarget = targetDraftId || asset.draftId;
                router.push(
                  '/?draft=' +
                    encodeURIComponent(draftTarget) +
                    '&attachMedia=' +
                    encodeURIComponent(asset.id),
                );
              }}
            >
              <Paperclip size={14} aria-hidden="true" />
              Attach in Composer
            </button>
            <button
              type="button"
              disabled={planning}
              onClick={() => void planVariants()}
            >
              {planning ? 'Calculating…' : 'Variant plan (Dry-Run)'}
            </button>
          </div>
        </div>
        {plan && (
          <div className="op-row">
            {plan.map((entry) => (
              <div key={entry.channel}>
                <span
                  className={
                    'op-tag ' +
                    (entry.status === 'ready'
                      ? 'dry_run_ready'
                      : entry.status === 'needs_variant'
                        ? 'pending'
                        : 'blocked_by_gate')
                  }
                >
                  {entry.channel} ·{' '}
                  {entry.status === 'ready'
                    ? 'Ready'
                    : entry.status === 'needs_variant'
                      ? 'Variant needed'
                      : 'Unsupported'}
                </span>
                {entry.localCommand && (
                  <small>
                    <code>{entry.localCommand}</code>
                    <button
                      type="button"
                      onClick={() =>
                        void copyCommand(entry.channel, entry.localCommand)
                      }
                    >
                      <Copy size={14} />{' '}
                      {copied === entry.channel ? 'Copied' : 'Copy'}
                    </button>
                  </small>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="op-asset-usage op-between">
          <div className="op-row op-asset-usage-meta">
            <small>
              {asset.attached
                ? 'Attached to a draft'
                : used
                  ? 'In a simulation'
                  : 'Unused'}
            </small>
            <Link href={'/?draft=' + encodeURIComponent(asset.draftId)}>
              {asset.draftTitle || 'Open draft'}
            </Link>
          </div>
          {asset.canDelete && (
            <button
              type="button"
              className="op-danger op-asset-remove-btn"
              data-media-delete={asset.id}
              disabled={removing}
              onClick={() => void remove()}
            >
              <Trash2 size={13} aria-hidden="true" /> Remove
            </button>
          )}
        </div>
        {asset.channels.length > 0 && (
          <small>
            Simulation channels · {asset.channels.map(channel).join(', ')}
          </small>
        )}
        {error && <p role="alert">{error}</p>}
      </footer>
    </article>
  );
}

type UploadedMediaSession = {
  id: string;
  state: string;
  partBytes: number;
  parts: { partNumber: number; uploaded: number }[];
};

export default function MediaLibrary() {
  const t = useTranslations();
  const [kind, setKind] = useState('');
  const [query, setQuery] = useState('');
  const [selectedDraftId, setSelectedDraftId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState('');
  const [uploadError, setUploadError] = useState('');
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (query.trim()) params.set('q', query.trim());
  const { data, busy, error, reload } = useList<MediaAsset>('media?' + params);
  const drafts = useList<Draft>('drafts');
  const { reload: reloadDrafts } = drafts;
  const activeDraftId = selectedDraftId || drafts.data[0]?.id || '';
  useEffect(() => {
    const onDemoChanged = () => {
      reload();
      reloadDrafts();
    };
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, [reload, reloadDrafts]);

  async function uploadFileToLibrary(file: File) {
    if (uploading) return;
    if (
      !file.size ||
      file.size > 5 * 1024 * 1024 * 1024 ||
      !file.type.match(/^(image|video|audio)\//)
    ) {
      setUploadError('Choose a supported image, video or audio file up to 5 GiB.');
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    setUploadError('');
    setUploadNotice('');
    try {
      let targetDraftId = activeDraftId;
      if (!targetDraftId) {
        const createdDraft = await request<{ id: string }>('drafts', 'POST', {
          title: 'Media Library',
          body: '',
          versions: {},
        });
        targetDraftId = createdDraft.id;
        setSelectedDraftId(targetDraftId);
        reloadDrafts();
      }
      const session = await request<UploadedMediaSession>('media', 'POST', {
        draftId: targetDraftId,
        idempotencyKey: 'library:' + crypto.randomUUID(),
        fileName: file.name,
        size: file.size,
        declaredType: file.type,
      });
      if (!['uploading', 'completing', 'ready'].includes(session.state)) {
        throw new Error('This upload cannot continue.');
      }
      const partCount = Math.ceil(file.size / session.partBytes);
      if (session.state === 'uploading') {
        for (let part = 1; part <= partCount; part++) {
          if (!session.parts.some((p) => p.partNumber === part && p.uploaded)) {
            const partRes = await fetch(
              '/api/v1/media/' + encodeURIComponent(session.id) + '?part=' + part,
              {
                method: 'PUT',
                body: file.slice(
                  (part - 1) * session.partBytes,
                  Math.min(part * session.partBytes, file.size),
                ),
              },
            );
            if (!partRes.ok) {
              const errBody = (await partRes.json().catch(() => null)) as {
                error?: { message?: string };
              } | null;
              throw new Error(errBody?.error?.message || 'Upload failed.');
            }
          }
          setUploadProgress(Math.round((part / partCount) * 100));
        }
      }
      if (session.state !== 'ready') {
        await request('media/' + encodeURIComponent(session.id), 'POST', {});
      }
      setUploadProgress(100);
      setUploadNotice(
        `Uploaded "${file.name}" privately in dry-run mode. Attach it to any draft in Composer.`,
      );
      reload();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not upload the file.',
      );
    } finally {
      setUploading(false);
    }
  }

  const stats = [
    ['Files', data.length],
    [
      'In use',
      data.filter((asset) => asset.attached || asset.channels.length).length,
    ],
    [
      'Over 5 MB',
      data.filter((asset) => asset.size > asset.preflight.postly.maxBytes)
        .length,
    ],
    ['Videos', data.filter((asset) => asset.kind === 'video').length],
  ];
  if (error === SIGN_IN_REQUIRED)
    return (
      <div className="op op-page op-studio">
        <LocalSignIn />
      </div>
    );
  return (
    <div className="op op-page op-studio">
      <header className="op-between op-heading">
        <div>
          <span className="op-kicker">Content</span>
          <h1>{t('Media')}</h1>
          <p>
            Check file usage and channel compatibility before running a simulation.
          </p>
        </div>
        <div className="op-row">
          <label
            className="op-button op-primary op-media-upload-btn"
            data-media-library-upload="true"
          >
            <Upload size={15} aria-hidden="true" />
            {uploading ? `Uploading ${uploadProgress}%` : 'Upload media'}
            <input
              aria-label="Upload media to library"
              type="file"
              accept="image/*,video/*,audio/*"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void uploadFileToLibrary(file);
              }}
            />
          </label>
          <button type="button" onClick={reload} disabled={busy || uploading}>
            <RefreshCw size={15} /> {t('Refresh')}
          </button>
        </div>
      </header>
      {uploadNotice && (
        <output className="op-notice" data-media-upload-notice="true">
          {uploadNotice}
        </output>
      )}
      {uploadError && <p role="alert">{uploadError}</p>}
      <dl className="op-kpi" aria-label="Results summary">
        {stats.map(([label, count]) => (
          <div className="op-card" key={label}>
            <dt>{label}</dt>
            <dd>{busy ? '…' : count}</dd>
          </div>
        ))}
      </dl>
      <div className="op-row op-tools">
        <label className="op-search">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search media"
            placeholder="Search by file, draft or group"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <select
          aria-label="Media type"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
        >
          <option value="">All types</option>
          <option value="image">Images</option>
          <option value="video">Videos</option>
        </select>
        {drafts.data.length > 0 && (
          <select
            aria-label="Target draft for attach"
            value={activeDraftId}
            onChange={(event) => setSelectedDraftId(event.target.value)}
          >
            {drafts.data.map((draft) => (
              <option key={draft.id} value={draft.id}>
                Target draft: {draft.title || 'Untitled'}
              </option>
            ))}
          </select>
        )}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : busy ? (
        <output>Loading media…</output>
      ) : data.length ? (
        <section className="op-assets" aria-label="Files">
          {data.map((asset) => (
            <AssetCard
              key={asset.id}
              asset={asset}
              targetDraftId={activeDraftId}
              reload={reload}
            />
          ))}
        </section>
      ) : kind || query.trim() ? (
        <div className="op-row">
          <p>No matching files.</p>
          <button
            type="button"
            onClick={() => {
              setKind('');
              setQuery('');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <EmptyStateCard
          title="No media yet"
          description="Add a file in Composer or load three sample records to explore the library without uploading files."
          icon={<Images />}
          composerLabel={t('Open Composer')}
        />
      )}
    </div>
  );
}
