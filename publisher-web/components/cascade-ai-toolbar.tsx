'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Layers, Sparkles, X } from 'lucide-react';
import { abortWithReason, isCancelledError } from '../lib/abort';
import { refineActions, type ComposerAiSource } from '../lib/composer-ai';
import { channelCatalog } from '../lib/channels';

type Agent = { id: string; label: string; installed: boolean; login: string };
type Suggestion = { channelId: string; reason: string };
type Variant = { channelId: string; text: string; reason: string };
type ResponseData = {
  variants?: Variant[];
  suggestions?: Suggestion[];
  source?: ComposerAiSource;
  error?: { message?: string };
};

export const CASCADE_AI_EVENT = 'open-publisher:cascade-ai';
const nameOf = (id: string) => channelCatalog.find((c) => c.id === id)?.name ?? id;

export function CascadeAiToolbar(props: {
  original: string;
  channels: { id: string; format: string; current: string }[];
  family: string;
  brand?: string;
  disabled?: boolean;
  onAddChannels: (ids: string[]) => void;
  onApply: (versions: Record<string, string>) => void;
  children?: ReactNode;
}) {
  const { original, channels, family, brand, disabled } = props;
  const [mode, setMode] = useState<'suggest' | 'cascade' | null>(null);
  const [instruction, setInstruction] = useState('');
  const [fromCurrent, setFromCurrent] = useState(false);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agent, setAgent] = useState('auto');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ResponseData | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const agentsController = useRef<AbortController | null>(null);
  const snapshot = JSON.stringify({ original, channels });
  const latest = useRef(snapshot);
  const started = useRef('');
  const modeRef = useRef(mode);
  const disabledRef = useRef(disabled);
  useEffect(() => {
    latest.current = snapshot;
    modeRef.current = mode;
    disabledRef.current = disabled;
  });

  function close() {
    const active = controller.current;
    controller.current = null;
    abortWithReason(active, 'Cancelled');
    const activeAgents = agentsController.current;
    agentsController.current = null;
    abortWithReason(activeAgents, 'Cancelled');
    if (dialog.current?.open) dialog.current.close();
    setMode(null);
    setBusy(false);
    setResult(null);
    setError('');
  }

  async function suggest() {
    await request({ kind: 'suggest_channels', body: original, family });
  }

  async function request(action: Record<string, unknown>, selectedAgent = agent) {
    const previous = controller.current;
    const abort = new AbortController();
    controller.current = abort;
    abortWithReason(previous, 'Superseded');
    started.current = latest.current;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await fetch('/api/v1/ai/actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agent: selectedAgent, action }),
        signal: abort.signal,
      });
      const data = await response.json() as ResponseData;
      if (!response.ok) throw new Error(data.error?.message || 'The AI action failed.');
      if (abort.signal.aborted) return;
      setResult(data);
      setSelected((data.variants ?? data.suggestions ?? [])
        .map((v) => v.channelId)
        .filter((id) => action.kind !== 'suggest_channels' || !channels.some((c) => c.id === id)));
    } catch (e) {
      if (!isCancelledError(e, abort.signal)) {
        setError(e instanceof Error ? e.message : 'The AI action failed.');
      }
    } finally {
      if (controller.current === abort) controller.current = null;
      if (!abort.signal.aborted) setBusy(false);
    }
  }

  function open(next: 'suggest' | 'cascade') {
    if (disabledRef.current || modeRef.current) return;
    setMode(next);
    modeRef.current = next;
    setResult(null);
    setError('');
    setInstruction('');
    setFromCurrent(false);
    abortWithReason(agentsController.current, 'Superseded');
    const agentsAbort = new AbortController();
    agentsController.current = agentsAbort;
    void fetch('/api/v1/ai/actions', { signal: agentsAbort.signal })
      .then((r) => r.ok ? r.json() as Promise<{ agents: Agent[] }> : null)
      .then((d) => {
        if (agentsAbort.signal.aborted) return;
        const available = d?.agents.filter((a) => a.installed && a.login !== 'logged-out') ?? [];
        setAgents(available);
      })
      .catch((e) => {
        if (!isCancelledError(e, agentsAbort.signal)) setAgents([]);
      });
    if (next === 'suggest') {
      if (original.trim()) void suggest();
      else setError('Write the original post before asking for channel suggestions.');
    }
  }

  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; });
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail === 'suggest' || detail === 'cascade') openRef.current(detail);
    };
    window.addEventListener(CASCADE_AI_EVENT, listener);
    return () => window.removeEventListener(CASCADE_AI_EVENT, listener);
  }, []);
  useEffect(() => {
    if (mode && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [mode]);
  useEffect(() => () => {
    abortWithReason(controller.current, 'Unmounted');
    controller.current = null;
    abortWithReason(agentsController.current, 'Unmounted');
    agentsController.current = null;
  }, []);

  function adapt(text = instruction) {
    if (!channels.length) return;
    void request({
      kind: 'cascade',
      primaryChannelId: channels[0].id,
      body: original,
      targets: channels.map((c) => c.id),
      formats: Object.fromEntries(channels.map((c) => [c.id, c.format])),
      current: Object.fromEntries(channels.map((c) => [c.id, c.current])),
      fromCurrent,
      instruction: text.trim(),
      brand,
    });
  }

  const stale = result !== null && mode === 'cascade' && started.current !== snapshot;
  const toggle = (id: string) => setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  const suggestions = result?.suggestions?.filter((s) => !channels.some((c) => c.id === s.channelId));
  const applyCount = mode === 'suggest'
    ? (suggestions ?? []).filter((s) => selected.includes(s.channelId)).length
    : (result?.variants ?? []).filter((v) => selected.includes(v.channelId)).length;

  return (
    <>
      <div className="cascade-ai-toolbar" role="toolbar" aria-label="AI for all channels">
        <span className="cascade-ai-label"><Sparkles size={14} aria-hidden="true" /> AI</span>
        <button type="button" data-cascade-suggest disabled={disabled || !original.trim()} onClick={() => open('suggest')}>Suggest channels</button>
        <button type="button" data-cascade-adapt disabled={disabled || !original.trim() || !channels.length} onClick={() => open('cascade')}>
          <Layers size={14} aria-hidden="true" /> Adapt cascade
        </button>
        {props.children}
      </div>
      {mode && (
        <dialog ref={dialog} className={'refine-dialog' + (mode === 'cascade' ? ' cascade-ai-dialog' : '')}
          aria-label={mode === 'suggest' ? 'Suggest channels' : 'Adapt cascade'}
          onCancel={(e) => { e.preventDefault(); e.stopPropagation(); close(); }}
          onKeyDown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
          <div className="refine-head">
            <strong>{mode === 'suggest' ? 'Suggest channels' : 'Adapt cascade'}</strong>
            <button type="button" aria-label="Close" onClick={close}><X size={16} aria-hidden="true" /></button>
          </div>
          {busy ? <output className="refine-status">{mode === 'suggest' ? 'Finding fitting channels…' : 'Adapting for ' + channels.length + ' channels…'}</output>
            : result ? (
              <div className="refine-result">
                <small data-ai-source={result.source?.kind}>{result.source?.label}</small>
                {result.source?.note && <small>{result.source.note}</small>}
                {mode === 'suggest' && (
                  <div className="cascade-suggestions">
                    {suggestions?.length ? suggestions.map((s) => (
                      <label key={s.channelId} data-suggestion={s.channelId} aria-label={nameOf(s.channelId)}>
                        <input type="checkbox" checked={selected.includes(s.channelId)} onChange={() => toggle(s.channelId)} />
                        <span><strong>{nameOf(s.channelId)}</strong><small>{s.reason}</small></span>
                      </label>
                    )) : <p>No additional channels suggested.</p>}
                  </div>
                )}
                {mode === 'cascade' && result.variants?.map((v) => (
                  <section className="cascade-variant" key={v.channelId} data-variant={v.channelId}>
                    <label className="cascade-variant-title">
                      <input type="checkbox" checked={selected.includes(v.channelId)} onChange={() => toggle(v.channelId)} />
                      <strong>{nameOf(v.channelId)}</strong>
                    </label>
                    {v.reason && <small>{v.reason}</small>}
                    <div className="cascade-compare">
                      <div><small>Current</small><p>{channels.find((c) => c.id === v.channelId)?.current}</p></div>
                      <label>
                        Proposed
                        <textarea aria-label={'Proposed text for ' + nameOf(v.channelId)} rows={4} value={v.text}
                          onChange={(e) => setResult({ ...result, variants: result.variants!.map((item) => item.channelId === v.channelId ? { ...item, text: e.target.value } : item) })} />
                      </label>
                    </div>
                  </section>
                ))}
                {stale && <p className="refine-error" role="alert">The draft changed after this preview was generated. Go back and generate it again.</p>}
                <div className="refine-actions">
                  {mode === 'cascade' && <button type="button" onClick={() => setResult(null)}>Back</button>}
                  <button type="button" className="refine-primary"
                    disabled={disabled || stale || !applyCount || (mode === 'cascade' && result.variants?.some((v) => selected.includes(v.channelId) && !v.text.trim()))}
                    onClick={() => {
                      if (mode === 'suggest') {
                        props.onAddChannels((suggestions ?? []).filter((s) => selected.includes(s.channelId)).map((s) => s.channelId));
                      } else {
                        if (latest.current !== started.current) return;
                        props.onApply(Object.fromEntries((result.variants ?? []).filter((v) => selected.includes(v.channelId)).map((v) => [v.channelId, v.text])));
                      }
                      close();
                    }}>
                    {mode === 'suggest' ? 'Add selected channels' : 'Apply selected versions'} ({applyCount})
                  </button>
                </div>
              </div>
            ) : mode === 'cascade' ? (
              <div className="cascade-options">
                <p>Channels: {channels.map((c) => nameOf(c.id)).join(', ')}. The original post stays unchanged.</p>
                <label className="refine-agent">
                  <span>Start from</span>
                  <select value={fromCurrent ? 'current' : 'original'} onChange={(e) => setFromCurrent(e.target.value === 'current')}>
                    <option value="original">Original post</option>
                    <option value="current">Current text of each channel</option>
                  </select>
                </label>
                <label className="refine-agent">
                  <span>Agent</span>
                  <select value={agent} onChange={(e) => setAgent(e.target.value)}>
                    <option value="auto">Automatic</option>
                    {agents.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                  </select>
                </label>
                <form className="refine-search" onSubmit={(e) => { e.preventDefault(); adapt(); }}>
                  <input aria-label="Instruction for all channels" placeholder="Custom instruction for all channels..." value={instruction}
                    maxLength={2000} onChange={(e) => setInstruction(e.target.value)} />
                  <button type="submit" className="refine-primary">Generate</button>
                </form>
                <div className="refine-list">
                  {refineActions.map((a) => <button type="button" key={a.id} onClick={() => adapt(a.instruction)}>{a.label}</button>)}
                </div>
              </div>
            ) : null}
          {error && <p className="refine-error" role="alert">{error}</p>}
        </dialog>
      )}
    </>
  );
}
