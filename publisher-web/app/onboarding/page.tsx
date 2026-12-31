'use client';
import { FeedSourcePanel } from '../../components/feed-source-panel';
import { ProviderInstancesPanel } from '../../components/provider-instances-panel';
import { AgentSubscriptionPanel } from '../../components/agent-subscription-panel';
import { AiProviderHealth } from '../../components/ai-provider-health';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, CircleDashed, KeyRound } from 'lucide-react';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { ChannelLogo, ProviderLogo } from '../../components/brand-logo';
import { ByoMcpPanel } from '../../components/byo-mcp-panel';
import { useMcpMappedChannels } from '../../lib/use-mcp-mapped';
import { request } from '../../components/dispatch-ui';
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

const AI_PROVIDERS = [
  { id: 'openai', name: 'OpenAI', env: 'OPENAI_API_KEY' },
  { id: 'anthropic', name: 'Anthropic', env: 'ANTHROPIC_API_KEY' },
  { id: 'gemini', name: 'Google Gemini', env: 'GEMINI_API_KEY' },
  { id: 'openrouter', name: 'OpenRouter', env: 'OPENROUTER_API_KEY' },
  { id: 'oauth', name: 'Subscription sign-in', env: 'OAuth-style, coming later' },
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
  const [report, setReport] = useState<ProbeReport | null>(null);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState<string | null>(null);
  const [tested, setTested] = useState<Record<string, string>>({});
  const [aiSelected, setAiSelected] = useState<string[]>([]);
  const rows = useMemo(() => coverageRows(), []);
  const mcpMapped = useMcpMappedChannels();
  const summary = useMemo(() => coverageSummary(mcpMapped), [mcpMapped]);

  const load = useCallback(async () => {
    try {
      const data = await request<ProbeReport>('connectors/probe', 'POST', {});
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

  function toggleAi(id: string) {
    setAiSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      return next;
    });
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

  function channelHealth(channelId: string, state: CoverageState) {
    if (state !== 'covered') return coverageLabels[state];
    if (channelId === 'ProductHunt') return 'MCP preset, preview payload only';
    if (!report) return 'Checking';
    const items = report.items.filter((i) => i.channels.includes(channelId) && i.connectorId !== 'postiz');
    if (!items.length) return 'No provider route';
    if (items.some((i) => i.dryRunReadiness === 'ready')) return 'Configured';
    if (items.every((i) => i.dryRunReadiness === 'not-applicable')) return 'Manual handoff';
    return 'Keys missing';
  }

  return (
    <div className="op op-page onboarding" data-onboarding="true">
      {error === SIGN_IN_REQUIRED && <LocalSignIn />}
      <div className="op-heading onboarding-heading">
        <div>
          <span className="op-kicker">Setup</span>
          <h1>Connect your sources and providers</h1>
          <p>Choose your providers. Checks never publish.</p>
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
              <li key={p.key} data-provider={p.key} data-health={h.state}>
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
                  disabled={testing === p.key}
                  onClick={() => void test(p.key, p.connectors.length === 1 ? p.connectors[0] : undefined)}
                >
                  {testing === p.key ? 'Testing…' : 'Test'}
                </button>
                {tested[p.key] && <small className="onboarding-tested">{tested[p.key]}</small>}
              </li>
            );
          })}
        </ul>
        <p className="onboarding-footnote">
          Open <Link href="/providers">Connect apps</Link> to paste a key or finish OAuth. More detail per connector on <Link href="/connectors">Connectors</Link>.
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
            <p>Bring your own AI for channel suggestions and per-channel variants. Mark the ones you use.</p>
          </div>
        </header>
        <AgentSubscriptionPanel />
        <details className="agent-advanced-keys" data-ai-advanced="true">
        <summary>Advanced: bring your own API key</summary>
        <ul className="onboarding-ai" data-ai-providers="true">
          {AI_PROVIDERS.map((ai) => {
            const on = aiSelected.includes(ai.id);
            return (
              <li key={ai.id}>
                <button
                  type="button"
                  className={'onboarding-ai-chip' + (on ? ' is-on' : '')}
                  aria-pressed={on}
                  data-ai-provider={ai.id}
                  onClick={() => toggleAi(ai.id)}
                >
                  {on ? <Check size={14} aria-hidden="true" /> : <CircleDashed size={14} aria-hidden="true" />}
                  <span>{ai.name}</span>
                </button>
                <small>
                  <KeyRound size={11} aria-hidden="true" /> {ai.env}
                </small>
              </li>
            );
          })}
        </ul>
        </details>
        <AiProviderHealth />
        <p className="onboarding-footnote">
          Keys stay in your local environment. This page never asks for, shows or stores a key value. Until an AI provider is connected, fan-out uses a deterministic local adapter.
        </p>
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
    </div>
  );
}
