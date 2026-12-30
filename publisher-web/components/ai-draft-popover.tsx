'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X } from 'lucide-react';
import { request } from './dispatch-ui';
import type { ContentTypeId } from '../lib/content-types';

type AiInputs = { topic: string; angle: string; links: string; tone: string; audience: string; cta: string };
type ProviderInfo = { id: string; label: string; kind: 'ai' | 'mock' | 'local' };
type DraftResponse = { text: string; provider: ProviderInfo };
type ExpandResponse = { proposals: { channelId: string; channelName: string; variant: string }[]; provider: ProviderInfo };
type SavedConfig = { name: string; inputs: AiInputs };

const EMPTY: AiInputs = { topic: '', angle: '', links: '', tone: '', audience: '', cta: '' };
const FIELDS: { key: keyof AiInputs; label: string; placeholder: string }[] = [
  { key: 'topic', label: 'Topic', placeholder: 'What is the post about' },
  { key: 'angle', label: 'Angle', placeholder: 'The point of view or hook' },
  { key: 'links', label: 'Links', placeholder: 'https://' },
  { key: 'tone', label: 'Tone', placeholder: 'Direct, playful, technical' },
  { key: 'audience', label: 'Audience', placeholder: 'Who should read it' },
  { key: 'cta', label: 'CTA', placeholder: 'What should readers do' },
];
const STORAGE_KEY = 'op.ai-draft-configs';

function loadConfigs(): SavedConfig[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedConfig[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AiDraftPopover({
  postIndex,
  current,
  channel,
  title,
  contentType,
  disabled,
  onApply,
  onExpand,
}: {
  postIndex: number;
  current: string;
  channel: string;
  title: string;
  contentType: ContentTypeId;
  disabled?: boolean;
  onApply: (text: string) => void;
  onExpand: (channelId: string, variant: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [inputs, setInputs] = useState<AiInputs>(EMPTY);
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [provider, setProvider] = useState<ProviderInfo | null>(null);
  const [generated, setGenerated] = useState(false);
  const [variants, setVariants] = useState<ExpandResponse['proposals']>([]);
  const [configs, setConfigs] = useState<SavedConfig[]>([]);
  const [configName, setConfigName] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    request<{ active: ProviderInfo }>('ai/health')
      .then((data) => setProvider(data.active))
      .catch(() => undefined);
    const close = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (root.current?.contains(event.target) || popover.current?.contains(event.target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const place = () => {
      const rect = root.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 320;
      const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16));
      const height = popover.current?.offsetHeight ?? 420;
      const below = rect.bottom + 8;
      const top = below + height <= window.innerHeight - 16 ? below : Math.max(16, rect.top - 8 - height);
      setPos({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !pos || !popover.current || !root.current) return;
    const rect = root.current.getBoundingClientRect();
    const height = popover.current.offsetHeight;
    const below = rect.bottom + 8;
    const top = below + height <= window.innerHeight - 16 ? below : Math.max(16, rect.top - 8 - height);
    if (Math.abs(top - pos.top) > 1) setPos({ top, left: pos.left });
  }, [open, pos]);

  async function run(mode: 'generate' | 'iterate') {
    setBusy(mode);
    setError('');
    try {
      const data = await request<DraftResponse>('ai/draft', 'POST', { mode, inputs, current, instruction, channel });
      onApply(data.text);
      setProvider(data.provider);
      setGenerated(true);
      setVariants([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate.');
    } finally {
      setBusy(null);
    }
  }

  async function expand() {
    setBusy('expand');
    setError('');
    try {
      const data = await request<ExpandResponse>('ai/expand', 'POST', { title, body: current, contentType });
      setVariants(data.proposals);
      setProvider(data.provider);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not expand.');
    } finally {
      setBusy(null);
    }
  }

  function saveConfig() {
    const name = configName.trim();
    if (!name) return;
    const next = [...configs.filter((c) => c.name !== name), { name, inputs }];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setConfigs(next);
    setConfigName('');
  }

  const providerLabel = provider
    ? provider.kind === 'local'
      ? 'Local deterministic adapter (no AI key)'
      : provider.label
    : 'Checking provider';

  return (
    <div className="ai-draft" ref={root} data-ai-draft={postIndex}>
      <button
        type="button"
        className="ai-draft-trigger"
        data-ai-draft-trigger={postIndex}
        aria-label={'AI first draft for post ' + (postIndex + 1)}
        aria-expanded={open}
        title="AI first draft"
        disabled={disabled}
        onClick={() => {
          if (!open) setConfigs(loadConfigs());
          setOpen((v) => !v);
        }}
      >
        <Sparkles size={14} aria-hidden="true" />
      </button>
      {open && pos && createPortal(
        <div ref={popover} style={{ top: pos.top, left: pos.left }} className="ai-draft-popover" data-ai-draft-popover={postIndex} aria-label="AI first draft">
          <header className="ai-draft-head">
            <strong>AI first draft</strong>
            <small data-ai-draft-provider={provider?.id ?? 'checking'}>{providerLabel}</small>
            <button type="button" className="ai-draft-close" aria-label="Close AI first draft" onClick={() => setOpen(false)}>
              <X size={14} aria-hidden="true" />
            </button>
          </header>
          {configs.length > 0 && (
            <label className="ai-draft-saved">
              <span>Saved config</span>
              <select
                data-ai-draft-config-load="true"
                defaultValue=""
                onChange={(event) => {
                  const found = configs.find((c) => c.name === event.target.value);
                  if (found) setInputs(found.inputs);
                }}
              >
                <option value="">Choose</option>
                {configs.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </label>
          )}
          <div className="ai-draft-fields">
            {FIELDS.map((field) => (
              <label key={field.key}>
                <span>{field.label}</span>
                <input
                  data-ai-draft-field={field.key}
                  value={inputs[field.key]}
                  placeholder={field.placeholder}
                  onChange={(event) => setInputs({ ...inputs, [field.key]: event.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="ai-draft-save">
            <input
              aria-label="Config name"
              placeholder="Save inputs as"
              data-ai-draft-config-name="true"
              value={configName}
              onChange={(event) => setConfigName(event.target.value)}
            />
            <button type="button" data-ai-draft-config-save="true" onClick={saveConfig} disabled={!configName.trim()}>
              Save config
            </button>
          </div>
          {(generated || current.trim()) && (
            <input
              aria-label="Iteration instruction"
              placeholder="Instruction for Iterate, e.g. shorter"
              data-ai-draft-instruction="true"
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
            />
          )}
          <div className="ai-draft-actions">
            <button type="button" className="ai-draft-primary" data-ai-draft-generate="true" disabled={busy !== null} onClick={() => void run('generate')}>
              {busy === 'generate' ? 'Generating' : 'Generate'}
            </button>
            <button type="button" data-ai-draft-iterate="true" disabled={busy !== null || !current.trim()} onClick={() => void run('iterate')}>
              {busy === 'iterate' ? 'Iterating' : 'Iterate'}
            </button>
            <button type="button" data-ai-draft-expand="true" disabled={busy !== null || !current.trim()} onClick={() => void expand()}>
              {busy === 'expand' ? 'Expanding' : 'Expand'}
            </button>
          </div>
          {error && <p className="ai-draft-error" role="alert">{error}</p>}
          {variants.length > 0 && (
            <ul className="ai-draft-variants" data-ai-draft-variants="true">
              {variants.map((v) => (
                <li key={v.channelId} data-ai-draft-variant={v.channelId}>
                  <span>{v.channelName}</span>
                  <button type="button" data-ai-draft-variant-accept={v.channelId} onClick={() => onExpand(v.channelId, v.variant)}>
                    Use
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
