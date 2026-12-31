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
const { brandPreviewRoute, buildProviderDryRun, providersForDestination } = await import(await load(new URL('provider-dry-run.ts', root)));
const draft = { title: 'Release', bodyFor: (channel) => channel === 'Spotify' ? 'Spotify notes' : 'Notes', settings: {} };
const spotify = { channel: 'Spotify', format: 'post' };
assert.deepEqual(providersForDestination(spotify).map((c) => c.provider), ['ONCE']);
const preview = buildProviderDryRun(spotify, 'ONCE', draft);
assert.equal(preview.dryRunOnly, undefined);
assert.equal(preview.liveAllowed, undefined);
assert.equal(preview.sent, false);
assert.equal(preview.capability, 'documented');
assert.equal(preview.content.body, 'Spotify notes');
assert.match(preview.implementation, /Stub/);
assert.ok(preview.sources[0].startsWith('https://docs.once.app/'));
const deezer = buildProviderDryRun({ channel: 'Deezer', format: 'post' }, 'ONCE', draft);
assert.equal(deezer.capability, 'unverified');
assert.deepEqual(deezer.sources, []);
const video = buildProviderDryRun({ channel: 'YouTube', format: 'short' }, 'Postly', { ...draft, title: '' });
assert.equal(video.status, 'needs review');
assert.ok(video.missing.includes('Title is required.'));
assert.ok(video.missing.includes('A video is required.'));
const long = buildProviderDryRun({ channel: 'X', format: 'standard' }, 'Typefully', { ...draft, bodyFor: () => 'a'.repeat(281) });
assert.ok(long.warnings.some((c) => c.check === 'Text'));
const manual = buildProviderDryRun({ channel: 'Quora', format: 'post' }, null, draft);
assert.equal(manual.capability, 'manual handoff');
assert.deepEqual(manual.sources, []);
const unknown = buildProviderDryRun({ channel: 'X', format: 'standard' }, 'Unknown', draft);
assert.equal(unknown.capability, 'unverified');
assert.deepEqual(unknown.sources, []);
assert.equal(brandPreviewRoute({ channel: 'X', format: 'standard' }, null), null);
const resolved = (channel, provider, label, brand = 'TheVeller') => ({
  channel, resolved: true, provider, providerLabel: label, brand, routeText: channel + ' via ' + label + ' · ' + brand,
});
const brandContext = {
  brand: 'TheVeller',
  resolutions: {
    X: resolved('X', 'typefully', 'Typefully'),
    LinkedIn: resolved('LinkedIn', 'postly', 'Postly'),
    Facebook: resolved('Facebook', 'postly', 'Postly'),
    Twitch: { channel: 'Twitch', resolved: false, reason: 'TheVeller has no account mapped for Twitch. Manual handoff.' },
    Threads: { ...resolved('Threads', 'typefully', 'Typefully'), blocked: true, reason: "Guard: this route points to another brand's account." },
    Bluesky: resolved('Bluesky', 'unknown-provider', 'Unknown provider'),
  },
};
for (const [channel, format, provider] of [['X', 'standard', 'Typefully'], ['LinkedIn', 'post', 'Postly'], ['Facebook', 'post', 'Postly'], ['Twitch', 'live', ''], ['Threads', 'post', ''], ['Bluesky', 'post', ''], ['Instagram', 'post', '']]) {
  const route = brandPreviewRoute({ channel, format }, brandContext);
  assert.equal(route.provider, provider, channel);
  const result = buildProviderDryRun({ channel, format }, route.provider || null, draft);
  assert.equal(result.liveAllowed, undefined);
  assert.equal(result.sent, false);
}
assert.match(brandPreviewRoute({ channel: 'Bluesky', format: 'post' }, brandContext).note, /no preview capability/);
assert.match(brandPreviewRoute({ channel: 'Instagram', format: 'post' }, brandContext).note, /Waiting for/);
console.log('Provider dry-run preview tests passed.');
