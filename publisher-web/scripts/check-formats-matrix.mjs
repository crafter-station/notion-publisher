// Run 29: format matrix data, TheVeller Facebook via Postly. Dry-run only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../lib/formats.ts', import.meta.url), 'utf8');
for (const ch of ['X', 'YouTube', 'Instagram', 'TikTok', 'LinkedIn', 'Bluesky', 'Threads', 'Mastodon', 'Facebook', 'Reddit', 'Devto', 'dailydev', 'Pinterest']) assert(src.includes("channel: '" + ch + "'"), ch + ' in matrix');
assert(src.includes("'no hallado'"), 'unknown limits marked no hallado');
const urls = [...src.matchAll(/'(https:\/\/[^']+)'/g)].map((m) => m[1]);
assert(urls.length >= 6, 'official source urls present');
const officialPrefixes = ["https://docs.x.com/", "https://support.google.com/", "https://developers.facebook.com/", "https://docs.joinmastodon.org/", "https://developers.forem.com/", "https://developers.pinterest.com/", "https://developers.google.com/", "https://developers.tiktok.com/", "https://www.linkedin.com/", "https://github.com/bluesky-social/", "https://web.archive.org/web/2026/https://help.x.com/", "https://core.telegram.org/", "https://docs.discord.com/", "https://github.com/farcasterxyz/", "https://docs.slack.dev/", "https://developers.facebook.com/documentation/", "https://learn.microsoft.com/", "https://support.reddithelp.com/", "https://github.com/reddit-archive/reddit/", "https://github.com/forem/forem/", "https://help.x.com/", "https://www.facebook.com/business/help/", "https://docs.daily.dev/public-api/", "https://api.daily.dev/public/v1/", "https://docs.daily.dev/growing-your-squad/", "https://www.reddit.com/dev/api", "https://help.instagram.com/", "https://www.facebook.com/help/"];
assert(urls.every((u) => officialPrefixes.some((prefix) => u.startsWith(prefix))), 'sources are official');

assert(src.includes('chars: 25000'), 'X long post limit');
assert(src.includes('Broadcast title max 100 characters; description max 5,000 characters.'), 'YouTube live limits');
const catalogSource = readFileSync(new URL('../lib/channels.ts', import.meta.url), 'utf8');
const catalogNames = [...catalogSource.matchAll(/^\s+name: '([^']+)',\n\s+category:/gm)].map((m) => m[1]);
const catalogIds = catalogNames.map((name) => name === 'X / Twitter' ? 'X' : name.replace(/[^a-zA-Z0-9_-]/g, ''));
const matrixIds = [...src.matchAll(/channel: '([^']+)'/g)].map((m) => m[1]);
assert.ok(catalogIds.length > 0, 'channel catalog is readable');
assert.equal(new Set(matrixIds).size, matrixIds.length, 'matrix channels are unique');
assert.deepEqual([...matrixIds].sort(), [...catalogIds].sort(), 'matrix covers every catalog channel');
const docs = readFileSync(new URL('../../docs/open-publisher/FORMATS.md', import.meta.url), 'utf8');
const docLines = docs.split('\n');
for (const [ch, chars, source] of [
  ['Telegram', 4096, 'https://core.telegram.org/bots/api#sendmessage'],
  ['Discord', 2000, 'https://docs.discord.com/developers/resources/message'],
  ['WhatsApp', 4096, 'https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/text-messages'],
  ['Slack', 40000, 'https://docs.slack.dev/reference/methods/chat.postMessage/'],
]) {
  const block = src.split("channel: '" + ch + "'")[1].split('\n  },')[0];
  assert.ok(block.includes('chars: ' + chars) && block.includes(source) && block.includes('checked: CHECKED'), ch + ' official limit');
  assert.ok(docLines.some((line) => line.startsWith('| ' + ch + ' |') && line.includes(source)), ch + ' documented');
}
for (const name of catalogNames) {
  const display = name === 'X / Twitter' ? 'X' : name === 'Dev.to' ? 'dev.to' : name;
  assert.ok(docLines.some((line) => line.startsWith('| ' + display + ' |')), display + ' in FORMATS.md');
}
for (const [ch, expected] of [
  ['Reddit', 'chars: 40000'],
  ['Devto', "chars: '800 KB (body bytes)'"],
  ['Instagram', 'chars: 2200'],
]) {
  const block = src.split("channel: '" + ch + "'")[1].split('\n  },')[0];
  assert.ok(block.includes(expected), ch + ' verified length ' + expected);
}
assert.ok(src.split("channel: 'dailydev'")[1].split('\n  },')[0].includes('chars: 20000'), 'daily.dev squad post limit');
assert.ok(docs.includes('## Individual limit sources from run 33'), 'individual limit sources documented');
assert.ok(docs.includes('## Remaining unsourced limits from run 33, rechecked in run 34'), 'remaining searches documented');

assert.ok(src.includes("noteSource: 'https://www.reddit.com/dev/api#POST_api_submit'"), 'Reddit title uses the current Reddit API');
assert.ok(!src.includes('reddit-archive'), 'archived Reddit source replaced');
assert.ok(src.includes("archived: { chars: 'Archived official source."), 'X long post marked archived official');
for (const [ch, expected] of [
  ['Facebook', "media: 'Photo file up to 10 MB (Page Photos API)'"],
  ['LinkedIn', 'chars: 125000'],
  ['YouTube', "chars: 'Title 100 characters'"],
  ['Devto', 'Full article title: maximum 128 characters'],
]) {
  const block = src.split("channel: '" + ch + "'")[1].split('\n  },')[0];
  assert.ok(block.includes(expected), ch + ' run 34 limit');
}

const linkedinDocument = src.split("channel: 'LinkedIn'")[1].split(String.fromCharCode(10)).find((line) => line.includes("id: 'document'"));
assert.ok(linkedinDocument && linkedinDocument.includes('chars: 3000') && linkedinDocument.includes('chars: LINKEDIN_POST'), 'LinkedIn document post text');
assert.ok(docs.includes('3,000 (post text)'), 'LinkedIn document post text documented');
const tiktokPhoto = src.split("channel: 'TikTok'")[1].split(String.fromCharCode(10)).find((line) => line.includes("id: 'photo'"));
assert.ok(tiktokPhoto && tiktokPhoto.includes('up to 20 MB per photo') && tiktokPhoto.includes('https://developers.tiktok.com/docs/en/content-posting-api-media-requirements'), 'TikTok photo requirements');
assert.ok(docs.includes('up to 20 MB per photo'), 'TikTok photo requirements documented');
const base = process.env.TEST_BASE_URL || process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const brands = (await (await fetch(base + '/api/v1/brands', { headers })).json()).brands;
const veller = brands.find((b) => b.name === 'TheVeller');
assert(veller, 'TheVeller seeded');
const fb = veller.routes.find((r) => r.channel === 'Facebook');
assert(fb && fb.provider === 'postly' && fb.envVarName === 'POSTLY_API_KEY', 'TheVeller Facebook routes to Postly TheVeller');
for (const [ch, n] of [['Threads', 'chars: 500'], ['Mastodon', 'chars: 500'], ['Pinterest', 'chars: 800']]) {
  const block = src.slice(src.indexOf("channel: '" + ch + "'"));
  assert(block.slice(0, 400).includes(n), ch + ' limit ' + n);
}
assert(/channel: 'Facebook'[\s\S]{0,300}chars: NO_DATA/.test(src), 'Facebook chars stay no hallado');
assert(/channel: 'dailydev'[\s\S]{0,300}chars: 20000/.test(src), 'daily.dev chars from the official API specification');
console.log('Format matrix and TheVeller Facebook via Postly passed. Dry-run only.');
