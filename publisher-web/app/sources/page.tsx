'use client';
import { useTranslations } from '../../lib/i18n';
import { abortWithReason, isAbortError } from '../../lib/abort';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { ProviderLogo } from '../../components/brand-logo';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Database, FilePlus2, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import type { NotionReadiness } from '../../lib/connector-readiness';
import type {
  NotionBridgePreviewResponse,
  NotionBridgeRow,
} from '../../lib/notion-bridge-preview';
import { EmptyStateCard } from '../../components/empty-state-card';
import { FeedSourcePanel } from '../../components/feed-source-panel';

type SourceProbeReport = {
  notion?: NotionReadiness;
};

const BRIDGE_POLICY_LABELS: Record<string, string> = {
  read_only: 'Read-only',
  preserve: 'Preserve',
  delivery_record: 'Delivery record',
  read_merge_write: 'Read, merge, write',
  clear_on_success: 'Clear on success',
};

function formatBridgeValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean')
    return value ? 'Yes (checked)' : 'No (unchecked)';
  if (typeof value === 'string') return value;
  if (
    typeof value === 'object' &&
    'start' in value &&
    typeof (value as { start?: unknown }).start === 'string'
  ) {
    const dateValue = value as { start: string; end?: string | null };
    return dateValue.end
      ? `${dateValue.start} → ${dateValue.end}`
      : dateValue.start;
  }
  if (typeof value === 'number') return String(value);
  return JSON.stringify(value);
}

type Inventory = {
  checkedAt: string;
  properties: { name: string; type: string }[];
  items: {
    id: string;
    url: string;
    title: string;
    sources: string[];
    channels: string[];
    status: string | null;
    providerStatuses: { provider: string; status: string }[];
    diagnostic: string;
  }[];
  nextCursor: string | null;
};

async function readInventory(cursor?: string) {
  const response = await fetch(
    '/api/v1/notion' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
  );
  const result = (await response.json()) as Inventory & {
    error?: { message: string };
  };
  if (!response.ok)
    throw new Error(result.error?.message || 'Could not reach Notion.');
  return result;
}
<<<<<<< HEAD

=======
async function readConnection(provider: string, signal: AbortSignal): Promise<ConnectionInventory> {
  try {
    const response = await fetch('/api/v1/connections?provider=' + provider, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    });
    const result = await response.json() as {items: ConnectionInventory[]; error?: {message: string}};
    if (!response.ok) throw new Error(result.error?.message || 'Could not load accounts.');
    if (!Array.isArray(result.items) || result.items.length !== 1 || result.items[0].provider !== provider)
      throw new Error('Unexpected response from the provider.');
    return result.items[0];
  } catch (error) {
    if (isAbortError(error, signal)) {
      return {
        provider,
        state: 'read_failed',
        checkedAt: new Date().toISOString(),
        accounts: [],
        groups: [],
        message: 'Cancelled',
      };
    }
    return {
      provider, state: 'read_failed', checkedAt: new Date().toISOString(), accounts: [], groups: [],
      message: error instanceof Error && error.name !== 'TimeoutError'
        ? error.message : 'Request timed out. Reload connections to try again.',
    };
  }
}
>>>>>>> origin/main
export default function Sources() {
  const t = useTranslations();
  const [importing, setImporting] = useState<string | null>(null);
  const [importError, setImportError] = useState('');
  async function openNotion(pageId: string) {
    if (importing) return;
    setImporting(pageId);
    setImportError('');
    try {
      const response = await fetch('/api/v1/notion/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageId }),
      });
      const result = (await response.json()) as {
        id: string;
        error?: { message: string };
      };
      if (!response.ok)
        throw new Error(
          result.error?.message || 'Could not open the record.',
        );
      window.location.assign('/?draft=' + encodeURIComponent(result.id));
    } catch (e) {
      setImportError(e instanceof Error ? e.message : 'Could not open the record.');
      setImporting(null);
    }
  }

  const [data, setData] = useState<Inventory | null>(null);
  const [error, setError] = useState('');
  const [bridge, setBridge] = useState<NotionBridgePreviewResponse | null>(
    null,
  );
  const [bridgeLoading, setBridgeLoading] = useState(true);
  const [bridgeError, setBridgeError] = useState('');
  const [probeReport, setProbeReport] = useState<SourceProbeReport | null>(null);
  const [selectedBridgeId, setSelectedBridgeId] = useState('');
  const [loadingLocalDraft, setLoadingLocalDraft] = useState(false);
  const [localDraftId, setLocalDraftId] = useState('');
  const [localDraftError, setLocalDraftError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  async function loadAsLocalDraft(row: NotionBridgeRow) {
    if (loadingLocalDraft) return;
    setLoadingLocalDraft(true);
    setLocalDraftError('');
    try {
      const response = await fetch('/api/v1/notion/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          row.source === 'local_fixture'
            ? { fixtureId: row.id }
            : { pageId: row.id },
        ),
      });
      const result = (await response.json()) as {
        id?: string;
        error?: { message: string };
      };
      if (!response.ok || !result.id) {
        throw new Error(
          result.error?.message ||
            'Could not import this Notion record into a local draft.',
        );
      }
      setLocalDraftId(result.id);
      window.location.assign('/?draft=' + encodeURIComponent(result.id));
    } catch (e) {
      setLocalDraftError(
        e instanceof Error
          ? e.message
          : 'Could not create the local draft.',
      );
      setLoadingLocalDraft(false);
    }
  }

  async function load(cursor?: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const result = await readInventory(cursor);
      setError('');
      setData((previous) =>
        cursor && previous
          ? {
              ...result,
              items: [
                ...new Map(
                  [...previous.items, ...result.items].map((item) => [
                    item.id,
                    item,
                  ]),
                ).values(),
              ],
            }
          : result,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach Notion.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
<<<<<<< HEAD

=======
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void Promise.all(connectionProviders.map((provider) =>
      readConnection(provider, controller.signal).then((result) => {
        if (!active || controller.signal.aborted) return;
        setConnections((previous) => [...previous.filter((item) => item.provider !== provider), result]);
        if (result.state === 'read_failed')
          setConnectionError('Some connections could not be checked. Available results are shown below.');
      }),
    ))
      .catch(() => undefined)
      .finally(() => { if (active) setConnectionsLoading(false); });
    return () => {
      active = false;
      abortWithReason(controller, 'Cancelled');
    };
  }, []);
>>>>>>> origin/main
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void fetch('/api/v1/notion/bridge', { signal: controller.signal })
      .then(async (response) => {
        const result = (await response.json()) as NotionBridgePreviewResponse & {
          error?: { message: string };
        };
        if (!response.ok) {
          throw new Error(
            result.error?.message ||
              'Could not load the Notion bridge preview.',
          );
        }
        if (!active) return;
        setBridge(result);
        setSelectedBridgeId(result.selectedId);
        setBridgeError('');
      })
      .catch((e) => {
        if (!active || isAbortError(e, controller.signal)) return;
        setBridgeError(
          e instanceof Error
            ? e.message
            : 'Could not load the Notion bridge preview.',
        );
      })
      .finally(() => {
        if (active) setBridgeLoading(false);
      });
    return () => {
      active = false;
      abortWithReason(controller, 'Cancelled');
    };
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void fetch('/api/v1/connectors/probe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const result = (await response.json()) as SourceProbeReport;
        if (active) setProbeReport(result);
      })
      .catch(() => {
        // Readiness probe is additive; keep sources usable if unavailable.
      });
    return () => {
      active = false;
      abortWithReason(controller, 'Cancelled');
    };
  }, []);

  const activeBridgeRow: NotionBridgeRow | null = bridge
    ? bridge.items.find((item) => item.id === selectedBridgeId) ??
      bridge.selected
    : null;

  const needsSignIn = [bridgeError, error].includes(SIGN_IN_REQUIRED);
  if (needsSignIn) {
    return (
      <div className="op op-page op-studio op-ia-page settings-page" data-sources-page="true">
        <header className="op-heading op-ia-header">
          <div>
            <span className="op-kicker">Content inputs</span>
            <h1>{t('Sources')}</h1>
          </div>
        </header>
        <LocalSignIn />
      </div>
    );
  }

  return (
    <div className="op op-page op-studio op-ia-page settings-page" data-sources-page="true">
      <header className="op-heading op-ia-header">
        <div>
          <span className="op-kicker">Content inputs</span>
          <h1>{t('Sources')}</h1>
          <p>
            Import drafts from RSS/JSON feeds and your Notion Publisher database without modifying remote records.
          </p>
        </div>
        <button
          type="button"
          className="op-primary"
          disabled={busy}
          onClick={() => void load()}
        >
          <RefreshCw size={14} className={busy ? 'op-spin' : ''} aria-hidden="true" />
          {busy ? 'Loading…' : 'Refresh Notion'}
        </button>
      </header>

      <section id="feed-sources" className="feed-source-section" data-sources-feed="true">
        <h2>RSS / JSON feeds</h2>
        <FeedSourcePanel />
      </section>

      <section
        id="notion-bridge"
        className="op-notion-bridge"
        data-notion-bridge="true"
        data-bridge-collection={
          bridge?.collection ??
          'collection://23bda243-5b46-81f8-9470-000b99ae1182'
        }
      >
        <div className="op-bridge-head">
          <div>
            <h2>
              <ProviderLogo id="notion" size={18} />
              Notion Publisher DB bridge
            </h2>
          </div>
          <div className="op-bridge-badges">
            <span className="op-bridge-pill safe">
              <ShieldCheck size={14} aria-hidden="true" />
              Read-only
            </span>
            <span className="op-bridge-pill mode">
              {bridge?.mode === 'live_read_only'
                ? 'Notion connected'
                : 'Local sample'}
            </span>
          </div>
        </div>
        {probeReport?.notion && (
          <div
            className="op-sources-readiness-bar"
            data-sources-notion-readiness={probeReport.notion.dryRunReadiness}
          >
            <div className="op-sources-readiness-pills">
              <span
                className={
                  'op-probe-pill ' +
                  (probeReport.notion.dryRunReadiness === 'ready'
                    ? 'ready-dry-run'
                    : 'env-missing')
                }
                data-dry-run-readiness={probeReport.notion.dryRunReadiness}
              >
                {probeReport.notion.dryRunReadiness === 'ready'
                  ? 'Configured'
                  : `Missing ${probeReport.notion.missingEnvVars.length} vars`}
              </span>
            </div>
            <div className="op-sources-env-pills">
              {probeReport.notion.missingEnvVars.length > 0 ? (
                probeReport.notion.missingEnvVars.map((envName) => (
                  <code key={envName} className="op-env-pill missing">
                    {envName}
                  </code>
                ))
              ) : (
                <span className="op-env-pill ok">All Notion variables set</span>
              )}
            </div>
          </div>
        )}

        <div className="op-bridge-collection-bar">
          <span className="op-bridge-collection-label">Source collection</span>
          <code className="op-bridge-collection-code">
            {bridge?.collection ??
              'collection://23bda243-5b46-81f8-9470-000b99ae1182'}
          </code>
        </div>

        <div
          className="op-bridge-invariants"
          aria-label="Notion bridge safeguards"
        >
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            X Post stays separate and unchanged
          </span>
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            Twitter Post stays separate and unchanged
          </span>
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            Postly Plan stays unchanged
          </span>
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            Approval and due date are read-only
          </span>
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            Post ID: read, merge, write
          </span>
        </div>

        {bridgeLoading && (
          <output className="op-bridge-status">
            Loading Notion bridge preview…
          </output>
        )}
        {bridgeError && (
          <output className="settings-error">{bridgeError}</output>
        )}
        {bridge?.liveError && (
          <output className="op-bridge-warn">{bridge.liveError}</output>
        )}

        {bridge && activeBridgeRow && (
          <div className="op-bridge-body">
            <div className="op-bridge-controls">
              <label className="op-bridge-select-label">
                <span>
                  {bridge.mode === 'live_read_only'
                    ? 'Notion record (read-only)'
                    : 'Sample record'}
                </span>
                <span className="op-bridge-selected" aria-hidden="true">
                  <span>
                    {activeBridgeRow.title}
                    {activeBridgeRow.status && <small>{activeBridgeRow.status}</small>}
                  </span>
                  <ChevronDown size={16} />
                </span>
                <select
                  aria-label="Notion Publisher DB bridge record"
                  value={activeBridgeRow.id}
                  disabled={loadingLocalDraft}
                  onChange={(e) => {
                    setSelectedBridgeId(e.target.value);
                    setLocalDraftId('');
                    setLocalDraftError('');
                  }}
                >
                  {bridge.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                      {item.status ? ` · ${item.status}` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div className="op-bridge-cta">
                {localDraftId ? (
                  <>
                    <output>Local draft created</output>
                    <Link
                      className="op-bridge-primary-btn"
                      href={'/?draft=' + encodeURIComponent(localDraftId)}
                    >
                      {t('Open in Composer')}
                    </Link>
                  </>
                ) : (
                  <>
                    <small>Keeps X Post separate and leaves Notion unchanged.</small>
                    <button
                      type="button"
                      className="op-bridge-primary-btn"
                      data-import-notion-fixture="true"
                      disabled={loadingLocalDraft}
                      onClick={() => void loadAsLocalDraft(activeBridgeRow)}
                    >
                      <FilePlus2 size={15} aria-hidden="true" />
                      {loadingLocalDraft
                        ? 'Importing draft…'
                        : t('Load as local draft')}
                    </button>
                  </>
                )}
              </div>
            </div>

            {localDraftError && (
              <output className="settings-error">{localDraftError}</output>
            )}

            <dl className="op-bridge-meta-grid">
              <div>
                <dt>Pending approval (read-only)</dt>
                <dd>
                  <span
                    className={
                      activeBridgeRow.porAprobar
                        ? 'op-bridge-flag warn'
                        : 'op-bridge-flag ok'
                    }
                  >
                    {activeBridgeRow.porAprobar
                      ? 'Checked · Yes'
                      : 'Unchecked · No'}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Due date (read-only)</dt>
                <dd>{activeBridgeRow.vence ?? 'No date'}</dd>
              </div>
              <div>
                <dt>Published URL</dt>
                <dd>
                  {activeBridgeRow.urlPublicada ? (
                    <a
                      href={activeBridgeRow.urlPublicada}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {activeBridgeRow.urlPublicada}
                    </a>
                  ) : (
                    'Awaiting delivery confirmation'
                  )}
                </dd>
              </div>
              <div>
                <dt>Postly Plan (unchanged)</dt>
                <dd>{activeBridgeRow.postlyPlan || '-'}</dd>
              </div>
            </dl>

            <div className="op-bridge-split-posts">
              <article
                className="op-bridge-snippet"
                data-bridge-field="X Post"
              >
                <header>
                  <strong>X Post</strong>
                  <span>X only</span>
                </header>
                <p>{activeBridgeRow.xPost || 'X Post is empty.'}</p>
              </article>
              <article
                className="op-bridge-snippet"
                data-bridge-field="Twitter Post"
              >
                <header>
                  <strong>Twitter Post</strong>
                  <span>Separate from X Post</span>
                </header>
                <p>
                  {activeBridgeRow.twitterPost ||
                    'Twitter Post is empty.'}
                </p>
              </article>
            </div>

            <div className="op-bridge-diff-section">
              <div className="op-bridge-diff-head">
                <h3>Preview changes</h3>
                <span className="op-bridge-diff-meta">
                  {activeBridgeRow.diff.diff.length} fields checked · 0 writes · human confirmation required
                </span>
              </div>
              <div className="op-bridge-table-wrap">
                <table
                  className="op-bridge-table"
                  data-bridge-diff-table="true"
                >
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Policy</th>
                      <th>Before</th>
                      <th>After</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeBridgeRow.diff.diff.map((entry) => (
                      <tr key={entry.field}>
                        <td>
                          <strong>{entry.field}</strong>
                        </td>
                        <td>
                          <span
                            className={`op-bridge-policy ${entry.policy}`}
                          >
                            {BRIDGE_POLICY_LABELS[entry.policy] ?? entry.policy}
                          </span>
                        </td>
                        <td className="op-bridge-cell-val" data-label="Before">
                          {formatBridgeValue(entry.before)}
                        </td>
                        <td className="op-bridge-cell-val" data-label="After">
                          {formatBridgeValue(entry.after)}
                        </td>
                        <td className="op-bridge-cell-note">{entry.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      <section id="cms" className="settings-card">
        <div className="source-heading">
          <div>
            <div className="eyebrow">NOTION IMPORTS</div>
            <h2>Notion CMS</h2>
          </div>
        </div>
        {!data && !busy && !error && (
          <EmptyStateCard
            compact
            testId="sources-cms"
            icon={<Database size={18} />}
            title="Notion CMS is read-only"
            description="Use Refresh Notion above to browse Notion records without changing the database."
          />
        )}
        {data && data.items.length === 0 && (
          <EmptyStateCard
            compact
            testId="sources-cms-empty"
            icon={<Database size={18} />}
            title="No Notion records found"
            description="No records were returned from the configured Notion database."
          />
        )}
        {error && <output className="settings-error">{error}</output>}
        {data && (
          <>
            <p className="connection-ok">
              Read access verified · {data.properties.length} fields ·{' '}
              {data.items.length} records loaded
              {data.nextCursor ? ' · Partial results' : ''}
            </p>
            <p>
              Open a linked draft to edit the text and keep the original properties. Compare changes in Composer before choosing whether to save them to Notion.
            </p>
            <p className="settings-footnote">
              These statuses belong to posts saved in Notion. An error on a record can occur even when the CMS connection is healthy.
            </p>
            {importError && (
              <output className="settings-error">{importError}</output>
            )}
            <details>
              <summary>View records and publishing diagnostics</summary>
              <div className="source-records">
                {data.items.map((item) => (
                  <article key={item.id}>
                    <div>
                      <a href={item.url} target="_blank" rel="noreferrer">
                        {item.title}
                      </a>
                      <small>
                        {[...item.sources, ...item.channels].join(' · ') ||
                          'No channels assigned'}
                      </small>
                      <button
                        disabled={!!importing}
                        onClick={() => void openNotion(item.id)}
                      >
                        {importing === item.id
                          ? 'Opening…'
                          : 'Open linked draft'}
                      </button>
                      {item.diagnostic && (
                        <p className="record-diagnostic">{item.diagnostic}</p>
                      )}
                    </div>
                    <span>
                      {item.providerStatuses?.length
                        ? item.providerStatuses
                            .map((s) => `${s.provider}: ${s.status}`)
                            .join(' · ')
                        : `Record: ${item.status || 'No status'}`}
                    </span>
                  </article>
                ))}
              </div>
              {data.nextCursor && (
                <button
                  disabled={busy}
                  onClick={() => void load(data.nextCursor!)}
                >
                  Load more records
                </button>
              )}
            </details>
            <details>
              <summary>View template fields</summary>
              <dl className="source-schema">
                {data.properties.map((p) => (
                  <div key={p.name}>
                    <dt>{p.name}</dt>
                    <dd>{p.type}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </>
        )}
      </section>
    </div>
  );
}
