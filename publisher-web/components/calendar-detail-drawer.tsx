'use client';
import { abortWithReason, isAbortError } from '../lib/abort';
import { useTranslations } from '../lib/i18n';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  Clock3,
  ExternalLink,
  PenLine,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  findNextFreeLimaSlot,
  getUpcomingBestTimeSlotsLima,
} from '../lib/best-time-slots';
import type { SchedulingWindow } from '../lib/evergreen-windows';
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
  windows?: SchedulingWindow[] | null;
  occupiedTimestamps?: readonly string[];
  onClose: () => void;
  onMutated: (nextScheduledAt?: string) => void;
};

export function CalendarDetailDrawer({
  run,
  initialItemId,
  slotScheduledAt,
  catalog,
  windows,
  occupiedTimestamps,
  onClose,
  onMutated,
}: Props) {
  const t = useTranslations();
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

  const [retryCount, setRetryCount] = useState(0);
  const fetchKey = `${run.id}:${run.revision}:${retryCount}`;
  const [detailState, setDetailState] = useState<{
    runId: string;
    key: string;
    detail: Detail | null;
    failed: boolean;
  }>({ runId: '', key: '', detail: null, failed: false });
  const [bridgeState, setBridgeState] = useState<{
    key: string;
    bridge: NotionBridge | null;
  }>({ key: '', bridge: null });

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  // Fetch queue item detail independently so Channel preview never waits on Notion writeback preview.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    request<Detail>(
      'queue/' + encodeURIComponent(run.id),
      'GET',
      undefined,
      controller.signal,
    )
      .then((detail) => {
        if (active) {
          setDetailState({ runId: run.id, key: fetchKey, detail, failed: false });
        }
      })
      .catch((error) => {
        if (active && !isAbortError(error, controller.signal)) {
          setDetailState((prev) => ({
            runId: run.id,
            key: fetchKey,
            detail: prev.runId === run.id ? prev.detail : null,
            failed: true,
          }));
        }
      });
    return () => {
      active = false;
      abortWithReason(controller, 'Cancelled');
    };
  }, [fetchKey, run.id]);

  // Fetch Notion writeback diff separately so a slow or unconfigured Notion read never stalls the preview.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    request<NotionBridge>(
      'notion/writeback-preview?runId=' + encodeURIComponent(run.id),
      'GET',
      undefined,
      controller.signal,
    )
      .then((bridge) => {
        if (active) {
          setBridgeState({ key: fetchKey, bridge });
        }
      })
      .catch((error) => {
        if (active && !isAbortError(error, controller.signal)) {
          setBridgeState({ key: fetchKey, bridge: null });
        }
      });
    return () => {
      active = false;
      abortWithReason(controller, 'Cancelled');
    };
  }, [fetchKey, run.id]);

  const detail = detailState.runId === run.id ? detailState.detail : null;
  const bridge = bridgeState.key === fetchKey ? bridgeState.bridge : null;
  const detailFailed =
    detailState.key === fetchKey && detailState.failed && !detail;
  const detailLoading = !detail && detailState.key !== fetchKey;

  const matchedDetailItem =
    detail?.items.find(
      (item) =>
        (activeItem?.id && item.id === activeItem.id) ||
        (activeItem &&
          item.channelId === activeItem.channelId &&
          item.connectorId === activeItem.connectorId),
    ) ??
    detail?.items[safeIndex] ??
    detail?.items[0];

  async function patchRun(
    body: Record<string, unknown>,
    message: string,
    nextScheduledAt?: string,
  ) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request('queue/' + run.id, 'PATCH', body);
      setNotice(message);
      onMutated(nextScheduledAt);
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
        ? `Rescheduled ${channel(activeItem!.channelId)} for ${formatLimaStamp(isoUtc)} (${LIMA_TIMEZONE_LABEL}).`
        : `Rescheduled for ${formatLimaStamp(isoUtc)} (${LIMA_TIMEZONE_LABEL}).`,
      isoUtc,
    );
  }

  function handleCustomSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!scheduleInput) {
      setError('Choose a future date and time in America/Lima.');
      return;
    }
    try {
      const iso = limaLocalInputToUtcIso(scheduleInput);
      if (Date.parse(iso) <= Date.now()) {
        setError('Choose a future date and time in America/Lima.');
        return;
      }
      rescheduleTo(iso);
    } catch {
      setError('Invalid date or time.');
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
      aria-label="Details and rescheduling"
    >
      <header className="op-drawer-head">
        <div>
          <span className="op-kicker">Details and rescheduling</span>
          <h2>
            <Link href={'/?draft=' + run.draftId}>
              {run.draftTitle || 'Untitled'}
            </Link>
          </h2>
          <small>
            <Clock3 size={13} />
            {effectiveScheduledAt
              ? `${formatLimaStamp(effectiveScheduledAt)} · ${LIMA_TIMEZONE_LABEL}`
              : 'Unscheduled'}
          </small>
        </div>
        <div className="op-row op-drawer-head-actions">
          {run.draftId && (
            <Link
              className="op-button"
              data-drawer-edit-composer="true"
              href={'/?draft=' + encodeURIComponent(run.draftId)}
              title="Edit this draft in Composer"
            >
              <PenLine size={13} aria-hidden="true" />
              {t('Edit in Composer')}
            </Link>
          )}
          <Link
            className="op-button"
            href={'/queue#run-' + run.id}
            title="View the full preview in the queue"
          >
            <ExternalLink size={13} aria-hidden="true" />
            {t('Queue')}
          </Link>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={15} aria-hidden="true" />
            Close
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
              <span>{activeItem.accountLabel || 'No account assigned'}</span>
            </div>
            <div className="op-row">
              <span className="op-tag route">
                Route · {provider(activeItem.connectorId)}
              </span>
              <span className="op-tag approved_once">
                <ShieldCheck size={12} /> Preview
              </span>
              {mode(activeItem.connectorId) && (
                <Badge value={mode(activeItem.connectorId)} />
              )}
              <Badge prefix="A3 · " value={activeItem.a3Status} />
              <Badge value={run.paused ? 'paused' : run.status} />
            </div>
            {activeItem.diagnostics && (
              <div className="op-row">
                <MediaStatus value={activeItem.diagnostics.mediaPreflight} />
                <Caption value={activeItem.diagnostics.captionValidation} />
              </div>
            )}
            {activeConnector && !activeConnector.configured && (
              <small>
                Missing environment variables ({activeConnector.configKeys.join(', ')}).
              </small>
            )}
          </div>

          <section
            className="op-drawer-section"
            data-channel-preview-status={
              detailLoading
                ? 'loading'
                : detailFailed || !matchedDetailItem
                  ? 'error'
                  : 'ready'
            }
          >
            <h3>Channel preview</h3>
            {detailLoading ? (
              <p>Loading channel preview…</p>
            ) : detailFailed || !matchedDetailItem ? (
              <div className="op-row">
                <p role="alert">Could not load the destination preview.</p>
                <button
                  type="button"
                  onClick={() => setRetryCount((n) => n + 1)}
                >
                  Retry preview
                </button>
              </div>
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
                {t('Reschedule')} ({LIMA_TIMEZONE_LABEL})
              </h3>
              <div className="op-row op-quick-times">
                <button
                  type="button"
                  data-quick-reschedule="plus_1h"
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
                  data-quick-reschedule="plus_1d"
                  disabled={busy}
                  onClick={() =>
                    rescheduleTo(
                      quickLimaReschedule('plus_1d', effectiveScheduledAt),
                    )
                  }
                >
                  +1 day
                </button>
                <button
                  type="button"
                  className="op-next-free-btn"
                  data-quick-reschedule="next_free_lima"
                  disabled={busy}
                  onClick={() => {
                    const fromIso =
                      effectiveScheduledAt &&
                      Date.parse(effectiveScheduledAt) > Date.now()
                        ? effectiveScheduledAt
                        : new Date().toISOString();
                    const nextSlot = findNextFreeLimaSlot(
                      activeItem.channelId,
                      {
                        windows: windows ?? undefined,
                        occupiedTimestamps: occupiedTimestamps ?? [],
                        fromIso,
                      },
                    );
                    rescheduleTo(nextSlot.utcIso);
                  }}
                >
                  <Sparkles size={12} aria-hidden="true" />
                  Next free slot (Lima)
                </button>
                <button
                  type="button"
                  data-quick-reschedule="tomorrow_0900"
                  disabled={busy}
                  onClick={() =>
                    rescheduleTo(
                      quickLimaReschedule('tomorrow_0900', effectiveScheduledAt),
                    )
                  }
                >
                  Tomorrow at 09:00 Lima
                </button>
                <button
                  type="button"
                  data-quick-reschedule="tomorrow_1830"
                  disabled={busy}
                  onClick={() =>
                    rescheduleTo(
                      quickLimaReschedule('tomorrow_1830', effectiveScheduledAt),
                    )
                  }
                >
                  Tomorrow at 18:30 Lima
                </button>
              </div>
              {recommendedLimaSlots.length > 0 && (
                <div
                  className="op-best-slots"
                  data-best-time-slots={activeItem.channelId}
                >
                  <small className="op-best-slots-label">
                    <Sparkles size={12} aria-hidden="true" />
                    Suggested times for {channel(activeItem.channelId)}{' '}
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
                  Date and time in America/Lima
                  <input
                    type="datetime-local"
                    aria-label="New date and time in Lima"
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
                    Apply to all {run.items.length} destinations in the batch
                  </label>
                )}
                <button className="op-primary" disabled={busy || !scheduleInput}>
                  <CalendarClock size={14} />
                  {t('Reschedule')}
                </button>
              </form>
              <div className="op-row op-drawer-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void patchRun(
                      { action: 'reverify' },
                      'Preflight checks ran again in Preview mode.',
                    )
                  }
                >
                  <RefreshCw size={14} />
                  Recheck preflight
                </button>
                <button
                  type="button"
                  className="op-danger"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Cancel this preview?')) {
                      void patchRun(
                        { status: 'canceled' },
                        'Preview canceled.',
                      );
                    }
                  }}
                >
                  {t('Cancel')}
                </button>
              </div>
              {notice && (
                <output
                  className="op-notice op-drawer-notice"
                  data-drawer-reschedule-notice="true"
                >
                  {notice}
                </output>
              )}
              {error && <p role="alert">{error}</p>}
            </section>
          )}

          {detail && (
            <details className="op-drawer-notion" open={detail.notionWritebackPlan.linked}>
              <summary>
                Notion writeback plan ·{' '}
                {detail.notionWritebackPlan.linked
                  ? 'Linked (preview only)'
                  : 'Unlinked (preview only)'}
              </summary>
              <p>This preview leaves all Notion properties unchanged.</p>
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
                      <dd>Kept separate and unchanged</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <small>
                  Planned fields:{' '}
                  {detail.notionWritebackPlan.fields.join(', ') || 'none'}
                </small>
              )}
            </details>
          )}
        </div>
      )}
    </article>
  );
}
