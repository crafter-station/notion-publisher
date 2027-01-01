'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Sparkles, WandSparkles, X } from 'lucide-react';
import { ToolButton } from './post-tools';
import { abortWithReason, isCancelledError } from '../lib/abort';
import { refineActions, type ComposerAiSource } from '../lib/composer-ai';

export function RefinePost({
  postIndex, current, channel, format, brand, disabled, blocked, icon, onApply,
}: {
  postIndex: number;
  current: string;
  channel: string;
  format?: string;
  brand?: string;
  disabled?: boolean;
  /** Icon mode: why Refine cannot run here (shown in the tooltip). */
  blocked?: string;
  /** #184: render as the sparkle button of the per-post toolbar. */
  icon?: boolean;
  onApply: (text: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const controller = useRef<AbortController | null>(null);
  const currentRef = useRef(current);
  useEffect(() => { currentRef.current = current; }, [current]);
  const [open, setOpen] = useState(false);
  const [agents, setAgents] = useState<{ id: string; label: string; installed: boolean; login: string }[] | null>(null);
  const [agent, setAgent] = useState('auto');
  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    void fetch('/api/v1/ai/actions', { signal: abort.signal })
      .then((r) => r.ok ? r.json() as Promise<{ agents: { id: string; label: string; installed: boolean; login: string }[] }> : null)
      .then((d) => { if (d && !abort.signal.aborted) setAgents(d.agents); })
      .catch(() => undefined);
    return () => abortWithReason(abort, 'Cancelled');
  }, [open]);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ text: string; original: string; source: ComposerAiSource } | null>(null);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  useEffect(() => () => {
    abortWithReason(controller.current, 'Unmounted');
    controller.current = null;
  }, []);

  function close() {
    const active = controller.current;
    controller.current = null;
    abortWithReason(active, 'Cancelled');
    if (dialog.current?.open) dialog.current.close();
    setOpen(false);
    setBusy('');
    setResult(null);
    setError('');
    trigger.current?.focus();
  }

  async function run(action: string, label: string) {
    if (busy) return;
    const original = current;
    const previous = controller.current;
    const abort = new AbortController();
    controller.current = abort;
    abortWithReason(previous, 'Superseded');
    setBusy(label);
    setError('');
    try {
      const instruction = action === 'custom' ? prompt.trim() : refineActions.find((a) => a.id === action)?.instruction;
      const response = await fetch('/api/v1/ai/actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agent, action: { kind: 'refine', current: original, channelId: channel, format, brand, instruction, preset: action } }),
        signal: abort.signal,
      });
      const data = await response.json() as { text?: string; source?: ComposerAiSource; error?: { message?: string } };
      if (!response.ok || typeof data.text !== 'string' || !data.source) {
        throw new Error(data.error?.message || 'Could not refine this post.');
      }
      if (!abort.signal.aborted) setResult({ text: data.text, original, source: data.source });
    } catch (e) {
      if (!isCancelledError(e, abort.signal)) setError(e instanceof Error ? e.message : 'Could not refine this post.');
    } finally {
      if (controller.current === abort) controller.current = null;
      if (!abort.signal.aborted) setBusy('');
    }
  }

  const query = prompt.trim().toLowerCase();
  const filtered = refineActions.filter((a) => a.label.toLowerCase().includes(query));
  const stale = result !== null && result.original !== current;

  return (
    <span className={icon ? 'refine-post refine-post-icon' : 'refine-post'}>
      {icon ? (
        <ToolButton tool="refine" label={'Refine post ' + (postIndex + 1) + ' with AI'} hint="Refine with AI"
          blocked={blocked || (current.trim() ? undefined : 'Write something first')}
          buttonRef={trigger} hasPopup="dialog" expanded={open} onClick={() => { setPrompt(''); setOpen(true); }}>
          <Sparkles size={13} aria-hidden="true" />
        </ToolButton>
      ) : (
        <button ref={trigger} type="button" className="refine-trigger" data-refine-trigger={postIndex}
          aria-label={'Refine post ' + (postIndex + 1)} aria-haspopup="dialog"
          title={current.trim() ? 'Refine' : 'Write something to refine this post'}
          disabled={disabled || !current.trim()} onClick={() => { setPrompt(''); setOpen(true); }}>
          <WandSparkles size={14} aria-hidden="true" /> Refine
        </button>
      )}
      {open && (
        <dialog ref={dialog} className="refine-dialog" aria-label={'Refine post ' + (postIndex + 1)}
          onCancel={(e) => { e.preventDefault(); e.stopPropagation(); close(); }}
          onKeyDown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
          <div className="refine-head">
            <strong>Refine · {channel}</strong>
            <button type="button" aria-label="Close Refine" onClick={close}><X size={16} aria-hidden="true" /></button>
          </div>
          {busy ? (
            <output className="refine-status">{busy}…</output>
          ) : result ? (
            <div className="refine-result">
              <small data-ai-source={result.source.kind}>{result.source.label}</small>
              {result.source.note && <small>{result.source.note}</small>}
              <label>
                Suggested text
                <textarea value={result.text} rows={7} onChange={(e) => setResult({ ...result, text: e.target.value })} />
              </label>
              {stale && <p role="alert">This post changed while Refine was open. Go back and try again.</p>}
              <div className="refine-actions">
                <button type="button" onClick={() => setResult(null)}>Back</button>
                <button type="button" className="refine-primary" disabled={stale || disabled || !result.text.trim()}
                  onClick={() => {
                    if (currentRef.current !== result.original) return;
                    onApply(result.text);
                    close();
                  }}>Apply</button>
              </div>
            </div>
          ) : (
            <>
              <form className="refine-search" onSubmit={(e) => {
                e.preventDefault();
                if (prompt.trim()) void run('custom', 'Custom prompt');
              }}>
                <input aria-label="Search or type a custom prompt" placeholder="Search or type a custom prompt..."
                  value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)} />
                {prompt.trim() && <button type="submit" className="refine-primary">Send</button>}
              </form>
              {agents && (
                agents.some((a) => a.installed && a.login !== 'logged-out') ? (
                  <label className="refine-agent">
                    <span>Agent</span>
                    <select value={agent} onChange={(e) => setAgent(e.target.value)}>
                      <option value="auto">Automatic ({agents.filter((a) => a.installed && a.login !== 'logged-out').sort((a, b) => Number(b.login === 'logged-in') - Number(a.login === 'logged-in'))[0]?.label})</option>
                      {agents.filter((a) => a.installed && a.login !== 'logged-out').map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                    </select>
                  </label>
                ) : (
                  <p className="refine-fallback">No logged-in agent. Refine will use the deterministic fallback. <Link href="/onboarding">Set up an agent</Link></p>
                )
              )}
              <div className="refine-list">
                {filtered.map((a) => (
                  <button type="button" key={a.id} data-refine-action={a.id} onClick={() => void run(a.id, a.label)}>{a.label}</button>
                ))}
              </div>
            </>
          )}
          {error && <p className="refine-error" role="alert">{error}</p>}
        </dialog>
      )}
    </span>
  );
}
