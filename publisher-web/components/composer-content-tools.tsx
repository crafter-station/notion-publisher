'use client';
import { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { ChannelLogo } from './brand-logo';
import { contentTypeById, contentTypes, type ContentTypeId } from '../lib/content-types';
import { coverageLabels, type CoverageState } from '../lib/coverage';
import { getAiProvider, type FanOutProposal } from '../lib/fan-out';

export function ContentTypePicker({
  value,
  onChange,
}: {
  value: ContentTypeId;
  onChange: (id: ContentTypeId) => void;
}) {
  const active = contentTypes.find((t) => t.id === value) ?? contentTypes[0];
  return (
    <div className="content-type-picker" data-content-type-picker="true">
      <fieldset className="content-type-segments" aria-label="Content type">
        {contentTypes.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={t.id === value}
            className={'content-type-segment' + (t.id === value ? ' is-active' : '')}
            data-content-type={t.id}
            title={t.label + (t.proposal ? ' (proposal)' : '')}
            onClick={() => onChange(t.id)}
          >
            {t.short}
          </button>
        ))}
      </fieldset>
      <small className="content-type-hint" data-content-type-hint="true">
        {active.hint}
      </small>
    </div>
  );
}

export function FanOutPanel({
  title,
  body,
  contentType,
  onAccept,
}: {
  title: string;
  body: string;
  contentType: ContentTypeId;
  onAccept: (channelId: string, variant: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [proposals, setProposals] = useState<FanOutProposal[]>([]);
  const [decisions, setDecisions] = useState<Record<string, 'accepted' | 'rejected'>>({});
  const provider = getAiProvider();

  async function propose() {
    setBusy(true);
    try {
      const next = await provider.proposeFanOut({ title, body, contentType });
      setProposals(next);
      setDecisions({});
      setOpen(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fan-out" data-fan-out="true">
      <button
        type="button"
        className="fan-out-trigger"
        data-fan-out-trigger="true"
        disabled={busy || !body.trim()}
        onClick={() => (open ? setOpen(false) : void propose())}
        title={body.trim() ? 'Propose channels and variants from the shared copy' : 'Write something first'}
      >
        <Sparkles size={13} aria-hidden="true" />
        {open ? 'Hide suggestions' : busy ? 'Proposing…' : 'Suggest channels'}
      </button>
      {open && (
        <div className="fan-out-panel" data-fan-out-panel="true">
          <div className="fan-out-head">
            <strong>Suggested channels</strong>
            <small>{provider.label} · dry-run · accept writes the variant as custom copy</small>
          </div>
          <ul>
            {proposals.map((p) => {
              const decision = decisions[p.channelId];
              return (
                <li key={p.channelId} data-fan-out-proposal={p.channelId} data-decision={decision ?? 'pending'}>
                  <ChannelLogo id={p.channelId} size={16} />
                  <div className="fan-out-main">
                    <span className="fan-out-name">
                      {p.channelName}
                      {p.coverage !== 'covered' && (
                        <em className="gap-label">{coverageLabels[p.coverage as CoverageState]}</em>
                      )}
                    </span>
                    <small>{p.reason}</small>
                    <p className="fan-out-variant">{p.variant}</p>
                  </div>
                  <div className="fan-out-actions">
                    {decision ? (
                      <small className="fan-out-decision">{decision === 'accepted' ? 'Accepted' : 'Rejected'}</small>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-label={'Accept ' + p.channelName}
                          data-fan-out-accept={p.channelId}
                          onClick={() => {
                            onAccept(p.channelId, p.variant);
                            setDecisions((d) => ({ ...d, [p.channelId]: 'accepted' }));
                          }}
                        >
                          <Check size={13} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={'Reject ' + p.channelName}
                          data-fan-out-reject={p.channelId}
                          onClick={() => setDecisions((d) => ({ ...d, [p.channelId]: 'rejected' }))}
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ContentTypeFields({
  contentType,
  settings,
  onChange,
}: {
  contentType: ContentTypeId;
  settings: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  const family = contentTypeById(contentType);
  if (!family.fields.length) return null;
  return (
    <details className="content-type-fields" data-content-type-fields={family.id}>
      <summary>
        {family.label} fields
        <small>
          {family.fields.filter((f) => settings[f.key]?.trim()).length}/{family.fields.length} filled
        </small>
      </summary>
      <div className="content-type-fields-grid">
        {family.fields.map((f) => (
          <label key={f.key}>
            <span>{f.label}</span>
            <input
              type="text"
              data-content-type-field={f.key}
              maxLength={f.max}
              placeholder={f.placeholder}
              value={settings[f.key] ?? ''}
              onChange={(e) => onChange(f.key, e.target.value)}
            />
          </label>
        ))}
      </div>
    </details>
  );
}
