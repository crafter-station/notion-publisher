// Native events provider: Open Publisher itself.
// One event draft fans out to Luma, Eventbrite, Meetup and Partiful (copy-ready manual handoff).
// Payload shapes are dry-run previews. Nothing is sent. Env var NAMES only.

export type EventDraft = {
  title: string;
  description: string;
  start: string;
  end: string;
  timezone: string;
  venue: string;
  onlineUrl: string;
  coverUrl: string;
  tickets: { name: string; price: number; currency: string; quantity: number | null }[];
};

export type EventTarget = {
  channel: string;
  channelLabel: string;
  provider: string;
  mode: 'native dry-run' | 'manual handoff';
  envVarNames: string[];
  request: { method: string; url: string; body: unknown } | null;
  handoffText: string | null;
  source: string;
};

function toIso(local: string, timezone: string) {
  if (!local) return '';
  const date = new Date(local.length === 16 ? local + ':00' : local);
  if (Number.isNaN(date.getTime())) return local;
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'shortOffset' }).formatToParts(date);
    const offset = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
    const m = offset.match(/GMT([+-]\d{1,2})(?::?(\d{2}))?/);
    const sign = m ? (m[1].startsWith('-') ? '-' : '+') : '+';
    const hh = m ? String(Math.abs(Number(m[1]))).padStart(2, '0') : '00';
    const mm = m && m[2] ? m[2] : '00';
    return local.slice(0, 16) + ':00' + sign + hh + ':' + mm;
  } catch {
    return local;
  }
}

export function lumaPayload(e: EventDraft) {
  return {
    name: e.title,
    start_at: toIso(e.start, e.timezone),
    end_at: toIso(e.end, e.timezone),
    timezone: e.timezone,
    meeting_url: e.onlineUrl || undefined,
    geo_address_json: e.venue ? { address: e.venue } : undefined,
    cover_url: e.coverUrl || undefined,
    description_md: e.description,
  };
}

export function eventbritePayload(e: EventDraft) {
  return {
    event: {
      name: { html: e.title },
      description: { html: e.description },
      start: { timezone: e.timezone, utc: e.start ? new Date(e.start).toISOString() : '' },
      end: { timezone: e.timezone, utc: e.end ? new Date(e.end).toISOString() : '' },
      online_event: Boolean(e.onlineUrl) && !e.venue,
      currency: e.tickets[0]?.currency ?? 'USD',
    },
    venue: e.venue ? { name: e.venue } : undefined,
    ticket_classes: e.tickets.map((t) => ({ name: t.name, free: t.price === 0, quantity_total: t.quantity ?? undefined, cost: t.price ? t.currency + ',' + Math.round(t.price * 100) : undefined })),
    logo_url: e.coverUrl || undefined,
  };
}

export function meetupPayload(e: EventDraft) {
  return {
    query: 'mutation CreateEvent($input: CreateEventInput!) { createEvent(input: $input) { event { id eventUrl } errors { message code } } }',
    variables: {
      input: {
        groupUrlname: '<meetup group urlname>',
        title: e.title,
        description: e.description,
        startDateTime: toIso(e.start, e.timezone),
        duration: durationIso(e.start, e.end),
        venueId: e.venue ? '<meetup venue id>' : undefined,
        eventType: e.onlineUrl && !e.venue ? 'ONLINE' : 'PHYSICAL',
        featuredPhotoId: e.coverUrl ? '<uploaded photo id>' : undefined,
      },
    },
  };
}

function durationIso(start: string, end: string) {
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 'PT2H';
  const minutes = Math.round((b - a) / 60000);
  return 'PT' + Math.floor(minutes / 60) + 'H' + (minutes % 60 ? (minutes % 60) + 'M' : '');
}

export function partifulHandoff(e: EventDraft) {
  const where = [e.venue, e.onlineUrl].filter(Boolean).join(' / ');
  const tickets = e.tickets.map((t) => t.name + ': ' + (t.price ? t.currency + ' ' + t.price : 'Free') + (t.quantity ? ' (' + t.quantity + ')' : '')).join(', ');
  return [e.title, 'Starts: ' + e.start + ' (' + e.timezone + ')', 'Ends: ' + e.end, where ? 'Where: ' + where : '', tickets ? 'Tickets: ' + tickets : '', '', e.description].filter((l, i) => l !== '' || i === 5).join('\n');
}

export function fanOutEvent(e: EventDraft): EventTarget[] {
  return [
    { channel: 'LumaEventPage', channelLabel: 'Luma', provider: 'Open Publisher Events', mode: 'native dry-run', envVarNames: ['LUMA_API_KEY'], request: { method: 'POST', url: 'https://public-api.luma.com/v1/event/create', body: lumaPayload(e) }, handoffText: null, source: 'Existing Luma adapter in this repo (dry-run gate).' },
    { channel: 'Eventbrite', channelLabel: 'Eventbrite', provider: 'Open Publisher Events', mode: 'native dry-run', envVarNames: ['EVENTBRITE_API_TOKEN', 'EVENTBRITE_ORGANIZATION_ID'], request: { method: 'POST', url: 'https://www.eventbriteapi.com/v3/organizations/<EVENTBRITE_ORGANIZATION_ID>/events/', body: eventbritePayload(e) }, handoffText: null, source: 'Eventbrite API v3, create event for an organization (dry-run shape).' },
    { channel: 'Meetup', channelLabel: 'Meetup', provider: 'Open Publisher Events', mode: 'native dry-run', envVarNames: ['MEETUP_ACCESS_TOKEN'], request: { method: 'POST', url: 'https://api.meetup.com/gql', body: meetupPayload(e) }, handoffText: null, source: 'Meetup GraphQL API, createEvent mutation (dry-run shape).' },
    { channel: 'Partiful', channelLabel: 'Partiful', provider: 'Manual handoff', mode: 'manual handoff', envVarNames: [], request: null, handoffText: partifulHandoff(e), source: 'Partiful has no public publishing API used here. Copy-ready text.' },
  ];
}

export function normalizeEvent(input: Record<string, unknown>): EventDraft {
  const s = (k: string, d = '') => (typeof input[k] === 'string' ? (input[k] as string) : d);
  const tickets = Array.isArray(input.tickets)
    ? (input.tickets as Record<string, unknown>[]).map((t) => ({
        name: typeof t.name === 'string' ? t.name : 'General admission',
        price: typeof t.price === 'number' ? t.price : 0,
        currency: typeof t.currency === 'string' ? t.currency : 'USD',
        quantity: typeof t.quantity === 'number' ? t.quantity : null,
      }))
    : [];
  return { title: s('title'), description: s('description'), start: s('start'), end: s('end'), timezone: s('timezone', 'America/Lima'), venue: s('venue'), onlineUrl: s('onlineUrl'), coverUrl: s('coverUrl'), tickets };
}
