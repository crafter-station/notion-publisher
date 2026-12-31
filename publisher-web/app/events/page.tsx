'use client';

// Native events provider: one event draft fans out to Luma, Eventbrite, Meetup and Partiful. Dry-run only.
import { useState } from 'react';
import Link from 'next/link';
import { ChannelLogo } from '../../components/brand-logo';
import type { EventMissingIdentifier } from '../../lib/event-fanout';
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

export default function EventsPage() {
  const [form, setForm] = useState(initial);
  const [targets, setTargets] = useState<Target[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [generatedFrom, setGeneratedFrom] = useState('');
  const [pending, setPending] = useState(false);
  const set = (k: keyof typeof initial, v: string | number) => setForm((f) => ({ ...f, [k]: v }));

  const fanOut = async () => {
    if (pending) return;
    setPending(true);
    setError('');
    setCopied('');
    try {
      const res = await fetch('/api/v1/events/fanout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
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
          tickets: [{ name: form.ticketName, price: Number(form.ticketPrice) || 0, currency: 'USD', quantity: null }],
        }),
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
      <p className="events-lead">Open Publisher is the events provider. One event draft fans out to Luma, Eventbrite and Meetup through native dry-run adapters, and to Partiful as a copy-ready manual handoff. Nothing is sent.</p>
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
          <label>Ticket price (USD)<input type="number" min={0} value={form.ticketPrice} onChange={(e) => set('ticketPrice', Number(e.target.value))} data-event-field="ticketPrice" /></label>
        </div>
        <details data-event-identifiers="true" id="event-identifiers">
          <summary>Eventbrite and Meetup identifiers (optional for dry-run)</summary>
          <p>Enter identifier values only. Do not enter access tokens. These values stay in this form for the current preview and are not saved.</p>
          <div className="events-row">
            {identifierFields.map(({ key, label }) => (
              <label key={key}>{label}<input value={form[key]} onChange={(e) => set(key, e.target.value)} data-event-field={key} autoComplete="off" /></label>
            ))}
          </div>
        </details>
        <button type="submit" data-event-fanout="true" disabled={pending}>{pending ? 'Generating preview…' : 'Fan out event (dry-run)'}</button>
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
            {t.request && (
              <details>
                <summary>Dry-run request: {t.request.method} {t.request.url}</summary>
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
