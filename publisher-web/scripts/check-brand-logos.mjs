import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import ts from 'typescript';

// Every channel in the catalog and every provider must have a real brand logo.
// Fails if a channel id is missing from CHANNEL_BRANDS (which renders the generic dot),
// if a brand image file is missing, or if a surface falls back to a monogram.

const channelsSource = (await readFile(new URL('../lib/channel-families.ts', import.meta.url), 'utf8')) + '\n' +
  (await readFile(new URL('../lib/postiz-integrations.ts', import.meta.url), 'utf8')) + '\n' +
  (await readFile(new URL('../lib/channels.ts', import.meta.url), 'utf8')).replace(/^import .*;$/mg, '');
const channelsJs = ts.transpileModule(channelsSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { channelCatalog } = await import('data:text/javascript;base64,' + Buffer.from(channelsJs).toString('base64'));

const brand = await readFile(new URL('../components/brand-logo.tsx', import.meta.url), 'utf8');
function block(name) {
  const start = brand.indexOf('const ' + name + ': Record<string, BrandSpec> = {');
  assert(start >= 0, 'Missing ' + name);
  const end = brand.indexOf('\n};', start);
  return brand.slice(start, end);
}
const keys = (text) => [...text.matchAll(/^  ([A-Za-z0-9_]+):/gm)].map((m) => m[1]);
const channelKeys = new Set(keys(block('CHANNEL_BRANDS')));
const providerKeys = new Set(keys(block('PROVIDER_BRANDS')).map((k) => k.toLowerCase()));

const missing = channelCatalog.map((c) => c.id).filter((id) => !channelKeys.has(id));
assert.deepEqual(missing, [], 'Channels without a real logo: ' + missing.join(', '));

const providers = ['typefully', 'postly', 'zernio', 'composio', 'postiz', 'notion', 'gumroad', 'github', 'luma', 'restream', 'skool', 'once', 'buffer', 'metricool'];
const missingProviders = providers.filter((id) => !providerKeys.has(id));
assert.deepEqual(missingProviders, [], 'Providers without a real logo: ' + missingProviders.join(', '));

for (const m of brand.matchAll(/src: '(\/brands\/[^']+)'/g)) {
  await access(new URL('../public' + m[1], import.meta.url));
}

const sources = await readFile(new URL('../app/sources/page.tsx', import.meta.url), 'utf8');
assert(!sources.includes('channel-monogram'), 'Sources page still renders monogram fallbacks');
assert(sources.includes('<ChannelLogo id={c.id}'), 'Sources page must render ChannelLogo for every channel');

console.log('Brand logos passed: all ' + channelCatalog.length + ' channels and ' + providers.length + ' providers have a real logo; no monogram fallback on Sources.');
