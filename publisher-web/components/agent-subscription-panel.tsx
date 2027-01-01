'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { AgentCliId, AgentCliStatus } from '../lib/agent-cli-catalog';
import { abortWithReason, isCancelledError } from '../lib/abort';

const loginLabels = { 'logged-in': 'Logged in', 'logged-out': 'Not logged in', unknown: 'Login unknown' } as const;

export function AgentSubscriptionPanel({
  chosenAgent = null,
  onChooseAgent,
  onDetected,
}: {
  chosenAgent?: AgentCliId | null;
  onChooseAgent?: (id: AgentCliId) => void;
  onDetected?: (agents: AgentCliStatus[], runtime: string) => void;
} = {}) {
  const [agents, setAgents] = useState<AgentCliStatus[] | null>(null);
  const [runtime, setRuntime] = useState('');
  const [tests, setTests] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function detect() {
    const response = await fetch('/api/v1/ai/agents', { cache: 'no-store' });
    const data = (await response.json()) as { agents: AgentCliStatus[]; runtime: string };
    setAgents(data.agents);
    setRuntime(data.runtime);
    onDetected?.(data.agents, data.runtime);
  }
  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/v1/ai/agents', { cache: 'no-store', signal: abort.signal })
      .then((response) => response.json() as Promise<{ agents: AgentCliStatus[]; runtime: string }>)
      .then((data) => {
        if (abort.signal.aborted) return;
        setAgents(data.agents);
        setRuntime(data.runtime);
        onDetected?.(data.agents, data.runtime);
      })
      .catch((err) => {
        if (!isCancelledError(err, abort.signal)) setAgents([]);
      });
    return () => abortWithReason(abort, 'unmount');
  }, [onDetected]);

  async function test(id: AgentCliId) {
    setBusy(id);
    try {
      const response = await fetch('/api/v1/ai/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: id }),
      });
      const data = (await response.json()) as { ok: boolean; text: string; message: string; latencyMs?: number; model?: string | null };
      setTests((prev) => ({
        ...prev,
        [id]: data.ok
          ? 'Ready in ' + (data.latencyMs ?? 0) + ' ms · ' + (data.model || data.text.slice(0, 40))
          : data.message,
      }));
    } catch {
      setTests((prev) => ({ ...prev, [id]: 'Could not reach the local agent.' }));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="agent-subscription" data-agent-subscription="true">
      <div className="agent-subscription-head">
        <strong>Connect your agent subscription</strong>
        <small data-agent-runtime={runtime}>
          {runtime === 'bridge' ? 'Local bridge connected' : runtime === 'unavailable' ? 'npm run agents:bridge' : ''}
        </small>
        <button type="button" data-agent-refresh="true" onClick={() => void detect()}>
          Detect again
        </button>
      </div>
      <p className="agent-subscription-note">
        Uses the agent CLI you already pay for (Claude Code, Codex CLI, Gemini CLI). Credentials are never read.
      </p>
      <ul className="agent-subscription-list">
        {(agents ?? []).map((a) => (
          <li key={a.id} data-agent-cli={a.id} data-agent-installed={a.installed ? 'true' : 'false'} data-agent-login={a.login}>
            <span className="agent-name">{a.label}</span>
            <code>{a.command}</code>
            <span>{a.installed ? a.version : 'Not installed'}</span>
            <span className={'agent-login is-' + a.login} title={a.loginCheck}>
              {a.installed ? loginLabels[a.login] : ''}
            </span>
            {onChooseAgent && (
              <button
                type="button"
                className={'onboarding-test' + (chosenAgent === a.id ? ' is-chosen' : '')}
                data-agent-choose={a.id}
                aria-pressed={chosenAgent === a.id}
                onClick={() => onChooseAgent(a.id)}
              >
                {chosenAgent === a.id ? 'Selected' : 'Choose'}
              </button>
            )}
            <button type="button" data-agent-test={a.id} disabled={!a.installed || busy !== null} onClick={() => void test(a.id)}>
              {busy === a.id ? 'Testing' : 'Test'}
            </button>
            {tests[a.id] && <small data-agent-test-result={a.id}>{tests[a.id]}</small>}
          </li>
        ))}
      </ul>
      <p className="agent-subscription-note">
        <Link href="/agents">Open Agents & Integrations</Link> for install commands, fallback order, and MCP config.
      </p>
    </div>
  );
}
