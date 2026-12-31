import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(resolve(root, 'src/generated/catalog.json'), 'utf8'));

const errors = [];

if (catalog.channels.length < 50) {
  errors.push('expected at least 50 channels, got ' + catalog.channels.length);
}
if (catalog.providers.length < 15) {
  errors.push('expected at least 15 providers, got ' + catalog.providers.length);
}

const requiredProviders = [
  'Typefully',
  'Buffer',
  'Zernio',
  'Metricool',
  'Postly',
  'Upload-Post',
  'Postiz',
  'Restream',
  'Luma',
  'Eventbrite',
  'Meetup',
  'daily.dev',
  'Gumroad',
  'Whop',
];
const requiredChannels = [
  'X',
  'Snapchat',
  'Meetup',
  'Partiful',
  'Product Hunt',
  'Skool',
  'daily.dev',
  'Whop',
];

const providerNames = new Set(catalog.providers.map((p) => p.label));
const channelNames = new Set(catalog.channels.map((c) => c.name));

for (const name of requiredProviders) {
  if (![...providerNames].some((label) => label === name || label.startsWith(name))) {
    errors.push('missing required provider ' + name);
  }
}
for (const name of requiredChannels) {
  if (!channelNames.has(name)) errors.push('missing required channel ' + name);
}

function checkIcon(item, kind) {
  if (!item.icon) {
    errors.push(kind + ' ' + item.id + ' has no icon');
    return;
  }
  if (item.icon.kind === 'svg') {
    if (!item.icon.path) errors.push(kind + ' ' + item.id + ' svg missing path');
  } else if (item.icon.kind === 'glyph') {
    if (!item.icon.letter) errors.push(kind + ' ' + item.id + ' glyph missing letter');
  } else {
    errors.push(kind + ' ' + item.id + ' unknown icon kind ' + item.icon.kind);
  }
}

for (const channel of catalog.channels) checkIcon(channel, 'channel');
for (const provider of catalog.providers) checkIcon(provider, 'provider');

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const svgChannels = catalog.channels.filter((c) => c.icon.kind === 'svg').length;
const svgProviders = catalog.providers.filter((p) => p.icon.kind === 'svg').length;
console.log(
  JSON.stringify(
    {
      channels: catalog.channels.length,
      providers: catalog.providers.length,
      channelSvg: svgChannels,
      channelGlyph: catalog.channels.length - svgChannels,
      providerSvg: svgProviders,
      providerGlyph: catalog.providers.length - svgProviders,
    },
    null,
    2,
  ),
);
