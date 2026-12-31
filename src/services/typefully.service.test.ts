import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { extractTypefullyContent } from './notion.service';
import {
  buildTypefullyDraftPayload,
  TypefullyService,
} from './typefully.service';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function rt(s: string) {
  return { rich_text: [{ plain_text: s }] };
}

function title(s: string) {
  return { title: [{ plain_text: s }] };
}

test('buildTypefullyDraftPayload enables only platforms with text and never sets publish_at', () => {
  const built = buildTypefullyDraftPayload({
    social_set_id: 303310,
    draft_title: 'Weekly',
    plan_at: '2026-12-20T09:00:00-05:00',
    platforms: {
      x: 'Tweet one\n\n\n\nTweet two',
      linkedin: 'LI post',
      mastodon: 'Toot',
    },
  });
  assert.equal(built.missing.length, 0);
  assert.equal(built.path, '/v2/social-sets/303310/drafts');
  assert.equal(built.payload.share, false);
  assert.equal(built.payload.plan_at, '2026-12-20T09:00:00-05:00');
  assert.ok(!('publish_at' in built.payload));
  assert.deepEqual(built.payload.platforms.x, {
    enabled: true,
    posts: [{ text: 'Tweet one' }, { text: 'Tweet two' }],
  });
  assert.deepEqual(built.payload.platforms.linkedin, {
    enabled: true,
    posts: [{ text: 'LI post' }],
  });
  assert.equal(built.payload.platforms.threads, undefined);
  assert.equal(built.payload.platforms.bluesky, undefined);
});

test('dry-run validates payload and does not call fetch', async () => {
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error('fetch must not run in dry-run');
  }) as typeof fetch;

  const service = new TypefullyService('tf-key');
  const result = await service.createDraft({
    social_set_id: 1,
    platforms: { bluesky: 'hello bsky', threads: 'hello threads' },
  });

  assert.equal(result.dry_run, true);
  assert.equal(result.called_publish, false);
  assert.equal(fetchCalls, 0);
  assert.equal(result.payload.path, '/v2/social-sets/1/drafts');
  assert.ok(result.payload.platforms.bluesky && result.payload.platforms.bluesky.enabled);
  assert.ok(!('publish_at' in result.payload));
});

test('explicit typefully action calls the provider once', async () => {
  let fetchCalls = 0;
  globalThis.fetch = (async (url, init) => {
    assert.equal(url, 'https://api.typefully.com/v2/social-sets/2/drafts');
    assert.equal(JSON.parse(String(init?.body)).publish_at, 'now');
    fetchCalls += 1;
    return new Response('{}', { status: 201 });
  }) as typeof fetch;

  const service = new TypefullyService('tf-key');
  const result = await service.createDraft(
    { social_set_id: 2, platforms: { x: 'hi' } },
    { dryRun: false }
  );
  assert.equal(result.dry_run, false);
  assert.equal(fetchCalls, 1);
});

test('extractTypefullyContent uses Caption fallback and Typefully Account', () => {
  const content = extractTypefullyContent({
    Name: title('Draft title'),
    Caption: rt('Shared caption'),
    'LinkedIn Post': rt('LI only'),
    'Typefully Mastodon': rt('Masto'),
    'Typefully Account': rt('303310'),
    'Typefully Thread': rt('part two'),
  });
  assert.equal(content.is_complete, true);
  assert.equal(content.social_set_id, '303310');
  assert.ok(content.platforms.x?.includes('Shared caption'));
  assert.ok(content.platforms.x?.includes('part two'));
  assert.ok(content.platforms.linkedin?.startsWith('LI only'));
  assert.ok(content.platforms.mastodon?.startsWith('Masto'));
});

test('Typefully discovers exactly one social set and never guesses across pages', async () => {
  const service = new TypefullyService('test-key');
  const input = { platforms: { x: 'Selected post' } };
  let posts = 0;
  let sets: { results: { id: number }[]; next?: string } = { results: [{ id: 123 }] };
  globalThis.fetch = async (url, options) => {
    if (options?.method === 'GET') {
      assert.equal(url, 'https://api.typefully.com/v2/social-sets');
      return Response.json(sets);
    }
    posts++;
    assert.equal(url, 'https://api.typefully.com/v2/social-sets/123/drafts');
    return Response.json({ id: 'receipt' });
  };
  await service.createDraft(input, { dryRun: false });
  for (sets of [{ results: [] }, { results: [{ id: 123 }, { id: 456 }] }, { results: [{ id: 123 }], next: 'next' }]) {
    await assert.rejects(service.createDraft(input, { dryRun: false }), /exact TYPEFULLY_SOCIAL_SET_ID/);
  }
  assert.equal(posts, 1);
});

test('Typefully missing key and ambiguous write errors do not trigger another attempt', async () => {
  const input = { social_set_id: 1, platforms: { x: 'Selected post' } };
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    throw new Error('connection reset');
  };
  await assert.rejects(new TypefullyService('').createDraft(input, { dryRun: false }), /Missing key: TYPEFULLY_API_KEY/);
  assert.equal(requests, 0);
  await assert.rejects(new TypefullyService('test-key').createDraft(input, { dryRun: false }), /connection reset/);
  assert.equal(requests, 1);
});
