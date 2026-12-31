'use client';
import { FeedSourcePanel } from '../../components/feed-source-panel';
import { ProviderInstancesPanel } from '../../components/provider-instances-panel';
import { AgentSubscriptionPanel } from '../../components/agent-subscription-panel';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { ChannelLogo, ProviderLogo } from '../../components/brand-logo';
import { ByoMcpPanel } from '../../components/byo-mcp-panel';
import { useMcpMappedChannels } from '../../lib/use-mcp-mapped';
import { request } from '../../components/dispatch-ui';
import type { AgentCliId } from '../../lib/agent-cli-catalog';
import {
  refreshOnboardingStatus,
  saveOnboardingAction,
  useOnboardingStatus,
} from '../../lib/use-onboarding';
import {
  coverageLabels,
  coverageRows,
  coverageSummary,
  type CoverageState,
} from '../../lib/coverage';

type ProbeItem = {
  connectorId: string;
  channels: string[];
  configured: boolean;
  missingEnvVars: string[];
  requiredEnvVars: string[];
  dryRunReadiness?: string;
};
type ProbeReport = {
  probedAt: string;
  notion?: { dryRunReadiness: string; missingEnvVars: string[]; requiredEnvVars: string[] };
  items: ProbeItem[];
};

type ProviderRow = {
  key: string;
  name: string;
  logo: string;
  connectors: string[];
  note: string;
};

const PROVIDERS: ProviderRow[] = [
  { key: 'typefully', name: 'Typefully', logo: 'typefully', connectors: ['typefully'], note: 'X, LinkedIn, Threads, Bluesky, Mastodon' },
  { key: 'native_dailydev', name: 'daily.dev', logo: 'dailydev', connectors: ['native_dailydev'], note: 'Publish links or articles' },
  { key: 'postiz', name: 'Postiz', logo: 'postiz', connectors: ['postiz'], note: 'Connected social integrations' },
  { key: 'postly', name: 'Postly', logo: 'postly', connectors: ['postly'], note: 'Social networks, blogs and email' },
  { key: 'composio', name: 'Composio', logo: 'composio', connectors: ['composio_reddit', 'composio_linkedin', 'composio_telegram', 'composio_discord', 'composio_youtube', 'composio_eventbrite'], note: 'Reddit, LinkedIn, Telegram, Discord, YouTube, Eventbrite' },
  { key: 'skool', name: 'MySkool', logo: 'skool', connectors: ['skool'], note: 'Skool community posts' },
  { key: 'luma', name: 'Luma', logo: 'luma', connectors: ['luma'], note: 'Event pages' },
  { key: 'gumroad', name: 'Gumroad', logo: 'gumroad', connectors: ['gumroad'], note: 'Product storefront' },
  { key: 'github', name: 'GitHub', logo: 'github', connectors: ['github'], note: 'Releases' },
  { key: 'restream', name: 'Restream', logo: 'restream', connectors: ['restream'], note: 'Live streams' },
  { key: 'once', name: 'ONCE', logo: 'once', connectors: ['once'], note: 'Music and podcast distribution' },
  { key: 'upload_post', name: 'Upload-Post', logo: 'upload_post', connectors: [], note: 'Social route: text posts to X, LinkedIn, Facebook, Threads, Bluesky and more. Preview adapter. Env UPLOAD_POST_API_KEY' },
  { key: 'zernio', name: 'Zernio', logo: 'zernio', connectors: ['zernio'], note: 'Social route including Snapchat Spotlight and stories. Multi-account env ZERNIO_API_KEY, then ZERNIO_API_KEY_N for account N.' },
  { key: 'buffer', name: 'Buffer', logo: 'buffer', connectors: ['buffer'], note: 'GraphQL API. Discovers connected profiles. Env BUFFER_API_KEY. Multi-account: BUFFER_API_KEY_2' },
  { key: 'metricool', name: 'Metricool', logo: 'metricool', connectors: ['metricool'], note: 'REST scheduler. Advanced/Custom plan. Env METRICOOL_API_TOKEN + METRICOOL_USER_ID' },
];

const MCP_PRESETS = [
  {
    key: 'product_hunt_mcp',
    name: 'Product Hunt MCP',
    channel: 'ProductHunt',
    note: 'Official Product Hunt MCP preset for product launches: start_launch, update_launch, schedule_launch. The preview shows these fields without calling write tools. It does not post comments, reply or vote.',
  },
];

type HealthState = 'ready' | 'keys_missing' | 'stub';

function providerHealth(report: ProbeReport | null, ids: string[]): { state: HealthState; missing: string[]; ready: number } {
  if (!report) return { state: 'keys_missing', missing: [], ready: 0 };
  const items = report.items.filter((i) => ids.includes(i.connectorId));
  const ready = items.filter((i) => i.dryRunReadiness === 'ready').length;
  const missing = [...new Set(items.flatMap((i) => i.missingEnvVars))];
  if (items.length && items.every((i) => i.dryRunReadiness === 'not-applicable') && ready === 0)
    return { state: 'stub', missing, ready };
  return { state: ready > 0 ? 'ready' : 'keys_missing', missing, ready };
}

const healthText: Record<HealthState, string> = {
  ready: 'Configured',
  keys_missing: 'Keys missing',
  stub: 'Manual handoff',
};

export default function Onboarding() {
  const router = useRouter();
  const onboarding = useOnboardingStatus();
  const [report, setReport] = useState<ProbeReport | null>(null);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [savingAction, setSavingAction] = useState<'skip' | 'complete' | 'agent' | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [tested, setTested] = useState<Record<string, string>>({});
  const rows = useMemo(() => coverageRows(), []);
  const mcpMapped = useMcpMappedChannels();
  const summary = useMemo(() => coverageSummary(mcpMapped), [mcpMapped]);

  const load = useCallback(async () => {
    try {
      const [data] = await Promise.all([
        request<ProbeReport>('connectors/probe', 'POST', {}),
        refreshOnboardingStatus(true),
      ]);
      setReport(data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const handleAgentDetected = useCallback(() => {
    void refreshOnboardingStatus(true);
  }, []);

  async function chooseAgent(id: AgentCliId) {
    setSavingAction('agent');
    setActionError('');
    try {
      const current = onboarding.status?.state.chosenAgent ?? null;
      await saveOnboardingAction({ chosenAgent: current === id ? null : id });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not save agent choice.');
    } finally {
      setSavingAction(null);
    }
  }

  async function finish(action: 'skip' | 'complete') {
    setSavingAction(action);
    setActionError('');
    try {
      await saveOnboardingAction({ action });
      router.push('/');
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not save onboarding state.');
      setSavingAction(null);
    }
  }

  async function test(key: string, connectorId?: string) {
    setTesting(key);
    try {
      const data = await request<ProbeReport>(
        'connectors/probe',
        'POST',
        connectorId ? { connectorId } : {},
      );
      setReport((prev) => {
        if (!prev || !connectorId) return data;
        const updated = data.items[0];
        return updated
          ? { ...prev, probedAt: data.probedAt, items: prev.items.map((i) => (i.connectorId === updated.connectorId ? updated : i)) }
          : prev;
      });
      await refreshOnboardingStatus(true);
      const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      setTested((prev) => ({ ...prev, [key]: 'Tested ' + time }));
    } catch (e) {
      setTested((prev) => ({ ...prev, [key]: 'Test failed: ' + (e instanceof Error ? e.message : String(e)) }));
    } finally {
      setTesting(null);
    }
  }

  const notionReady = report?.notion?.dryRunReadiness === 'ready';
  const pct = Math.round((summary.covered / summary.total) * 100);
  const detected = onboarding.status?.detected ?? null;
  const state = onboarding.status?.state ?? null;
  const gateStatus = state?.completedAt
    ? 'completed'
    : state?.skippedAt
      ? 'skipped'
      : 'pending';

  function channelHealth(channelId: string, stateVal: CoverageState) {
    if (stateVal !== 'covered') return coverageLabels[stateVal];
    if (channelId === 'ProductHunt') return 'MCP preset, preview payload only';
    if (!report) return 'Checking';
    const items = report.items.filter((i) => i.channels.includes(channelId) && i.connectorId !== 'postiz');
    if (!items.length) return 'No provider route';
    if (items.some((i) => i.dryRunReadiness === 'ready')) return 'Configured';
    if (items.every((i) => i.dryRunReadiness === 'not-applicable')) return 'Manual handoff';
    return 'Keys missing';
  }

  return (
    <div className="op op-page onboarding" data-onboarding="true" data-onboarding-status={gateStatus}>
      {(error === SIGN_IN_REQUIRED || onboarding.unauthorized) && <LocalSignIn />}
      <div className="op-heading onboarding-heading">
        <div>
          <span className="op-kicker">Setup</span>
          <h1>Connect your sources and providers</h1>
          <p>Review what is already detected in this workspace, connect providers or a local AI agent, or skip straight to the Composer. Checks never publish.</p>
        </div>
        <div className="onboarding-coverage" data-coverage-meter="true" data-coverage-covered={summary.covered} data-coverage-total={summary.total}>
          <span className="coverage-meter-label">
            Channel coverage: <strong>{summary.covered}/{summary.total}</strong>
          </span>
          <span className="coverage-meter-track" aria-hidden="true">
            <span className="coverage-meter-fill" style={{ width: pct + '%' }} />
          </span>
          <small>
            {summary.credentialsPending} route ready, credentials pending · {summary.nativeComingNext} native, coming next · {summary.copyReadyHandoff} copy-ready handoff
          </small>
        </div>
      </div>

      <section className="onboarding-summary" data-onboarding-summary="true" aria-label="Detected workspace setup">
        <div className="onboarding-summary-grid">
          <div className="onboarding-summary-card" data-onboarding-detected="brands">
            <span className="onboarding-summary-label">Brands</span>
            <strong>
              {detected ? `${detected.brands.count} configured` : 'Checking…'}
            </strong>
            <small>
              {detected && detected.brands.items.length > 0
                ? detected.brands.items.map((b) => b.name).join(', ')
                : 'No brands detected yet'}
            </small>
            <Link href="/connectors#brands">Manage brands</Link>
          </div>
          <div className="onboarding-summary-card" data-onboarding-detected="providers">
            <span className="onboarding-summary-label">Provider accounts</span>
            <strong>
              {detected
                ? `${detected.providers.configured}/${detected.providers.total} configured`
                : 'Checking…'}
            </strong>
            <small>
              {detected
                ? detected.providers.configured > 0
                  ? 'Ready for publishing'
                  : detected.providers.missingEnv > 0
                    ? `${detected.providers.missingEnv} missing env keys`
                    : 'No provider accounts added yet'
                : 'Checking provider accounts'}
            </small>
            <Link href="/connectors">Connect apps</Link>
          </div>
          <div className="onboarding-summary-card" data-onboarding-detected="agents">
            <span className="onboarding-summary-label">Local AI agents</span>
            <strong>
              {detected
                ? detected.agents.loggedIn > 0
                  ? `${detected.agents.loggedIn} logged in`
                  : state?.chosenAgent
                    ? `Selected: ${state.chosenAgent}`
                    : 'None logged in'
                : 'Checking…'}
            </strong>
            <small>
              {detected
                ? `${detected.agents.installed} installed · ${detected.agents.runtime}`
                : 'Checking local CLIs'}
            </small>
            <Link href="/agents">Agents & Integrations</Link>
          </div>
          <div className="onboarding-summary-card" data-onboarding-detected="sources">
            <span className="onboarding-summary-label">Sources</span>
            <strong>{report ? (notionReady ? 'Notion configured' : 'Notion keys missing') : 'Checking…'}</strong>
            <small>Notion CMS and RSS/JSON feeds</small>
            <Link href="/sources">Open Sources</Link>
          </div>
        </div>
        <div className="onboarding-actions" data-onboarding-actions="true">
          <div className="onboarding-actions-meta">
            <span className={'onboarding-status ' + (gateStatus === 'completed' ? 'is-ready' : '')}>
              {gateStatus === 'completed'
                ? 'Setup completed'
                : gateStatus === 'skipped'
                  ? 'Setup skipped'
                  : 'First-run setup'}
            </span>
            {gateStatus !== 'pending' && (
              <Link href="/" className="onboarding-link-btn" data-onboarding-open-composer="true">
                Open Composer
              </Link>
            )}
          </div>
          <div className="onboarding-actions-buttons">
            <button
              type="button"
              className="onboarding-test"
              data-onboarding-skip="true"
              disabled={savingAction !== null}
              onClick={() => void finish('skip')}
            >
              {savingAction === 'skip' ? 'Skipping…' : 'Skip for now'}
            </button>
            <button
              type="button"
              className="op-primary onboarding-done-btn"
              data-onboarding-done="true"
              disabled={savingAction !== null}
              onClick={() => void finish('complete')}
            >
              {savingAction === 'complete' ? 'Saving…' : 'Done'}
            </button>
          </div>
        </div>
        {actionError && <p className="onboarding-error" role="alert">{actionError}</p>}
      </section>

      {error && error !== SIGN_IN_REQUIRED && <p className="onboarding-error">{error}</p>}

      <section className="onboarding-step" data-onboarding-step="source">
        <header>
          <span className="onboarding-step-num">1</span>
          <div>
            <h2>Sources</h2>
            <p>Where content comes from: Notion and RSS/JSON feeds only.</p>
          </div>
        </header>
        <ul className="onboarding-list">
          <li data-health={notionReady ? 'ready' : 'keys_missing'}>
            <ProviderLogo id="notion" size={20} />
            <div className="onboarding-row-main">
              <strong>Notion</strong>
              <small>{report?.notion?.requiredEnvVars.join(', ') ?? 'NOTION_TOKEN, NOTION_DATABASE_ID'}</small>
            </div>
            <span className={'onboarding-status ' + (notionReady ? 'is-ready' : 'is-missing')}>
              {notionReady ? 'Configured' : 'Keys missing'}
            </span>
            <button type="button" className="onboarding-test" disabled={testing === 'notion'} onClick={() => void test('notion')}>
              {testing === 'notion' ? 'Testing…' : 'Test'}
            </button>
            {tested.notion && <small className="onboarding-tested">{tested.notion}</small>}
          </li>
        </ul>
        <FeedSourcePanel compact />
      </section>

      <section className="onboarding-step" data-onboarding-step="publishers">
        <header>
          <span className="onboarding-step-num">2</span>
          <div>
            <h2>Providers</h2>
            <p>Publishing routes that publish on our behalf. Connect each app from this screen or from Connect apps. Keys stay on this device.</p>
          </div>
        </header>
        <ul className="onboarding-list">
          {PROVIDERS.map((p) => {
            const h = providerHealth(report, p.connectors);
            return (
              <li key={p.key} data-provider={p.key} data-health={p.connectors.length === 0 ? 'stub' : h.state}>
                <ProviderLogo id={p.logo} size={20} />
                <div className="onboarding-row-main">
                  <strong>{p.name}</strong>
                  <small>{p.note}</small>
                  {h.missing.map((key) => <small key={key}>Missing key: {key}</small>)}
                </div>
                <span className={'onboarding-status is-' + (p.connectors.length === 0 ? 'missing' : h.state === 'ready' ? 'ready' : 'missing')}>
                  {p.connectors.length === 0 ? 'Preview adapter' : report ? healthText[h.state] : 'Checking'}
                  {p.connectors.length > 1 && report ? ' · ' + h.ready + '/' + p.connectors.length : ''}
                </span>
                <button
                  type="button"
                  className="onboarding-test"
                  data-test-provider={p.key}
                  disabled={p.connectors.length === 0 || testing === p.key}
                  onClick={() => void test(p.key, p.connectors.length === 1 ? p.connectors[0] : undefined)}
                >
                  {p.connectors.length === 0 ? 'Preview only' : testing === p.key ? 'Testing…' : 'Test'}
                </button>
                {tested[p.key] && <small className="onboarding-tested">{tested[p.key]}</small>}
              </li>
            );
          })}
        </ul>
        <p className="onboarding-footnote">
          Open <Link href="/connectors">Connect apps</Link> to paste a key or finish OAuth.
        </p>
      </section>

      <section className="onboarding-step" data-onboarding-step="mcp">
        <header>
          <span className="onboarding-step-num">3</span>
          <div>
            <h2>Bring your own MCP</h2>
            <p>Plug in an MCP server and map one publish tool per channel. Health checks only list tools.</p>
          </div>
        </header>
        <ul className="onboarding-list">
          {MCP_PRESETS.map((preset) => (
            <li key={preset.key} data-mcp-preset={preset.key}>
              <ChannelLogo id={preset.channel} size={20} />
              <div className="onboarding-row-main">
                <strong>{preset.name}</strong>
                <small>{preset.note}</small>
              </div>
              <span className="onboarding-status">Reference preset</span>
            </li>
          ))}
        </ul>
        <ByoMcpPanel />
      </section>

      <section className="onboarding-step" data-onboarding-step="ai">
        <header>
          <span className="onboarding-step-num">4</span>
          <div>
            <h2>Connect your agent subscription</h2>
            <p>Use Claude Code, Codex CLI, or Gemini CLI already logged in on this Mac. No API keys.</p>
          </div>
        </header>
        <AgentSubscriptionPanel
          chosenAgent={state?.chosenAgent ?? null}
          onChooseAgent={(id) => void chooseAgent(id)}
          onDetected={handleAgentDetected}
        />
      </section>

      <section className="onboarding-step" data-onboarding-step="channels">
        <header>
          <span className="onboarding-step-num">5</span>
          <div>
            <h2>Channel health</h2>
            <p>Review each channel and its configuration.</p>
          </div>
          <button type="button" className="onboarding-test" disabled={testing === 'all'} onClick={() => void test('all')}>
            {testing === 'all' ? 'Testing…' : 'Test all'}
          </button>
        </header>
        {tested.all && <small className="onboarding-tested">{tested.all}</small>}
        <ul className="onboarding-channels" data-channel-health="true">
          {rows.map((row) => (
            <li key={row.id} data-channel-coverage={row.state} data-channel-id={row.id}>
              <ChannelLogo id={row.id} size={16} />
              <span className="onboarding-channel-name">{row.name}</span>
              <small className="onboarding-channel-routes">{row.routes.join(' / ') || (row.state === 'copy_ready_handoff' ? 'Manual copy' : row.state === 'native_coming_next' ? 'Native' : 'No route yet')}</small>
              <span className={'onboarding-status ' + (row.state === 'covered' ? '' : 'is-gap')}>
                {channelHealth(row.id, row.state)}
              </span>
            </li>
          ))}
        </ul>
        <p className="onboarding-footnote">
          Game publishing destinations are proposals only.{' '}
          <Link href="/channels" data-game-proposals-link="true">See game publishing proposals</Link>
        </p>
      </section>
      <ProviderInstancesPanel compact />

      <footer className="onboarding-footer" data-onboarding-footer="true">
        <p>You can return to Setup at any time from More → Onboarding / Setup or ⌘K.</p>
        <div className="onboarding-actions-buttons">
          <button
            type="button"
            className="onboarding-test"
            data-onboarding-skip-footer="true"
            disabled={savingAction !== null}
            onClick={() => void finish('skip')}
          >
            {savingAction === 'skip' ? 'Skipping…' : 'Skip for now'}
          </button>
          <button
            type="button"
            className="op-primary onboarding-done-btn"
            data-onboarding-done-footer="true"
            disabled={savingAction !== null}
            onClick={() => void finish('complete')}
          >
            {savingAction === 'complete' ? 'Saving…' : 'Done — Open Composer'}
          </button>
        </div>
      </footer>
    </div>
  );
}
