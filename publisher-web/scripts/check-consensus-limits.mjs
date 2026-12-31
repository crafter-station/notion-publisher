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

function independentKey(url) {
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^www\./, '');
  if (host === 'github.com' || host === 'raw.githubusercontent.com') {
    const owner = parsed.pathname.split('/').filter(Boolean)[0];
    return 'github:' + (owner ?? host);
  }
  const parts = host.split('.');
  return parts.slice(-2).join('.');
}

const root = new URL('../lib/', import.meta.url);
const { capabilityFor, catalogCapabilities } = await import(await load(new URL('channel-capabilities.ts', root)));
const { formatLimitKind, formatMatrix } = await import(await load(new URL('formats.ts', root)));
const { validate } = await import(await load(new URL('validate-post.ts', root)));

for (const cap of catalogCapabilities()) {
  if (cap.text.kind === 'consensus') {
    assert.ok(typeof cap.text.value === 'number', cap.channel + ' consensus text is numeric');
    assert.ok(cap.text.sources.length >= 3, cap.channel + ' consensus has ≥3 sources');
    assert.ok(
      new Set(cap.text.sources.map(independentKey)).size >= 3,
      cap.channel + ' consensus sources are independent: ' + cap.text.sources.join(', '),
    );
    for (const url of cap.text.sources) assert.ok(url.startsWith('https://'), cap.channel + ' https source');
  }
  if (cap.scheduling.kind === 'consensus') {
    assert.equal(cap.scheduling.value, true, cap.channel + ' consensus scheduling is true');
    assert.ok(new Set(cap.scheduling.sources.map(independentKey)).size >= 3, cap.channel + ' scheduling sources independent');
  }
}

const facebook = capabilityFor('Facebook', 'post');
assert.equal(facebook.text.kind, 'consensus');
assert.equal(facebook.text.value, 63206);
const facebookOver = validate({ body: 'a'.repeat(63207) }, 'Facebook');
assert.equal(facebookOver.blocking, false);
assert.ok(facebookOver.warnings.some((item) => item.code === 'text_limit'));
assert.equal(facebookOver.errors.filter((item) => item.code === 'text_limit').length, 0);

const xOver = validate({ body: 'a'.repeat(281) }, 'X');
assert.equal(xOver.capability.text.kind, 'official');
assert.equal(xOver.blocking, true);
assert.ok(xOver.errors.some((item) => item.code === 'text_limit'));

const gbp = capabilityFor('GoogleBusinessProfile', 'post');
assert.equal(gbp.text.kind, 'consensus');
assert.equal(gbp.text.value, 1500);
assert.equal(gbp.scheduling.kind, 'official');
assert.equal(gbp.scheduling.value, true);

const github = capabilityFor('GitHubReleases', 'post');
assert.equal(github.text.kind, 'consensus');
assert.equal(github.text.value, 125000);

const ytShort = capabilityFor('YouTube', 'short');
assert.equal(ytShort.text.kind, 'official');
assert.equal(ytShort.text.value, 5000);

const moltbook = capabilityFor('Moltbook', 'post');
assert.equal(moltbook.text.kind, 'official');
assert.equal(moltbook.text.value, 40000);
assert.equal(moltbook.scheduling.kind, 'not_found');
const moltbookOver = validate({ title: 'Hello', body: 'a'.repeat(40001) }, 'Moltbook');
assert.equal(moltbookOver.blocking, true);
assert.ok(moltbookOver.errors.some((item) => item.code === 'text_limit'));

const story = formatMatrix.find((row) => row.channel === 'Instagram').formats.find((item) => item.id === 'story');
assert.equal(formatLimitKind(story, 'chars'), 'unknown', 'one Buffer story-caption number does not fill Instagram story');

const reddit = capabilityFor('Reddit', 'post');
assert.equal(reddit.scheduling.kind, 'official');
assert.equal(reddit.scheduling.value, true);

const substack = capabilityFor('Substack', 'post');
assert.equal(substack.scheduling.kind, 'official');
assert.equal(substack.scheduling.value, true);

const linkedin = capabilityFor('LinkedIn', 'post');
assert.equal(linkedin.scheduling.kind, 'official');
assert.equal(linkedin.scheduling.value, true);

const telegram = capabilityFor('Telegram', 'post');
assert.equal(telegram.scheduling.kind, 'not_found', 'Publer + Postiz + a scheduler blog is not three listed-provider sources');

for (const channel of ['Threads', 'Bluesky', 'Instagram', 'TikTok', 'Pinterest']) {
  const cap = capabilityFor(channel);
  assert.equal(cap.scheduling.kind, 'consensus', channel + ' scheduling via providers');
  assert.equal(cap.scheduling.value, true);
}

console.log('Consensus limit evidence and validate() severity checks passed.');
