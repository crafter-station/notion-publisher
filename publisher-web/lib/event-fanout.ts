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
  eventbriteOrganizationId?: string;
  meetupGroupUrlname?: string;
  meetupVenueId?: string;
  meetupPhotoId?: string;
};

export type EventMissingIdentifier = {
  field: 'eventbriteOrganizationId' | 'meetupGroupUrlname' | 'meetupVenueId' | 'meetupPhotoId';
  label: string;
  placeholder: string;
  hint: string;
  source: string;
  checked: string;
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
  missingIdentifiers?: EventMissingIdentifier[];
};

type ZonedTime = { wall: string; instant: number; offset: number; ambiguous?: boolean };

function validTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return Boolean(timezone);
  } catch {
    return false;
  }
}

function wallClock(instant: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
}

// Interpret a datetime without an offset in the event timezone, never in the server timezone.
function zonedTime(value: string, timezone: string): ZonedTime | null {
  if (!value || !validTimezone(timezone)) return null;
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) && value.includes('T')) {
    const instant = Date.parse(value);
    if (!Number.isFinite(instant)) return null;
    const wall = wallClock(Math.floor(instant / 1000) * 1000, timezone);
    return { wall: new Date(wall).toISOString().slice(0, 19), instant, offset: Math.round((wall - Math.floor(instant / 1000) * 1000) / 60000) };
  }
  const m = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
  if (!m) return null;
  const wallText = m[1] + 'T' + m[2] + ':' + m[3] + ':' + (m[4] ?? '00');
  const wall = Date.parse(wallText + 'Z');
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 19) !== wallText) return null;
  const day = 86400000;
  const offsets = new Set<number>();
  for (const delta of [-day, 0, day]) {
    const sample = wall + delta;
    offsets.add((wallClock(sample, timezone) - sample) / 60000);
  }
  const matches = [...offsets]
    .map((offset) => ({ wall: wallText, instant: wall - offset * 60000, offset }))
    .filter((c) => wallClock(c.instant, timezone) === wall)
    .sort((a, b) => a.instant - b.instant);
  return matches[0] ?? null;
}

function toIso(local: string, timezone: string) {
  if (!local) return '';
  const z = zonedTime(local, timezone);
  if (!z) return local;
  const sign = z.offset < 0 ? '-' : '+';
  const absolute = Math.abs(z.offset);
  const hh = String(Math.floor(absolute / 60)).padStart(2, '0');
  const mm = String(absolute % 60).padStart(2, '0');
  return z.wall + sign + hh + ':' + mm;
}

function toUtc(local: string, timezone: string) {
  const z = zonedTime(local, timezone);
  return z ? new Date(z.instant).toISOString() : '';
}

export function eventErrors(e: EventDraft): string[] {
  const errors: string[] = [];
  if (!e.title.trim()) errors.push('Enter an event title.');
  for (const [key, label] of [
    ['eventbriteOrganizationId', 'Eventbrite organization ID'],
    ['meetupGroupUrlname', 'Meetup group URL name'],
    ['meetupVenueId', 'Meetup venue ID'],
    ['meetupPhotoId', 'Meetup photo ID'],
  ] as const) {
    const value = e[key];
    if (value && (value === '.' || value === '..' || /[\s/?#<>]/.test(value)))
      errors.push(label + ' must be a single identifier, not a full URL.');
  }
  if (!validTimezone(e.timezone)) {
    errors.push('Enter a valid timezone, for example America/Lima.');
    return errors;
  }
  const start = zonedTime(e.start, e.timezone);
  const end = zonedTime(e.end, e.timezone);
  if (!start) errors.push(e.start ? 'The start time does not exist or is invalid in ' + e.timezone + '.' : 'Enter a start time.');
  if (!end) errors.push(e.end ? 'The end time does not exist or is invalid in ' + e.timezone + '.' : 'Enter an end time.');
  if (start && end && end.instant <= start.instant) errors.push('The event must end after it starts.');
  return errors;
}

export function lumaPayload(e: EventDraft) {
  return {
    name: e.title,
    start_at: toIso(e.start, e.timezone),
    end_at: toIso(e.end, e.timezone),
    timezone: e.timezone,
    meeting_url: e.onlineUrl && !e.venue ? e.onlineUrl : undefined,
    geo_address_json: e.venue ? { type: 'manual', address: e.venue } : undefined,
    cover_url: e.coverUrl || undefined,
    // Luma does not accept meeting_url together with geo_address_json.
    description_md: e.onlineUrl && e.venue ? [e.description, 'Online: ' + e.onlineUrl].filter(Boolean).join(String.fromCharCode(10, 10)) : e.description,
  };
}

export function eventbritePayload(e: EventDraft) {
  return {
    event: {
      name: { html: e.title },
      description: { html: e.description },
      start: { timezone: e.timezone, utc: toUtc(e.start, e.timezone) },
      end: { timezone: e.timezone, utc: toUtc(e.end, e.timezone) },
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
        groupUrlname: e.meetupGroupUrlname || '<meetup group urlname>',
        title: e.title,
        description: e.description,
        startDateTime: toIso(e.start, e.timezone),
        duration: durationIso(toIso(e.start, e.timezone), toIso(e.end, e.timezone)),
        venueId: e.venue ? e.meetupVenueId || '<meetup venue id>' : undefined,
        eventType: e.onlineUrl && !e.venue ? 'ONLINE' : 'PHYSICAL',
        featuredPhotoId: e.coverUrl ? e.meetupPhotoId || '<uploaded photo id>' : undefined,
      },
    },
  };
}

function durationIso(start: string, end: string) {
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return undefined;
  const minutes = Math.round((b - a) / 60000);
  return 'PT' + Math.floor(minutes / 60) + 'H' + (minutes % 60 ? (minutes % 60) + 'M' : '');
}

export function partifulHandoff(e: EventDraft) {
  const where = [e.venue, e.onlineUrl].filter(Boolean).join(' / ');
  const tickets = e.tickets.map((t) => t.name + ': ' + (t.price ? t.currency + ' ' + t.price : 'Free') + (t.quantity ? ' (' + t.quantity + ')' : '')).join(', ');
  return [e.title, 'Starts: ' + e.start + ' (' + e.timezone + ')', 'Ends: ' + e.end + ' (' + e.timezone + ')', where ? 'Where: ' + where : '', tickets ? 'Tickets: ' + tickets : '', '', e.description].filter((l, i) => l !== '' || i === 5).join('\n');
}

const EVENTBRITE_SETUP = 'https://www.eventbrite.com/platform/docs/organizations';
const MEETUP_SETUP = 'https://www.meetup.com/graphql/guide/';

export function missingEventIdentifiers(e: EventDraft, channel: string): EventMissingIdentifier[] {
  const missing: EventMissingIdentifier[] = [];
  const add = (field: EventMissingIdentifier['field'], label: string, placeholder: string, hint: string, source: string) => {
    if (!e[field]?.trim()) missing.push({ field, label, placeholder, hint, source, checked: '2026-12-31' });
  };
  if (channel === 'Eventbrite') {
    add('eventbriteOrganizationId', 'Eventbrite organization ID', '<EVENTBRITE_ORGANIZATION_ID>',
      'Enter the organization that will own the event. Find its ID in the Eventbrite API response to GET /v3/users/me/organizations/. If that list is empty, Eventbrite says the user ID is the default organization ID.', EVENTBRITE_SETUP);
  }
  if (channel === 'Meetup') {
    add('meetupGroupUrlname', 'Meetup group URL name', '<meetup group urlname>',
      'Enter the group urlname for the group that will host the event. For example, the Meetup URL https://www.meetup.com/whiskey-wednesdays/events/305912103/ belongs to the group whiskey-wednesdays.', MEETUP_SETUP);
    if (e.venue) {
      add('meetupVenueId', 'Meetup venue ID', '<meetup venue id>',
        'The venue name entered above is not a Meetup identifier. Enter the venue ID from Meetup, or clear the Venue field if this event has no in-person location.', MEETUP_SETUP);
    }
    if (e.coverUrl) {
      add('meetupPhotoId', 'Meetup photo ID', '<uploaded photo id>',
        'The cover URL is not uploaded to Meetup. Use createGroupEventPhoto to create and upload the image, then enter the returned photo ID, or clear the Cover URL field.', MEETUP_SETUP);
    }
  }
  return missing;
}

export function fanOutEvent(e: EventDraft): EventTarget[] {
  const targets: EventTarget[] = [
    { channel: 'LumaEventPage', channelLabel: 'Luma', provider: 'Open Publisher Events', mode: 'native dry-run', envVarNames: ['LUMA_API_KEY'], request: { method: 'POST', url: 'https://public-api.luma.com/v1/events/create', body: lumaPayload(e) }, handoffText: null, source: 'Luma API, create event (checked 2026-12-31): https://docs.luma.com/reference/post_v1-events-create' },
    { channel: 'Eventbrite', channelLabel: 'Eventbrite', provider: 'Open Publisher Events', mode: 'native dry-run', envVarNames: ['EVENTBRITE_API_TOKEN', 'EVENTBRITE_ORGANIZATION_ID'], request: { method: 'POST', url: 'https://www.eventbriteapi.com/v3/organizations/' + (e.eventbriteOrganizationId ? encodeURIComponent(e.eventbriteOrganizationId) : '<EVENTBRITE_ORGANIZATION_ID>') + '/events/', body: eventbritePayload(e) }, handoffText: null, source: 'Eventbrite API v3, create event for an organization (dry-run shape).' },
    { channel: 'Meetup', channelLabel: 'Meetup', provider: 'Open Publisher Events', mode: 'native dry-run', envVarNames: ['MEETUP_ACCESS_TOKEN'], request: { method: 'POST', url: 'https://api.meetup.com/gql-ext', body: meetupPayload(e) }, handoffText: null, source: 'Meetup GraphQL API, createEvent mutation (checked 2026-12-31): https://www.meetup.com/graphql/guide/' },
    { channel: 'Partiful', channelLabel: 'Partiful', provider: 'Manual handoff', mode: 'manual handoff', envVarNames: [], request: null, handoffText: partifulHandoff(e), source: 'Partiful has no public publishing API used here. Copy-ready text.' },
  ];
  return targets.map((target) =>
    target.channel === 'Eventbrite' || target.channel === 'Meetup'
      ? { ...target, missingIdentifiers: missingEventIdentifiers(e, target.channel) }
      : target,
  );
}

export function normalizeEvent(input: Record<string, unknown>): EventDraft {
  const s = (k: string, d = '') => (typeof input[k] === 'string' ? (input[k] as string) : d);
  const tickets = Array.isArray(input.tickets)
    ? (input.tickets as Record<string, unknown>[]).filter((t) => t && typeof t === 'object').map((t) => ({
        name: typeof t.name === 'string' ? t.name : 'General admission',
        price: typeof t.price === 'number' ? t.price : 0,
        currency: typeof t.currency === 'string' ? t.currency : 'USD',
        quantity: typeof t.quantity === 'number' ? t.quantity : null,
      }))
    : [];
  const identifiers = Object.fromEntries(
    (['eventbriteOrganizationId', 'meetupGroupUrlname', 'meetupVenueId', 'meetupPhotoId'] as const)
      .map((key) => [key, s(key).trim()])
      .filter(([, value]) => value),
  ) as Partial<Record<EventMissingIdentifier['field'], string>>;
  return { ...identifiers, title: s('title'), description: s('description'), start: s('start'), end: s('end'), timezone: s('timezone', 'America/Lima').trim(), venue: s('venue'), onlineUrl: s('onlineUrl'), coverUrl: s('coverUrl'), tickets };
}
