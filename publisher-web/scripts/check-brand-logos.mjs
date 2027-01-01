import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import ts from 'typescript';

// Every channel in the catalog and every provider must have a real brand logo.
// Fails if a channel id is missing from CHANNEL_BRANDS (which renders the generic dot),
// if a brand image file is missing, or if a surface falls back to a monogram.
// Also fails if a listed brand still uses a hand-drawn invented path.

const channelsSource = (await readFile(new URL('../lib/channel-families.ts', import.meta.url), 'utf8')) + '\n' +
    (await readFile(new URL('../lib/channel-order.ts', import.meta.url), 'utf8')) + '\n' +
    (await readFile(new URL('../lib/postiz-integrations.ts', import.meta.url), 'utf8')) + '\n' +
    (await readFile(new URL('../lib/channels.ts', import.meta.url), 'utf8')).replace(/^import .*;$/mg, '').replace(/^export \{[^}]+\};$/mg, '');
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

const providers = [
  'typefully',
  'postly',
  'zernio',
  'composio',
  'postiz',
  'notion',
  'gumroad',
  'github',
  'luma',
  'restream',
  'skool',
  'myskool',
  'once',
  'buffer',
  'metricool',
  'native_dailydev',
  'gamepush',
  'gameshipper',
  'deskifier',
];
const missingProviders = providers.filter((id) => !providerKeys.has(id));
assert.deepEqual(missingProviders, [], 'Providers without a real logo: ' + missingProviders.join(', '));

for (const m of brand.matchAll(/src: '(\/brands\/[^']+)'/g)) {
  await access(new URL('../public' + m[1], import.meta.url));
}

assert(brand.includes('fromSi(siPostiz)'), 'Postiz must use the official simple-icons mark');
assert(brand.includes('fromSi(siHootsuite)'), 'Hootsuite must use the official simple-icons mark');
assert(brand.includes('fromSi(siNewgrounds)'), 'Newgrounds must use the official simple-icons mark');
assert(brand.includes('fromSi(siListmonk)'), 'listmonk must use the official simple-icons mark');
assert(brand.includes("myskool: CUSTOM_BRANDS.MySkool"), 'MySkool must have its own logo');
assert(brand.includes('native_dailydev: CUSTOM_BRANDS.dailydev'), 'daily.dev provider must use the official mark');
assert(brand.includes("src: '/brands/myskool.svg'"), 'MySkool official asset is missing');
assert(brand.includes("src: '/brands/dailydev.png'"), 'daily.dev official asset is missing');
assert(
  !brand.includes('bring_your_own_mcp: CHANNEL_BRANDS.ProductHunt'),
  'Bring-your-own MCP must not use the Product Hunt logo',
);
assert(brand.includes("bring_your_own_mcp: CUSTOM_BRANDS.BringYourOwnMcp"), 'Bring-your-own MCP needs a plug icon');

const invented = [
  ['Postiz', "path: 'M3 11.5L20.5 3l-5.2 18"],
  ['Partiful', "path: 'M12 3l2.4 6.8H22l-5.6 4.2"],
  ['Poki', "path: 'M6 4h8a6 6 0 0 1 0 12H10v4H6V4z"],
  ['CrazyGames', "path: 'M4 6h6l2 4 2-4h6v12h-5V12l-3 6"],
  ['Newgrounds', "path: 'M3 5h18v4H8v2h10v4H8v4H3V5z"],
  ['Hootsuite', "path: 'M4 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"],
];
for (const [name, snippet] of invented) {
  assert(!brand.includes(snippet), name + ' still uses a hand-drawn invented path');
}

const channelsStudio = await readFile(new URL('../components/channels-integrations.tsx', import.meta.url), 'utf8');
assert(!channelsStudio.includes('channel-monogram'), 'Channels studio still renders monogram fallbacks');
assert(channelsStudio.includes('<ChannelLogo id={row.id}'), 'Channels studio must render ChannelLogo for every channel');
assert(brand.includes("src: '/brands/restream.svg'"), 'Restream must use its official SVG mark');

console.log('Brand logos passed: all ' + channelCatalog.length + ' channels and ' + providers.length + ' providers have a real logo; no invented paths for Postiz/MySkool/daily.dev.');
