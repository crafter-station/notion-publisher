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
const { validate } = await import(await load(new URL('validate-post.ts', root)));

function body(channel, text, extra = {}) {
  return validate({ body: text, ...extra }, channel);
}

const xOk = body('X', 'a'.repeat(280));
assert.equal(xOk.blocking, false, 'X 280 is valid');
assert.equal(xOk.errors.length, 0);

const xOver = body('X', 'a'.repeat(281));
assert.equal(xOver.blocking, true);
assert.ok(xOver.errors.some((item) => item.code === 'text_limit'), 'X 281 is a blocking text_limit');

const xThread = body('X', 'a'.repeat(200) + '\n\n\n\n' + 'b'.repeat(200));
assert.equal(xThread.blocking, false, 'X thread posts each under 280 are valid');

const xEmptyThread = body('X', 'hello\n\n\n\n');
assert.ok(xEmptyThread.errors.some((item) => item.code === 'empty_thread_post'));

const threadsOver = body('Threads', 'a'.repeat(501));
assert.equal(threadsOver.capability.text.value, 500);
assert.ok(threadsOver.errors.some((item) => item.code === 'text_limit'));

const blueskyOver = body('Bluesky', 'a'.repeat(301));
assert.equal(blueskyOver.capability.text.value, 300);
assert.equal(blueskyOver.capability.text.unit, 'graphemes');
assert.ok(blueskyOver.errors.some((item) => item.code === 'text_limit'));

const family = '👨‍👩‍👧‍👦';
assert.equal(body('Bluesky', family.repeat(300)).blocking, false, 'Bluesky counts graphemes');
assert.equal(body('Bluesky', family.repeat(301)).blocking, true);

const mastodonOver = body('Mastodon', 'a'.repeat(501));
assert.equal(mastodonOver.capability.text.value, 500);
assert.ok(mastodonOver.errors.some((item) => item.code === 'text_limit'));

const mastodonLink = body('Mastodon', 'a'.repeat(476) + ' https://example.com/');
assert.equal(mastodonLink.blocking, false, 'Mastodon counts a URL as 23');
assert.equal(body('Mastodon', 'a'.repeat(477) + ' https://example.com/').blocking, true);

const facebookOver = body('Facebook', 'a'.repeat(63207));
assert.equal(facebookOver.capability.text.kind, 'consensus');
assert.equal(facebookOver.capability.text.value, 63206);
assert.ok(facebookOver.warnings.some((item) => item.code === 'text_limit'), 'Facebook over-limit is a consensus warning');
assert.equal(facebookOver.errors.filter((item) => item.code === 'text_limit').length, 0);
assert.equal(facebookOver.blocking, false, 'consensus over-limit does not block');

const gbpOver = body('GoogleBusinessProfile', 'a'.repeat(1501));
assert.equal(gbpOver.capability.text.kind, 'consensus');
assert.equal(gbpOver.blocking, false);
assert.ok(gbpOver.warnings.some((item) => item.code === 'text_limit'));

const ytShortOver = validate(
  {
    body: 'a'.repeat(5001),
    title: 'A short',
    media: [{ id: '1', mime: 'video/mp4', bytes: 1000, width: 1080, height: 1920 }],
  },
  { channel: 'YouTube', format: 'short' },
);
assert.equal(ytShortOver.capability.text.kind, 'official');
assert.equal(ytShortOver.capability.text.value, 5000);
assert.ok(ytShortOver.errors.some((item) => item.code === 'text_limit'), 'official YouTube Short description over-limit blocks');
assert.equal(ytShortOver.blocking, true);

const moltbookOver = validate({ title: 'Hello', body: 'a'.repeat(40001) }, 'Moltbook');
assert.equal(moltbookOver.capability.text.kind, 'official');
assert.equal(moltbookOver.capability.text.value, 40000);
assert.equal(moltbookOver.blocking, true);
assert.ok(moltbookOver.errors.some((item) => item.code === 'text_limit'));

const storyUnknown = validate({ body: 'a'.repeat(5000), media: [{ id: '1', mime: 'image/jpeg', bytes: 1000 }] }, { channel: 'Instagram', format: 'story' });
assert.equal(storyUnknown.capability.text.kind, 'not_found', 'a single Buffer story-caption source does not fill Instagram story');

const reddit = validate(
  { body: 'Hello', title: 'Title', settings: {} },
  { channel: 'Reddit', format: 'post' },
);
assert.ok(reddit.errors.some((item) => /subreddit/i.test(item.message)));

const youtube = validate(
  { body: 'desc', title: 'A video' },
  { channel: 'YouTube', format: 'video' },
);
assert.ok(youtube.errors.some((item) => item.code === 'required_video'));

const pinterest = validate(
  { body: 'pin', media: [{ id: '1', mime: 'image/jpeg', bytes: 1000 }] },
  { channel: 'Pinterest', format: 'pin' },
);
assert.ok(pinterest.errors.some((item) => item.code === 'required_board'));

const linkedin = body('LinkedIn', 'Hello LinkedIn');
assert.equal(linkedin.blocking, false);

const ig = validate(
  { body: 'caption' },
  { channel: 'Instagram', format: 'post' },
);
assert.ok(ig.errors.some((item) => item.code === 'required_media'));

console.log('validate(post, channel) unit checks passed.');
