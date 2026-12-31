// Run 33: destination details and chips must use the same resolved route.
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
const { destinationRoute } = await loadUrl('../lib/destination-route.ts');
const { providerCapabilities, routeForFormat } = await loadUrl('../lib/provider-capabilities.ts');

const channels = [...new Set([...providerCapabilities.map((c) => c.channel), 'LinkedIn', 'Reddit'])];
const instances = channels.map((channel, i) => ({
  id: 'default-' + i, provider: 'postiz', providerLabel: 'Postiz', label: 'default',
  envVarName: 'POSTIZ_API_KEY', channels: [channel], position: i, health: 'configured',
  createdAt: '', updatedAt: '',
}));

const regression = destinationRoute('LinkedIn', 'post', {
  brand: 'DistilledBrew',
  resolutions: {
    LinkedIn: { channel: 'LinkedIn', resolved: true, brand: 'DistilledBrew', provider: 'postly', providerLabel: 'Postly', routeText: 'via Postly · DistilledBrew' },
  },
}, instances);
assert.equal(regression.chip, 'via Postly · DistilledBrew');
assert.equal(regression.detail.provider, 'Postly');
assert.match(regression.detail.label, /^Route: Postly$/);
assert.doesNotMatch(regression.detail.label + regression.detail.reason, /Postiz/);

const providers = [['postly', 'Postly'], ['typefully', 'Typefully'], ['postiz', 'Postiz'], ['upload_post', 'Upload-Post']];
for (const brand of ['TheVeller', 'DistilledBrew']) {
  for (const channel of channels) {
    for (const [provider, providerLabel] of providers) {
      const routeText = 'via ' + providerLabel + ' · ' + brand;
      const result = destinationRoute(channel, 'post', {
        brand,
        resolutions: { [channel]: { channel, resolved: true, brand, provider, providerLabel, routeText } },
      }, instances);
      assert.equal(result.chip, routeText);
      assert.equal(result.detail.provider, providerLabel, brand + ' ' + channel);
      assert.equal(result.detail.label, 'Route: ' + providerLabel);
      assert.ok(result.detail.reason.includes('Selected for ' + brand));
    }
    for (const blocked of [false, true]) {
      const result = destinationRoute(channel, 'post', {
        brand,
        resolutions: { [channel]: { channel, resolved: false, blocked, reason: blocked ? 'Guard: another brand.' : brand + ' has no account mapped for ' + channel + '.' } },
      }, instances);
      assert.equal(result.chip, null, 'unresolved brand route must not fall back to another account');
      assert.equal(result.detail.provider, null);
      assert.equal(result.detail.label, blocked ? 'Blocked' : 'Manual handoff');
    }
    const pending = destinationRoute(channel, 'post', { brand, resolutions: {} }, instances);
    assert.equal(pending.chip, null);
    assert.equal(pending.detail.label, 'Resolving route');
  }
}
const fallback = destinationRoute('LinkedIn', 'post', null, instances);
assert.equal(fallback.detail.provider, 'Postiz');
assert.equal(fallback.chip, 'via Postiz · default');
assert.deepEqual(destinationRoute('LinkedIn', 'post', null, []).detail, routeForFormat('LinkedIn', 'post'));
console.log('Destination route unit tests passed for every channel and both brands.');
