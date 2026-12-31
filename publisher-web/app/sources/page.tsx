'use client';
import { useTranslations } from '../../lib/i18n';
import {
  UNASSIGNED_BRAND,
  setActiveBrand,
  useBrandLibrary,
} from '../../lib/active-brand';
import { abortWithReason, isAbortError } from '../../lib/abort';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { ChannelLogo, ProviderLogo } from '../../components/brand-logo';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Database, FilePlus2, Lock, ShieldCheck } from 'lucide-react';
import { channelCatalog } from '../../lib/channels';
import { CHANNEL_FAMILIES, familyForChannel } from '../../lib/channel-families';
import { ChannelsIntegrationsStudio } from '../../components/channels-integrations';
import { connectionProviders } from '../../lib/connection-providers';
import type { DryRunReadiness, NotionReadiness } from '../../lib/connector-readiness';

type SourceProbeItem = {
  connectorId: string;
  status: 'ready-dry-run' | 'env-missing' | 'configured-gated';
  dryRunReadiness?: DryRunReadiness;
  requiredEnvVars: string[];
  missingEnvVars: string[];
};
type SourceProbeReport = {
  dryRunSummary?: {
    ready: number;
    'missing-config': number;
    'not-applicable': number;
  };
  notion?: NotionReadiness;
  items: SourceProbeItem[];
};
const providerToProbePrefix: Record<string, string[]> = {
  typefully: ['typefully'],
  postly: ['postly'],
  reddit: ['composio_reddit', 'composio_linkedin'],
  postiz: ['postiz'],
  skool: ['skool'],
  luma: ['luma'],
  gumroad: ['gumroad'],
  github: ['github'],
};
import type {
  NotionBridgePreviewResponse,
  NotionBridgeRow,
} from '../../lib/notion-bridge-preview';
import type { ConnectionInventory } from '../../lib/server/connections';
import { EmptyStateCard } from '../../components/empty-state-card';
import { FeedSourcePanel } from '../../components/feed-source-panel';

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
export default function Sources() {
  const t = useTranslations();
  const brandLibrary = useBrandLibrary();
  const activeBrand = brandLibrary.brands.find((b) => b.id === brandLibrary.active);
  const activeBrandId =
    brandLibrary.active && brandLibrary.active !== UNASSIGNED_BRAND
      ? brandLibrary.active
      : undefined;
  const activeBrandChannels = new Set(
    (activeBrand?.routes ?? []).map((r) => r.channel),
  );
  const [brandChannelsOnly, setBrandChannelsOnly] = useState(false);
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
        body: JSON.stringify({
          pageId,
          ...(activeBrandId ? { brandId: activeBrandId } : {}),
        }),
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
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [route, setRoute] = useState('All');
  const [data, setData] = useState<Inventory | null>(null);
  const [error, setError] = useState('');
  const [connections, setConnections] = useState<ConnectionInventory[]>([]);
  const [connectionError, setConnectionError] = useState('');
  const [connectionsLoading, setConnectionsLoading] = useState(true);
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
        body: JSON.stringify({
          ...(row.source === 'local_fixture'
            ? { fixtureId: row.id }
            : { pageId: row.id }),
          ...(activeBrandId ? { brandId: activeBrandId } : {}),
        }),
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
              'Could not load the Notion bridge.',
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
            : 'Could not load the Notion bridge.',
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
  const probeById: Record<string, SourceProbeItem> = {};
  for (const item of probeReport?.items ?? []) {
    probeById[item.connectorId] = item;
  }
  const activeBridgeRow: NotionBridgeRow | null = bridge
    ? bridge.items.find((item) => item.id === selectedBridgeId) ??
      bridge.selected
    : null;
  const visible = channelCatalog.filter(
    (c) =>
      (!brandChannelsOnly || !activeBrand || activeBrandChannels.has(c.id)) &&
      (category === 'All' || familyForChannel(c.id) === category) &&
      (route === 'All' || c.routes.some((r) => r === route)) &&
      (c.name + ' ' + c.routes.join(' '))
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const connectedAccounts = connections.flatMap((item) =>
    item.accounts.map((account) => ({
      provider:
        (
          {
            postly: 'Postly',
            postiz: 'Postiz',
            gumroad: 'Gumroad',
            luma: 'Luma',
            github: 'GitHub',
            skool: 'MySkool',
            typefully: 'Typefully',
            reddit: 'Composio',
          } as Record<string, string>
        )[item.provider] ?? item.provider,
      channel: account.channel,
      name: account.name,
      connected: Boolean(account.connected),
    })),
  );
  const routes = [...new Set(channelCatalog.flatMap((c) => [...c.routes]))];
  const needsSignIn = [bridgeError, error].includes(SIGN_IN_REQUIRED);
  if (needsSignIn) {
    return (
      <div className="settings-page ecosystem-page op-studio">
        <header className="op-heading">
          <h1>{t('Sources')}</h1>
        </header>
        <LocalSignIn />
      </div>
    );
  }
  return (
    <div className="settings-page ecosystem-page op-studio">
      <header className="op-heading op-between">
        <h1>{t('Sources')}</h1>
        <nav className="op-source-links" aria-label="Source sections">
          <a href="#notion-bridge">Notion bridge</a>
          <a href="#feed-sources">RSS/JSON feed</a>
          <a href="#cms">Notion CMS</a>
          <a href="#providers">Providers</a>
        </nav>
      </header>
      <p className="op-layers-note" data-layers-note="true">
        Sources are where content comes from: Notion and RSS/JSON feeds only. Providers (Typefully, Postiz, MySkool, Restream and similar) are publishing routes. Channels (X, YouTube, Skool, Product Hunt and others) are destinations. The channel and provider lists below are shown for reference.
      </p>
      {brandLibrary.active && (
        <div
          className="op-brand-banner"
          data-brand-filter-banner="true"
          data-active-brand={activeBrand?.name ?? brandLibrary.active}
        >
          <div>
            <span>
              Active brand:{' '}
              <strong>
                {activeBrand?.name ??
                  (brandLibrary.active === UNASSIGNED_BRAND
                    ? 'Unassigned drafts'
                    : 'Selected brand')}
              </strong>
              {activeBrand?.handle ? ` (${activeBrand.handle})` : ''}
            </span>
            {activeBrand && (
              <small>
                {' '}
                · {activeBrand.routes.length} mapped channel
                {activeBrand.routes.length === 1 ? '' : 's'} · Imported drafts
                will be assigned to {activeBrand.name}
              </small>
            )}
          </div>
          <div className="op-brand-banner-actions">
            {activeBrand && activeBrand.routes.length > 0 && (
              <button
                type="button"
                aria-pressed={brandChannelsOnly}
                data-sources-brand-channels-toggle="true"
                onClick={() => setBrandChannelsOnly((v) => !v)}
              >
                {brandChannelsOnly
                  ? `Showing ${activeBrand.name} channels`
                  : `Filter to ${activeBrand.name} channels`}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setBrandChannelsOnly(false);
                setActiveBrand('');
              }}
            >
              Show all brands
            </button>
          </div>
        </div>
      )}
      <section id="feed-sources" className="feed-source-section" data-sources-feed="true">
        <h2>RSS/JSON feed</h2>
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
              <Link href="/connectors" className="op-inline-link">
                Setup in Connectors
              </Link>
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
            Loading Notion bridge…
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
                <h3>Field mapping</h3>
                <span className="op-bridge-diff-meta">
                  {activeBridgeRow.diff.diff.length} fields checked · human confirmation required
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
      <section id="channels" className="catalog-section">
        <div className="source-heading">
          <div>
            <div className="eyebrow">CHANNELS / DESTINATIONS (reference)</div>
            <h2>Where do you want to publish?</h2>
          </div>
          <span>
            {visible.length} of {channelCatalog.length} channels
          </span>
        </div>
        <div className="catalog-toolbar">
          <label>
            <span className="sr-only">Search channels or providers</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search channels or providers…"
            />
          </label>
          <label>
            <span className="sr-only">Filter by provider</span>
            <select value={route} onChange={(e) => setRoute(e.target.value)}>
              <option value="All">All providers</option>
              {routes.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="category-tabs" aria-label="Families">
          {['All', ...CHANNEL_FAMILIES].map((c) => (
            <button
              key={c}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
              <span>
                {
                  channelCatalog.filter(
                    (item) => c === 'All' || familyForChannel(item.id) === c,
                  ).length
                }
              </span>
            </button>
          ))}
        </div>
        <div className="channel-grid">
          {visible.map((c) => {
            const accounts = connections.flatMap((conn) =>
              conn.accounts.filter(
                (a) =>
                  a.connected &&
                  [
                    ...(conn.provider === 'postiz'
                      ? c.postizIntegrations.map(
                          (integration) => integration.id,
                        )
                      : []),
                    c.name.toLowerCase(),
                    c.id.toLowerCase(),
                    c.name === 'Luma Event Page' ? 'luma' : '',
                    c.name === 'Gumroad Storefront' ? 'gumroad' : '',
                    c.name === 'GitHub Releases' ? 'github' : '',
                    c.name === 'X / Twitter' ? 'twitter' : '',
                    c.name === 'Google Business Profile'
                      ? 'google_business'
                      : '',
                  ]
                    .filter(Boolean)
                    .includes(a.channel.toLowerCase()),
              ),
            );
            return (
              <article className="channel-card" key={c.name}>
                <div className="channel-card-title">
                  <ChannelLogo id={c.id} size={32} />
                  <div>
                    <h3>{c.name}</h3>
                    <small>{c.family}</small>
                  </div>
                </div>
                <div className="route-tags">
                  {c.routes.map((r) => (
                    <span key={r}>{r}</span>
                  ))}
                </div>
                <p
                  className={
                    accounts.length ? 'connection-ok' : 'channel-pending'
                  }
                >
                  {accounts.length
                    ? `${accounts.length} accounts with verified read access`
                    : 'Route mapped · account unverified'}
                </p>
                <details>
                  <summary>View route and availability</summary>
                  <p>
                    Notion → {c.routes.join(' / ')} → {c.name}
                  </p>
                  {c.postizIntegrations.length > 0 && (
                    <div>
                      <strong>Postiz integrations</strong>
                      {c.postizIntegrations.map((integration) => (
                        <p key={integration.id}>
                          {integration.name} ·{' '}
                          {connections.some(
                            (conn) =>
                              conn.provider === 'postiz' &&
                              conn.state === 'read_verified' &&
                              conn.accounts.some(
                                (account) =>
                                  account.channel === integration.id &&
                                  account.connected,
                              ),
                          )
                            ? 'Read access verified'
                            : 'Account unverified'}
                        </p>
                      ))}
                    </div>
                  )}
                  {accounts.map((a) => (
                    <p key={a.id}>{a.name}</p>
                  ))}
                  <p>
                    {c.routes.some((r) => r === 'Postiz')
                      ? 'Postiz needs to be installed and connected. '
                      : ''}
                    {c.category === 'Music & podcasts'
                      ? 'The ONCE distribution integration is pending. '
                      : ''}
                    {c.name === 'Eventbrite'
                      ? 'Eventbrite API key missing. '
                      : ''}
                    The catalog shows available routes. Check fields, permissions and publishing for each route before enabling delivery.
                  </p>
                </details>
              </article>
            );
          })}
        </div>
        {!visible.length && (
          <output>
            No matching channels. Try another name or provider.
          </output>
        )}
      </section>
      <section id="cms" className="settings-card">
        <div className="source-heading">
          <div>
            <div className="eyebrow">SOURCE / CONTENT</div>
            <h2>Notion CMS</h2>
          </div>
          <button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void load();
            }}
          >
            {busy ? 'Loading…' : t('Refresh')}
          </button>
        </div>
        {!data && !busy && !error && (
          <EmptyStateCard
            compact
            testId="sources-cms"
            icon={<Database size={18} />}
            title="Notion CMS is read-only"
            description="Browse Notion records or load a local six-channel campaign without changing the database."
          />
        )}
        {data && data.items.length === 0 && (
          <EmptyStateCard
            compact
            testId="sources-cms-empty"
            icon={<Database size={18} />}
            title="No Notion records found"
            description="Try a local campaign across multiple channels without changing Notion."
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
                  onClick={() => {
                    setBusy(true);
                    void load(data.nextCursor!);
                  }}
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
      <section id="providers" data-publishing-routes="true">
        <ChannelsIntegrationsStudio
          mode="routes"
          connectedAccounts={connectedAccounts}
        />
        <div className="eyebrow">Connected accounts</div>
        <h2>Providers and accounts</h2>
        <p>
          A route can cover multiple channels. Verifying an account does not confirm every operation.
        </p>
        {probeReport?.dryRunSummary && (
          <div
            className="op-sources-readiness-bar"
            data-sources-provider-readiness-summary="true"
          >
            <div className="op-sources-readiness-pills">
              <span className="op-probe-pill ready-dry-run">
                {probeReport.dryRunSummary.ready} · configured
              </span>
              <span className="op-probe-pill env-missing">
                {probeReport.dryRunSummary['missing-config']} · missing vars
              </span>
            </div>
            <Link href="/connectors" className="op-inline-link">
              Open setup wizard
            </Link>
          </div>
        )}
        {connectionsLoading && <output>Checking providers…</output>}
        {connectionError && (
          <output className="settings-error">{connectionError}</output>
        )}
        <div className="provider-grid">
          {[...connections].sort((a, b) => connectionProviders.indexOf(a.provider as typeof connectionProviders[number]) - connectionProviders.indexOf(b.provider as typeof connectionProviders[number])).map((c) => {
            const candidateIds = providerToProbePrefix[c.provider] ?? [c.provider];
            const probeItem = candidateIds
              .map((id) => probeById[id])
              .find(Boolean);
            const readiness: DryRunReadiness | null = probeItem
              ? (probeItem.dryRunReadiness ??
                (probeItem.missingEnvVars.length === 0 ? 'ready' : 'missing-config'))
              : null;
            return (
            <details
              className="settings-card"
              key={c.provider}
              data-source-provider-card={c.provider}
              data-dry-run-readiness={readiness ?? undefined}
            >
              <summary>
                <strong>
                  {(
                    {
                      postly: 'Postly',
                      postiz: 'Postiz',
                      gumroad: 'Gumroad',
                      luma: 'Luma',
                      github: 'GitHub',
                      skool: 'MySkool',
                      typefully: 'Typefully',
                      reddit: 'Reddit via Composio',
                    } as Record<string, string>
                  )[c.provider] || c.provider}
                </strong>
                <span>
                  {c.state === 'read_verified'
                    ? `${c.accounts.length} accounts · Read access verified`
                    : c.state === 'missing_configuration'
                      ? 'Setup required'
                      : c.state === 'subscription_required'
                        ? 'Subscription required'
                        : 'Read failed'}
                </span>
              </summary>
              {probeItem && readiness && (
                <div
                  className="op-sources-provider-meta"
                  data-source-provider-readiness={c.provider}
                >
                  <span
                    className={
                      'op-probe-pill ' +
                      (readiness === 'ready'
                        ? 'ready-dry-run'
                        : readiness === 'missing-config'
                          ? 'env-missing'
                          : 'configured-gated')
                    }
                  >
                    {readiness === 'ready'
                      ? 'Configured'
                      : readiness === 'missing-config'
                        ? `Missing ${probeItem.missingEnvVars.length} var${probeItem.missingEnvVars.length === 1 ? '' : 's'}`
                        : 'Unavailable'}
                  </span>
                  {probeItem.missingEnvVars.length > 0 && (
                    <div className="op-sources-env-pills">
                      {probeItem.missingEnvVars.map((envName) => (
                        <code key={envName} className="op-env-pill missing">
                          {envName}
                        </code>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {c.message !== SIGN_IN_REQUIRED && <p>{c.message}</p>}
              {c.coverage && (
                <section aria-label="Postiz integration coverage">
                  <h3>{c.coverage.active} of {c.coverage.total} integrations with an active account</h3>
                  <p>
                    Open Publisher reference catalog. Reading accounts does not verify OAuth apps, permissions or publishing.
                  </p>
                  {c.coverage.unverified > 0 && <p>Could not reach the server. Integrations are still unverified.</p>}
                  {c.coverage.unknownIdentifiers.length > 0 && (
                    <output>Unknown identifiers returned by the server: {c.coverage.unknownIdentifiers.join(', ')}. Review coverage.</output>
                  )}
                  <ul className="postiz-coverage-list">
                    {c.coverage.variants.map((variant) => (
                      <li key={variant.id}>
                        <span>{variant.name}</span>
                        <span>{variant.state === 'active'
                          ? `${variant.activeAccounts} active account${variant.activeAccounts === 1 ? '' : 's'}`
                          : variant.state === 'reconnect' ? 'Reconnect required'
                          : variant.state === 'missing' ? 'No connected account'
                          : 'Unverified'}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {c.accounts.map((a) => (
                <p key={a.id}>
                  {a.name} · {a.channel} ·{' '}
                  {a.connected ? 'Connected' : 'Reconnect required'}
                  {a.hidden ? ' · Hidden' : ''}
                </p>
              ))}
              {c.groups.map((g) => (
                <p key={g.id}>
                  Group {g.name} · {g.channelIds.length} destinations
                </p>
              ))}
            </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}
