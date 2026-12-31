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
const { formatLimitState, matchesDataFilter, displayLimitKinds } = await import(await load(new URL('format-display.ts', root)));
const { formatMatrix, matrixFor, formatLimitKind } = await import(await load(new URL('formats.ts', root)));
const get = (channel, id) => matrixFor(channel).find((f) => f.id === id);
assert.equal(formatLimitKind(get('X', 'standard'), 'chars'), 'official');
assert.equal(formatLimitKind(get('Facebook', 'post'), 'chars'), 'consensus');
assert.equal(formatLimitKind(get('Moltbook', 'post'), 'chars'), 'official');
assert.equal(formatLimitKind(get('Kit', 'post'), 'chars'), 'unknown');
assert.equal(formatLimitState('TikTok', get('TikTok', 'photo'), 'duration').state, 'na');
assert.equal(formatLimitState('LinkedIn', get('LinkedIn', 'document'), 'duration').state, 'na');
assert.equal(formatLimitState('TikTok', get('TikTok', 'video'), 'duration').state, 'known');
assert.equal(formatLimitState('Facebook', get('Facebook', 'post'), 'duration').state, 'unknown');
assert.equal(formatLimitState('Substack', get('Substack', 'post'), 'duration').state, 'unknown');
assert.equal(matchesDataFilter('TikTok', get('TikTok', 'photo'), 'duration'), false);
assert.equal(matchesDataFilter('Facebook', get('Facebook', 'post'), 'chars'), false);
assert.equal(matchesDataFilter('X', get('X', 'long'), 'archived'), true);
assert.equal(matchesDataFilter('X', get('X', 'standard'), 'complete'), true);
for (const c of formatMatrix) for (const f of c.formats) {
  for (const k of displayLimitKinds) {
    const state = formatLimitState(c.channel, f, k);
    assert.equal(matchesDataFilter(c.channel, f, k), state.state === 'unknown');
    if (state.state === 'na') {
      assert.ok(state.exception.source.startsWith('https://'));
      assert.match(state.exception.checked, /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);
    }
  }
  assert.equal(matchesDataFilter(c.channel, f, ''), true);
}
console.log('Format display and filter tests passed.');
