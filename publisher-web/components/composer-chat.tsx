'use client';
import { useEffect, useRef, useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import { CascadeAiToolbar } from './cascade-ai-toolbar';
import type { ComposerAiSource } from '../lib/composer-ai';
import { isCancelledError } from '../lib/abort';
import { channelCatalog } from '../lib/channels';

type Message = { role: 'user' | 'assistant'; content: string; source?: string; createdAt: string };
export const COMPOSER_CHAT_EVENT = 'open-publisher:composer-chat';

type ToolbarProps = Parameters<typeof CascadeAiToolbar>[0];

export function ComposerAssistant({
  draftId, title, activeChannel, activeText, onApplyOriginal, disabled, ...toolbar
}: ToolbarProps & {
  draftId: string | null;
  title: string;
  activeChannel: string | null;
  activeText: string;
  onApplyOriginal: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [agents, setAgents] = useState<{ id: string; label: string }[]>([]);
  const [agent, setAgent] = useState('auto');
  const controller = useRef<AbortController | null>(null);
  const loaded = useRef(false);
  const latest = useRef<Message[]>([]);
  const queue = useRef(Promise.resolve());
  const end = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const firstLoad = useRef(true);

  useEffect(() => {
    const listener = () => { if (!disabled) setOpen(true); };
    window.addEventListener(COMPOSER_CHAT_EVENT, listener);
    return () => window.removeEventListener(COMPOSER_CHAT_EVENT, listener);
  }, [disabled]);
  useEffect(() => () => controller.current?.abort(), []);

  // Load when the panel is first needed. Keyed per draft session by the composer.
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const abort = new AbortController();
    fetch('/api/v1/ai/actions', { signal: abort.signal })
      .then((r) => r.ok ? r.json() as Promise<{ agents: { id: string; label: string; installed: boolean; login: string }[] }> : null)
      .then((d) => setAgents(d?.agents.filter((a) => a.installed && a.login !== 'logged-out') ?? []))
      .catch(() => undefined);
    return () => abort.abort();
  }, [open]);

  useEffect(() => {
    if (!draftId || !firstLoad.current) return;
    if (!open && !loaded.current) return;
    firstLoad.current = false;
    const abort = { cancelled: false };
    setLoading(true);
    fetch('/api/v1/ai/chats?draftId=' + encodeURIComponent(draftId))
      .then(async (r) => {
        const d = await r.json() as { messages?: Message[]; error?: { message?: string } };
        if (!r.ok) throw new Error(d.error?.message || 'Could not load this conversation.');
        if (!abort.cancelled) {
          latest.current = d.messages ?? [];
          setMessages(latest.current);
          loaded.current = true;
        }
      })
      .catch((e) => { if (!abort.cancelled) { firstLoad.current = true; setError(e instanceof Error ? e.message : 'Could not load this conversation.'); } })
      .finally(() => { if (!abort.cancelled) setLoading(false); });
    return () => {
      abort.cancelled = true;
      if (!loaded.current) firstLoad.current = true;
      setLoading(false);
    };
  }, [draftId, open]);

  function persist(id: string | null, next: Message[]) {
    if (!id) return;
    queue.current = queue.current.then(async () => {
      try {
        const r = await fetch('/api/v1/ai/chats', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ draftId: id, messages: next }),
        });
        if (!r.ok) throw new Error();
      } catch {
        setError('The conversation could not be saved. Keep this draft open and try again.');
      }
    });
  }

  const previousDraft = useRef(draftId);
  useEffect(() => {
    if (!previousDraft.current && draftId && latest.current.length) {
      firstLoad.current = false;
      loaded.current = true;
      persist(draftId, latest.current);
    }
    previousDraft.current = draftId;
  }, [draftId]);

  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy]);

  const draftRef = useRef(draftId);
  useEffect(() => { draftRef.current = draftId; }, [draftId]);

  function update(next: Message[]) {
    latest.current = next;
    setMessages(next);
  }

  async function send() {
    const content = input.trim();
    if (!content || busy || loading || disabled) return;
    const next: Message[] = [...latest.current, { role: 'user' as const, content, createdAt: new Date().toISOString() }].slice(-38);
    while (next.length > 1 && next[0].role !== 'user') next.shift();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError('');
    setNotice('');
    const before = latest.current;
    update(next);
    try {
      const response = await fetch('/api/v1/ai/actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          agent,
          action: {
            kind: 'chat',
            messages: next.map(({ role, content: text }) => ({ role, content: text })),
            applyTo: activeChannel ? { channelId: activeChannel } : 'original',
            title,
            original: toolbar.original,
            current: activeText,
            channelId: activeChannel ?? '',
            channels: toolbar.channels.map((c) => c.id),
            brand: toolbar.brand,
          },
        }),
        signal: abort.signal,
      });
      const data = await response.json() as { text?: string; source?: ComposerAiSource; error?: { message?: string } };
      if (!response.ok || typeof data.text !== 'string' || !data.source) throw new Error(data.error?.message || 'Could not get a reply.');
      if (abort.signal.aborted) return;
      const reply: Message[] = [...next, {
        role: 'assistant',
        content: data.text,
        source: data.source.label + (data.source.note ? '. ' + data.source.note : ''),
        createdAt: new Date().toISOString(),
      }];
      update(reply);
      setInput('');
      persist(draftRef.current, reply);
    } catch (e) {
      if (!isCancelledError(e, abort.signal)) {
        update(before);
        setError(e instanceof Error ? e.message : 'Could not get a reply.');
      }
    } finally {
      if (!isCancelledError(undefined, abort.signal)) setBusy(false);
    }
  }

  function clear() {
    controller.current?.abort();
    setBusy(false);
    update([]);
    setError('');
    setNotice('');
    persist(draftRef.current, []);
  }

  const channelName = activeChannel ? channelCatalog.find((c) => c.id === activeChannel)?.name ?? activeChannel : null;

  return (
    <>
      <CascadeAiToolbar {...toolbar} disabled={disabled}>
        <button type="button" data-composer-chat aria-expanded={open} disabled={disabled} onClick={() => setOpen((v) => !v)}>
          <MessageSquare size={14} aria-hidden="true" /> Chat
        </button>
      </CascadeAiToolbar>
      {open && (
        <aside className="composer-chat" aria-label="Draft chat">
          <div className="composer-chat-head">
            <div><strong>Draft chat</strong><small>{title || 'Untitled draft'} · {channelName ?? 'Original'}</small></div>
            <button type="button" onClick={clear} disabled={loading || (!messages.length && !busy)}>Clear chat</button>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)}><X size={16} aria-hidden="true" /></button>
          </div>
          <div className="composer-chat-messages" aria-live="polite">
            {loading && <p className="composer-chat-empty">Loading conversation…</p>}
            {!loading && !messages.length && <p className="composer-chat-empty">Ask for a new draft, a shorter version, or feedback. Nothing changes until you apply a reply.</p>}
            {messages.map((m, i) => (
              <div key={i} className={'composer-chat-message ' + m.role} data-chat-message={m.role}>
                {m.role === 'assistant' && m.source && <small>{m.source}</small>}
                <p>{m.content}</p>
                {m.role === 'assistant' && m.content.trim() && (
                  <div className="composer-chat-apply">
                    <button type="button" disabled={disabled || busy} onClick={() => { onApplyOriginal(m.content); setNotice('Applied to original.'); }}>Apply to original</button>
                    {activeChannel && <button type="button" disabled={disabled || busy} onClick={() => { toolbar.onApply({ [activeChannel]: m.content }); setNotice('Applied to ' + channelName + '.'); }}>Apply to {channelName}</button>}
                  </div>
                )}
              </div>
            ))}
            {busy && <p className="composer-chat-empty">Writing a reply…</p>}
            <div ref={end} />
          </div>
          {notice && <output className="composer-chat-notice">{notice}</output>}
          {error && <p className="refine-error composer-chat-notice" role="alert">{error}</p>}
          <form className="composer-chat-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <textarea ref={inputRef} aria-label="Message about this draft" placeholder="Ask about this draft..." rows={3} maxLength={2000}
              value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send();
                }
              }} />
            <div>
              <select aria-label="Chat agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
                <option value="auto">Automatic</option>
                {agents.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
              <button type="submit" className="refine-primary" disabled={busy || loading || disabled || !input.trim()}>Send</button>
            </div>
          </form>
      </aside>
      )}
    </>
  );
}
