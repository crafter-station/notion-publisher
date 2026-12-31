// Run 29: format matrix data, TheVeller Facebook via Postly. Dry-run only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../lib/formats.ts', import.meta.url), 'utf8');
for (const ch of ['X', 'YouTube', 'Instagram', 'TikTok', 'LinkedIn', 'Bluesky', 'Threads', 'Mastodon', 'Facebook', 'Reddit', 'Devto', 'dailydev', 'Pinterest']) assert(src.includes("channel: '" + ch + "'"), ch + ' in matrix');
assert(src.includes("'no hallado'"), 'unknown limits marked no hallado');
const urls = [...src.matchAll(/'(https:\/\/[^']+)'/g)].map((m) => m[1]);
assert(urls.length >= 6, 'official source urls present');
const officialPrefixes = ["https://docs.x.com/", "https://support.google.com/", "https://developers.facebook.com/", "https://docs.joinmastodon.org/", "https://developers.forem.com/", "https://developers.pinterest.com/", "https://developers.google.com/", "https://developers.tiktok.com/", "https://www.linkedin.com/", "https://github.com/bluesky-social/", "https://web.archive.org/web/2026/https://help.x.com/", "https://core.telegram.org/", "https://docs.discord.com/", "https://github.com/farcasterxyz/"];
assert(urls.every((u) => officialPrefixes.some((prefix) => u.startsWith(prefix))), 'sources are official');

assert(src.includes('chars: 25000'), 'X long post limit');
assert(src.includes('Broadcast title max 100 characters; description max 5,000 characters.'), 'YouTube live limits');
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
assert(/channel: 'dailydev'[\s\S]{0,300}chars: NO_DATA/.test(src), 'daily.dev chars stay no hallado');
console.log('Format matrix and TheVeller Facebook via Postly passed. Dry-run only.');
