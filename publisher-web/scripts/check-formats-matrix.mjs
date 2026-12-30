// Run 29: format matrix data, TheVeller Facebook via Postly. Dry-run only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../lib/formats.ts', import.meta.url), 'utf8');
for (const ch of ['X', 'YouTube', 'Instagram', 'TikTok', 'LinkedIn', 'Bluesky']) assert(src.includes("channel: '" + ch + "'"), ch + ' in matrix');
assert(src.includes("'no hallado'"), 'unknown limits marked no hallado');
const urls = [...src.matchAll(/'(https:\/\/[^']+)'/g)].map((m) => m[1]);
assert(urls.length >= 6, 'official source urls present');
assert(urls.every((u) => /^https:\/\/(docs\.x\.com|support\.google\.com|developers\.facebook\.com|developers\.tiktok\.com|www\.linkedin\.com|github\.com\/bluesky-social)/.test(u)), 'sources are official');

const base = process.env.TEST_BASE_URL || process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const brands = (await (await fetch(base + '/api/v1/brands', { headers })).json()).brands;
const veller = brands.find((b) => b.name === 'TheVeller');
assert(veller, 'TheVeller seeded');
const fb = veller.routes.find((r) => r.channel === 'Facebook');
assert(fb && fb.provider === 'postly' && fb.envVarName === 'POSTLY_API_KEY', 'TheVeller Facebook routes to Postly TheVeller');
console.log('Format matrix and TheVeller Facebook via Postly passed. Dry-run only.');
