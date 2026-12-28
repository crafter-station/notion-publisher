'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  Clock3,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { getUpcomingBestTimeSlotsLima } from '../lib/best-time-slots';
import {
  formatLimaStamp,
  LIMA_TIMEZONE_LABEL,
  limaInputFromIso,
  limaLocalInputToUtcIso,
  quickLimaReschedule,
} from '../lib/schedule-stagger';
import {
  ChannelPreviewCard,
  extractPreviewFromQueueItem,
} from './channel-preview-card';
import {
  Badge,
  Caption,
  Logo,
  MediaStatus,
  channel,
  mode,
  provider,
  request,
  type Connector,
  type Detail,
  type Item,
  type Run,
} from './dispatch-ui';

type NotionBridge = ReturnType<
  typeof import('../lib/notion-write-plan').publisherDiff
> & { source: string; linked: boolean };

type Props = {
  run: Run;
  initialItemId?: string | null;
  slotScheduledAt: string;
  catalog: Connector[];
  onClose: () => void;
  onMutated: () => void;
};

export function CalendarDetailDrawer({
  run,
  initialItemId,
  slotScheduledAt,
  catalog,
  onClose,
  onMutated,
}: Props) {
  const defaultIndex = initialItemId
    ? Math.max(
        0,
        run.items.findIndex((item) => item.id === initialItemId),
      )
    : 0;
  const [selectedIndex, setSelectedIndex] = useState(defaultIndex);
  const safeIndex =
    selectedIndex >= 0 && selectedIndex < run.items.length ? selectedIndex : 0;
  const activeItem: Item | undefined = run.items[safeIndex];
  const effectiveScheduledAt =
    activeItem?.scheduledAt ?? slotScheduledAt ?? run.scheduledAt ?? '';

  const [inputOverride, setInputOverride] = useState<{
    key: string;
    value: string;
  }>({ key: '', value: '' });
  const [applyToAll, setApplyToAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const inputKey = `${run.id}:${run.revision}:${activeItem?.id ?? safeIndex}:${effectiveScheduledAt}`;
  const scheduleInput =
    inputOverride.key === inputKey
      ? inputOverride.value
      : effectiveScheduledAt
        ? limaInputFromIso(effectiveScheduledAt)
        : '';

  const fetchKey = `${run.id}:${run.revision}`;
  const [detailState, setDetailState] = useState<{
    key: string;
    detail: Detail | null;
    bridge: NotionBridge | null;
    failed: boolean;
  }>({ key: '', detail: null, bridge: null, failed: false });

  useEffect(() => {
    let active = true;
    Promise.all([
      request<Detail>('queue/' + run.id),
      request<NotionBridge>(
        'notion/writeback-preview?runId=' + encodeURIComponent(run.id),
      ).catch(() => null),
    ])
      .then(([detail, bridge]) => {
        if (active) {
          setDetailState({ key: fetchKey, detail, bridge, failed: false });
        }
      })
      .catch(() => {
        if (active) {
          setDetailState({
            key: fetchKey,
            detail: null,
            bridge: null,
            failed: true,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [fetchKey, run.id]);

  const detail = detailState.key === fetchKey ? detailState.detail : null;
  const bridge = detailState.key === fetchKey ? detailState.bridge : null;
  const detailFailed =
    detailState.key === fetchKey && detailState.failed;
  const detailLoading = detailState.key !== fetchKey;

  const matchedDetailItem =
    detail?.items.find(
      (item) =>
        (activeItem?.id && item.id === activeItem.id) ||
        (activeItem &&
          item.channelId === activeItem.channelId &&
          item.connectorId === activeItem.connectorId),
    ) ?? detail?.items[safeIndex];

  async function patchRun(body: Record<string, unknown>, message: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request('queue/' + run.id, 'PATCH', body);
      setNotice(message);
      onMutated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function rescheduleTo(isoUtc: string) {
    const useItemScope =
      run.items.length > 1 && Boolean(activeItem?.id) && !applyToAll;
    const payload = useItemScope
      ? { itemId: activeItem!.id, scheduledAt: isoUtc }
      : { scheduledAt: isoUtc };
    setInputOverride({ key: inputKey, value: limaInputFromIso(isoUtc) });
    void patchRun(
      payload,
      useItemScope
        ? `Reprogramado ${channel(activeItem!.channelId)} a ${formatLimaStamp(isoUtc)} Lima.`
        : `Reprogramado a ${formatLimaStamp(isoUtc)} Lima.`,
    );
  }

  function handleCustomSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!scheduleInput) {
      setError('Elige una fecha y hora futuras en America/Lima.');
      return;
    }
    try {
      const iso = limaLocalInputToUtcIso(scheduleInput);
      if (Date.parse(iso) <= Date.now()) {
        setError('Elige una fecha y hora futuras en America/Lima.');
        return;
      }
      rescheduleTo(iso);
    } catch {
      setError('Formato de fecha u hora inválido.');
    }
  }

  const activeConnector = catalog.find(
    (c) => c.id === activeItem?.connectorId,
  );
  const recommendedLimaSlots = activeItem
    ? getUpcomingBestTimeSlotsLima(activeItem.channelId)
    : [];

  return (
    <article
      className="op-card op-drawer"
      id={'run-' + run.id}
      aria-label="Detalle y reprogramación"
    >
      <header className="op-drawer-head">
        <div>
          <span className="op-kicker">Detalle y reprogramación</span>
          <h2>
            <Link href={'/?draft=' + run.draftId}>
              {run.draftTitle || 'Sin título'}
            </Link>
          </h2>
          <small>
            <Clock3 size={13} />
            {effectiveScheduledAt
              ? `${formatLimaStamp(effectiveScheduledAt)} · ${LIMA_TIMEZONE_LABEL}`
              : 'Sin fecha programada'}
          </small>
        </div>
        <div className="op-row">
          <Link
            className="op-button"
            href={'/queue#run-' + run.id}
            title="Ver simulación completa en la cola"
          >
            <ExternalLink size={13} />
            Cola
          </Link>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
          >
            <X size={15} />
            Cerrar
          </button>
        </div>
      </header>

      {run.items.length > 1 && (
        <div className="op-drawer-items">
          {run.items.map((item, idx) => (
            <button
              key={item.id ?? `${item.channelId}-${idx}`}
              type="button"
              aria-pressed={idx === safeIndex}
              onClick={() => {
                setSelectedIndex(idx);
                setError('');
                setNotice('');
              }}
            >
              <Logo id={item.channelId} />
              <span>{channel(item.channelId)}</span>
              {item.scheduledAt && (
                <small>{limaInputFromIso(item.scheduledAt).slice(11, 16)}</small>
              )}
            </button>
          ))}
        </div>
      )}

      {activeItem && (
        <div className="op-drawer-body">
          <div className="op-drawer-meta">
            <div className="op-row">
              <Logo id={activeItem.channelId} />
              <strong>{channel(activeItem.channelId)}</strong>
              <span>{activeItem.accountLabel || 'Sin cuenta asignada'}</span>
            </div>
            <div className="op-row">
              <span className="op-tag route">
                Ruta · {provider(activeItem.connectorId)}
              </span>
              <span className="op-tag approved_once">
                <ShieldCheck size={12} /> Dry-run · Envío bloqueado
              </span>
              {mode(activeItem.connectorId) && (
                <Badge value={mode(activeItem.connectorId)} />
              )}
              <Badge prefix="A3 · " value={activeItem.a3Status} />
              <Badge value={run.status} />
            </div>
            {activeItem.diagnostics && (
              <div className="op-row">
                <MediaStatus value={activeItem.diagnostics.mediaPreflight} />
                <Caption value={activeItem.diagnostics.captionValidation} />
              </div>
            )}
            {activeConnector && !activeConnector.configured && (
              <small>
                Configuración pendiente en el entorno ({activeConnector.configKeys.join(', ')}).
              </small>
            )}
          </div>

          <section className="op-drawer-section">
            <h3>Vista previa del canal</h3>
            {detailLoading ? (
              <p>Cargando vista previa del canal…</p>
            ) : detailFailed || !matchedDetailItem ? (
              <p role="alert">No se pudo cargar la vista previa del destino.</p>
            ) : (
              <ChannelPreviewCard
                {...extractPreviewFromQueueItem(
                  matchedDetailItem,
                  activeItem,
                  run.draftTitle,
                )}
              />
            )}
          </section>

          {run.status !== 'canceled' && (
            <section className="op-drawer-section op-reschedule-box">
              <h3>
                <CalendarClock size={15} />
                Reprogramar ({LIMA_TIMEZONE_LABEL})
              </h3>
              <div className="op-row op-quick-times">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    rescheduleTo(
                      quickLimaReschedule('plus_1h', effectiveScheduledAt),
                    )
                  }
                >
                  +1 h
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    rescheduleTo(
                      quickLimaReschedule('tomorrow_0900', effectiveScheduledAt),
                    )
                  }
                >
                  Mañana 09:00 Lima
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    rescheduleTo(
                      quickLimaReschedule('tomorrow_1830', effectiveScheduledAt),
                    )
                  }
                >
                  Mañana 18:30 Lima
                </button>
              </div>
              {recommendedLimaSlots.length > 0 && (
                <div
                  className="op-best-slots"
                  data-best-time-slots={activeItem.channelId}
                >
                  <small className="op-best-slots-label">
                    <Sparkles size={12} aria-hidden="true" />
                    Horarios recomendados para {channel(activeItem.channelId)}{' '}
                    (Lima)
                  </small>
                  <div className="op-row op-quick-times">
                    {recommendedLimaSlots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={busy}
                        title={`${slot.limaLabel} - ${slot.rationale}`}
                        onClick={() =>
                          rescheduleTo(new Date(slot.iso).toISOString())
                        }
                      >
                        {slot.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <form className="op-reschedule-form" onSubmit={handleCustomSubmit}>
                <label>
                  Fecha y hora en America/Lima
                  <input
                    type="datetime-local"
                    aria-label="Nueva fecha Lima"
                    value={scheduleInput}
                    disabled={busy}
                    onChange={(e) =>
                      setInputOverride({ key: inputKey, value: e.target.value })
                    }
                  />
                </label>
                {run.items.length > 1 && activeItem.id && (
                  <label className="op-import-check">
                    <input
                      type="checkbox"
                      checked={applyToAll}
                      disabled={busy}
                      onChange={(e) => setApplyToAll(e.target.checked)}
                    />
                    Aplicar a los {run.items.length} destinos del lote
                  </label>
                )}
                <button className="op-primary" disabled={busy || !scheduleInput}>
                  <CalendarClock size={14} />
                  Reprogramar
                </button>
              </form>
              <div className="op-row op-drawer-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void patchRun(
                      { action: 'reverify' },
                      'Preflight re-verificado en modo dry-run.',
                    )
                  }
                >
                  <RefreshCw size={14} />
                  Re-verificar preflight
                </button>
                <button
                  type="button"
                  className="op-danger"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('¿Cancelar esta simulación?')) {
                      void patchRun(
                        { status: 'canceled' },
                        'Simulación cancelada.',
                      );
                    }
                  }}
                >
                  Cancelar
                </button>
              </div>
              {notice && <span className="op-notice">{notice}</span>}
              {error && <p role="alert">{error}</p>}
            </section>
          )}

          {detail && (
            <details className="op-drawer-notion" open={detail.notionWritebackPlan.linked}>
              <summary>
                Plan de escritura Notion ·{' '}
                {detail.notionWritebackPlan.linked
                  ? 'Vinculado (solo vista previa)'
                  : 'Sin vincular (solo simulación)'}
              </summary>
              <p>Esta simulación nunca modifica propiedades reales en Notion.</p>
              {bridge ? (
                <dl className="op-drawer-diff">
                  {bridge.diff.map((row) => (
                    <div key={row.field}>
                      <dt>{row.field}</dt>
                      <dd>{row.note}</dd>
                    </div>
                  ))}
                  {bridge.untouched.map((field) => (
                    <div key={field}>
                      <dt>{field}</dt>
                      <dd>Se conserva intacto y por separado</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <small>
                  Campos previstos:{' '}
                  {detail.notionWritebackPlan.fields.join(', ') || 'ninguno'}
                </small>
              )}
            </details>
          )}
        </div>
      )}
    </article>
  );
}
