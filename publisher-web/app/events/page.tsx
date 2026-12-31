'use client';
import { PublishAction } from '../../components/publications';

// Native events provider: one event draft fans out to Luma, Eventbrite, Meetup and Partiful.
import { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ChannelLogo } from '../../components/brand-logo';
import type { EventMissingIdentifier } from '../../lib/event-fanout';
import { EVENT_IDENTIFIERS_KEY, clearEventIdentifiers, emptyEventIdentifiers, eventIdentifierKeys, loadEventIdentifiers, saveEventIdentifiers, type EventIdentifiers } from '../../lib/event-identifiers';
import './events.css';

type Target = {
  channel: string;
  channelLabel: string;
  provider: string;
  mode: string;
  envVarNames: string[];
  request: { method: string; url: string; body: unknown } | null;
  handoffText: string | null;
  source: string;
  missingIdentifiers?: EventMissingIdentifier[];
};

function coverStyle(url: string) {
  const safe = url.replace(/["'()\\]/g, '');
  return safe ? { backgroundImage: 'url("' + safe + '"' + ')', backgroundSize: 'cover', backgroundPosition: 'center' } : undefined;
}

const initial = {
  title: 'Open Publisher community demo night',
  description: 'Builders show what they shipped this month. Lightning talks and open demos.',
  start: '2027-01-14T19:00',
  end: '2027-01-14T21:30',
  timezone: 'America/Lima',
  venue: 'Nucleo Lab, Arequipa',
  onlineUrl: '',
  coverUrl: '',
  ticketName: 'General admission',
  ticketPrice: 0,
  ticketQuantity: 100,
  eventbriteOrganizationId: '',
  meetupGroupUrlname: '',
  meetupVenueId: '',
  meetupPhotoId: '',
};

const identifierFields = [
  { key: 'eventbriteOrganizationId', label: 'Eventbrite organization ID' },
  { key: 'meetupGroupUrlname', label: 'Meetup group URL name' },
  { key: 'meetupVenueId', label: 'Meetup venue ID' },
  { key: 'meetupPhotoId', label: 'Meetup photo ID' },
] as const;

const IDENTIFIERS_CHANGED = 'op-event-identifiers-changed';
const IDENTIFIERS_BLOCKED = 'blocked storage';

function subscribeIdentifiers(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(IDENTIFIERS_CHANGED, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(IDENTIFIERS_CHANGED, callback);
  };
}

function identifiersSnapshot(): string | null {
  try {
    return window.localStorage.getItem(EVENT_IDENTIFIERS_KEY);
  } catch {
    return IDENTIFIERS_BLOCKED;
  }
}

export default function EventsPage() {
  const [baseForm, setBaseForm] = useState(initial);
  const [identifierEdits, setIdentifierEdits] = useState<Partial<EventIdentifiers>>({});
  const snapshot = useSyncExternalStore(subscribeIdentifiers, identifiersSnapshot, () => null);
  const loadedIdentifiers = useMemo(() => loadEventIdentifiers({
    getItem: () => {
      if (snapshot === IDENTIFIERS_BLOCKED) throw new Error('Storage unavailable');
      return snapshot;
    },
    setItem: () => {},
    removeItem: () => {},
  }), [snapshot]);
  const savedIdentifiers = loadedIdentifiers.values;
  const form = { ...baseForm, ...savedIdentifiers, ...identifierEdits };
  const [targets, setTargets] = useState<Target[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [generatedFrom, setGeneratedFrom] = useState('');
  const [pending, setPending] = useState(false);
  const [identifierNotice, setIdentifierNotice] = useState({ ok: true, message: '' });
  const saveIdentifiers = () => {
    const values = emptyEventIdentifiers();
    for (const key of eventIdentifierKeys) values[key] = form[key].trim();
    const result = saveEventIdentifiers(() => window.localStorage, values);
    setIdentifierNotice(result);
    if (result.ok) window.dispatchEvent(new Event(IDENTIFIERS_CHANGED));
  };
  const forgetIdentifiers = () => {
    const result = clearEventIdentifiers(() => window.localStorage);
    setIdentifierNotice(result);
    if (result.ok) {
      setIdentifierEdits({});
      window.dispatchEvent(new Event(IDENTIFIERS_CHANGED));
    }
  };
  const identifiersUnsaved = eventIdentifierKeys.some((key) => form[key].trim() !== savedIdentifiers[key]);
  const set = (k: keyof typeof initial, v: string | number) => {
    const identifier = eventIdentifierKeys.find((key) => key === k);
    if (identifier) setIdentifierEdits((current) => ({ ...current, [identifier]: String(v) }));
    else setBaseForm((current) => ({ ...current, [k]: v }));
  };

  const eventDraft = {
    title: form.title,
    description: form.description,
    start: form.start,
    end: form.end,
    timezone: form.timezone,
    venue: form.venue,
    onlineUrl: form.onlineUrl,
    coverUrl: form.coverUrl,
    eventbriteOrganizationId: form.eventbriteOrganizationId,
    meetupGroupUrlname: form.meetupGroupUrlname,
    meetupVenueId: form.meetupVenueId,
    meetupPhotoId: form.meetupPhotoId,
    tickets: [{ name: form.ticketName, price: Number(form.ticketPrice) || 0, currency: 'USD', quantity: form.ticketQuantity }],
  };

  const fanOut = async () => {
    if (pending) return;
    setPending(true);
    setError('');
    setCopied('');
    try {
      const res = await fetch('/api/v1/events/fanout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(eventDraft),
      });
      const data = (await res.json()) as { targets?: Target[]; error?: { message: string } };
      if (!res.ok) { setTargets([]); setError(data.error?.message ?? 'Fan-out failed'); }
      else { setTargets(data.targets ?? []); setGeneratedFrom(JSON.stringify(form)); }
    } catch {
      setTargets([]);
      setError('Could not generate the event preview. Try again.');
    } finally {
      setPending(false);
    }
  };
  const shown: typeof initial = generatedFrom ? JSON.parse(generatedFrom) : initial;

  return (
    <main className="events-page" data-events-page="true">
      <p><Link href="/">Back to composer</Link></p>
      <h1>Events</h1>
      <p className="events-lead">Preview your event, then confirm publication separately for Luma, Eventbrite or Meetup. Copy the handoff text for Partiful.</p>
      <form className="events-form" data-event-form="true" onSubmit={(e) => { e.preventDefault(); void fanOut(); }}>
        <label>Title<input value={form.title} onChange={(e) => set('title', e.target.value)} data-event-field="title" /></label>
        <label>Description<textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} data-event-field="description" /></label>
        <div className="events-row">
          <label>Starts<input type="datetime-local" value={form.start} onChange={(e) => set('start', e.target.value)} data-event-field="start" /></label>
          <label>Ends<input type="datetime-local" value={form.end} onChange={(e) => set('end', e.target.value)} data-event-field="end" /></label>
          <label>Timezone<input value={form.timezone} onChange={(e) => set('timezone', e.target.value)} data-event-field="timezone" /></label>
        </div>
        <div className="events-row">
          <label>Venue<input value={form.venue} onChange={(e) => set('venue', e.target.value)} data-event-field="venue" /></label>
          <label>Online URL<input value={form.onlineUrl} onChange={(e) => set('onlineUrl', e.target.value)} data-event-field="onlineUrl" /></label>
          <label>Cover URL<input value={form.coverUrl} onChange={(e) => set('coverUrl', e.target.value)} data-event-field="coverUrl" /></label>
        </div>
        <div className="events-row">
          <label>Ticket name<input value={form.ticketName} onChange={(e) => set('ticketName', e.target.value)} data-event-field="ticketName" /></label>
          <label>Eventbrite ticket quantity<input type="number" min={1} step={1} required value={form.ticketQuantity} onChange={(e) => set('ticketQuantity', Number(e.target.value))} data-event-field="ticketQuantity" /></label>
          <label>Ticket price (USD)<input type="number" min={0} value={form.ticketPrice} onChange={(e) => set('ticketPrice', Number(e.target.value))} data-event-field="ticketPrice" /></label>
        </div>
        <details data-event-identifiers="true" id="event-identifiers">
          <summary>Eventbrite and Meetup identifiers (optional for previews)</summary>
          <p>Eventbrite supports online events without a venue or cover URL. Luma and Meetup support free tickets.</p>
          <p>Enter identifier values only. Do not enter access tokens. Select Save identifiers to remember them in this browser.</p>
          <div className="events-row">
            {identifierFields.map(({ key, label }) => (
              <label key={key}>{label}<input value={form[key]} onChange={(e) => set(key, e.target.value)} data-event-field={key} autoComplete="off" /></label>
            ))}
          </div>
          <div className="event-identifier-actions">
            <button type="button" data-event-save-identifiers="true" onClick={saveIdentifiers}>Save identifiers</button>
            <button type="button" data-event-clear-identifiers="true" onClick={forgetIdentifiers}>Clear saved identifiers</button>
          </div>
          <output data-event-identifiers-status="true" role={identifierNotice.ok && !loadedIdentifiers.warning ? 'status' : 'alert'}>
            {identifierNotice.message || loadedIdentifiers.warning}{identifiersUnsaved ? ' There are unsaved identifier changes.' : ''}
          </output>
        </details>
        <button type="submit" data-event-fanout="true" disabled={pending}>{pending ? 'Generating preview…' : 'Preview event'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {targets.length > 0 && generatedFrom !== JSON.stringify(form) && (
        <output data-event-stale="true">The event changed after this preview was generated. Generate the preview again before copying its requests.</output>
      )}
      {targets.length > 0 && shown.venue && shown.onlineUrl && (
        <p>Luma does not accept an in-person location and a meeting link together. The online link was added to the Luma description.</p>
      )}
      <section className="events-targets" data-event-targets="true">
        {targets.map((t) => (
          <article key={t.channel} className="event-preview" data-event-target={t.channel} data-event-mode={t.mode}>
            <header>
              {t.channel !== 'Meetup' && t.channel !== 'Partiful' ? <ChannelLogo id={t.channel === 'LumaEventPage' ? 'LumaEventPage' : t.channel} size={20} /> : <span className="event-letter">{t.channelLabel[0]}</span>}
              <strong>{t.channelLabel} preview</strong>
              <span className="op-tag">{t.mode}</span>
            </header>
            {/^https?:\/\//i.test(shown.coverUrl) && <div className="event-cover" style={coverStyle(shown.coverUrl)} />}
            <h2>{shown.title || 'Untitled event'}</h2>
            <p className="event-when">{shown.start.replace('T', ' ')} to {shown.end.replace('T', ' ')} ({shown.timezone})</p>
            <p className="event-where">{[shown.venue, shown.onlineUrl].filter(Boolean).join(' / ') || 'Location to be announced'}</p>
            <p className="event-ticket">{shown.ticketName}: {Number(shown.ticketPrice) ? 'USD ' + shown.ticketPrice : 'Free'}</p>
            <p className="event-desc">{shown.description}</p>
            {t.missingIdentifiers && (
              <div className="event-setup" data-event-setup={t.channel} data-event-missing={t.missingIdentifiers.length}>
                {t.missingIdentifiers.length > 0 ? (
                  <>
                    <strong>Missing identifiers: replace these placeholders before using this request</strong>
                    <ul>
                      {t.missingIdentifiers.map((item) => (
                        <li key={item.field} data-event-missing-field={item.field}>
                          <strong>{item.label}</strong> <code>{item.placeholder}</code>
                          <p>{item.hint} <a href={item.source} target="_blank" rel="noopener noreferrer">Official documentation</a> (checked {item.checked})</p>
                          <button type="button" onClick={() => {
                            const details = document.getElementById('event-identifiers') as HTMLDetailsElement | null;
                            if (details) details.open = true;
                            document.querySelector<HTMLInputElement>('[data-event-field="' + item.field + '"]')?.focus();
                          }}>Add {item.label}</button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : <span>All identifiers used by this request are filled in. Their existence has not been checked with the provider.</span>}
              </div>
            )}
            <small className="event-route">via {t.provider}{t.envVarNames.length ? ' · env ' + t.envVarNames.join(', ') : ''}</small>
            {t.request && generatedFrom === JSON.stringify(form) && (
              <PublishAction key={generatedFrom} disabled={pending}
                plan={() => ({ event: eventDraft, targets: [{ channel: t.channel }] })} />
            )}
            {t.request && (
              <details>
                <summary>Request preview: {t.request.method} {t.request.url}</summary>
                <pre data-event-payload={t.channel}>{JSON.stringify(t.request.body, null, 2)}</pre>
              </details>
            )}
            {t.handoffText && (
              <div>
                <pre data-event-handoff="true">{t.handoffText}</pre>
                <button type="button" disabled={generatedFrom !== JSON.stringify(form)} onClick={() => {
                  void Promise.resolve().then(() => navigator.clipboard.writeText(t.handoffText ?? '')).then(() => setCopied(t.channel)).catch(() => setError('Clipboard unavailable. Select the handoff text and copy it manually.'));
                }}>Copy handoff text</button>
                {copied === t.channel && <small> Copied</small>}
              </div>
            )}
            <small className="event-source">{t.source}</small>
          </article>
        ))}
      </section>
    </main>
  );
}
