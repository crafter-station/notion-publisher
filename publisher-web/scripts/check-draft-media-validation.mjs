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
const { validateDraftText } = await import(await load(new URL('draft-limit-validation.ts', root)));
const { formatMatrix } = await import(await load(new URL('formats.ts', root)));

const { validateDraftMedia } = await import(await load(new URL('draft-media-validation.ts', root)));
let sequence = 0;
const file = (mime, bytes = 1000, extra = {}) => ({ id: 'm' + (++sequence), fileName: 'file-' + sequence, mime, bytes, ...extra });
const photos = (n) => Array.from({ length: n }, () => file('image/jpeg'));
function mediaCheck(channel, format, media, id) {
  const found = validateDraftMedia({ channel, format }, media).find((c) => c.id === id);
  assert.ok(found, channel + '/' + format + ' has ' + id);
  return found;
}
const expectMedia = (channel, format, media, id, status) => {
  const c = mediaCheck(channel, format, media, id);
  assert.equal(c.status, status, channel + '/' + format + ' ' + id + ': ' + c.message);
  if (status === 'ok' || status === 'warning') {
    assert.ok(c.sources.length > 0);
    assert.match(c.checked ?? '', /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);
  }
  return c;
};
expectMedia('Bluesky', 'post', photos(4), 'media-count', 'ok');
expectMedia('Bluesky', 'post', photos(5), 'media-count', 'warning');
expectMedia('Bluesky', 'post', [file('video/mp4', 1000, { durationSec: 10 })], 'media-count', 'unknown');
expectMedia('X', 'standard', [file('image/png'), file('video/mp4')], 'media-count', 'warning');
expectMedia('Instagram', 'carousel', photos(1), 'media-count', 'warning');
expectMedia('Instagram', 'carousel', photos(20), 'media-count', 'ok');
expectMedia('Instagram', 'carousel', photos(21), 'media-count', 'warning');
expectMedia('Instagram', 'post', [file('image/jpeg', 8000000)], 'media-size', 'ok');
expectMedia('Instagram', 'post', [file('image/jpeg', 8000001)], 'media-size', 'warning');
expectMedia('Discord', 'post', [file('video/mp4', 20 * 1024 * 1024)], 'media-size', 'ok');
expectMedia('Discord', 'post', [file('video/mp4', 20 * 1024 * 1024 + 1)], 'media-size', 'warning');
expectMedia('GitHubReleases', 'post', [file('video/mp4', 2 * 1024 ** 3)], 'media-size', 'warning');
expectMedia('Facebook', 'post', [file('image/png', 0)], 'media-size', 'unknown');
expectMedia('YouTube', 'short', [file('video/mp4', 1000, { durationSec: 180 })], 'media-duration', 'ok');
expectMedia('YouTube', 'short', [file('video/mp4')], 'media-size', 'unknown');
expectMedia('YouTube', 'short', [file('video/mp4', 1000, { durationSec: 181 })], 'media-duration', 'warning');
expectMedia('YouTube', 'short', [file('video/mp4')], 'media-duration', 'unknown');
expectMedia('YouTube', 'video', [file('video/mp4', 1000, { durationSec: 901 })], 'media-duration', 'warning');
expectMedia('Instagram', 'reel', [file('video/mp4', 1000, { durationSec: 2 })], 'media-duration', 'warning');
expectMedia('X', 'standard', [file('video/mp4', 1000, { durationSec: 1201 })], 'media-duration', 'warning');
expectMedia('Facebook', 'post', [file('video/mp4', 1000, { durationSec: 10 })], 'media-duration', 'unknown');
expectMedia('Facebook', 'post', photos(1), 'media-duration', 'na');
expectMedia('Quora', 'post', photos(1), 'media-count', 'unknown');
expectMedia('Quora', 'post', [], 'media-size', 'na');
expectMedia('TikTok', 'photo', [file('image/png')], 'media-type', 'warning');
expectMedia('TikTok', 'photo', [file('image/webp')], 'media-type', 'ok');
expectMedia('Hashnode', 'article', [file('image/svg+xml')], 'media-type', 'warning');
expectMedia('Spotify', 'post', [file('image/png', 1000, { width: 1000, height: 800 })], 'media-dimensions', 'warning');
expectMedia('Email', 'post', photos(1), 'media-size', 'unknown');
expectMedia('GumroadStorefront', 'product', [file('video/mp4', 150000000), file('video/mp4', 150000000)], 'media-size', 'warning');
for (const group of formatMatrix) for (const f of group.formats) {
  for (const items of [[], [file('image/png'), file('image/gif'), file('video/mp4', 1000, { durationSec: 10 }), file('audio/mpeg'), file('', 0)]]) {
    for (const c of validateDraftMedia({ channel: group.channel, format: f.id }, items)) {
      if (c.status === 'ok' || c.status === 'warning') assert.ok(c.sources.length, group.channel + '/' + f.id + ' ' + c.id);
      assert.ok(!c.message.includes('NaN'), c.message);
    }
  }
}
const [whatsapp] = validateDraftText([{ channel: 'WhatsApp', format: 'post' }], { title: '', bodyFor: () => 'x', settings: {}, hasMedia: true, mediaTypes: ['video/mp4'] });
assert.equal(whatsapp.checks.find((c) => c.id === 'body').status, 'unknown');
console.log('Draft media limit validation tests passed.');
