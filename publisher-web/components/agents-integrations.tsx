'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { LocalSignIn } from './local-sign-in';
import {
  AGENT_ACCESS,
  AGENT_FEATURES,
  AGENT_IDS,
  type AgentCliId,
  type AgentCliStatus,
} from '../lib/agent-cli-catalog';

type Detection = {
  agents: AgentCliStatus[];
  runtime: string;
};

type TestResult = {
  ok: boolean;
  text: string;
  message: string;
  latencyMs: number;
  model: string | null;
};

type Prefs = {
  defaultAgent: AgentCliId | 'auto';
  fallback: AgentCliId[];
  features: Record<string, boolean>;
};

const PREFS_KEY = 'op-agent-prefs';

const loginLabels = {
  'logged-in': 'Logged in',
  'logged-out': 'Not logged in',
  unknown: 'Login unknown',
} as const;

function defaultPrefs(): Prefs {
  return {
    defaultAgent: 'auto',
    fallback: [...AGENT_IDS],
    features: { refine: true, cascade: false, chat: false, suggest: false },
  };
}

const PREFS_EVENT = 'op-agent-prefs-change';

function parsePrefs(raw: string): Prefs {
  const fallback = defaultPrefs();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    const order = Array.isArray(parsed.fallback)
      ? parsed.fallback.filter((id): id is AgentCliId => AGENT_IDS.includes(id))
      : [];
    const defaultAgent: Prefs['defaultAgent'] =
      parsed.defaultAgent === 'auto' || AGENT_IDS.includes(parsed.defaultAgent as AgentCliId)
        ? (parsed.defaultAgent as Prefs['defaultAgent'])
        : 'auto';
    return {
      defaultAgent,
      fallback: order.length ? [...order, ...AGENT_IDS.filter((id) => !order.includes(id))] : fallback.fallback,
      features: { ...fallback.features, ...parsed.features },
    };
  } catch {
    return fallback;
  }
}

function subscribePrefs(onStoreChange: () => void) {
  window.addEventListener(PREFS_EVENT, onStoreChange);
  window.addEventListener('storage', onStoreChange);
  return () => {
    window.removeEventListener(PREFS_EVENT, onStoreChange);
    window.removeEventListener('storage', onStoreChange);
  };
}

function prefsSnapshot() {
  try {
    return localStorage.getItem(PREFS_KEY) || '';
  } catch {
    return '';
  }
}

function writePrefs(next: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Keep the in-memory selection.
  }
  window.dispatchEvent(new Event(PREFS_EVENT));
}

const subscribeOrigin = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => '';

function statusLabel(agent: AgentCliStatus): { text: string; kind: 'ready' | 'login' | 'missing' } {
  if (!agent.installed) return { text: 'Not installed', kind: 'missing' };
  if (agent.login === 'logged-in') return { text: 'Ready', kind: 'ready' };
  if (agent.login === 'logged-out') return { text: 'Not logged in', kind: 'login' };
  return { text: 'Installed', kind: 'login' };
}

function runtimeNote(runtime: string): string {
  switch (runtime) {
    case 'bridge':
      return 'Local bridge connected.';
    case 'unavailable':
      return 'Run this app on your Mac, then start the bridge: npm run agents:bridge';
    case 'node':
      return 'Detected on this machine.';
    case 'mock':
      return '';
    default:
      return runtime ? '' : '';
  }
}

function mcpSnippet(kind: 'claude' | 'codex' | 'cursor', origin: string): string {
  const env = {
    OPEN_PUBLISHER_URL: origin || 'http://127.0.0.1:3000',
    OPEN_PUBLISHER_TOKEN: '<personal token>',
  };
  switch (kind) {
    case 'claude':
    case 'cursor':
      return JSON.stringify(
        {
          mcpServers: {
            'open-publisher': {
              command: 'node',
              args: ['/absolute/path/to/publisher-web/scripts/open-publisher-mcp.mjs'],
              env,
            },
          },
        },
        null,
        2,
      );
    case 'codex':
      return [
        '[mcp_servers.open-publisher]',
        'command = "node"',
        'args = ["/absolute/path/to/publisher-web/scripts/open-publisher-mcp.mjs"]',
        '',
        '[mcp_servers.open-publisher.env]',
        'OPEN_PUBLISHER_URL = "' + env.OPEN_PUBLISHER_URL + '"',
        'OPEN_PUBLISHER_TOKEN = "<personal token>"',
      ].join('\n');
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

function cliSnippet(): string {
  return ['node scripts/open-publisher.mjs session', 'node scripts/open-publisher.mjs channels'].join('\n');
}

function apiSnippet(origin: string): string {
  const base = origin || 'http://127.0.0.1:3000';
  return [
    'GET  ' + base + '/api/v1/ai/agents',
    'POST ' + base + '/api/v1/ai/agents   {"agent":"claude"}',
    'POST ' + base + '/api/v1/ai/actions  {"agent":"auto","action":{"kind":"refine",...}}',
  ].join('\n');
}

export function AgentsIntegrations() {
  const [agents, setAgents] = useState<AgentCliStatus[] | null>(null);
  const [runtime, setRuntime] = useState('');
  const [tests, setTests] = useState<Record<string, TestResult | { error: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState('');
  const origin = useSyncExternalStore(subscribeOrigin, getOrigin, getServerOrigin);
  const prefs = parsePrefs(useSyncExternalStore(subscribePrefs, prefsSnapshot, () => ''));
  const [mcpClient, setMcpClient] = useState<'claude' | 'codex' | 'cursor'>('claude');
  const [needsSignIn, setNeedsSignIn] = useState(false);

  function setPrefs(update: Prefs | ((current: Prefs) => Prefs)) {
    writePrefs(typeof update === 'function' ? update(prefs) : update);
  }

  async function detect() {
    const response = await fetch('/api/v1/ai/agents');
    if (response.status === 401) {
      setNeedsSignIn(true);
      setAgents([]);
      return;
    }
    const data = (await response.json()) as Detection;
    setNeedsSignIn(false);
    setAgents(data.agents);
    setRuntime(data.runtime);
  }

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/ai/agents')
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401) {
          setNeedsSignIn(true);
          setAgents([]);
          return;
        }
        const data = (await response.json()) as Detection;
        setNeedsSignIn(false);
        setAgents(data.agents);
        setRuntime(data.runtime);
      })
      .catch(() => {
        if (!cancelled) setAgents([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function test(id: AgentCliId) {
    setBusy(id);
    try {
      const response = await fetch('/api/v1/ai/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: id }),
      });
      const data = (await response.json()) as TestResult & { error?: { message?: string } };
      if (!response.ok) {
        setTests((prev) => ({
          ...prev,
          [id]: { error: data.message || data.error?.message || 'Test failed.' },
        }));
        return;
      }
      setTests((prev) => ({ ...prev, [id]: data }));
    } catch {
      setTests((prev) => ({ ...prev, [id]: { error: 'Could not reach the local agent.' } }));
    } finally {
      setBusy(null);
    }
  }

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      setCopied('failed:' + id);
    }
  }

  function moveFallback(id: AgentCliId, dir: -1 | 1) {
    setPrefs((prev) => {
      const next = [...prev.fallback];
      const index = next.indexOf(id);
      const swap = index + dir;
      if (index < 0 || swap < 0 || swap >= next.length) return prev;
      const current = next[index];
      next[index] = next[swap];
      next[swap] = current;
      return { ...prev, fallback: next };
    });
  }

  const note = runtimeNote(runtime);
  const mcp = useMemo(() => mcpSnippet(mcpClient, origin), [mcpClient, origin]);
  const noneInstalled = Boolean(agents && agents.every((agent) => !agent.installed));

  if (needsSignIn) {
    return (
      <div className="agents-page" data-agents-page="true">
        <LocalSignIn />
      </div>
    );
  }

  return (
    <div className="agents-page" data-agents-page="true" data-agent-runtime={runtime}>
      <header className="agents-hero">
        <p className="agents-kicker">Workspace</p>
        <h1>Agents & Integrations</h1>
        <p>
          Connect the agent CLI you already pay for. Open Publisher uses that login on this Mac.
          It never asks you to paste a key.
        </p>
      </header>

      <section className="agents-section">
        <div className="agents-toolbar">
          <h2>Your subscription</h2>
          <button type="button" data-agent-refresh="true" onClick={() => void detect()}>
            Detect again
          </button>
          {note && <small data-agent-runtime-note="true">{note}</small>}
        </div>
        {agents === null && (
          <p className="agents-empty" data-agent-loading="true">
            Detecting local CLIs.
          </p>
        )}
        {noneInstalled && (
          <p className="agents-empty" data-agent-empty="true">
            No agent CLI found. Install one command below, log in, then detect again.
          </p>
        )}
        <ul className="agents-cards">
          {(agents ?? []).map((agent) => {
            const pill = statusLabel(agent);
            const result = tests[agent.id];
            const command = !agent.installed ? agent.installCommand : agent.login === 'logged-out' ? agent.loginCommand : '';
            const commandKind = !agent.installed ? 'install' : 'login';
            return (
              <li
                key={agent.id}
                className="agent-card"
                data-agent-cli={agent.id}
                data-agent-installed={agent.installed ? 'true' : 'false'}
                data-agent-login={agent.login}
              >
                <div className="agent-card-head">
                  <strong>{agent.label}</strong>
                  <code>{agent.command}</code>
                  <span className={'agent-pill is-' + pill.kind}>{pill.text}</span>
                </div>
                <div className="agent-meta">
                  {agent.installed ? <span data-agent-version={agent.id}>{agent.version}</span> : <span>Not installed</span>}
                  {agent.installed && <span>{loginLabels[agent.login]}</span>}
                </div>
                {command && (
                  <div className="agent-command">
                    <div className="agent-command-row">
                      <code data-agent-command={agent.id} data-agent-command-kind={commandKind}>
                        {command}
                      </code>
                      <button
                        type="button"
                        data-agent-copy={agent.id}
                        onClick={() => void copy(command, agent.id + '-' + commandKind)}
                      >
                        Copy
                      </button>
                    </div>
                    {copied === agent.id + '-' + commandKind && <output>Copied</output>}
                    {copied === 'failed:' + agent.id + '-' + commandKind && (
                      <output>Could not copy. Select the command and copy it.</output>
                    )}
                  </div>
                )}
                {agent.installed && (
                  <div className="agent-command-row">
                    <button
                      type="button"
                      className="agents-primary"
                      data-agent-test={agent.id}
                      disabled={busy !== null}
                      onClick={() => void test(agent.id)}
                    >
                      {busy === agent.id ? 'Testing' : 'Test'}
                    </button>
                    {result && 'error' in result && (
                      <small className="agent-test-result is-fail" data-agent-test-result={agent.id}>
                        {result.error}
                      </small>
                    )}
                    {result && !('error' in result) && (
                      <small
                        className={'agent-test-result ' + (result.ok ? 'is-ok' : 'is-fail')}
                        data-agent-test-result={agent.id}
                        data-agent-latency={result.latencyMs}
                        data-agent-model={result.model || ''}
                      >
                        {result.ok
                          ? 'Ready in ' + result.latencyMs + ' ms · ' + (result.model || agent.label)
                          : result.message}
                      </small>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="agents-section">
        <h2>Default and fallback</h2>
        <p>
          Refine Auto uses the first logged-in CLI. Pick a specific CLI in the composer to override.
          This order is saved on this browser for cascade and chat when they ship.
        </p>
        <div className="agents-fallback">
          <label>
            Default
            <select
              value={prefs.defaultAgent}
              data-agent-default="true"
              onChange={(event) =>
                setPrefs((prev) => ({ ...prev, defaultAgent: event.target.value as Prefs['defaultAgent'] }))
              }
            >
              <option value="auto">Auto (first ready CLI)</option>
              {(agents ?? []).map((agent) => (
                <option key={agent.id} value={agent.id} disabled={!agent.installed}>
                  {agent.label}
                </option>
              ))}
            </select>
          </label>
          <ol data-agent-fallback="true">
            {prefs.fallback.map((id, index) => {
              const agent = (agents ?? []).find((item) => item.id === id);
              return (
                <li key={id} data-agent-fallback-item={id}>
                  <span>
                    {index + 1}. {agent?.label || id}
                  </span>
                  <button type="button" disabled={index === 0} onClick={() => moveFallback(id, -1)}>
                    Move up
                  </button>
                  <button
                    type="button"
                    disabled={index === prefs.fallback.length - 1}
                    onClick={() => moveFallback(id, 1)}
                  >
                    Move down
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section className="agents-section">
        <h2>What this agent powers</h2>
        <p>Turn off a ready feature to hide it from your own workflow later. Planned features stay off until they ship.</p>
        <ul className="agents-features">
          {AGENT_FEATURES.map((feature) => {
            const planned = feature.status === 'planned';
            const on = planned ? false : !!prefs.features[feature.id];
            return (
              <li key={feature.id} data-agent-feature={feature.id} data-agent-feature-status={feature.status}>
                <div className="agent-feature-row">
                  <strong>{feature.label}</strong>
                  {planned && <span className="agents-planned">Planned{'spec' in feature ? ' · ' + feature.spec : ''}</span>}
                  <label className="agents-switch">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={planned}
                      data-agent-feature-toggle={feature.id}
                      onChange={(event) =>
                        setPrefs((prev) => ({
                          ...prev,
                          features: { ...prev.features, [feature.id]: event.target.checked },
                        }))
                      }
                    />
                    {on ? 'On' : 'Off'}
                  </label>
                </div>
                <small>{feature.detail}</small>
                {'href' in feature && feature.href && !planned && <Link href={feature.href}>Open composer</Link>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="agents-section">
        <h2>Let your agent use Open Publisher</h2>
        <p>
          Same workspace through the CLI, the local API, or MCP. Replace values in angle brackets.
          Create a personal token in Settings. Planned wrappers stay labeled planned.
        </p>
        <ul className="agents-access">
          {AGENT_ACCESS.map((item) => (
            <li key={item.id} className="agents-access-card" data-agent-access={item.id} data-agent-access-status={item.status}>
              <div className="agent-feature-row">
                <strong>{item.label}</strong>
                {item.status === 'planned' && (
                  <span className="agents-planned">Planned{'spec' in item ? ' · ' + item.spec : ''}</span>
                )}
              </div>
              <small>{item.detail}</small>
              {item.id === 'cli' && item.status === 'ready' && (
                <>
                  <pre className="agents-snippet" data-agent-snippet="cli">
                    {cliSnippet()}
                  </pre>
                  <div className="agents-copy-row">
                    <output>{copied === 'cli' ? 'Copied' : ''}</output>
                    <button type="button" data-agent-copy-snippet="cli" onClick={() => void copy(cliSnippet(), 'cli')}>
                      Copy
                    </button>
                  </div>
                </>
              )}
              {item.id === 'api' && item.status === 'ready' && (
                <>
                  <pre className="agents-snippet" data-agent-snippet="api">
                    {apiSnippet(origin)}
                  </pre>
                  <div className="agents-copy-row">
                    <output>{copied === 'api' ? 'Copied' : ''}</output>
                    <button type="button" data-agent-copy-snippet="api" onClick={() => void copy(apiSnippet(origin), 'api')}>
                      Copy
                    </button>
                  </div>
                </>
              )}
              {item.id === 'mcp' && item.status === 'ready' && (
                <>
                  <div className="agents-tabs" role="tablist" aria-label="MCP client">
                    {(['claude', 'codex', 'cursor'] as const).map((client) => (
                      <button
                        key={client}
                        type="button"
                        role="tab"
                        aria-selected={mcpClient === client}
                        data-agent-mcp={client}
                        onClick={() => setMcpClient(client)}
                      >
                        {client === 'claude' ? 'Claude Code' : client === 'codex' ? 'Codex' : 'Cursor'}
                      </button>
                    ))}
                  </div>
                  <pre className="agents-snippet" data-agent-snippet="mcp" data-agent-mcp-client={mcpClient}>
                    {mcp}
                  </pre>
                  <div className="agents-copy-row">
                    <output>{copied === 'mcp' ? 'Copied' : ''}</output>
                    <button type="button" data-agent-copy-snippet="mcp" onClick={() => void copy(mcp, 'mcp')}>
                      Copy
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
