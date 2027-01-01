// #184: synced channel copies (primary holds the original, others mirror it
// until edited separately). Pure-model checks, no server needed.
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
const loadUrl = async (path) => import(await load(new URL(path, import.meta.url)));
const { primaryChannelOf, isCustomCopy, unsyncChannel, resyncChannel, normalizePrimary } = await loadUrl('../lib/channel-sync.ts');
const { channelCopy } = await loadUrl('../lib/postiz-versions.ts');

// Primary: X when selected, otherwise first selected channel in MAU order.
assert.equal(primaryChannelOf(['Bluesky', 'LinkedIn', 'X', 'Threads']), 'X');
assert.equal(primaryChannelOf(['Bluesky', 'Threads', 'LinkedIn']), 'LinkedIn');
assert.equal(primaryChannelOf(['Bluesky', 'Mastodon']), 'Bluesky');
assert.equal(primaryChannelOf(['Threads', 'Facebook']), 'Facebook');
assert.equal(primaryChannelOf([]), null);

// Synced channels publish the primary text; unsync starts from it; re-sync drops it.
const base = 'Hello from X';
let versions = {};
assert.equal(isCustomCopy(versions, 'LinkedIn'), false);
assert.equal(channelCopy(versions, base, 'LinkedIn'), base);
versions = unsyncChannel(versions, base, 'LinkedIn');
assert.equal(versions.LinkedIn, base);
assert.equal(isCustomCopy(versions, 'LinkedIn'), true);
versions = { ...versions, LinkedIn: 'LinkedIn only' };
assert.equal(channelCopy(versions, base, 'LinkedIn'), 'LinkedIn only');
assert.equal(channelCopy(versions, base, 'X'), base, 'primary is unchanged by a custom copy');
assert.equal(unsyncChannel(versions, base, 'LinkedIn'), versions, 'unsync keeps an existing custom copy');
versions = resyncChannel(versions, 'LinkedIn');
assert.equal(versions.LinkedIn, undefined);
assert.equal(channelCopy(versions, base, 'LinkedIn'), base);

// Postiz variant keys.
let postiz = unsyncChannel({}, base, 'Threads', true);
assert.deepEqual(postiz, { postiz_Threads: base });
assert.equal(isCustomCopy(postiz, 'Threads', true), true);
assert.equal(isCustomCopy(postiz, 'Threads', false), false);
postiz = resyncChannel({ Threads: 'a', postiz_Threads: 'b' }, 'Threads', true);
assert.deepEqual(postiz, {});

// Removing the primary (X) when the next primary has its own copy: that copy
// becomes the original and still-synced channels keep the previous text.
const removed = normalizePrimary('X text', { LinkedIn: 'LinkedIn text' }, ['LinkedIn', 'Threads', 'Bluesky'], 'LinkedIn');
assert.deepEqual(removed, { base: 'LinkedIn text', versions: { Threads: 'X text', Bluesky: 'X text' } });
for (const [channel, text] of [['LinkedIn', 'LinkedIn text'], ['Threads', 'X text'], ['Bluesky', 'X text']]) {
  assert.equal(channelCopy(removed.versions, removed.base, channel), text, channel + ' effective text is preserved');
}
// Removing X keeps X's text in its own entry, so re-adding X restores it.
const xRemoved = normalizePrimary('X text', { LinkedIn: 'LinkedIn text' }, ['LinkedIn'], 'LinkedIn', 'X');
assert.deepEqual(xRemoved, { base: 'LinkedIn text', versions: { X: 'X text' } });
const xReadded = normalizePrimary(xRemoved.base, xRemoved.versions, ['X', 'LinkedIn'], 'X', 'LinkedIn');
assert.deepEqual(xReadded, { base: 'X text', versions: { LinkedIn: 'LinkedIn text' } });
// Primary without its own copy: nothing changes.
assert.equal(normalizePrimary('X text', { LinkedIn: 'x' }, ['X', 'LinkedIn'], 'X'), null);
assert.equal(normalizePrimary('X text', {}, [], null), null);
// Legacy draft whose primary copy equals the body: no pinning needed.
assert.deepEqual(normalizePrimary('same', { X: 'same' }, ['X', 'Bluesky'], 'X'), { base: 'same', versions: {} });

console.log('[channel-sync-unit] ok');
