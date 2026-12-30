import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';

// Run 24: generic RSS/JSON feed source against local public-feed fixtures.
const base = process.env.OPEN_PUBLISHER_TEST_URL || 'http://localhost:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const rss = await readFile(new URL('./fixtures/feed-rss.xml', import.meta.url), 'utf8');
const json = await readFile(new URL('./fixtures/feed-json.json', import.meta.url), 'utf8');
const hits = [];
const fixture = http.createServer((req, res) => {
  hits.push(req.method + ' ' + req.url);
  if (req.url === '/rss.xml') { res.writeHead(200, { 'content-type': 'application/rss+xml' }); res.end(rss); return; }
  if (req.url === '/feed.json') { res.writeHead(200, { 'content-type': 'application/feed+json' }); res.end(json); return; }
  res.writeHead(404); res.end();
});
await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + fixture.address().port;
const created = [];
try {
  const bad = await fetch(base + '/api/v1/sources/feeds', { method: 'POST', headers, body: JSON.stringify({ url: 'ftp://example.com/feed' }) });
  assert.equal(bad.status, 400);

  const rssUrl = origin + '/rss.xml';
  const saved = await fetch(base + '/api/v1/sources/feeds', { method: 'POST', headers, body: JSON.stringify({ url: rssUrl }) });
  assert.equal(saved.status, 201);
  const savedBody = await saved.json();
  created.push(savedBody.item.id);
  assert.equal(savedBody.feed.format, 'rss');
  assert.equal(savedBody.feed.title, 'Fixture Blog');
  assert.equal(savedBody.feed.items.length, 2);
  assert.equal(savedBody.feed.items[0].title, 'Shipping dry-run publishing & previews');
  assert.equal(savedBody.feed.items[0].summary, 'Write once, preview every channel.');
  assert.equal(savedBody.feed.items[0].publishedAt, '2026-12-29T10:00:00.000Z');

  const list = await (await fetch(base + '/api/v1/sources/feeds', { headers })).json();
  assert(list.items.some((f) => f.url === rssUrl));

  const jf = await (await fetch(base + '/api/v1/sources/feeds/preview?url=' + encodeURIComponent(origin + '/feed.json'), { headers })).json();
  assert.equal(jf.format, 'jsonfeed');
  assert.equal(jf.items[0].title, 'JSON Feed item');

  const draftRes = await fetch(base + '/api/v1/sources/feeds/draft', { method: 'POST', headers, body: JSON.stringify({ url: rssUrl, itemId: 'https://example.com/posts/dry-run' }) });
  assert.equal(draftRes.status, 201);
  const draft = (await draftRes.json()).draft;
  assert.equal(draft.title, 'Shipping dry-run publishing & previews');
  assert(draft.body.includes('https://example.com/posts/dry-run'));
  const loaded = await (await fetch(base + '/api/v1/drafts/' + draft.id, { headers })).json();
  assert.equal((loaded.draft ?? loaded).title, draft.title);
  assert(hits.every((h) => h.startsWith('GET ')), 'feed source must only GET: ' + hits.join(','));
  console.log('Feed source passed: RSS and JSON Feed fixtures parsed, feed saved, item turned into a draft, GET only.');
} finally {
  for (const id of created) await fetch(base + '/api/v1/sources/feeds/' + id, { method: 'DELETE', headers });
  fixture.close();
}
