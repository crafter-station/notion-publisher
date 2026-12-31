'use client';
import { useState } from 'react';
import { quoraAnswerText } from '../lib/quora-answer';

// Run 23: Quora copy-ready handoff.
// Shows the Quora-formatted answer, copies it, opens Quora, and logs the
// handoff in the queue as a manual preview item. Nothing is posted.
export function QuoraHandoff({
  title,
  body,
  getDraftId,
}: {
  title: string;
  body: string;
  getDraftId: () => Promise<string | null>;
}) {
  const answer = quoraAnswerText(title, body);
  const [copied, setCopied] = useState(false);
  const [logged, setLogged] = useState<{ runId: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(answer);
    } catch {
      setError('Clipboard unavailable. Select the answer text and copy it manually.');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  async function logHandoff() {
    setBusy(true);
    setError('');
    try {
      const draftId = await getDraftId();
      if (!draftId) throw new Error('Save the draft first.');
      const res = await fetch('/api/v1/drafts/' + draftId + '/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channels: ['Quora'], dedupPolicy: 'warn' }),
      });
      const data = (await res.json()) as { run?: { id: string }; error?: { message?: string } };
      if (!res.ok || !data.run) throw new Error(data.error?.message || 'Could not log the handoff.');
      setLogged({ runId: data.run.id });
      window.dispatchEvent(new Event('queue-changed'));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="quora-handoff" data-quora-handoff="true" aria-label="Quora copy-ready handoff">
      <header>
        <strong>Quora · Copy-ready handoff</strong>
        <small>Quora has no publishing API. Copy the answer, post it on Quora yourself, then log the handoff.</small>
      </header>
      <pre className="quora-handoff-text" data-quora-answer="true">{answer || 'Write your answer to see the Quora text.'}</pre>
      <div className="quora-handoff-actions">
        <button type="button" data-quora-copy="true" onClick={() => void copyAnswer()} disabled={!answer}>
          {copied ? 'Copied' : 'Copy answer'}
        </button>
        <a href="https://www.quora.com/" target="_blank" rel="noreferrer" data-quora-open="true">
          Open Quora
        </a>
        <button type="button" data-quora-log="true" onClick={() => void logHandoff()} disabled={busy || !answer}>
          {busy ? 'Logging…' : 'Log manual handoff'}
        </button>
      </div>
      {logged && (
        <output data-quora-logged="true">
          Manual handoff logged in the queue.{' '}
          <a href={'/queue#run-' + logged.runId}>View in queue</a>
        </output>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
