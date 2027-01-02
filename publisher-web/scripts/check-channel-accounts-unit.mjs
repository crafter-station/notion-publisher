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
const {
  collectChannelAccounts,
  destinationUsesAccount,
  resolveBundleAccounts,
  toggleChannelAccount,
} = await loadUrl('../lib/channel-accounts.ts');
const { parseDestinations, serializeDestinations } = await loadUrl('../lib/destination-formats.ts');

const brands = [
  {
    id: 'brew',
    name: 'DistilledBrew',
    handle: '@distilledbrew',
    routes: [{ channel: 'Mastodon', instanceId: 'tf-brew', provider: 'typefully', providerLabel: 'Typefully', accountLabel: 'distilledbrew', status: 'connected' }],
  },
  {
    id: 'veller',
    name: 'TheVeller',
    handle: '@theveller',
    routes: [{ channel: 'Mastodon', instanceId: 'tf-default', provider: 'typefully', providerLabel: 'Typefully', accountLabel: 'default', status: 'connected' }],
  },
];
const instances = [
  { id: 'tf-brew', provider: 'typefully', providerLabel: 'Typefully', label: 'distilledbrew', brandId: 'brew', status: 'connected', health: 'configured', channels: ['X', 'Mastodon'], discoveredChannels: [{ id: 'Mastodon', handle: '@brew.social' }] },
  { id: 'tf-default', provider: 'typefully', providerLabel: 'Typefully', label: 'default', brandId: 'veller', status: 'error', statusMessage: 'The provider rejected this key.', health: 'configured', channels: ['Mastodon'] },
];

const accounts = collectChannelAccounts(brands, instances);
const mastodon = accounts.filter((account) => account.channel === 'Mastodon');
assert.equal(mastodon.length, 2, 'same Mastodon account from route and instance must collapse to one row per brand account');
assert.deepEqual(mastodon.map((account) => account.brandName).sort(), ['DistilledBrew', 'TheVeller']);
assert.equal(mastodon.find((account) => account.brandId === 'brew')?.handle, '@brew.social');
assert.equal(mastodon.find((account) => account.brandId === 'veller')?.healthLabel, 'Error');
assert.equal(mastodon.find((account) => account.brandId === 'veller')?.selectable, false);

const brew = mastodon.find((account) => account.brandId === 'brew');
let selected = toggleChannelAccount([], brew, accounts, 'brew');
assert.equal(selected.length, 1);
assert.equal(selected[0].accountKey, brew.key);
assert.equal(destinationUsesAccount(selected[0], brew, accounts, 'brew'), true);
assert.equal(destinationUsesAccount(selected[0], mastodon.find((account) => account.brandId === 'veller'), accounts, 'brew'), false);

const legacy = parseDestinations('Mastodon:post');
assert.equal(destinationUsesAccount(legacy[0], brew, accounts, 'brew'), true);
assert.equal(destinationUsesAccount(legacy[0], mastodon[1], accounts, 'brew'), false);

const roundTrip = parseDestinations(serializeDestinations(selected));
assert.equal(roundTrip[0].accountKey, brew.key);

selected = toggleChannelAccount(selected, brew, accounts, 'brew');
assert.equal(selected.length, 0);

const bundle = resolveBundleAccounts([{ channel: 'Mastodon', format: 'post' }, { channel: 'WhatsApp', format: 'post' }], accounts, 'brew');
assert.equal(bundle[0].account?.brandId, 'brew');
assert.equal(bundle[1].account, null);

console.log('channel account dedupe and selection passed');
