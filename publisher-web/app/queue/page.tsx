'use client';
import { UNASSIGNED_BRAND, useBrandLibrary, matchesBrand, setActiveBrand } from '../../lib/active-brand';
import { Publications } from '../../components/publications';
import { useTranslations } from '../../lib/i18n';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Check,
  Copy,
  ChevronDown,
  Layers,
  List,
  Search,
  RefreshCw,
  Upload,
  Download,
  FileSpreadsheet,
  FileText,
  X,
} from 'lucide-react';
import {
  useList,
  RunCard,
  Badge,
  ItemRow,
  isKeysMissingDryRun,
  provider,
  states,
  channel,
  request,
  type Run,
  type Connector,
} from '../../components/dispatch-ui';
import { groupCampaigns } from '../../lib/campaigns';
import { formatLimaStamp } from '../../lib/schedule-stagger';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from '../../components/empty-state-card';

const sampleJson = JSON.stringify(
  {
    orchestrateDryRun: true,
    items: [
      {
        title: 'Open Publisher launch',
        body: 'Preview a multichannel launch without publishing.',
        channels: ['X', 'LinkedIn'],
      },
      {
        title: 'Routing guide',
        body: 'Set primary and fallback connectors for each channel in D1.',
        channels: ['Bluesky', 'Telegram'],
      },
    ],
  },
  null,
  2,
);

const sampleCsv = [
  'title,body,channels,orchestrateDryRun',
  '"Weekly roundup","Product updates ready for review.","X|Threads",true',
  '"Technical note","Automatic media variant checks.","Devto|Mastodon",true',
].join('\n');

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) return '"' + str.replace(/"/g, '""') + '"';
  return str;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function copyMarkdown(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Clipboard access can be unavailable in embedded browsers.
  }

  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      throw new Error();
    }
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/plain': new Blob([text], { type: 'text/plain' }),
      }),
    ]);
  } catch {
    throw new Error('Could not copy the report. Download Markdown instead.');
  }
}

type ImportResponse = {
  format: 'json' | 'csv';
  importedCount: number;
  orchestratedCount: number;
  items: {
    draftId: string;
    title: string;
    runId: string | null;
    runStatus: string | null;
  }[];
};

type PublicationSetSummary = {
  id: string;
  name: string;
  revision: number;
};

const QUEUE_DISPLAY_SIZE = 50;
function subscribeHash(listener: () => void) {
  window.addEventListener('hashchange', listener);
  window.addEventListener('popstate', listener);
  return () => {
    window.removeEventListener('hashchange', listener);
    window.removeEventListener('popstate', listener);
  };
}
const getHash = () => window.location.hash;
const getServerHash = () => '';

export default function Queue() {
  const t = useTranslations();
  const [view, setView] = useState<'runs' | 'campaigns'>('runs');
  const [status, setStatus] = useState('');
  const [connector, setConnector] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [publicationSetId, setPublicationSetId] = useState('');
  const [search, setSearch] = useState('');
  const [duplicates, showDuplicates] = useState(false);
  const [pending, showPending] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importFormat, setImportFormat] = useState<'json' | 'csv'>('json');
  const [importText, setImportText] = useState('');
  const [importOrchestrate, setImportOrchestrate] = useState(true);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [handoffError, setHandoffError] = useState('');
  const [copiedDraftId, setCopiedDraftId] = useState<string | null>(null);
  useEffect(() => {
    if (!copiedDraftId) return;
    const timer = window.setTimeout(() => setCopiedDraftId(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedDraftId]);
  const [selectedRunState, setSelectedRunState] = useState<{
    brand: string;
    ids: string[];
  }>({ brand: '', ids: [] });
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNotice, setBulkNotice] = useState('');
  const [bulkError, setBulkError] = useState('');

  const filters = new URLSearchParams();
  if (status) filters.set('status', status);
  if (connector) filters.set('connector', connector);
  if (publicationSetId) filters.set('publicationSetId', publicationSetId);
  const allQueue = useList<Run>('queue?' + filters);
  const brandLibrary = useBrandLibrary();
  const activeBrand = brandLibrary.brands.find((b) => b.id === brandLibrary.active);
  const selectedRunIds =
    selectedRunState.brand === brandLibrary.active ? selectedRunState.ids : [];
  function setSelectedRunIds(
    next: string[] | ((current: string[]) => string[]),
  ) {
    setSelectedRunState((prev) => {
      const current = prev.brand === brandLibrary.active ? prev.ids : [];
      return {
        brand: brandLibrary.active,
        ids: typeof next === 'function' ? next(current) : next,
      };
    });
  }
  const queue = { ...allQueue, data: allQueue.data.filter((r) => matchesBrand(brandLibrary.active, r.draftId, brandLibrary.assignments)) };
  const { reload: reloadQueue } = queue;
  const catalog = useList<Connector>('connectors');
  const sets = useList<PublicationSetSummary>('sets');
  const setNames = new Map(sets.data.map((set) => [set.id, set.name]));

  // Run 23: filter runs by channel, client side.
  const queueChannels = [
    ...new Set(queue.data.flatMap((r) => r.items.map((i) => i.channelId))),
  ].sort((a, b) => channel(a).localeCompare(channel(b), 'en'));
  const matches = queue.data.filter(
    (r) => !channelFilter || r.items.some((i) => i.channelId === channelFilter),
  ).filter((r) =>
    [
      r.draftTitle,
      ...r.items.flatMap((i) => [
        i.accountLabel,
        channel(i.channelId),
        provider(i.connectorId),
      ]),
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const active = matches.filter((r) => r.status !== 'canceled');
  const items = active
    .flatMap((r) => r.items)
    .filter((i) => !connector || i.connectorId === connector)
    .filter((i) => !channelFilter || i.channelId === channelFilter);
  const runs = matches.filter(
    (r) =>
      (!duplicates && !pending) ||
      (r.status !== 'canceled' &&
        r.items.some(
          (i) =>
            (!connector || i.connectorId === connector) &&
            (!duplicates || i.duplicateWarning) &&
            (!pending || i.a3Status === 'pending'),
        )),
  );
  const allCampaigns = groupCampaigns(runs, connector);
  const campaigns = view === 'campaigns' ? allCampaigns : [];
  const displayKey = JSON.stringify([status, connector, channelFilter, publicationSetId, search, duplicates, pending]);
  const [display, setDisplay] = useState({ key: '', count: QUEUE_DISPLAY_SIZE });
  const displayCount = display.key === displayKey ? display.count : QUEUE_DISPLAY_SIZE;
  const hash = useSyncExternalStore(subscribeHash, getHash, getServerHash);
  const linkedRun = hash.startsWith('#run-') ? runs.find((run) => '#run-' + run.id === hash) : undefined;
  const firstRuns = runs.slice(0, displayCount);
  const displayedRuns =
    linkedRun && !firstRuns.some((run) => run.id === linkedRun.id)
      ? [linkedRun, ...runs.filter((run) => run.id !== linkedRun.id).slice(0, Math.max(0, displayCount - 1))]
      : firstRuns;
  const duplicateRunCount = active.filter((r) =>
    r.items.some(
      (i) => (!connector || i.connectorId === connector) && i.duplicateWarning,
    ),
  ).length;
  const pendingRunCount = active.filter((r) =>
    r.items.some(
      (i) =>
        (!connector || i.connectorId === connector) && i.a3Status === 'pending',
    ),
  ).length;
  const stats = [
    ['Active previews', active.length],
    [
      'Ready destinations',
      items.filter((i) => i.status === 'dry_run_ready').length,
    ],
    ['Pending A3', items.filter((i) => i.a3Status === 'pending').length],
    [
      'Duplicates / handoffs',
      items.filter((i) => i.duplicateWarning).length +
        ' / ' +
        items.filter((i) => i.status === 'stub_only').length,
    ],
  ];

  useEffect(() => {
    if (!queue.busy && location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [queue.busy]);

  useEffect(() => {
    const onDemoChanged = () => reloadQueue();
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, [reloadQueue]);

  async function runBatchImport() {
    if (!importText.trim() || importBusy) return;
    setImportBusy(true);
    setImportError('');
    setImportNotice('');
    try {
      let body: unknown;
      if (importFormat === 'csv') {
        body = {
          format: 'csv',
          csv: importText,
          orchestrateDryRun: importOrchestrate,
        };
      } else {
        let parsed: unknown;
        try {
          parsed = JSON.parse(importText);
        } catch {
          throw new Error('Invalid JSON.');
        }
        if (Array.isArray(parsed)) {
          body = {
            format: 'json',
            orchestrateDryRun: importOrchestrate,
            items: parsed,
          };
        } else if (parsed && typeof parsed === 'object') {
          body = {
            format: 'json',
            orchestrateDryRun: importOrchestrate,
            ...(parsed as Record<string, unknown>),
          };
        } else {
          throw new Error('Enter a JSON array or an object with an items field.');
        }
      }
      const res = await request<ImportResponse>('drafts/import', 'POST', body);
      setImportNotice(
        `Campaigns imported: ${res.importedCount} · Previews created: ${res.orchestratedCount}. Nothing was published.`,
      );
      setImportText('');
      queue.reload();
    } catch (e) {
      setImportError((e as Error).message);
    } finally {
      setImportBusy(false);
    }
  }

  function exportCsv() {
    const stamp = new Date().toISOString().slice(0, 10);
    const header = [
      'run_id',
      'draft_id',
      'draft_title',
      'draft_revision',
      'run_status',
      'scheduled_at',
      'created_at',
      'channel_id',
      'connector_id',
      'account_label',
      'item_status',
      'a3_status',
      'duplicate_warning',
    ];
    const rows = runs.flatMap((run) =>
      run.items.map((item) =>
        [
          run.id,
          run.draftId,
          run.draftTitle,
          run.draftRevision,
          states[run.status] ?? run.status,
          run.scheduledAt ?? '',
          run.createdAt,
          item.channelId,
          item.connectorId,
          item.accountLabel ?? '',
          states[item.status] ?? item.status,
          item.a3Status,
          item.duplicateWarning ?? '',
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    );
    triggerDownload(
      `open-publisher-queue-${stamp}.csv`,
      [header.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8',
    );
  }

  async function exportHandoff(
    format: 'markdown' | 'json',
    draftId?: string,
    action: 'download' | 'copy' = 'download',
  ) {
    if (handoffBusy) return;
    setHandoffBusy(true);
    if (action === 'copy') setCopiedDraftId(null);
    setHandoffError('');
    try {
      const params = new URLSearchParams({ format });
      if (draftId) params.set('draftId', draftId);
      if (status) params.set('status', status);
      if (connector) params.set('connector', connector);
      if (publicationSetId) params.set('publicationSetId', publicationSetId);
      const res = await fetch('/api/v1/queue/export?' + params.toString(), {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Could not export the report. Try again.');
      }
      if (action === 'copy' && draftId) {
        await copyMarkdown(await res.text());
        setCopiedDraftId(draftId);
        return;
      }
      const markdown = format === 'markdown';
      const stamp = new Date().toISOString().slice(0, 10);
      triggerDownload(
        `open-publisher-handoff-${draftId ? draftId + '-' : ''}${stamp}.${markdown ? 'md' : 'json'}`,
        await res.text(),
        markdown
          ? 'text/markdown;charset=utf-8'
          : 'application/json;charset=utf-8',
      );
    } catch (e) {
      setHandoffError((e as Error).message);
    } finally {
      setHandoffBusy(false);
    }
  }

  const needsSignIn = [queue.error, catalog.error].includes(SIGN_IN_REQUIRED);
  if (needsSignIn)
    return (
      <div className="op op-page op-studio">
        <LocalSignIn />
      </div>
    );
  return (
    <div className="op op-page op-studio op-queue">
      <div className="op-between op-heading">
        <div>
          <span className="op-kicker">Planning</span>
          <h1>{t('Queue')}</h1>
          <p>
            {runs.length} {runs.length === 1 ? 'preview' : 'previews'} ·{' '}
            {runs.filter((r) => r.status === 'queued').length} planned ·{' '}
            {runs.filter((r) => r.items.some((i) => i.duplicateWarning)).length}{' '}
            with possible duplicates
          </p>
        </div>
        <div className="op-row op-queue-actions">
          <button
            type="button"
            aria-expanded={importOpen}
            aria-pressed={importOpen}
            onClick={() => setImportOpen((open) => !open)}
          >
            <Upload size={15} />
            {t('Import batch (JSON/CSV)')}
          </button>
          <fieldset className="op-exports" aria-label="Export">
            <button
              type="button"
              aria-label="Export handoff (JSON)"
              data-export-json-handoff="true"
              disabled={!runs.length || handoffBusy}
              onClick={() => void exportHandoff('json')}
            >
              <Download size={15} />
              JSON
            </button>
            <button
              type="button"
              disabled={!runs.length}
              aria-label="Export queue (CSV)"
              onClick={exportCsv}
            >
              <FileSpreadsheet size={15} />
              CSV
            </button>
            <button
              type="button"
              aria-label="Export report (Markdown)"
              data-export-markdown-handoff="true"
              disabled={!runs.length || handoffBusy}
              onClick={() => void exportHandoff('markdown')}
            >
              <FileText size={15} />
              {handoffBusy ? 'Exporting…' : 'Markdown'}
            </button>
          </fieldset>
          <Link className="op-button" href="/calendar">
            <CalendarDays size={16} />
            {t('View calendar')}
          </Link>
        </div>
      </div>

      {brandLibrary.active && (
        <div className="op-brand-banner" data-brand-filter-banner="true" data-active-brand={activeBrand?.name ?? brandLibrary.active}>
          <span>
            Showing queue for{' '}
            <strong>{activeBrand?.name ?? (brandLibrary.active === UNASSIGNED_BRAND ? 'Unassigned drafts' : 'Selected brand')}</strong>
            {activeBrand?.handle ? ` (${activeBrand.handle})` : ''}
          </span>
          <div className="op-brand-banner-actions">
            <button type="button" onClick={() => setActiveBrand('')}>Show all brands</button>
          </div>
        </div>
      )}

      <Publications />
      <h2>Preview history</h2>
      {importOpen && (
        <section className="op-card op-import-panel">
          <div className="op-between">
            <div>
              <h2>{t('Import batch (JSON/CSV)')}</h2>
              <p>
                Create drafts and optionally preview the whole batch.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close import panel"
              onClick={() => setImportOpen(false)}
            >
              <X size={15} />
            </button>
          </div>
          <div className="op-row">
            <button
              type="button"
              aria-pressed={importFormat === 'json'}
              onClick={() => {
                setImportFormat('json');
                setImportError('');
              }}
            >
              JSON format
            </button>
            <button
              type="button"
              aria-pressed={importFormat === 'csv'}
              onClick={() => {
                setImportFormat('csv');
                setImportError('');
              }}
            >
              CSV format
            </button>
            <button
              type="button"
              onClick={() => {
                setImportText(importFormat === 'json' ? sampleJson : sampleCsv);
                setImportError('');
                setImportNotice('');
              }}
            >
              Load example
            </button>
          </div>
          <textarea
            aria-label="Batch contents"
            placeholder={
              importFormat === 'json'
                ? '{"items":[{"title":"Campaign","body":"Draft copy","channels":["X","LinkedIn"]}]}'
                : 'title,body,channels,orchestrateDryRun\n"Campaign","Draft copy","X|LinkedIn",true'
            }
            value={importText}
            disabled={importBusy}
            onChange={(e) => setImportText(e.target.value)}
          />
          <div className="op-between">
            <label className="op-import-check">
              <input
                type="checkbox"
                checked={importOrchestrate}
                disabled={importBusy}
                onChange={(e) => setImportOrchestrate(e.target.checked)}
              />
              Preview each imported campaign
            </label>
            <button
              type="button"
              className="op-primary"
              disabled={importBusy || !importText.trim()}
              onClick={() => void runBatchImport()}
            >
              <Upload size={14} />
              {importBusy ? 'Importing…' : 'Import batch'}
            </button>
          </div>
          {importNotice && (
            <output className="op-notice">{importNotice}</output>
          )}
          {importError && <p role="alert">{importError}</p>}
        </section>
      )}

      <dl className="op-kpi">
        {stats.map(([label, value]) => (
          <div key={label} className="op-card">
            <dt>{label}</dt>
            <dd>{queue.busy ? '…' : value}</dd>
          </div>
        ))}
      </dl>
      <div className="op-row op-tools">
        <fieldset className="op-row op-triage" aria-label="Queue view">
          <button
            type="button"
            aria-pressed={view === 'runs'}
            onClick={() => setView('runs')}
          >
            <List size={15} />
            Runs
            <span className="op-filter-count" aria-hidden="true">
              {runs.length}
            </span>
          </button>
          <button
            type="button"
            aria-pressed={view === 'campaigns'}
            onClick={() => setView('campaigns')}
          >
            <Layers size={15} />
            Campaigns
            <span className="op-filter-count" aria-hidden="true">
              {allCampaigns.length}
            </span>
          </button>
        </fieldset>
        <label className="op-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search previews"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, account or channel"
          />
        </label>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Status</option>
          {[
            'queued',
            'paused',
            'blocked_by_gate',
            'dry_run_verified',
            'partial_stub',
            'canceled',
          ].map((s) => (
            <option value={s} key={s}>
              {states[s]}
            </option>
          ))}
        </select>
        <select
          aria-label="Connector"
          value={connector}
          onChange={(e) => setConnector(e.target.value)}
        >
          <option value="">Connector</option>
          {catalog.data.map((c) => (
            <option value={c.id} key={c.id}>
              {provider(c.id)}
            </option>
          ))}
        </select>
        <select
          aria-label="Channel"
          data-queue-channel-filter="true"
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
        >
          <option value="">All channels</option>
          {queueChannels.map((id) => (
            <option value={id} key={id}>
              {channel(id)}
            </option>
          ))}
        </select>
        <select
          aria-label="Publication set"
          value={publicationSetId}
          onChange={(e) => setPublicationSetId(e.target.value)}
        >
          <option value="">All sets</option>
          {sets.data.map((set) => (
            <option value={set.id} key={set.id}>
              {set.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Refresh queue"
          onClick={queue.reload}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      <div className="op-row op-triage">
        {['', 'queued', 'paused', 'blocked_by_gate', 'canceled'].map((value) => (
          <button
            key={value}
            type="button"
            data-queue-status-pill={value || 'all'}
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
          >
            {value ? states[value] : 'All'}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={duplicates}
          onClick={() => showDuplicates(!duplicates)}
        >
          With duplicates
          <span className="op-filter-count" aria-hidden="true">
            {duplicateRunCount}
          </span>
        </button>
        <button
          type="button"
          aria-pressed={pending}
          onClick={() => showPending(!pending)}
        >
          Pending A3
          <span className="op-filter-count" aria-hidden="true">
            {pendingRunCount}
          </span>
        </button>
        <small className="op-triage-summary">
          {view === 'campaigns'
            ? `${campaigns.length} ${campaigns.length === 1 ? 'campaign' : 'campaigns'}`
            : `${runs.length} ${runs.length === 1 ? 'result' : 'results'}`}
        </small>
      </div>
      {view === 'runs' && runs.length > 0 && (
        <div
          className={
            'op-queue-bulk-bar' +
            (selectedRunIds.length > 0 ? ' has-selection' : '')
          }
          data-queue-bulk-bar="true"
        >
          <label className="op-queue-select-all">
            <input
              type="checkbox"
              data-queue-select-all="true"
              checked={
                displayedRuns.length > 0 &&
                displayedRuns.every((r) => selectedRunIds.includes(r.id))
              }
              onChange={(event) => {
                setBulkError('');
                setBulkNotice('');
                if (event.target.checked) {
                  setSelectedRunIds(displayedRuns.map((r) => r.id));
                } else {
                  setSelectedRunIds([]);
                }
              }}
            />
            <span>
              {selectedRunIds.length > 0
                ? `${selectedRunIds.length} selected`
                : `Select all visible (${displayedRuns.length})`}
            </span>
          </label>
          {selectedRunIds.length > 0 && (
            <div className="op-row op-queue-bulk-actions">
              {(
                [
                  ['pause', 'Pause', { action: 'pause' }, 'Paused'],
                  ['resume', 'Resume', { action: 'resume' }, 'Resumed'],
                  ['reverify', 'Re-verify', { action: 'reverify' }, 'Re-verified'],
                  ['cancel', 'Cancel', { status: 'canceled' }, 'Canceled'],
                ] as const
              ).map(([actionKey, label, payload, pastTense]) => (
                <button
                  key={actionKey}
                  type="button"
                  className={actionKey === 'cancel' ? 'op-danger' : undefined}
                  data-queue-bulk-action={actionKey}
                  disabled={bulkBusy}
                  onClick={async () => {
                    const visibleSelected = runs.filter((r) =>
                      selectedRunIds.includes(r.id),
                    );
                    if (!visibleSelected.length) return;
                    setBulkBusy(true);
                    setBulkError('');
                    setBulkNotice('');
                    let okCount = 0;
                    let failCount = 0;
                    for (const targetRun of visibleSelected) {
                      try {
                        await request(
                          'queue/' + targetRun.id,
                          'PATCH',
                          payload,
                        );
                        okCount += 1;
                      } catch {
                        failCount += 1;
                      }
                    }
                    setBulkBusy(false);
                    if (okCount > 0) {
                      setBulkNotice(
                        `${pastTense} ${okCount} ${okCount === 1 ? 'preview' : 'previews'} in preview history.`,
                      );
                    }
                    if (failCount > 0) {
                      setBulkError(
                        `${failCount} ${failCount === 1 ? 'preview could' : 'previews could'} not be updated in its current state.`,
                      );
                    }
                    setSelectedRunIds([]);
                    queue.reload();
                  }}
                >
                  {bulkBusy ? 'Working…' : label}
                </button>
              ))}
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setSelectedRunIds([])}
              >
                Clear
              </button>
            </div>
          )}
        </div>
      )}
      {bulkNotice && (
        <output className="op-notice" data-queue-bulk-notice="true">
          {bulkNotice}
        </output>
      )}
      {(queue.error || catalog.error || handoffError || bulkError) && (
        <p role="alert">
          {queue.error || catalog.error || handoffError || bulkError}
        </p>
      )}
      {queue.busy ? (
        <p>Refreshing queue…</p>
      ) : !runs.length ? (
        <EmptyStateCard
          testId="queue"
          title={
            queue.data.length === 0 &&
            !(status || connector || channelFilter || publicationSetId || search || duplicates || pending)
              ? 'Your queue is empty'
              : 'No previews match your filters'
          }
          description={
            queue.data.length === 0 &&
            !(status || connector || channelFilter || publicationSetId || search || duplicates || pending)
              ? 'Load a six-channel sample campaign with Lima times or create a draft in Composer.'
              : 'Clear the filters or load a sample campaign to review previews.'
          }
          onSeeded={() => queue.reload()}
          secondaryAction={
            status || connector || channelFilter || publicationSetId || search || duplicates || pending ? (
              <button
                type="button"
                className="op-button"
                onClick={() => {
                  setStatus('');
                  setConnector('');
                  setChannelFilter('');
                  setPublicationSetId('');
                  setSearch('');
                  showDuplicates(false);
                  showPending(false);
                }}
              >
                Clear filters
              </button>
            ) : undefined
          }
        />
      ) : view === 'campaigns' ? (
        campaigns.map((campaign) => (
          <article key={campaign.draftId} className="op-card op-run">
            <header className="op-between">
              <div>
                <h2>{campaign.draftTitle || 'Untitled'}</h2>
                <small>
                  <CalendarDays size={14} />
                  {campaign.firstScheduledAt
                    ? formatLimaStamp(campaign.firstScheduledAt)
                    : 'Unscheduled'}
                  {campaign.lastScheduledAt &&
                  campaign.lastScheduledAt !== campaign.firstScheduledAt
                    ? ' – ' + formatLimaStamp(campaign.lastScheduledAt)
                    : ''}
                  {' · America/Lima'}
                </small>
              </div>
              <Link
                className="op-button"
                href={'/?draft=' + encodeURIComponent(campaign.draftId)}
              >
                {t('Open in Composer')}
              </Link>
            </header>
            <div className="op-destination">
              {campaign.itemCount ? (
                <div className="op-row">
                  <strong>
                    {campaign.channelCount}{' '}
                    {campaign.channelCount === 1 ? 'channel' : 'channels'}
                  </strong>
                  <span className="op-tag dry_run_ready">
                    Ready · {campaign.ready}
                  </span>
                  <span
                    className={
                      campaign.blocked ? 'op-tag blocked_by_gate' : 'op-tag'
                    }
                  >
                    Blocked · {campaign.blocked}
                  </span>
                  <span
                    className={
                      campaign.preflightIssues ? 'op-tag error' : 'op-tag'
                    }
                  >
                    Preflight alerts · {campaign.preflightIssues}
                  </span>
                  <span className="op-tag route">
                    A3 approved · {campaign.approved}/{campaign.itemCount}
                  </span>
                  <span>Pending A3 · {campaign.pending}</span>
                </div>
              ) : (
                <p>No active destinations</p>
              )}
            </div>
            <details className="op-preview">
              <summary>
                <List size={15} />
                {campaign.runs.length}{' '}
                {campaign.runs.length === 1 ? 'run' : 'runs'} and destinations
                <ChevronDown size={15} />
              </summary>
              {campaign.runs.map((run) => (
                <section key={run.id}>
                  <header className="op-between">
                    <strong>
                      v{run.draftRevision} · {formatLimaStamp(run.createdAt)}{' '}
                      Lima
                    </strong>
                    {isKeysMissingDryRun(run) ? (
                      <span
                        className="op-tag dry_run_ready"
                        data-run-display-status="simulated_keys_missing"
                      >
                        Missing keys
                      </span>
                    ) : (
                      <Badge value={run.status} />
                    )}
                  </header>
                  {run.items.map((item, index) => (
                    <ItemRow
                      key={item.id ?? index}
                      item={item}
                      catalog={catalog.data}
                    />
                  ))}
                </section>
              ))}
            </details>
            <footer className="op-row">
              <small>Campaign report</small>
              <button
                type="button"
                className="op-copy-handoff"
                disabled={handoffBusy}
                aria-label={`Copy handoff Markdown for ${campaign.draftTitle || 'Untitled'}`}
                aria-live="polite"
                onClick={() => void exportHandoff('markdown', campaign.draftId, 'copy')}
              >
                {copiedDraftId === campaign.draftId ? (
                  <><Check size={14} /> Copied</>
                ) : (
                  <><Copy size={14} /> Copy handoff Markdown</>
                )}
              </button>
              <button
                type="button"
                disabled={handoffBusy}
                onClick={() => void exportHandoff('markdown', campaign.draftId)}
              >
                <FileText size={14} /> Markdown
              </button>
              <button
                type="button"
                disabled={handoffBusy}
                onClick={() => void exportHandoff('json', campaign.draftId)}
              >
                <Download size={14} /> JSON
              </button>
            </footer>
          </article>
        ))
      ) : (
        displayedRuns.map((run) => (
          <RunCard
            key={run.id + run.revision}
            run={run}
            catalog={catalog.data}
            reload={queue.reload}
            selected={selectedRunIds.includes(run.id)}
            onToggleSelect={() => {
              setBulkNotice('');
              setBulkError('');
              setSelectedRunIds((current) =>
                current.includes(run.id)
                  ? current.filter((id) => id !== run.id)
                  : [...current, run.id],
              );
            }}
            publicationSetName={
              run.publicationSetId
                ? setNames.get(run.publicationSetId)
                : undefined
            }
          />
        ))
      )}
      {!queue.busy && view === 'runs' && runs.length > QUEUE_DISPLAY_SIZE && (
        <div className="op-row" data-queue-display="true" style={{ marginTop: 16 }}>
          <small>
            {'Showing ' + displayedRuns.length + ' of ' + runs.length + ' previews. Search and filters include all previews.'}
          </small>
          {displayedRuns.length < runs.length && (
            <button
              type="button"
              className="op-button"
              onClick={() => setDisplay({ key: displayKey, count: displayCount + QUEUE_DISPLAY_SIZE })}
            >
              Show more previews
            </button>
          )}
        </div>
      )}
    </div>
  );
}
