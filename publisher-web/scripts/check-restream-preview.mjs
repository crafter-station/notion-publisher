// Restream dry-run requests follow the official Events API.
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
const { buildProviderDryRun } = await import(await load(new URL('provider-dry-run.ts', root)));
const { restreamPreview } = await import(await load(new URL('restream-preview.ts', root)));
const d = { channel: 'Twitch', format: 'live' };
const draft = (settings = {}) => ({ title: 'Draft title', bodyFor: () => 'Stream description', settings });
const p = buildProviderDryRun(d, 'Restream', draft({ stream_title: 'Live title', stream_start: '2027-01-14T19:00:00-05:00' }), [], 'studio');
assert.equal(p.request.url, 'https://api.restream.io/v2/user/events/new');
assert.equal(p.request.method, 'POST');
assert.deepEqual(p.request.body, { streamType: 'studio', title: 'Live title', description: 'Stream description', scheduledFor: '2027-01-15T00:00:00.000Z' });
assert.equal(p.dryRunOnly, true);
assert.equal(p.liveAllowed, false);
assert.equal(p.sent, false);
assert.equal(buildProviderDryRun(d, 'Livepush', draft()).request, undefined);
assert.equal(buildProviderDryRun(d, null, draft()).request, undefined);
const unscheduled = restreamPreview({ title: 'Title', description: '', settings: {} });
assert.deepEqual(unscheduled.body, { streamType: 'encoder', title: 'Title' });
assert.equal(restreamPreview({ title: 'Title', description: '', settings: { event_start: '2027-01-14T19:00:00Z' } }).body.scheduledFor, '2027-01-14T19:00:00.000Z');
for (const start of ['2027-01-14 19:00', '2027-01-14T19:00:00', '2027-02-30T19:00:00Z', '2027-01-14T24:00:00Z', 'tomorrow']) {
  const bad = buildProviderDryRun(d, 'Restream', draft({ stream_start: start }));
  assert.equal(bad.status, 'needs review', start);
  assert.equal(bad.request.body.scheduledFor, undefined, start);
}
const attached = buildProviderDryRun(d, 'Restream', draft(), [{ id: 'local', mime: 'image/png', bytes: 10 }]);
assert.ok(attached.missing.some((v) => v.includes('Attached files')));
assert.deepEqual(Object.keys(attached.request.body).sort(), ['description', 'streamType', 'title']);
console.log('Restream dry-run request tests passed.');
