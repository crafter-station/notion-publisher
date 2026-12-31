// Batch simulation starts with the destinations selected in the composer.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const cache = new Map();
async function load(url) {
  if (cache.has(url.href)) return cache.get(url.href);
  const source = await readFile(url, 'utf8');
  let js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const imports = [...js.matchAll(/from\s+['"](\.[^'"]+)['"]/g)];
  for (const match of imports) {
    const dep = await load(new URL(match[1] + '.ts', url));
    js = js.replace(match[0], 'from ' + JSON.stringify(dep));
  }
  const data = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
  cache.set(url.href, data);
  return data;
}
const loadUrl = async (path) => import(await load(new URL(path, import.meta.url)));


const { draftBatchSelection } = await loadUrl('../lib/destination-route.ts');
const route = (channel) => ({ channel, resolved: true, routeText: 'via Postly' });
const available = ['X', 'LinkedIn', 'Facebook', 'TikTok'];
assert.deepEqual(draftBatchSelection(['X', 'LinkedIn', 'X'], available, null), { selected: ['X', 'LinkedIn'], omitted: [] });
const brand = {
  brand: 'DistilledBrew',
  resolutions: {
    X: route('X'),
    LinkedIn: route('LinkedIn'),
    Facebook: { channel: 'Facebook', resolved: false },
    TikTok: { ...route('TikTok'), blocked: true },
  },
};
assert.deepEqual(draftBatchSelection([...available, 'Steam'], available, brand), {
  selected: ['X', 'LinkedIn'], omitted: ['Facebook', 'TikTok', 'Steam'],
});
assert.deepEqual(draftBatchSelection(['X', 'Facebook'], ['X'], brand, true), { selected: ['X'], omitted: ['Facebook'] });
assert.deepEqual(draftBatchSelection(['Facebook'], available, brand, true), { selected: ['Facebook'], omitted: [] });
assert.deepEqual(draftBatchSelection([], available, null), { selected: [], omitted: [] });
console.log('Draft batch selection tests passed.');
