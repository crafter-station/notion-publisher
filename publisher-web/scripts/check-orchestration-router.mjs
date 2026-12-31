// Orchestration router: quota, brand, capability, deterministic fallback. Mocks only.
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
    const dep = await load(new URL(match[1].endsWith('.ts') ? match[1] : match[1] + '.ts', url));
    js = js.replace(match[0], 'from ' + JSON.stringify(dep));
  }
  const data = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
  cache.set(url.href, data);
  return data;
}
const { pickRoute, remainingPosts, registerProviderAdapter, getProviderAdapter, toRouteAccount } = await import(
  await load(new URL('../lib/orchestration/index.ts', import.meta.url))
);

assert.equal(getProviderAdapter('buffer').implementation, 'existing', 'Buffer live adapter replaces the built-in preview');
assert.equal(getProviderAdapter('metricool').implementation, 'existing', 'Metricool live adapter replaces the built-in preview');
assert.equal(getProviderAdapter('zernio').implementation, 'existing', 'Zernio live adapter replaces the built-in preview');
assert.equal(getProviderAdapter('buffer').envBase, 'BUFFER_API_KEY');
assert.equal(getProviderAdapter('metricool').envBase, 'METRICOOL_API_TOKEN');
assert.equal(getProviderAdapter('zernio').envBase, 'ZERNIO_API_KEY');
assert.ok(getProviderAdapter('metricool').supportedChannels.includes('Bluesky'));
assert.equal(getProviderAdapter('metricool').supportedChannels.includes('Twitch'), false);
assert.ok(getProviderAdapter('zernio').supportedChannels.includes('Snapchat'));
assert.ok(getProviderAdapter('zernio').supportedChannels.includes('X'));

const zernio = (id, label, postsUsed, position, brandId = 'brand-a') => toRouteAccount({
  id, provider: 'zernio', providerLabel: 'Zernio', label, envVarName: 'ZERNIO_API_KEY',
  channels: ['X', 'Instagram'], position, health: 'configured', brandId,
  discoveredChannels: [
    { id: 'X', nativeId: 'x-1', source: 'mock' },
    { id: 'Instagram', nativeId: 'ig-1', source: 'mock' },
  ],
  quota: { channelLimit: 2, postLimit: 10, period: 'plan', channelsUsed: 2, postsUsed },
});

const a = zernio('acc-a', 'Free A', 10, 1);
const b = zernio('acc-b', 'Free B', 1, 2);
assert.equal(remainingPosts(a), 0);
assert.equal(remainingPosts(b), 9);

const pick = pickRoute({ brandId: 'brand-a', channel: 'X' }, [a, b]);
assert(pick, 'router picks an account');
assert.equal(pick.account.id, 'acc-b', 'exhausted free-plan posts lose to remaining quota');
assert.match(pick.explanation, /Free B/);
assert.match(pick.explanation, /no remaining free posts/);
assert.equal(pick.chip, 'via Zernio \u00b7 Free B');

const bothOpen = pickRoute({ brandId: 'brand-a', channel: 'X' }, [zernio('acc-a', 'Free A', 1, 1), zernio('acc-b', 'Free B', 1, 2)]);
assert.equal(bothOpen.account.id, 'acc-a', 'same quota uses position then id');

const otherBrand = pickRoute({ brandId: 'brand-a', channel: 'X' }, [zernio('foreign', 'Other', 0, 1, 'brand-b'), b]);
assert.equal(otherBrand.account.id, 'acc-b', 'other brand accounts are excluded');

const mappedOpen = pickRoute(
  { brandId: 'brand-a', channel: 'X', preferredAccountId: 'acc-a' },
  [zernio('acc-a', 'Free A', 2, 1), zernio('acc-b', 'Free B', 2, 2)],
);
assert.equal(mappedOpen.account.id, 'acc-a', 'brand mapping wins when both accounts still have quota');

const typefully = toRouteAccount({
  id: 'tf-1', provider: 'typefully', providerLabel: 'Typefully', label: 'default',
  envVarName: 'TYPEFULLY_API_KEY', channels: ['X', 'Threads'], position: 1, health: 'configured',
  brandId: 'brand-a',
});
const social = pickRoute({ brandId: 'brand-a', channel: 'X' }, [b, typefully]);
assert.equal(social.account.id, 'tf-1', 'unlimited Typefully outranks a free Zernio account');

assert.equal(pickRoute({ brandId: 'brand-a', channel: 'Reddit' }, [a, b]), null, 'unsupported channel is not routed');

let replaced = false;
registerProviderAdapter({
  id: 'zernio',
  label: 'Zernio Live',
  envBase: 'ZERNIO_API_KEY',
  fallbackRank: 30,
  kind: 'social',
  implementation: 'preview adapter',
  supportedChannels: ['X'],
  media: ['text'],
  scheduling: true,
  quota: { channelLimit: 2, postLimit: 10, period: 'plan' },
  discoverChannels() {
    replaced = true;
    return [{ id: 'X', nativeId: 'x', source: 'discovered' }];
  },
});
assert.equal(getProviderAdapter('zernio').label, 'Zernio Live', 'same id replaces the built-in preview adapter');
getProviderAdapter('zernio').discoverChannels({ accountId: 'x', envVarName: 'ZERNIO_API_KEY', mock: true });
assert.equal(replaced, true);

console.log('Orchestration router passed: quota fallback, brand isolation, Typefully rank, adapter replace. Mocks only.');
