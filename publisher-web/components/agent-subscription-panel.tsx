'use client';
import { useEffect, useState } from 'react';

type Agent = {
  id: 'claude' | 'codex' | 'gemini';
  label: string;
  command: string;
  installed: boolean;
  version: string | null;
  login: 'logged-in' | 'logged-out' | 'unknown';
  loginCheck: string;
};

const loginLabels = { 'logged-in': 'Logged in', 'logged-out': 'Not logged in', unknown: 'Login unknown' } as const;

export function AgentSubscriptionPanel() {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [runtime, setRuntime] = useState('');
  const [tests, setTests] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState(false);

  async function detect() {
    const response = await fetch('/api/v1/ai/agents');
    const data = (await response.json()) as { agents: Agent[]; runtime: string };
    setAgents(data.agents);
    setRuntime(data.runtime);
  }
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/ai/agents')
      .then((response) => response.json() as Promise<{ agents: Agent[]; runtime: string }>)
      .then((data) => {
        if (cancelled) return;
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

  async function test(id: Agent['id']) {
    setBusy(id);
    try {
      const response = await fetch('/api/v1/ai/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: id }),
      });
      const data = (await response.json()) as { ok: boolean; text: string; message: string };
      setTests((prev) => ({ ...prev, [id]: data.ok ? 'Test passed: ' + data.text.slice(0, 80) : 'Test failed: ' + data.message }));
    } catch {
      setTests((prev) => ({ ...prev, [id]: 'Test failed: could not reach the local bridge.' }));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="agent-subscription" data-agent-subscription="true">
      <div className="agent-subscription-head">
        <strong>Connect your agent subscription</strong>
        <small data-agent-runtime={runtime}>
          {runtime === 'bridge' ? 'Local bridge connected' : runtime === 'mock' ? 'Mock detection (tests)' : runtime ? 'Bridge not running: npm run agents:bridge' : ''}
        </small>
        <button type="button" data-agent-refresh="true" onClick={() => void detect()}>
          Detect again
        </button>
      </div>
      <p className="agent-subscription-note">
        Uses the agent CLI you already pay for (Claude Code, Codex CLI, Gemini CLI). Login state comes from each CLI status command. Credentials are never read.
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
            <button type="button" data-agent-test={a.id} disabled={!a.installed || busy !== null} onClick={() => void test(a.id)}>
              {busy === a.id ? 'Testing' : 'Test'}
            </button>
            {tests[a.id] && <small data-agent-test-result={a.id}>{tests[a.id]}</small>}
          </li>
        ))}
      </ul>
      <details className="agent-advanced" data-agent-advanced="true" open={advanced} onToggle={(e) => setAdvanced((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Advanced: bring your own API key</summary>
        <p>Gateway, OpenAI-compatible and Anthropic keys stay in the local environment and are used only when no agent subscription is connected.</p>
      </details>
    </div>
  );
}
