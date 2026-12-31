'use client';
import { SIGN_IN_REQUIRED } from './local-sign-in';
import { useState, useEffect, useCallback } from 'react';
import { ChannelLogo } from './brand-logo';
import Link from 'next/link';
import {
  AlertTriangle,
  Clock3,
  Pause,
  Play,
  RefreshCw,
  ChevronDown,
  FileJson,
  CalendarClock,
  PenLine,
  Copy,
  Check,
} from 'lucide-react';
import { useTranslations } from '../lib/i18n';
import { channel, provider } from '../lib/channel-labels';
import {
  formatLimaStamp,
  limaInputFromIso,
  limaLocalInputToUtcIso,
} from '../lib/schedule-stagger';
import type { validateChannelCaption } from '../lib/caption-validator';
import type { selectMediaVariantsForChannel } from '../lib/media-preflight';
import {
  ChannelPreviewCard,
  extractPreviewFromQueueItem,
} from './channel-preview-card';
export { channel, provider };
export type Connector = {
  id: string;
  channels: string[];
  primaryChannels: string[];
  customPrimaryChannels?: string[];
  layer: string;
  capabilityMode: string;
  configured: boolean;
  configKeys: string[];
  missingEnvVars?: string[];
  gateReasons: string[];
  mediaLimits: Record<string, { maxBytes: number }>;
};
export type Diagnostics = {
  mediaPreflight: ReturnType<typeof selectMediaVariantsForChannel>;
  captionValidation: ReturnType<typeof validateChannelCaption>;
  fallbackConnectors: string[];
  duplicateBlocked?: boolean;
  existingRunId?: string;
  existingConnectorId?: string;
  fallbackApplied?: boolean;
  originalConnectorId?: string;
  fallbackReason?: 'requires_pro' | 'exceeds_upload_limit' | 'media_blocked';
  route?: { via: string; accountLabel: string | null; explanation: string };
};
export type Item = {
  id?: string;
  channelId: string;
  connectorId: string;
  accountLabel: string | null;
  status: string;
  scheduledAt?: string | null;
  a3Status: string;
  duplicateWarning: string | null;
  diagnostics?: Diagnostics;
};
export type Run = {
  id: string;
  draftId: string;
  draftTitle: string;
  draftRevision: number;
  publicationSetId?: string | null;
  status: string;
  paused?: boolean;
  scheduledAt: string | null;
  createdAt: string;
  items: Item[];
  revision: number;
};
export type Draft = {
  id: string;
  revision: number;
  title: string;
  versions: Record<string, string>;
};
export type Detail = {
  items: {
    id?: string;
    channelId: string;
    connectorId: string;
    accountLabel: string | null;
    status?: string;
    scheduledAt?: string | null;
    gateReasons?: string[];
    payloadPreview: unknown;
  }[];
  notionWritebackPlan: {
    linked: boolean;
    fields: string[];
    properties: Record<string, unknown>;
  };
};
export type PayloadPreview = {
  run: Run;
  items: (Item & Diagnostics & { payloadPreview: unknown })[];
  notionWritebackPlan: Detail['notionWritebackPlan'];
};
export function routes(catalog: Connector[], id: string) {
  return catalog
    .filter((c) => c.channels.includes(id))
    .sort(
      (a, b) =>
        Number(b.primaryChannels.includes(id)) -
        Number(a.primaryChannels.includes(id)),
    );
}
export const states: Record<string, string> = {
  queued: 'Planned preview',
  paused: 'Paused',
  blocked_by_gate: 'Blocked',
  partial_stub: 'Limited routes',
  dry_run_verified: 'Preview verified',
  canceled: 'Canceled',
  missing_config: 'Setup required',
  dry_run_ready: 'Preview ready',
  stub_only: 'Manual handoff',
  dry_run_only: 'Preview',
  discover_only: 'Read-only',
  dry_run: 'Preview',
  manual: 'Manual handoff',
  publish: 'Publish',
  live_gated: 'Preview history',
  pending: 'Pending',
  approved_once: 'Approved once',
  consumed: 'Used',
  revoked: 'Revoked',
  error: 'Check details',
  expired: 'Expired',
  stale: 'Outdated',
};
export const mode = (id: string) =>
  (
    ({
      once: 'stub_only',
      manual_quora: 'manual',
      native_hackernews: 'manual',
    }) as Record<string, string>
  )[id];
export function Badge({
  value,
  prefix = '',
}: {
  value: string;
  prefix?: string;
}) {
  return (
    <span className={'op-tag ' + value}>
      {prefix}
      {states[value] ?? value}
    </span>
  );
}
export function isKeysMissingDryRun(run: { status: string; items: { status: string }[] }) {
  return (
    run.status === 'blocked_by_gate' &&
    run.items.length > 0 &&
    run.items.some((i) => i.status === 'missing_config') &&
    run.items.every((i) => ['missing_config', 'dry_run_ready'].includes(i.status))
  );
}

export function missingKeyNames(connectorIds: string[], catalog: Connector[]) {
  const names = new Set<string>();
  for (const id of connectorIds) {
    const c = catalog.find((entry) => entry.id === id);
    if (c && !c.configured) for (const key of c.missingEnvVars ?? c.configKeys) names.add(key);
  }
  return [...names];
}

export function Logo({ id, size = 18 }: { id: string; size?: number }) {
  return <ChannelLogo id={id} size={size} className="op-logo" />;
}
export async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const init: RequestInit = {
    method,
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    ...(signal ? { signal } : {}),
  };
  if (method !== 'GET' && method !== 'HEAD' && body !== undefined) {
    init.body = JSON.stringify(body);
  }
  const res = await fetch('/api/v1/' + path, init);
  if (!res.ok) {
    const apiError = (
      (await res.json().catch(() => null)) as {
        error?: { code: string; message?: string };
      } | null
    )?.error;
    if (path === 'publications' && apiError?.message) throw new Error(apiError.message);
    const code = apiError?.code;
    throw new Error(
      (
        {
          media_in_use: 'A draft or preview uses this file. Refresh the list.',
          invalid_schedule: 'Choose a future date.',
          invalid_target:
            'This channel is unavailable for the selected route or set.',
          approval_conflict:
            'A request is open or the draft changed. Refresh the list.',
          invalid_approval:
            'Check the campaign, channel, and expiration date.',
          run_changed: 'The preview changed. Refresh the queue.',
          invalid_routing_rule:
            'Check the channel and connector order.',
          incompatible_connector:
            'A selected connector does not support this channel.',
          invalid_import:
            'Check the JSON or CSV format before importing.',
        } as Record<string, string>
      )[code ?? ''] ??
        (res.status === 403
          ? 'Your role does not allow this action.'
          : res.status === 401
            ? SIGN_IN_REQUIRED
            : 'The request failed. Try again.'),
    );
  }
  return res.json();
}
export function useList<T>(path: string) {
  const [refresh, trigger] = useState(0);
  const requestKey = `${path}::${refresh}`;
  const [state, setState] = useState<{
    key: string;
    data: T[];
    error: string;
  }>({ key: '', data: [], error: '' });
  useEffect(() => {
    let active = true;
    (async () => {
      const all: T[] = [];
      let next = path;
      if (next === 'queue' || next.startsWith('queue?')) {
        next += (next.includes('?') ? '&' : '?') + 'limit=250';
      }
      const queuePath = next;
      while (next && active) {
        const response = await request<{ items: T[]; nextCursor?: string }>(
          next,
        );
        all.push(...response.items);
        next = response.nextCursor
          ? (queuePath || path) +
            ((queuePath || path).includes('?') ? '&' : '?') +
            'after=' +
            encodeURIComponent(response.nextCursor)
          : '';
      }
      if (active) setState({ key: requestKey, data: all, error: '' });
    })().catch((e) => {
      if (active)
        setState((prev) => ({
          key: requestKey,
          data: prev.data,
          error: (e as Error).message,
        }));
    });
    return () => {
      active = false;
    };
  }, [path, requestKey]);
  const reload = useCallback(() => trigger((i) => i + 1), []);
  return {
    data: state.data,
    busy: state.key !== requestKey,
    error: state.key === requestKey ? state.error : '',
    reload,
  };
}
export const stamp = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
export const localInput = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
export function Caption({
  value: v,
}: {
  value: Diagnostics['captionValidation'];
}) {
  return (
    <>
      <span className={'op-tag ' + (!v.valid ? 'error' : '')}>
        Copy · {v.charCount}
        {v.maxChars ? ' / ' + v.maxChars : ''}
        {v.unit && v.unit !== 'characters' ? ' ' + v.unit : ''}
      </span>
      {[...v.errors, ...v.warnings].map((s) => (
        <span className="op-warn" key={s}>
          {s}
        </span>
      ))}
    </>
  );
}
export function MediaStatus({
  value: v,
}: {
  value: Diagnostics['mediaPreflight'];
}) {
  const reason = v.warnings.some((w) => w.startsWith('TikTok'))
    ? 'TikTok supports one video or photos only'
    : v.warnings.some((w) => w.startsWith('YouTube'))
      ? 'YouTube requires a video'
      : v.rejected.some((r) => r.reason === 'exceeds_upload_limit')
        ? 'File too large'
        : v.rejected.length
          ? 'Unsupported format'
          : 'Check files';
  return (
    <span
      className={
        'op-tag ' +
        (v.status === 'blocked'
          ? 'error'
          : v.status === 'warning'
            ? 'pending'
            : '')
      }
    >
      {v.status === 'blocked'
        ? reason
        : v.status === 'auto_selected_variant'
          ? 'Auto-selected variant'
          : v.warnings.includes('requires_pro')
            ? 'Video requires Pro'
            : v.selectedIds.length
              ? v.selectedIds.length === 1
                ? '1 compatible file'
                : v.selectedIds.length + ' compatible files'
              : 'No files'}
    </span>
  );
}
export function ItemRow({
  item: i,
  catalog,
}: {
  item: Item;
  catalog: Connector[];
}) {
  const d = i.diagnostics;
  const alternatives =
    d?.fallbackConnectors ??
    routes(catalog, i.channelId)
      .map((c) => c.id)
      .filter((id) => id !== i.connectorId);
  return (
    <div className="op-destination">
      {(d?.duplicateBlocked || i.duplicateWarning) && (
        <div className="op-alert">
          <AlertTriangle size={16} />
          {d?.duplicateBlocked ? (
            <span>
              Duplicate blocked.{' '}
              {d.existingRunId && (
                <Link href={'/queue#run-' + d.existingRunId}>
                  View previous preview
                  {d.existingConnectorId && ` with ${provider(d.existingConnectorId)}`}
                </Link>
              )}
            </span>
          ) : (
            'Possible duplicate. A preview is already active for this account and channel.'
          )}
        </div>
      )}
      <div className="op-row">
        <Logo id={i.channelId} />
        <strong>{channel(i.channelId)}</strong>
        <span data-account-label={i.accountLabel ? 'set' : 'none'}>
          {i.accountLabel ||
            (i.connectorId.startsWith('native_')
              ? 'Account from env'
              : 'No account assigned')}
        </span>
        {i.scheduledAt && (
          <span className="op-tag queued">
            <Clock3 size={12} /> {formatLimaStamp(i.scheduledAt)} Lima
          </span>
        )}
        {i.status === 'missing_config' && !d?.duplicateBlocked && !mode(i.connectorId) ? (
          <span
            className="op-tag dry_run_ready"
            data-item-status="missing_config"
            data-dry-run-keys-missing="true"
          >
            Missing keys
          </span>
        ) : (
          <Badge
            value={
              d?.duplicateBlocked ? i.status : mode(i.connectorId) || i.status
            }
          />
        )}
      </div>
      <div className="op-row">
        <span className="op-tag route">{provider(i.connectorId)}</span>
        {d?.fallbackApplied && d.originalConnectorId && (
          <span className="op-tag pending">
            Switched from {provider(d.originalConnectorId)} ·{' '}
            {d.fallbackReason === 'requires_pro'
              ? 'Video requires Pro'
              : d.fallbackReason === 'exceeds_upload_limit'
                ? 'File too large'
                : 'Incompatible files'}
          </span>
        )}
        {alternatives.length > 0 && <small>Alternatives</small>}
        {alternatives.map((a) => (
          <span className="op-tag" key={a}>
            {provider(a)}
          </span>
        ))}
      </div>
      {d?.route?.explanation && (
        <p className="op-route-explanation" data-publish-receipt-route="true">
          {d.route.explanation}
        </p>
      )}
      {i.status === 'missing_config' && !d?.duplicateBlocked && (
        <small className="op-keys-missing-hint" data-keys-missing-hint="true">
          {(() => {
            const keys = missingKeyNames([i.connectorId], catalog);
            return keys.length
              ? keys.map((key) => 'Missing key: ' + key).join(' · ')
              : 'Review the current configuration before publishing.';
          })()}
        </small>
      )}
      <div className="op-row">
        {d ? (
          <>
            <MediaStatus value={d.mediaPreflight} />
            <Caption value={d.captionValidation} />
          </>
        ) : (
          <small>Verify again to see diagnostics.</small>
        )}
        <Badge prefix="A3 · " value={i.a3Status} />
      </div>
    </div>
  );
}
type Bridge = ReturnType<
  typeof import('../lib/notion-write-plan').publisherDiff
> & { source: string; linked: boolean };
export function Preview({
  detail,
  id,
  runItems,
  draftTitle,
}: {
  detail?: Detail;
  id?: string;
  runItems?: Item[];
  draftTitle?: string;
}) {
  const [data, set] = useState(detail),
    [error, fail] = useState(false);
  const value = detail ?? data;
  const [bridge, update] = useState<Bridge | null>(null);
  const [payloadChannel, setPayloadChannel] = useState<string>('all');
  const [payloadCopied, setPayloadCopied] = useState(false);
  const runId = id ?? (detail as PayloadPreview | undefined)?.run?.id;
  const effectiveTitle =
    draftTitle ?? (detail as PayloadPreview | undefined)?.run?.draftTitle ?? '';
  return (
    <details
      className="op-preview"
      onToggle={(e) => {
        if (e.currentTarget.open && runId && !bridge) {
          fail(false);
          request<Bridge>(
            'notion/writeback-preview?runId=' + encodeURIComponent(runId),
          )
            .then(update)
            .catch(() => fail(true));
        }
        if (e.currentTarget.open && !value && id) {
          fail(false);
          request<Detail>('queue/' + id)
            .then(set)
            .catch(() => fail(true));
        }
      }}
    >
      <summary>
        <FileJson size={15} />
        Preview, payload, and Notion plan
        <ChevronDown size={14} />
      </summary>
      {value ? (
        <div className="op-preview-body">
          <div className="op-preview-cards">
            {value.items.map((item, idx) => {
              const matched = runItems?.[idx];
              const props = extractPreviewFromQueueItem(
                item,
                matched,
                effectiveTitle,
              );
              return <ChannelPreviewCard key={`${item.channelId}-${item.connectorId}-${idx}`} {...props} />;
            })}
          </div>
          <div className="op-diff">
            <div
              className="op-payload-inspector"
              data-dry-run-payload-inspector="true"
            >
              {(() => {
                const mcpCalls = value.items
                  .map((item) => ({
                    channelId: item.channelId,
                    call: (
                      item.payloadPreview as
                        | {
                            byoMcp?: {
                              server?: { name?: string };
                              request?: { params?: { name?: string } };
                            };
                          }
                        | undefined
                    )?.byoMcp,
                  }))
                  .filter((entry) => entry.call);
                const payloadItems = value.items.map(
                  ({
                    channelId,
                    connectorId,
                    accountLabel,
                    payloadPreview,
                  }) => ({
                    channelId,
                    connectorId,
                    accountLabel,
                    payloadPreview,
                  }),
                );
                const filteredPayload =
                  payloadChannel === 'all'
                    ? payloadItems
                    : payloadItems.filter((p) => p.channelId === payloadChannel);
                const payloadJson = JSON.stringify(
                  filteredPayload.length ? filteredPayload : payloadItems,
                  null,
                  2,
                );
                return (
                  <>
                    <div className="op-between op-payload-head">
                      <div className="op-row">
                        <b>Payload preview</b>
                        <span className="op-tag approved_once">
                          No request sent
                        </span>
                      </div>
                      {mcpCalls.length > 0 && (
                        <ul className="op-mcp-would-call" data-mcp-would-call="true">
                          {mcpCalls.map((entry) => (
                            <li key={entry.channelId}>
                              <span className="op-tag pending">would call</span>{' '}
                              {channel(entry.channelId)} · Bring your own MCP{' '}
                              {entry.call?.server?.name ?? ''} · tools/call{' '}
                              <code>{entry.call?.request?.params?.name ?? ''}</code> · not sent
                            </li>
                          ))}
                        </ul>
                      )}
                      <button
                        type="button"
                        className="op-payload-copy-btn"
                        data-copy-dry-run-payload="true"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(payloadJson);
                            setPayloadCopied(true);
                            setTimeout(() => setPayloadCopied(false), 1600);
                          } catch {
                            // Headless clipboard fallback.
                          }
                        }}
                      >
                        {payloadCopied ? <Check size={12} /> : <Copy size={12} />}
                        {payloadCopied ? 'Copied JSON' : 'Copy JSON'}
                      </button>
                    </div>
                    {payloadItems.length > 1 && (
                      <fieldset
                        className="op-payload-tabs"
                        aria-label="Filter payload by channel"
                      >
                        <button
                          type="button"
                          aria-pressed={payloadChannel === 'all'}
                          data-payload-channel="all"
                          onClick={() => setPayloadChannel('all')}
                        >
                          All ({payloadItems.length})
                        </button>
                        {payloadItems.map((p, idx) => (
                          <button
                            key={p.channelId + '-' + idx}
                            type="button"
                            aria-pressed={payloadChannel === p.channelId}
                            data-payload-channel={p.channelId}
                            onClick={() => setPayloadChannel(p.channelId)}
                          >
                            {channel(p.channelId)}
                          </button>
                        ))}
                      </fieldset>
                    )}
                    <pre className="op-payload-pre" data-dry-run-payload-json="true">
                      {payloadJson}
                    </pre>
                  </>
                );
              })()}
            </div>
            <div>
              <b>
                Notion ·{' '}
                {value.notionWritebackPlan.linked
                  ? 'Linked'
                  : 'Unlinked'}
              </b>
              <p>This preview leaves Notion unchanged.</p>
              {bridge ? (
                <>
                  {bridge.source === 'unavailable' && (
                    <p role="alert">
                      Could not verify Notion values.
                      No changes were made.
                    </p>
                  )}
                  <dl>
                    {bridge.diff.map((row) => (
                      <div key={row.field}>
                        <dt>{row.field}</dt>
                        <dd>
                          {row.available && (
                            <strong>
                              {row.before === null
                                ? 'Empty'
                                : typeof row.before === 'boolean'
                                  ? row.before
                                    ? 'Yes'
                                    : 'No'
                                  : typeof row.before === 'object'
                                    ? JSON.stringify(row.before)
                                    : String(row.before)}{' '}
                              · Unchanged
                              <br />
                            </strong>
                          )}
                          {row.note}
                        </dd>
                      </div>
                    ))}
                    {bridge.untouched.map((field) => (
                      <div key={field}>
                        <dt>{field}</dt>
                        <dd>
                          {bridge.invariants[field]
                            ? 'Kept separate'
                            : 'Review'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <details>
                    <summary>Planned fields</summary>
                    <pre>{JSON.stringify(bridge, null, 2)}</pre>
                  </details>
                </>
              ) : error ? (
                'Could not verify the plan.'
              ) : (
                'Loading fields…'
              )}
            </div>
          </div>
        </div>
      ) : error ? (
        'Could not load the preview.'
      ) : (
        'Loading…'
      )}
    </details>
  );
}
export function RunCard({
  run,
  catalog,
  reload,
  publicationSetName,
  selected,
  onToggleSelect,
}: {
  run: Run;
  catalog: Connector[];
  reload: () => void;
  publicationSetName?: string;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  const t = useTranslations();
  const [editing, edit] = useState(false),
    [value, set] = useState(
      run.scheduledAt ? limaInputFromIso(run.scheduledAt) : '',
    ),
    [busy, lock] = useState(false),
    [error, fail] = useState('');
  const isPaused = Boolean(run.paused) || run.status === 'paused';
  async function change(body: object) {
    lock(true);
    fail('');
    try {
      await request('queue/' + run.id, 'PATCH', body);
      edit(false);
      reload();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <article
      className={
        'op-card op-run' +
        (isPaused ? ' is-paused' : '') +
        (selected ? ' is-selected' : '')
      }
      id={'run-' + run.id}
      data-run-status={isPaused ? 'paused' : run.status}
    >
      <header className="op-between">
        <div className="op-run-title-wrap">
          {onToggleSelect && (
            <label className="op-run-select" title="Select preview for bulk action">
              <input
                type="checkbox"
                checked={Boolean(selected)}
                data-queue-select-run={run.id}
                aria-label={`Select ${run.draftTitle || 'Untitled'}`}
                onChange={onToggleSelect}
              />
            </label>
          )}
          <div>
          <h2>
            <Link href={'/?draft=' + run.draftId}>
              {run.draftTitle || 'Untitled'}
            </Link>
          </h2>
          <small>
            <Clock3 size={13} />
            {run.scheduledAt
              ? formatLimaStamp(run.scheduledAt) + ' Lima'
              : 'Unscheduled · ' + formatLimaStamp(run.createdAt) + ' Lima'}{' '}
            · v{run.draftRevision}
            {publicationSetName ? ` · Set: ${publicationSetName}` : ''}
          </small>
          </div>
        </div>
        <div className="op-row op-run-header-actions">
          {run.draftId && (
            <Link
              className="op-button op-run-edit-link"
              data-queue-edit-composer="true"
              href={'/?draft=' + encodeURIComponent(run.draftId)}
            >
              <PenLine size={13} aria-hidden="true" />
              {t('Edit in Composer')}
            </Link>
          )}
          {!isPaused && isKeysMissingDryRun(run) ? (
            <span
              className="op-tag dry_run_ready"
              data-run-display-status="simulated_keys_missing"
              title="Configure the missing keys before publishing."
            >
              Missing keys
            </span>
          ) : (
            <Badge value={isPaused ? 'paused' : run.status} />
          )}
        </div>
      </header>
      {run.items.map((i, n) => (
        <ItemRow key={n} item={i} catalog={catalog} />
      ))}
      <Preview id={run.id} runItems={run.items} draftTitle={run.draftTitle} />
      {run.status !== 'canceled' && (
        <footer className="op-row">
          {isPaused ? (
            <button
              type="button"
              data-queue-resume={run.id}
              disabled={busy}
              onClick={() => void change({ action: 'resume' })}
            >
              <Play size={14} />
              Resume
            </button>
          ) : (
            <button
              type="button"
              data-queue-pause={run.id}
              disabled={busy}
              onClick={() => void change({ action: 'pause' })}
            >
              <Pause size={14} />
              Pause
            </button>
          )}
          <button type="button" onClick={() => edit(!editing)} disabled={busy}>
            <CalendarClock size={14} />
            Reschedule
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => change({ action: 'reverify' })}
          >
            <RefreshCw size={14} />
            Verify again
          </button>
          <button
            type="button"
            className="op-danger"
            data-queue-cancel={run.id}
            disabled={busy}
            onClick={() => {
              if (confirm('Cancel this preview?'))
                void change({ status: 'canceled' });
            }}
          >
            Cancel
          </button>
          {editing && (
            <form
              className="op-row"
              onSubmit={(e) => {
                e.preventDefault();
                let scheduledAt: string | null = null;
                if (value) {
                  try {
                    scheduledAt = limaLocalInputToUtcIso(value);
                  } catch {
                    fail('Choose a valid future date in America/Lima.');
                    return;
                  }
                }
                void change({ scheduledAt });
              }}
            >
              <input
                type="datetime-local"
                aria-label="New date"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
              <button className="op-primary" disabled={busy}>
                {value ? 'Apply' : 'Remove date'}
              </button>
            </form>
          )}
        </footer>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
