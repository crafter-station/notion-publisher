// Platform-specific character counting in the composer.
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
const { countPlatformText, splitPlatformText, graphemes } = await import(await load(new URL('platform-text.ts', root)));
const { editorCount, splitEditorPost } = await import(await load(new URL('editor-text.ts', root)));
const { validateDraftText } = await import(await load(new URL('draft-limit-validation.ts', root)));
const x = (t) => countPlatformText(t, 'X weighted characters');
assert.equal(x('Hello'), 5);
assert.equal(x('日本語'), 6);
assert.equal(x('e\u0301'), 1);
assert.equal(x('👨‍👩‍👧‍👦'), 2);
assert.equal(x('🇵🇪'), 2);
assert.equal(x('1️⃣'), 2);
assert.equal(x('1#'), 2);
assert.equal(x('https://a.co'), 23);
assert.equal(x('See https://example.com/a/very/long/path.'), 4 + 23 + 1);
assert.equal(x('(https://example.com/wiki/Test_(one))'), 25);
assert.equal(editorCount('X', '日'.repeat(140), []).charCount, 280);
assert.equal(editorCount('X', 'a'.repeat(281), [{ channel: 'X', format: 'long' }]).maxChars, 25000);
assert.equal(editorCount('Bluesky', '👨‍👩‍👧‍👦'.repeat(3), []).charCount, 3);
assert.equal(editorCount('Farcaster', 'abc', []).charCount, 3);
assert.equal(editorCount('Farcaster', 'abc', [{ channel: 'Farcaster', format: 'post' }]).unit, null);

const body = (channel, format, text) => validateDraftText([{ channel, format }], { title: '', bodyFor: () => text, settings: {} })[0].checks[0];
assert.equal(body('X', 'standard', '日'.repeat(141)).status, 'warning');
assert.equal(body('X', 'thread', 'a'.repeat(256) + ' https://example.com/' + 'b'.repeat(300)).status, 'ok');

for (const [channel, text] of [
  ['X', '日本語の文章です。'.repeat(60)],
  ['X', ('Read https://example.com/' + 'long-path/'.repeat(12) + ' today. ').repeat(30)],
  ['Bluesky', '👨‍👩‍👧‍👦'.repeat(650)],
  ['Mastodon', ('word '.repeat(20) + 'https://example.com/' + 'x'.repeat(100) + ' ').repeat(12)],
]) {
  const parts = splitEditorPost(channel, text, []);
  assert.ok(parts.length > 1, channel);
  for (const part of parts) {
    assert.ok(part.trim(), channel);
    const c = editorCount(channel, part, []);
    assert.ok(c.charCount <= c.maxChars, channel + ': ' + c.charCount);
    if (channel === 'Bluesky') assert.ok(graphemes(part).every((g) => g === '👨‍👩‍👧‍👦'));
  }
  assert.equal(parts.join('').replace(/\s/gu, ''), text.replace(/\s/gu, ''));
  if (channel === 'X' && text.startsWith('Read')) {
    const links = parts.join(' ').match(/https?:\/\/\S+/g) ?? [];
    assert.equal(links.length, 30);
  }
}
assert.deepEqual(splitPlatformText('short', 280, 'X weighted characters'), ['short']);
assert.deepEqual(splitEditorPost('X', 'a'.repeat(300), [{ channel: 'X', format: 'long' }]), ['a'.repeat(300)]);
console.log('Platform character counting and thread splitting tests passed.');

const { previewCount } = await import(await load(new URL('preview-count.ts', root)));
const { validateChannelCaption } = await import(await load(new URL('caption-validator.ts', root)));
for (const [channel, format, text] of [
  ['X', 'standard', '日本語 https://example.com/a/very/long/path'],
  ['X', 'long', 'x'.repeat(300)],
  ['Bluesky', 'post', '👨‍👩‍👧‍👦'.repeat(4)],
  ['Mastodon', 'post', 'https://example.com/' + 'a'.repeat(100)],
  ['TikTok', 'photo', '😀'.repeat(3)],
  ['ProductHunt', 'launch', 'p'.repeat(300)],
  ['Facebook', 'post', 'Hello'],
]) {
  const shown = previewCount(channel, text, { destinations: channel + ':' + format });
  const draftCheck = body(channel, format, text);
  if (shown.max === null) assert.equal(draftCheck.status, 'unknown', channel);
  else {
    assert.ok(draftCheck.message.startsWith(shown.count.toLocaleString('en-US') + ' / ' + shown.max.toLocaleString('en-US')), channel + ': ' + JSON.stringify(shown) + ' / ' + draftCheck.message);
  }
}
assert.equal(previewCount('Telegram', 'Caption', {}, ['image/png']).max, 1024);
assert.equal(validateChannelCaption('X', '日本語'.repeat(47)).valid, false);
assert.equal(validateChannelCaption('X', 'a'.repeat(300), { format: 'long' }).valid, true);
assert.equal(validateChannelCaption('Bluesky', '👨‍👩‍👧‍👦'.repeat(300)).valid, true);
assert.equal(validateChannelCaption('ProductHunt', 'p'.repeat(500), { title: 'Product' }).valid, true);
assert.equal(validateChannelCaption('ProductHunt', 'p'.repeat(501), { title: 'Product' }).valid, false);
assert.equal(validateChannelCaption('TikTok', 'a'.repeat(2500), { format: 'photo' }).valid, true);
console.log('Preview and dispatch counts agree with sourced draft checks.');

// Expected values generated with the official twitter-text 3.1.0 package.
for (const [text, expected] of [
  [
    "example.com",
    23
  ],
  [
    "x.co",
    23
  ],
  [
    "www.theveller.dev/projects/a/very/long/path",
    23
  ],
  [
    "See example.com.",
    28
  ],
  [
    "name@example.com",
    16
  ],
  [
    "#example.com",
    12
  ],
  [
    "@example.com",
    12
  ],
  [
    "_example.com",
    12
  ],
  [
    "(theveller.dev/a_(b))",
    25
  ],
  [
    "hello.unknown",
    13
  ],
  [
    "ñandú.com",
    24
  ],
  [
    "HTTPS://EXAMPLE.COM",
    23
  ],
  [
    "example.com?query=yes",
    33
  ],
  [
    "https://t.co/abc/extra",
    29
  ],
  [
    "😀 example.com and peru.pe",
    54
  ],
  [
    "https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    23
  ]
]) {
  assert.equal(x(text), expected, text);
}
{
  const bare = 'www.example.com/' + 'long-path/'.repeat(12);
  const text = ('Read ' + bare + ' today ').repeat(30);
  const parts = splitPlatformText(text.trim(), 280, 'X weighted characters');
  assert.ok(parts.length > 1);
  for (const part of parts) assert.ok(x(part) <= 280);
  assert.equal(parts.join(' ').split(bare).length - 1, 30);
  assert.equal(countPlatformText('x.co', 'characters'), 4);
  assert.equal(body('X', 'standard', 'a'.repeat(256) + ' x.co').status, 'ok');
  assert.equal(body('X', 'standard', 'a'.repeat(257) + ' x.co').status, 'warning');
  assert.equal(previewCount('X', 'x.co', { destinations: 'X:standard' }).count, 23);
  assert.equal(validateChannelCaption('X', 'x.co').charCount, 23);
}
console.log('X links without a protocol passed.');
