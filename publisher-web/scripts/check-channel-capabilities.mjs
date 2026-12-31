import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const cache = new Map();
async function load(url) {
  if (cache.has(url.href)) return cache.get(url.href);
  const source = await readFile(url, 'utf8');
  let js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const match of js.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const dep = await load(new URL(match[1] + '.ts', url));
    js = js.replace(match[0], 'from ' + JSON.stringify(dep));
  }
  const data = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
  cache.set(url.href, data);
  return data;
}

const root = new URL('../lib/', import.meta.url);
const { channelCatalog } = await import(await load(new URL('channels.ts', root)));
const { formatMatrix } = await import(await load(new URL('formats.ts', root)));
const { capabilityFor, catalogCapabilities, CAPABILITY_CHECKED } = await import(
  await load(new URL('channel-capabilities.ts', root))
);

assert.equal(channelCatalog.length, 59, 'catalog has 59 channels');
assert.equal(formatMatrix.length, 59, 'matrix covers 59 channels');
assert.deepEqual(
  formatMatrix.map((row) => row.channel).sort((a, b) => a.localeCompare(b)),
  channelCatalog.map((row) => row.id).sort((a, b) => a.localeCompare(b)),
  'capability matrix covers every catalog channel',
);

const all = catalogCapabilities();
assert.ok(all.length >= 59, 'catalogCapabilities returns every format');
for (const cap of all) {
  assert.match(cap.text.checked, /^\d{4}-\d{2}-\d{2}$/, cap.channel + ' text checked date');
  assert.match(cap.threads.checked, /^\d{4}-\d{2}-\d{2}$/, cap.channel + ' threads checked date');
  assert.match(cap.scheduling.checked, /^\d{4}-\d{2}-\d{2}$/, cap.channel + ' scheduling checked date');
  assert.ok(['official', 'consensus', 'not_found'].includes(cap.text.kind), cap.channel + ' text kind');
  assert.ok(['official', 'consensus', 'not_found'].includes(cap.threads.kind), cap.channel + ' threads kind');
  assert.ok(['official', 'consensus', 'not_found'].includes(cap.scheduling.kind), cap.channel + ' scheduling kind');
  if (cap.text.kind !== 'not_found') {
    assert.ok(cap.text.sources.length > 0, cap.channel + ' text sources');
    assert.ok(typeof cap.text.value === 'number', cap.channel + ' numeric text limit');
  } else {
    assert.equal(cap.text.value, null, cap.channel + ' unknown text is null');
    assert.ok(Array.isArray(cap.text.sources), cap.channel + ' searched pages recorded');
  }
  for (const option of cap.options) {
    assert.ok(option.sourced.sources.length > 0, cap.channel + ' option ' + option.id);
    assert.equal(option.sourced.checked, CAPABILITY_CHECKED);
  }
}

const threads = capabilityFor('Threads', 'post');
assert.equal(threads.text.value, 500);
assert.equal(threads.text.unit, 'characters');
assert.equal(threads.threads.value, true);
assert.equal(threads.threads.kind, 'official');

const bluesky = capabilityFor('Bluesky', 'post');
assert.equal(bluesky.text.value, 300);
assert.equal(bluesky.text.unit, 'graphemes');
assert.equal(bluesky.threads.value, true);

const mastodon = capabilityFor('Mastodon', 'post');
assert.equal(mastodon.text.value, 500);
assert.equal(mastodon.text.unit, 'Mastodon characters');
assert.equal(mastodon.scheduling.value, true);
assert.equal(mastodon.scheduling.kind, 'official');

const x = capabilityFor('X', 'standard');
assert.equal(x.text.value, 280);
assert.equal(x.text.unit, 'X weighted characters');
assert.equal(x.scheduling.value, false);
assert.ok(x.options.some((option) => option.id === 'poll'));
assert.ok(x.options.some((option) => option.id === 'reply_settings'));

const xLong = capabilityFor('X', 'long');
assert.equal(xLong.text.unit, 'characters');
assert.equal(xLong.text.value, 25000);

const facebook = capabilityFor('Facebook', 'post');
assert.equal(facebook.text.value, null);
assert.equal(facebook.text.kind, 'not_found');
assert.equal(facebook.scheduling.value, true);

const youtube = capabilityFor('YouTube', 'video');
assert.equal(youtube.scheduling.value, true);
assert.ok(youtube.options.some((option) => option.id === 'privacyStatus'));

const pinterest = capabilityFor('Pinterest', 'pin');
assert.ok(pinterest.options.some((option) => option.id === 'pinterest_board'));

const reddit = capabilityFor('Reddit', 'post');
assert.ok(reddit.options.some((option) => option.id === 'reddit_flair'));
assert.ok(reddit.options.some((option) => option.id === 'over_18'));

const moltbook = capabilityFor('Moltbook', 'post');
assert.equal(moltbook.text.kind, 'not_found');
assert.equal(moltbook.threads.kind, 'not_found');
assert.equal(moltbook.scheduling.kind, 'not_found');

console.log('Channel capabilities: ' + channelCatalog.length + ' channels, ' + all.length + ' format rows.');
