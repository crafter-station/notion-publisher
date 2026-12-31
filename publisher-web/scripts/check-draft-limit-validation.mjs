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
const { validateDraftText } = await import(await load(new URL('draft-limit-validation.ts', root)));
const { formatMatrix } = await import(await load(new URL('formats.ts', root)));

function check(channel, format, { body = '', title = '', settings = {}, hasMedia = false } = {}, id = 'body') {
  const [result] = validateDraftText([{ channel, format }], { title, bodyFor: () => body, settings, hasMedia });
  const found = result.checks.find((c) => c.id === id);
  assert.ok(found, channel + ':' + format + ' has ' + id);
  return found;
}

assert.equal(check('X', 'standard', { body: 'a'.repeat(280) }).status, 'ok');
const over = check('X', 'standard', { body: 'a'.repeat(281) });
assert.equal(over.status, 'warning');
assert.match(over.message, /Exceeds the limit by 1/);
assert.ok(over.sources[0].startsWith('https://docs.x.com/'));
assert.equal(check('X', 'long', { body: 'a'.repeat(281) }).status, 'ok');
assert.equal(check('X', 'long', { body: 'a' }).archived, true);
assert.match(check('X', 'thread', { body: 'short\n\n\n\n' + 'a'.repeat(281) }).message, /Post 2: 281/);

assert.equal(check('Bluesky', 'post', { body: '👨‍👩‍👧‍👦'.repeat(300) }).status, 'ok');
assert.equal(check('Farcaster', 'post', { body: 'é'.repeat(512) }).status, 'ok');
assert.equal(check('Farcaster', 'post', { body: 'é'.repeat(513) }).status, 'warning');
assert.equal(check('TikTok', 'photo', { body: 'a'.repeat(3000) }).status, 'ok');
assert.equal(check('TikTok', 'video', { body: 'a'.repeat(2201) }).status, 'warning');
assert.equal(check('Mastodon', 'post', { body: 'a'.repeat(477) + ' https://example.com/' + 'b'.repeat(300) }).status, 'warning');
assert.equal(check('Mastodon', 'post', { body: 'a'.repeat(476) + ' https://example.com/' + 'b'.repeat(300) }).status, 'ok');

assert.equal(check('YouTube', 'short', { title: 'a'.repeat(101) }, 'title').status, 'warning');
assert.equal(check('YouTube', 'short', { title: 'ok' }, 'body').status, 'ok');
assert.equal(check('YouTube', 'short', { title: 'ok', body: 'a'.repeat(5001) }, 'body').status, 'warning');
assert.equal(check('YouTube', 'short', { title: 'ok' }, 'body').kind, 'official');
assert.equal(check('YouTube', 'video', { settings: { shared_description: 'a'.repeat(5001) } }, 'description').status, 'warning');
assert.equal(check('ProductHunt', 'launch', { title: 'a'.repeat(41), settings: { producthunt_tagline: 'a'.repeat(61) } }, 'tagline').status, 'warning');
assert.equal(check('ProductHunt', 'launch', { title: 'a'.repeat(41) }, 'title').status, 'warning');
assert.equal(check('Reddit', 'post', { title: 'a'.repeat(301), settings: { reddit_title: 'short' } }, 'title').status, 'ok');
assert.equal(check('Reddit', 'post', { title: 'a'.repeat(301), settings: { reddit_title: 'short' } }, 'draft-title').status, 'warning');
assert.equal(check('Devto', 'article', { title: 'a '.repeat(128) }, 'title').status, 'ok');
assert.equal(check('Devto', 'article', { title: 'a'.repeat(129) }, 'title').sources[0], 'https://github.com/forem/forem/blob/main/app/models/article.rb');
assert.equal(check('Tumblr', 'post', { body: 'a'.repeat(4097) }, 'paragraph').status, 'warning');
assert.equal(check('Telegram', 'post', { body: 'a'.repeat(1025) }).status, 'ok');
assert.equal(check('Telegram', 'post', { body: 'a'.repeat(1025), hasMedia: true }).status, 'warning');

const facebookOk = check('Facebook', 'post', { body: 'text' });
assert.equal(facebookOk.status, 'ok');
assert.equal(facebookOk.kind, 'consensus');
assert.ok(facebookOk.sources.length >= 3);
const facebookOver = check('Facebook', 'post', { body: 'a'.repeat(63207) });
assert.equal(facebookOver.status, 'warning');
assert.equal(facebookOver.kind, 'consensus');
for (const channel of ['Quora', 'HackerNews']) {
  const c = check(channel, channel === 'HackerNews' ? 'submission' : 'post', { body: 'text' });
  assert.equal(c.status, 'unknown');
  assert.match(c.message, /no hallado/);
  assert.deepEqual(c.sources, []);
}
assert.equal(check('Missing', 'post').status, 'unknown');

const all = validateDraftText(
  formatMatrix.flatMap((c) => c.formats.slice(0, 1).map((f) => ({ channel: c.channel, format: f.id }))),
  { title: 'Title', bodyFor: () => 'Body', settings: {} },
);
assert.equal(all.length, 58);
for (const r of all) for (const c of r.checks) {
  if (c.status === 'ok' || c.status === 'warning') {
    assert.ok(c.sources.length > 0, r.channel + ' ' + c.id + ' has a source');
    assert.match(c.checked ?? '', /^\d{4}-\d{2}-\d{2}$/);
  }
}
for (const group of formatMatrix) for (const f of group.formats) {
  validateDraftText([{ channel: group.channel, format: f.id }], { title: '', bodyFor: () => '', settings: {} });
}
console.log('Draft text limit validation tests passed for ' + all.length + ' channels.');
