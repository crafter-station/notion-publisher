'use client';

import { useEffect, useState } from 'react';
import { request } from './dispatch-ui';

type ProviderInfo = { id: string; label: string; envName: string | null; configured: boolean; kind: string };
type Status = { active: ProviderInfo; providers: ProviderInfo[]; fallbackLabel: string | null };
type TestResult = { ok: boolean; provider: ProviderInfo; message: string; externalCallsMade: number };

export function AiProviderHealth() {
  const [status, setStatus] = useState<Status | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    request<Status>('ai/health')
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function test() {
    setBusy(true);
    try {
      setResult(await request<TestResult>('ai/health', 'POST', {}));
    } catch {
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ai-provider-health" data-ai-provider-health="true">
      <div className="ai-provider-health-row">
        <span>
          Active:{' '}
          <strong data-ai-active-provider={status?.active.id ?? 'checking'}>
            {status ? status.active.label : 'Checking'}
          </strong>
        </span>
        <button type="button" data-ai-provider-test="true" onClick={() => void test()} disabled={busy}>
          {busy ? 'Testing' : 'Test'}
        </button>
      </div>
      <ul className="ai-provider-health-list">
        {(status?.providers ?? []).map((p) => (
          <li key={p.id} data-ai-provider-status={p.id} data-configured={p.configured ? 'true' : 'false'}>
            <span>{p.label}</span>
            <small>{p.envName}</small>
            <span className={'onboarding-status' + (p.configured ? '' : ' is-gap')}>
              {p.configured ? 'Key found in local env' : 'Key not set'}
            </span>
          </li>
        ))}
      </ul>
      {status?.fallbackLabel && <p className="onboarding-footnote" data-ai-fallback="true">{status.fallbackLabel}</p>}
      {result && (
        <output className="ai-provider-health-result" data-ai-provider-test-result={result.ok ? 'ok' : 'failed'}>
          {result.message}
        </output>
      )}
    </div>
  );
}
