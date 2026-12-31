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

const root = new URL('../lib/', import.meta.url);
const { channelCatalog } = await import(await load(new URL('channels.ts', root)));
const { CHANNEL_FAMILIES, familyMap } = await import(await load(new URL('channel-families.ts', root)));
const { providerCatalog } = await import(await load(new URL('provider-catalog.ts', root)));
const { routeForFormat } = await import(await load(new URL('provider-capabilities.ts', root)));
const { auditedCapabilities } = await import(await load(new URL('provider-capability-additions.ts', root)));
const {
  channelRouteRows,
  documentedProvidersFor,
  familyCounts,
  mappingStatus,
  preferredRoute,
} = await import(await load(new URL('publishing-routes.ts', root)));

assert.equal(channelCatalog.length, 66, 'catalog has 66 channels');
assert.equal(providerCatalog.length, 26, 'provider catalog has 26 providers');
const families = familyMap();
for (const channel of channelCatalog) {
  assert.ok(families[channel.id], channel.id + ' missing family mapping');
  assert.ok(CHANNEL_FAMILIES.includes(families[channel.id]), channel.id + ' unknown family');
}

const rows = channelRouteRows();
assert.equal(rows.length, 66);
const counts = Object.fromEntries(familyCounts(rows).map((item) => [item.family, item.count]));
assert.equal(Object.values(counts).reduce((sum, value) => sum + value, 0), 66);
assert.equal(counts['Events'], 4);
assert.equal(counts['Streaming'], 2);
assert.ok(counts['Community and developer'] >= 8);
assert.ok(counts['Launch and stores'] >= 8);

assert.equal(routeForFormat('LinkedIn', 'post').provider, 'Postiz', 'LinkedIn/post default stays Postiz');
assert.equal(preferredRoute('LinkedIn').provider, 'Postiz');

for (const channel of ['Reddit', 'Instagram', 'Slack', 'Whop', 'Skool', 'Tumblr']) {
  const postiz = documentedProvidersFor(channel).find((row) => row.provider === 'Postiz');
  assert.ok(postiz, 'Postiz mapped for ' + channel);
  assert.equal(postiz.status, 'verified');
  assert.equal(postiz.selectedRoutesOnly, true);
  assert.ok(postiz.sourceUrl?.startsWith('https://docs.postiz.com/'));
  assert.equal(postiz.checked, '2026-12-31');
}

for (const addition of auditedCapabilities) {
  assert.equal(addition.selectedRoutesOnly, true, addition.provider + '/' + addition.channel + ' must not change default routing');
  assert.ok(addition.sourceUrl, addition.provider + '/' + addition.channel + ' needs a source URL');
  assert.equal(addition.checked, '2026-12-31');
}

let notFound = 0;
let unknown = 0;
let newlyMapped = 0;
for (const entry of providerCatalog) {
  for (const channel of channelCatalog) {
    const status = mappingStatus(entry.name, channel.id);
    if (status === 'not_found') notFound += 1;
    if (status === 'unknown') unknown += 1;
  }
}
newlyMapped = auditedCapabilities.length;
assert.ok(newlyMapped >= 40, 'audit added documented mappings');
assert.ok(notFound > 0, 'honest not-found cells remain');

const sources = await readFile(new URL('../app/sources/page.tsx', import.meta.url), 'utf8');
assert(sources.includes('ChannelsIntegrationsStudio'), 'Sources hosts the routes studio');
assert(sources.includes('mode="routes"'), 'Sources uses the routes matrix');
const connectors = await readFile(new URL('../app/connectors/page.tsx', import.meta.url), 'utf8');
assert(connectors.includes('ChannelsIntegrationsStudio'), 'Connectors Channels tab uses the studio');
const channelsPage = await readFile(new URL('../app/channels/page.tsx', import.meta.url), 'utf8');
assert(channelsPage.includes('ChannelsIntegrationsStudio'), 'Channels page hosts the studio');
assert(channelsPage.includes('data-game-proposals="true"'), 'Game proposals remain on /channels');
const studio = await readFile(new URL('../components/channels-integrations.tsx', import.meta.url), 'utf8');
assert(studio.includes('data-publishing-routes'), 'Studio exposes the publishing routes surface');
assert(studio.includes('data-route-matrix'), 'Studio includes the provider-channel matrix');
assert(studio.includes('data-provider-preview'), 'Studio includes the connect-X preview');

console.log(
  'Publishing routes passed: ' +
    newlyMapped +
    ' newly mapped provider-channel rows, ' +
    notFound +
    ' not-found cells, ' +
    unknown +
    ' unknown cells, LinkedIn/post still Postiz.',
);
