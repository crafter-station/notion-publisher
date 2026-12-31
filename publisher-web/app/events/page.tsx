'use client';

// Native events provider: one event draft fans out to Luma, Eventbrite, Meetup and Partiful. Dry-run only.
import { useState } from 'react';
import Link from 'next/link';
import { ChannelLogo } from '../../components/brand-logo';

type Target = {
  channel: string;
  channelLabel: string;
  provider: string;
  mode: string;
  envVarNames: string[];
  request: { method: string; url: string; body: unknown } | null;
  handoffText: string | null;
  source: string;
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
};

export default function EventsPage() {
  const [form, setForm] = useState(initial);
  const [targets, setTargets] = useState<Target[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [generatedFrom, setGeneratedFrom] = useState('');
  const set = (k: keyof typeof initial, v: string | number) => setForm((f) => ({ ...f, [k]: v }));

  const fanOut = async () => {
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
          tickets: [{ name: form.ticketName, price: Number(form.ticketPrice) || 0, currency: 'USD', quantity: null }],
        }),
      });
      const data = (await res.json()) as { targets?: Target[]; error?: { message: string } };
      if (!res.ok) { setTargets([]); setError(data.error?.message ?? 'Fan-out failed'); }
      else { setTargets(data.targets ?? []); setGeneratedFrom(JSON.stringify(form)); }
    } catch {
      setTargets([]);
      setError('Could not generate the event preview. Try again.');
    }
  };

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
        <button type="submit" data-event-fanout="true">Fan out event (dry-run)</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {targets.length > 0 && generatedFrom !== JSON.stringify(form) && (
        <output data-event-stale="true">The event changed after this preview was generated. Generate the preview again before copying its requests.</output>
      )}
      {targets.length > 0 && form.venue && form.onlineUrl && (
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
            <div className="event-cover" style={coverStyle(form.coverUrl)}>{form.coverUrl ? null : <span>Cover</span>}</div>
            <h2>{form.title || 'Untitled event'}</h2>
            <p className="event-when">{form.start.replace('T', ' ')} to {form.end.replace('T', ' ')} ({form.timezone})</p>
            <p className="event-where">{[form.venue, form.onlineUrl].filter(Boolean).join(' / ') || 'Location to be announced'}</p>
            <p className="event-ticket">{form.ticketName}: {Number(form.ticketPrice) ? 'USD ' + form.ticketPrice : 'Free'}</p>
            <p className="event-desc">{form.description}</p>
            <small>via {t.provider}{t.envVarNames.length ? ' · env ' + t.envVarNames.join(', ') : ''}</small>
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
