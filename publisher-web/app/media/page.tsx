'use client';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Copy,
  FileAudio,
  FileImage,
  FileVideo,
  Images,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { MediaVariantPlanItem } from '../../lib/media-variant-planner';
import { channel, request, useList } from '../../components/dispatch-ui';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from '../../components/empty-state-card';
import type { MediaAsset } from '../../lib/server/media-library';

const ORIENTATION_LABEL = {
  landscape: 'Horizontal',
  portrait: 'Vertical',
  square: 'Cuadrada',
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
  reload,
}: {
  asset: MediaAsset;
  reload: () => void;
}) {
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
        `¿Quitar «${asset.fileName}» de la biblioteca? Se conservará el contenido privado.`,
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
    <article className="op-card op-asset">
      <header className="op-row">
        <Icon size={26} aria-hidden="true" />
        <div>
          <h2>{asset.fileName}</h2>
          <small>
            {asset.declaredType} ·{' '}
            {asset.size < 1024
              ? asset.size + ' B'
              : asset.size < 1048576
                ? Math.ceil(asset.size / 1024) + ' KB'
                : (asset.size / 1048576).toLocaleString('es-PE', {
                    maximumFractionDigits: 2,
                  }) + ' MB'}
            {asset.metadataOnly && ' · Demo sin archivo'}
          </small>
        </div>
      </header>
      <div className="op-row">
        <span
          className={
            'op-tag ' +
            (postly.compatible ? 'dry_run_ready' : 'blocked_by_gate')
          }
        >
          Postly · {postly.compatible ? 'Compatible' : 'Revisar'} (5 MB)
        </span>
        <span
          className={
            'op-tag ' +
            (typefullyNonPro.compatible ? 'dry_run_ready' : 'blocked_by_gate')
          }
        >
          Typefully sin Pro ·{' '}
          {typefullyNonPro.compatible ? 'Compatible' : 'Revisar'} (10 MB)
        </span>
        {devtoVideoWarning && (
          <span className="op-tag blocked_by_gate">Dev.to · Sin vídeo</span>
        )}
      </div>
      <div className="op-row">
        <span
          className={
            'op-tag ' + (asset.width && asset.height ? 'dry_run_ready' : 'pending')
          }
        >
          {asset.width && asset.height
            ? `${asset.width}×${asset.height}`
            : 'Sin medidas'}
        </span>
        {asset.aspectRatio && asset.orientation && (
          <span className="op-tag dry_run_ready">
            {asset.aspectRatio} · {ORIENTATION_LABEL[asset.orientation]}
          </span>
        )}
        {asset.durationSec != null && (
          <span className="op-tag dry_run_ready">
            {formatDuration(asset.durationSec)}
          </span>
        )}
      </div>
      {asset.dimensionHints.length > 0 && (
        <div className="op-row">
          {asset.dimensionHints.map((hint) => (
            <span
              key={hint.channel + hint.message}
              className={
                'op-tag ' + (hint.level === 'ready' ? 'dry_run_ready' : 'pending')
              }
            >
              {hint.channel} · {hint.message}
            </span>
          ))}
        </div>
      )}
      <p>
        {asset.preflight.typefullyXVideoRequiresPro &&
          'Publicar vídeo en X con Typefully requiere Pro. '}
        TikTok admite un solo vídeo o solo fotos.
      </p>
      <footer>
        <div className="op-row">
          <button
            type="button"
            disabled={planning}
            onClick={() => void planVariants()}
          >
            {planning ? 'Calculando…' : 'Plan de variantes (dry-run)'}
          </button>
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
                    ? 'Listo'
                    : entry.status === 'needs_variant'
                      ? 'Requiere variante'
                      : 'No soportado'}
                </span>
                {entry.localCommand && (
                  <small>
                    <code>{entry.localCommand}</code>
                    <button
                      type="button"
                      onClick={() => void copyCommand(entry.channel, entry.localCommand)}
                    >
                      <Copy size={14} />{' '}
                      {copied === entry.channel ? 'Copiado' : 'Copiar'}
                    </button>
                  </small>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="op-between">
          <small>
            {asset.attached
              ? 'Adjunto al borrador'
              : used
                ? 'En simulación'
                : 'Sin uso'}
          </small>
          {asset.canDelete && (
            <button
              type="button"
              className="op-danger"
              disabled={removing}
              onClick={() => void remove()}
            >
              <Trash2 size={14} /> Quitar
            </button>
          )}
        </div>
        <Link href={'/?draft=' + encodeURIComponent(asset.draftId)}>
          {asset.draftTitle || 'Abrir borrador'}
        </Link>
        {asset.channels.length > 0 && (
          <small>
            Canales en simulación · {asset.channels.map(channel).join(', ')}
          </small>
        )}
        {error && <p role="alert">{error}</p>}
      </footer>
    </article>
  );
}

export default function MediaLibrary() {
  const [kind, setKind] = useState('');
  const [query, setQuery] = useState('');
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (query.trim()) params.set('q', query.trim());
  const { data, busy, error, reload } = useList<MediaAsset>('media?' + params);
  useEffect(() => {
    window.addEventListener(DEMO_SEEDED_EVENT, reload);
    window.addEventListener(DEMO_CLEARED_EVENT, reload);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, reload);
      window.removeEventListener(DEMO_CLEARED_EVENT, reload);
    };
  }, [reload]);

  const stats = [
    ['Archivos', data.length],
    [
      'En uso',
      data.filter((asset) => asset.attached || asset.channels.length).length,
    ],
    [
      'Superan 5 MB',
      data.filter((asset) => asset.size > asset.preflight.postly.maxBytes)
        .length,
    ],
    ['Vídeos', data.filter((asset) => asset.kind === 'video').length],
  ];
  const needsSignIn = error === SIGN_IN_REQUIRED;
  return (
    <div className="op op-page">
      {needsSignIn && <LocalSignIn />}
      <header className="op-between op-heading">
        <div>
          <span className="op-kicker">Contenido</span>
          <h1>Biblioteca de medios</h1>
          <p>
            Revisa el uso y la compatibilidad de tus archivos antes de simular.
          </p>
        </div>
        <button type="button" onClick={reload} disabled={busy}>
          <RefreshCw size={15} /> Actualizar
        </button>
      </header>
      <dl className="op-kpi" aria-label="Resumen de resultados">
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
            aria-label="Buscar medios"
            placeholder="Buscar por archivo, borrador o grupo"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <select
          aria-label="Tipo de medio"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
        >
          <option value="">Todos los tipos</option>
          <option value="image">Imágenes</option>
          <option value="video">Vídeos</option>
        </select>
      </div>
      {needsSignIn ? null : error ? (
        <p role="alert">{error}</p>
      ) : busy ? (
        <output>Cargando medios…</output>
      ) : data.length ? (
        <section className="op-assets" aria-label="Archivos">
          {data.map((asset) => (
            <AssetCard key={asset.id} asset={asset} reload={reload} />
          ))}
        </section>
      ) : kind || query.trim() ? (
        <div className="op-row">
          <p>No hay archivos que coincidan.</p>
          <button
            type="button"
            onClick={() => {
              setKind('');
              setQuery('');
            }}
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        <EmptyStateCard
          title="Todavía no hay medios"
          description="Añade un archivo desde el Editor o carga tres ejemplos de metadatos para probar la biblioteca sin subir archivos."
          icon={<Images />}
          composerLabel="Abrir Editor"
        />
      )}
    </div>
  );
}
