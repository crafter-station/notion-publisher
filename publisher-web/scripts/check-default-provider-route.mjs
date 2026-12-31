// Default routes for drafts without a brand.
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

const { defaultConnectorFromCatalog, defaultFormat, documentedDefault, previewProviderForConnector } = await loadUrl('../lib/default-provider-route.ts');
const { destinationRoute, unbrandedDestinationRoute } = await loadUrl('../lib/destination-route.ts');

const make = (id, channels, primaryChannels = [], customPrimaryChannels = []) => ({ id, channels, primaryChannels, customPrimaryChannels });
const catalog = [
  make('postly', ['X', 'LinkedIn', 'Facebook', 'YouTube'], ['Facebook']),
  make('typefully', ['X', 'LinkedIn'], ['X']),
  make('composio_linkedin', ['LinkedIn'], ['LinkedIn']),
  make('composio_youtube', ['YouTube'], ['YouTube']),
  make('postiz', ['X', 'LinkedIn', 'Slack'], ['Slack']),
];
assert.equal(defaultConnectorFromCatalog(catalog, 'X', 'standard'), 'typefully');
assert.equal(defaultConnectorFromCatalog(catalog, 'X', 'long'), 'postly');
assert.equal(defaultConnectorFromCatalog(catalog, 'LinkedIn', 'post'), 'postly');
assert.equal(defaultConnectorFromCatalog(catalog, 'Facebook', 'post'), 'postly');
assert.equal(defaultConnectorFromCatalog(catalog, 'YouTube', 'short'), 'postly');
assert.equal(defaultConnectorFromCatalog(catalog, 'Slack', 'post'), 'postiz');
assert.equal(defaultConnectorFromCatalog(catalog, 'LinkedIn', 'newsletter'), 'composio_linkedin');
assert.equal(defaultConnectorFromCatalog(catalog, 'Unknown', 'post'), undefined);
assert.equal(documentedDefault('LinkedIn', 'post', ['composio_linkedin', 'postly'], true), 'composio_linkedin');
const custom = [make('composio_linkedin', ['LinkedIn'], ['LinkedIn'], ['LinkedIn']), make('postly', ['LinkedIn'])];
assert.equal(defaultConnectorFromCatalog(custom, 'LinkedIn', 'post'), 'composio_linkedin');
assert.equal(defaultFormat('X', 'X:long,LinkedIn:post'), 'long');
assert.equal(defaultFormat('LinkedIn', undefined), 'post');
assert.equal(previewProviderForConnector('manual_quora'), 'Manual handoff');

const instances = ['postiz', 'postly'].map((provider, position) => ({
  id: provider + '-default', provider, providerLabel: provider === 'postly' ? 'Postly' : 'Postiz',
  label: 'default', envVarName: '', channels: ['LinkedIn'], position, health: 'configured',
  createdAt: '', updatedAt: '',
}));
const unbranded = unbrandedDestinationRoute('LinkedIn', 'post', instances, catalog);
assert.equal(unbranded.detail.provider, 'Postly');
assert.equal(unbranded.chip, 'via Postly \u00b7 default');
assert.deepEqual(unbrandedDestinationRoute('LinkedIn', 'post', instances, []), destinationRoute('LinkedIn', 'post', null, instances));
const blocked = destinationRoute('LinkedIn', 'post', {
  brand: 'DistilledBrew',
  resolutions: { LinkedIn: { channel: 'LinkedIn', resolved: false, blocked: true } },
}, instances);
assert.equal(blocked.detail.provider, null);
console.log('Default provider route tests passed.');
