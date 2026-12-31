// Run 34: every provider capability claim has official evidence or is explicitly unverified.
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
const { providerCapabilities, capabilityVerified, routeForFormat } = await import(await load(new URL('provider-capabilities.ts', root)));
const { destinationRoute, brandPreviewRouteLabel, brandConnector } = await import(await load(new URL('destination-route.ts', root)));
const { formatsFor } = await import(await load(new URL('destination-formats.ts', root)));

const official = {
  Postly: ['docs.postly.ai', 'postly.ai'],
  Typefully: ['support.typefully.com', 'typefully.com'],
  Postiz: ['docs.postiz.com', 'github.com'],
  'Upload-Post': ['docs.upload-post.com'],
  Zernio: ['docs.zernio.com'],
  Buffer: ['developers.buffer.com'],
  Metricool: ['help.metricool.com', 'app.metricool.com'],
  MySkool: ['api.myskool.xyz'],
  "Restream": ["support.restream.io"],
  "Livepush": ["livepush.io"],
  "ONCE": ["docs.once.app"],
  "Gameshipper": ["gameshipper.com"],
  "GamePush": ["docs.gamepush.com"],
  "Deskifier": ["www.deskifier.com"],
  "Transistor": ["transistor.fm"],
  "Buzzsprout": ["www.buzzsprout.com"],
  "Luma": ["docs.luma.com"],
  "Open Publisher Events": ["docs.luma.com", "www.eventbrite.com", "www.meetup.com"],
  "Gumroad": ["gumroad.com"],
  "GitHub": ["docs.github.com"],
  "Bring your own MCP": ["www.producthunt.com"],
  "Manual handoff": ["news.ycombinator.com"],
};
const seen = new Set();
for (const c of providerCapabilities) {
  const name = c.provider + ' / ' + c.channel;
  assert.ok(!seen.has(name), 'duplicate capability ' + name);
  seen.add(name);
  assert.ok(['2026-12-30', '2026-12-31'].includes(c.checked), name + ' check date');
  assert.equal(new Set(c.formats).size, c.formats.length, name + ' unique formats');
  if (c.verified) {
    assert.ok(c.sourceUrl, name + ' verified claim needs a source');
    const u = new URL(c.sourceUrl);
    assert.equal(u.protocol, 'https:', name);
    assert.ok(official[c.provider]?.includes(u.hostname), name + ' official source host');
    assert.ok(c.formats.some((f) => capabilityVerified(c, f)), name + ' has a verified format');
  } else {
    assert.equal(c.status, 'unverified', name + ' explicitly unverified');
    assert.ok(c.searched?.length, name + ' records searched pages');
  }
  for (const extra of c.additionalSourceUrls ?? []) {
    const u = new URL(extra);
    assert.equal(u.protocol, 'https:', name);
    assert.ok(official[c.provider]?.includes(u.hostname), name + ' additional official source host');
  }
  for (const f of c.unverifiedFormats ?? []) assert.ok(c.formats.includes(f), name + ' unknown unverified format ' + f);
  for (const f of c.unconfirmedFormats ?? []) assert.ok(!capabilityVerified(c, f), name + ' conflicting format ' + f);
}
for (const provider of ['Postly', 'Typefully', 'Postiz', 'Upload-Post', 'Zernio', 'Buffer', 'Metricool']) {
  assert.ok(providerCapabilities.some((c) => c.provider === provider), provider + ' recorded');
}

// Every composer format for the channels both brands publish to through Postly is explicit.
for (const channel of ['LinkedIn', 'Instagram', 'TikTok', 'YouTube', 'Facebook', 'dailydev']) {
  const c = providerCapabilities.find((x) => x.provider === 'Postly' && x.channel === channel);
  assert.ok(c, 'Postly ' + channel);
  for (const format of formatsFor(channel)) {
    for (const brand of ['TheVeller', 'DistilledBrew']) {
      const r = destinationRoute(channel, format.id, {
        brand,
        resolutions: { [channel]: { channel, resolved: true, brand, provider: 'postly', providerLabel: 'Postly', routeText: 'via Postly · ' + brand } },
      }, []);
      if (capabilityVerified(c, format.id)) {
        assert.ok(r.detail.reason.includes('Postly supports ' + channel + ' ' + format.id), r.detail.reason);
      } else {
        assert.ok(r.detail.reason.includes('Unverified'), r.detail.reason);
      }
      assert.equal(r.chip, 'via Postly · ' + brand);
    }
  }
}
assert.equal(routeForFormat('LinkedIn', 'post').provider, 'Postiz', 'existing default route preserved');
assert.equal(routeForFormat('Instagram', 'reel').provider, null, 'newly documented formats do not change default routing');
assert.equal(routeForFormat('YouTube', 'video').provider, null, 'new provider entries do not create default routes');
for (const [channel, format] of [['LinkedIn', 'article'], ['Instagram', 'carousel'], ['TikTok', 'photo'], ['YouTube', 'short']]) {
  const c = providerCapabilities.find((x) => x.provider === 'Postly' && x.channel === channel);
  assert.ok(capabilityVerified(c, format), 'Postly ' + channel + ' ' + format + ' documented');
}
for (const provider of ['Restream', 'Livepush', 'ONCE', 'Gameshipper', 'GamePush', 'Deskifier', 'Transistor', 'Buzzsprout', 'Open Publisher Events', 'Gumroad', 'GitHub']) {
  assert.ok(providerCapabilities.some((c) => c.provider === provider), provider + ' recorded');
}
for (const channel of ['Spotify', 'Steam', 'LumaEventPage', 'GitHubReleases']) {
  assert.equal(routeForFormat(channel, 'post').provider, null, channel + ' default routing unchanged');
}
assert.equal(capabilityVerified(providerCapabilities.find((c) => c.provider === 'Transistor' && c.channel === 'Spotify'), 'post'), false);
assert.equal(capabilityVerified(providerCapabilities.find((c) => c.provider === 'Restream' && c.channel === 'YouTube'), 'live'), true);
assert.equal(providerCapabilities.find((c) => c.provider === 'ONCE' && c.channel === 'Deezer').status, 'unverified');
const previewBrand = {
  brand: 'DistilledBrew',
  resolutions: {
    X: { channel: 'X', resolved: true, provider: 'typefully', providerLabel: 'Typefully', routeText: 'via Typefully · DistilledBrew' },
    Facebook: { channel: 'Facebook', resolved: false, reason: 'DistilledBrew has no account mapped for Facebook. Manual handoff.' },
    LinkedIn: { channel: 'LinkedIn', resolved: true, blocked: true, routeText: 'via Postly · DistilledBrew', reason: 'Blocked account.' },
  },
};
assert.equal(brandPreviewRouteLabel('X', previewBrand).text, 'Route · Typefully · DistilledBrew');
assert.equal(brandPreviewRouteLabel('Facebook', previewBrand).text, 'Manual handoff');
assert.match(brandPreviewRouteLabel('Facebook', previewBrand).title, /no account mapped/);
assert.equal(brandPreviewRouteLabel('LinkedIn', previewBrand).text, 'Blocked');
assert.equal(brandPreviewRouteLabel('Threads', previewBrand).text, 'Resolving route');
const { selectMediaVariantsForChannel: selectBrandMedia } = await import(await load(new URL('media-preflight.ts', root)));
const mediaRoute = (channel, provider, label) => ({ channel, resolved: true, provider, providerLabel: label, routeText: 'via ' + label + ' · Brand' });
const mediaBrand = {
  brand: 'TheVeller',
  resolutions: {
    X: mediaRoute('X', 'typefully', 'Typefully'),
    LinkedIn: mediaRoute('LinkedIn', 'postly', 'Postly'),
    Reddit: mediaRoute('Reddit', 'composio', 'Composio'),
    Skool: mediaRoute('Skool', 'myskool', 'MySkool'),
    Facebook: { channel: 'Facebook', resolved: false },
    Threads: { ...mediaRoute('Threads', 'typefully', 'Typefully'), blocked: true },
  },
};
assert.equal(brandConnector('X', mediaBrand), 'typefully');
assert.equal(brandConnector('LinkedIn', mediaBrand), 'postly');
assert.equal(brandConnector('Reddit', mediaBrand), 'composio_reddit');
assert.equal(brandConnector('Skool', mediaBrand), 'skool');
assert.equal(brandConnector('Facebook', mediaBrand), null);
assert.equal(brandConnector('Threads', mediaBrand), null);
assert.equal(brandConnector('X', null), null);
const largeImage = [{ id: 'large', mime: 'image/png', bytes: 8 * 1048576 }];
assert.equal(selectBrandMedia(largeImage, 'X', brandConnector('X', mediaBrand)).status, 'ok');
assert.equal(selectBrandMedia(largeImage, 'LinkedIn', brandConnector('LinkedIn', mediaBrand)).status, 'blocked');
assert.deepEqual(selectBrandMedia([{ id: 'video', mime: 'video/mp4', bytes: 1000 }], 'X', brandConnector('X', mediaBrand)).warnings, ['requires_pro']);
console.log('Provider capability evidence tests passed for ' + providerCapabilities.length + ' entries.');
