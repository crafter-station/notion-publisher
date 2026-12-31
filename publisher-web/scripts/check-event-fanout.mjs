// Run 34: every provider capability claim has official evidence or is explicitly unverified.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const cache = new Map();
async function load(url) {
  if (cache.has(url.href)) return cache.get(url.href);
  const source = await readFile(url, 'utf8');
  let js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const match of js.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const dep = await load(new URL(match[1] + '.ts', url));
    js = js.replace(match[0], 'from ' + JSON.stringify(dep));
  }
  const data = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
  cache.set(url.href, data);
  return data;
}
const root = new URL('../lib/', import.meta.url);
const { fanOutEvent, normalizeEvent, eventErrors } = await import(await load(new URL('event-fanout.ts', root)));
const make = (extra = {}) => normalizeEvent({ title: 'Event', description: 'Description', start: '2027-01-14T19:00', end: '2027-01-14T21:30', timezone: 'Asia/Tokyo', venue: 'Hall', ...extra });
const [luma, eventbrite, meetup, partiful] = fanOutEvent(make());
assert.equal(luma.request.url, 'https://public-api.luma.com/v1/events/create');
assert.equal(luma.request.body.start_at, '2027-01-14T19:00:00+09:00');
assert.deepEqual(luma.request.body.geo_address_json, { type: 'manual', address: 'Hall' });
assert.equal(eventbrite.request.body.event.start.utc, '2027-01-14T10:00:00.000Z');
assert.equal(meetup.request.body.variables.input.duration, 'PT2H30M');
assert.ok(partiful.handoffText.includes('Ends: 2027-01-14T21:30 (Asia/Tokyo)'));
const dst = fanOutEvent(make({ timezone: 'America/New_York', start: '2027-03-14T01:30', end: '2027-03-14T03:30' }));
assert.equal(dst[0].request.body.start_at, '2027-03-14T01:30:00-05:00');
assert.equal(dst[0].request.body.end_at, '2027-03-14T03:30:00-04:00');
assert.equal(dst[2].request.body.variables.input.duration, 'PT1H');
assert.ok(eventErrors(make({ timezone: 'America/New_York', start: '2027-03-14T02:30', end: '2027-03-14T04:00' })).length);
assert.ok(eventErrors(make({ timezone: 'Invalid/Zone' })).length);
assert.ok(eventErrors(make({ start: '' })).length);
assert.ok(eventErrors(make({ end: '2027-01-14T18:00' })).length);
assert.deepEqual(eventErrors(make()), []);
assert.equal(fanOutEvent(make({ start: '' }))[2].request.body.variables.input.duration, undefined);
const hybrid = fanOutEvent(make({ onlineUrl: 'https://example.com/live' }))[0].request.body;
assert.equal(hybrid.meeting_url, undefined);
assert.ok(hybrid.description_md.includes('https://example.com/live'));
assert.equal(fanOutEvent(make({ venue: '', onlineUrl: 'https://example.com/live' }))[0].request.body.meeting_url, 'https://example.com/live');
assert.equal(make({ tickets: [null] }).tickets.length, 0);
assert.equal(fanOutEvent(make({ timezone: 'Asia/Kolkata' }))[0].request.body.start_at, '2027-01-14T19:00:00+05:30');
console.log('Event dry-run timezone and payload tests passed.');

const eventPage = await readFile(new URL('../app/events/page.tsx', import.meta.url), 'utf8');
assert.ok(eventPage.includes('const shown: typeof initial = generatedFrom ?'), 'Event cards use the generated snapshot.');
assert.ok(!eventPage.slice(eventPage.indexOf('<section className="events-targets"')).includes('form.'), 'Event cards must not mix current form values with an earlier request.');

const missingFields = (target) => (target.missingIdentifiers ?? []).map((item) => item.field);
assert.deepEqual(missingFields(eventbrite), ['eventbriteOrganizationId']);
assert.deepEqual(missingFields(meetup), ['meetupGroupUrlname', 'meetupVenueId']);
assert.equal(luma.missingIdentifiers, undefined);
assert.equal(partiful.missingIdentifiers, undefined);
for (const target of [eventbrite, meetup]) {
  for (const item of target.missingIdentifiers) {
    assert.ok(item.hint);
    assert.ok(item.source.startsWith('https://www.'));
    assert.equal(item.checked, '2026-12-31');
    assert.ok(JSON.stringify(target.request).includes(item.placeholder));
  }
}
const covered = fanOutEvent(make({ coverUrl: 'https://example.com/cover.png' }));
assert.deepEqual(missingFields(covered[2]), ['meetupGroupUrlname', 'meetupVenueId', 'meetupPhotoId']);
const online = fanOutEvent(make({ venue: '', onlineUrl: 'https://example.com/live' }));
assert.deepEqual(missingFields(online[2]), ['meetupGroupUrlname']);
const completed = fanOutEvent(make({
  coverUrl: 'https://example.com/cover.png',
  eventbriteOrganizationId: ' 12345 ',
  meetupGroupUrlname: 'community-builders',
  meetupVenueId: '67890',
  meetupPhotoId: '24680',
}));
assert.equal(completed[1].request.url, 'https://www.eventbriteapi.com/v3/organizations/12345/events/');
assert.equal(completed[2].request.body.variables.input.groupUrlname, 'community-builders');
assert.equal(completed[2].request.body.variables.input.venueId, '67890');
assert.equal(completed[2].request.body.variables.input.featuredPhotoId, '24680');
assert.deepEqual(missingFields(completed[1]), []);
assert.deepEqual(missingFields(completed[2]), []);
assert.deepEqual(missingFields(fanOutEvent(make({ eventbriteOrganizationId: '   ' }))[1]), ['eventbriteOrganizationId']);
for (const value of ['..', '../other', 'https://www.eventbrite.com/', 'two values']) {
  assert.ok(eventErrors(make({ eventbriteOrganizationId: value })).length, value);
}
console.log('Event identifier setup tests passed.');

for (const event of [make(), make({ venue: '', onlineUrl: 'https://example.com/live' }), make({ meetupGroupUrlname: 'community-builders' })]) {
  const target = fanOutEvent(event).find((item) => item.channel === 'Meetup');
  assert.equal(target.request.method, 'POST');
  assert.equal(target.request.url, 'https://api.meetup.com/gql-ext');
  assert.ok(target.request.body.query.includes('createEvent(input: $input)'));
  assert.ok(target.source.includes('https://www.meetup.com/graphql/guide/'));
}
console.log('Meetup endpoint tests passed.');

const storedIds = await import(await load(new URL('event-identifiers.ts', root)));
{
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const ids = { eventbriteOrganizationId: ' 12345 ', meetupGroupUrlname: 'community-builders', meetupVenueId: '67890', meetupPhotoId: '24680', accessToken: 'do-not-store' };
  assert.equal(storedIds.saveEventIdentifiers(() => storage, ids).ok, true);
  const expected = { eventbriteOrganizationId: '12345', meetupGroupUrlname: 'community-builders', meetupVenueId: '67890', meetupPhotoId: '24680' };
  assert.deepEqual(JSON.parse(values.get(storedIds.EVENT_IDENTIFIERS_KEY)), expected);
  assert.deepEqual(storedIds.loadEventIdentifiers(storage).values, expected);
  assert.equal(storedIds.saveEventIdentifiers(() => storage, { ...expected, meetupVenueId: 'https://example.com' }).ok, false);
  assert.deepEqual(storedIds.loadEventIdentifiers(storage).values, expected);
  storage.setItem(storedIds.EVENT_IDENTIFIERS_KEY, '{broken');
  assert.ok(storedIds.loadEventIdentifiers(storage).warning);
  storage.setItem(storedIds.EVENT_IDENTIFIERS_KEY, JSON.stringify({ eventbriteOrganizationId: 5, meetupGroupUrlname: 'bad value', meetupVenueId: '67890' }));
  assert.deepEqual(storedIds.loadEventIdentifiers(storage).values, { ...storedIds.emptyEventIdentifiers(), meetupVenueId: '67890' });
  assert.equal(storedIds.clearEventIdentifiers(() => storage).ok, true);
  assert.equal(values.size, 0);
  const unavailable = () => { throw new Error('unavailable'); };
  assert.equal(storedIds.saveEventIdentifiers(unavailable, expected).ok, false);
  assert.equal(storedIds.clearEventIdentifiers(unavailable).ok, false);
}
console.log('Saved event identifier tests passed.');
