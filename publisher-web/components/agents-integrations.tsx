'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { LocalSignIn } from './local-sign-in';
import {
  AGENT_FEATURES,
  AGENT_IDS,
  type AgentCliId,
  type AgentCliStatus,
} from '../lib/agent-cli-catalog';
import { abortWithReason, isCancelledError } from '../lib/abort';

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
const PREFS_EVENT = 'op-agent-prefs-change';

function defaultPrefs(): Prefs {
  return {
    defaultAgent: 'auto',
    fallback: [...AGENT_IDS],
    features: { refine: true, cascade: false, chat: false, suggest: false },
  };
}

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
    default:
      return '';
  }
}

export function AgentsIntegrations() {
  const [agents, setAgents] = useState<AgentCliStatus[] | null>(null);
  const [runtime, setRuntime] = useState('');
  const [tests, setTests] = useState<Record<string, TestResult | { error: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [copied, setCopied] = useState('');
  const prefs = parsePrefs(useSyncExternalStore(subscribePrefs, prefsSnapshot, () => ''));
  const [needsSignIn, setNeedsSignIn] = useState(false);

  function setPrefs(update: Prefs | ((current: Prefs) => Prefs)) {
    writePrefs(typeof update === 'function' ? update(prefs) : update);
  }

  async function detect() {
    setDetecting(true);
    try {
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
    } finally {
      setDetecting(false);
    }
  }

  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/v1/ai/agents', { signal: abort.signal })
      .then(async (response) => {
        if (abort.signal.aborted) return;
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
      .catch((err) => {
        if (!isCancelledError(err, abort.signal)) setAgents([]);
      });
    return () => abortWithReason(abort, 'unmount');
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
  const noneInstalled = Boolean(agents && agents.every((agent) => !agent.installed));
  const readyCount = (agents ?? []).filter((agent) => agent.installed && agent.login === 'logged-in').length;
  const loginCount = (agents ?? []).filter((agent) => agent.installed && agent.login !== 'logged-in').length;
  const missingCount = (agents ?? []).filter((agent) => !agent.installed).length;
  const autoReady = (agents ?? []).find((agent) => agent.installed && agent.login === 'logged-in');
  const defaultId = prefs.defaultAgent === 'auto' ? autoReady?.id : prefs.defaultAgent;

  if (needsSignIn) {
    return (
      <div className="op op-page op-studio op-ia-page op-agents-studio" data-agents-page="true">
        <LocalSignIn />
      </div>
    );
  }

  return (
    <section
      className="op op-page op-studio op-ia-page op-agents-studio"
      data-agents-page="true"
      data-agent-runtime={runtime}
      aria-label="AI CLIs and subscriptions"
    >
      <header className="op-heading op-ia-header">
        <div>
          <span className="op-kicker">AI subscriptions</span>
          <h1>Agents</h1>
          <p>
            Use the Claude Code, Codex, or Gemini CLI subscription you already pay for on this Mac without pasting API
            keys.
          </p>
        </div>
        <button
          type="button"
          className="op-primary"
          data-agent-refresh="true"
          disabled={detecting}
          onClick={() => void detect()}
        >
          <RefreshCw size={14} className={detecting ? 'op-spin' : ''} aria-hidden="true" />
          {detecting ? 'Detecting…' : 'Detect CLIs'}
        </button>
      </header>

      <div className="op-agents-summary-bar">
        <div className="op-agents-counts" aria-label="CLI status counts">
          <span>
            {agents ? readyCount : 0}
            <small>Ready</small>
          </span>
          <span>
            {agents ? loginCount : 0}
            <small>Need login</small>
          </span>
          <span>
            {agents ? missingCount : 0}
            <small>Missing</small>
          </span>
        </div>

        <div className="op-agents-lead">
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
          <ol data-agent-fallback="true" aria-label="Fallback order">
            {prefs.fallback.map((id, index) => {
              const agent = (agents ?? []).find((item) => item.id === id);
              return (
                <li key={id} data-agent-fallback-item={id}>
                  <span>
                    {index + 1} {agent?.label || id}
                  </span>
                  <button
                    type="button"
                    aria-label={'Move ' + (agent?.label || id) + ' up'}
                    disabled={index === 0}
                    onClick={() => moveFallback(id, -1)}
                  >
                    <ChevronUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={'Move ' + (agent?.label || id) + ' down'}
                    disabled={index === prefs.fallback.length - 1}
                    onClick={() => moveFallback(id, 1)}
                  >
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
          {note && <small data-agent-runtime-note="true">{note}</small>}
        </div>
      </div>

      {agents === null && (
        <p className="op-agents-empty" data-agent-loading="true">
          Detecting local CLIs.
        </p>
      )}
      {noneInstalled && (
        <p className="op-agents-empty" data-agent-empty="true">
          No agent CLI found. Copy an install command, log in, then detect again.
        </p>
      )}

      <ul className="op-agents-cards">
        {(agents ?? []).map((agent) => {
          const pill = statusLabel(agent);
          const result = tests[agent.id];
          const command = !agent.installed ? agent.installCommand : agent.login === 'logged-out' ? agent.loginCommand : '';
          const commandKind = !agent.installed ? 'install' : 'login';
          const isDefault = defaultId === agent.id;
          return (
            <li
              key={agent.id}
              className={'op-agent-card' + (isDefault ? ' is-default' : '')}
              data-agent-cli={agent.id}
              data-agent-installed={agent.installed ? 'true' : 'false'}
              data-agent-login={agent.login}
            >
              <div className="op-agent-card-title">
                <strong>{agent.label}</strong>
                <em data-status={pill.kind}>{pill.text}</em>
              </div>
              <p>
                <code>{agent.command}</code>
                {agent.installed ? (
                  <span data-agent-version={agent.id}>{agent.version}</span>
                ) : (
                  <span>Not installed</span>
                )}
                {isDefault && <span>Default</span>}
              </p>
              {command && (
                <div className="op-agent-command">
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
                  {copied === agent.id + '-' + commandKind && <output>Copied</output>}
                  {copied === 'failed:' + agent.id + '-' + commandKind && (
                    <output>Could not copy. Select the command and copy it.</output>
                  )}
                </div>
              )}
              {agent.installed && (
                <div className="op-agent-test">
                  <button
                    type="button"
                    data-agent-test={agent.id}
                    disabled={busy !== null}
                    onClick={() => void test(agent.id)}
                  >
                    {busy === agent.id ? 'Testing' : 'Test'}
                  </button>
                  {result && 'error' in result && (
                    <small className="is-fail" data-agent-test-result={agent.id}>
                      {result.error}
                    </small>
                  )}
                  {result && !('error' in result) && (
                    <small
                      className={result.ok ? 'is-ok' : 'is-fail'}
                      data-agent-test-result={agent.id}
                      data-agent-latency={result.latencyMs}
                      data-agent-model={result.model || ''}
                    >
                      {result.ok
                        ? result.latencyMs + ' ms · ' + (result.model || agent.label)
                        : result.message}
                    </small>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <section className="op-agents-secondary">
        <h2>What this agent powers</h2>
        <p>Refine is ready in the composer. Planned features stay off until they ship.</p>
        <ul className="op-agents-features">
          {AGENT_FEATURES.map((feature) => {
            const planned = feature.status === 'planned';
            const on = planned ? false : !!prefs.features[feature.id];
            return (
              <li key={feature.id} data-agent-feature={feature.id} data-agent-feature-status={feature.status}>
                <div>
                  <strong>{feature.label}</strong>
                  {planned && (
                    <span className="op-agents-planned">
                      Planned{'spec' in feature ? ' · ' + feature.spec : ''}
                    </span>
                  )}
                  {'href' in feature && feature.href && !planned && (
                    <Link href={feature.href} className="op-inline-link">
                      Open composer
                    </Link>
                  )}
                </div>
                <small>{feature.detail}</small>
                <label>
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
              </li>
            );
          })}
        </ul>
      </section>
    </section>
  );
}
