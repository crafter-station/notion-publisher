import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { extractPostlyContent } from '../services/notion.service';
import { PostlyConnector } from '../connectors/legacy.connectors';
import { carouselNetworkIds, formatNetworkPlanLog } from '../services/postly-carousel';
import {
  postlyPlatformKey,
  resolveDefaultPostlyTargetPlatforms,
} from '../services/postly-targets.service';
import {
  buildPostlyPublishPayload,
  formatPostlyPostIds,
  formatPostlyResultNotes,
  mergePostlyPostIds,
  parsePostlyPostIds,
  persistPostlyResults,
} from './publish-postly.use-case';

const originalFetch = globalThis.fetch;
const originalWarn = console.warn;

afterEach(() => {
  globalThis.fetch = originalFetch;
  console.warn = originalWarn;
});

function captureWarnings() {
  const warnings: string[] = [];
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(arg => String(arg)).join(' '));
  };
  return warnings;
}

function files(name: string, items: Array<{ url: string; name?: string }>) {
  return {
    [name]: {
      files: items.map(item => ({
        type: 'external',
        name: item.name || item.url,
        external: { url: item.url },
      })),
    },
  };
}

function jpeg(n: number) {
  const name = `${String(n).padStart(2, '0')}-slide.jpg`;
  return { url: `https://cdn.example/${name}`, name };
}

function contentWithCarousel() {
  return extractPostlyContent({
    Caption: { rich_text: [{ plain_text: 'carousel copy' }] },
    'Instagram Caption': { rich_text: [{ plain_text: 'ig' }] },
    'Facebook Post': { rich_text: [{ plain_text: 'fb' }] },
    'LinkedIn Post': { rich_text: [{ plain_text: 'li' }] },
    ...files('Image', [jpeg(1), jpeg(2), jpeg(3), jpeg(4), jpeg(5)]),
    ...files('File', [{ url: 'https://cdn.example/deck.pdf', name: 'deck.pdf' }]),
  });
}

test('dry-run payload plans the carousel and never calls fetch', async () => {
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error('provider fetch must not run');
  }) as typeof fetch;

  const content = contentWithCarousel();
  const payload = buildPostlyPublishPayload(content, [
    { identifier: 'instagram', id: 'ig-1' },
    { identifier: 'facebook', id: 'fb-1' },
    { identifier: 'linkedin', id: 'li-1' },
    { identifier: 'x', id: 'x-1' },
    { identifier: 'pinterest', id: 'pin-1' },
    { identifier: 'bluesky', id: 'bsky-1' },
  ]);

  assert.equal(payload.media.length, 5);
  assert.equal(payload.plan.networks.x.status, 'trimmed');
  assert.equal(payload.plan.networks.bluesky.status, 'trimmed');
  assert.equal(payload.plan.networks.linkedin.content_type, 'document');
  const linkedin = payload.platform_posts.find(p => p.identifier === 'linkedin');
  assert.equal(linkedin?.settings?.content_type, 'document');
  assert.deepEqual(linkedin?.media_override, [
    { url: 'https://cdn.example/deck.pdf', type: 'application/pdf' },
  ]);
  const facebook = payload.platform_posts.find(p => p.identifier === 'facebook');
  assert.equal(facebook?.settings?.share_as_carousel, false);
  assert.equal(facebook?.settings?.share_as_reel, false);
  assert.equal(fetchCalls, 0);
});

test('PostlyConnector dry-run returns trimmed/rejected reasons and does not fetch', async () => {
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error('provider fetch must not run');
  }) as typeof fetch;

  const connector = new PostlyConnector();
  const result = await connector.publish(
    {
      properties: {
        Caption: { rich_text: [{ plain_text: 'one slide' }] },
        ...files('Image', [jpeg(1)]),
      },
    },
    { dryRun: true }
  );

  assert.equal(result.dry_run, true);
  assert.equal(result.called_publish, false);
  const carousel = (
    result.payload as {
      carousel: { networks: Record<string, { status: string; reason: string; media: unknown[] }> };
    }
  ).carousel;
  assert.equal(carousel.networks.pinterest.status, 'accepted');
  assert.equal(carousel.networks.pinterest.media.length, 1);
  assert.equal(fetchCalls, 0);
});

test('lone video stays on IG FB Pinterest LinkedIn and sets share_as_reel', () => {
  const content = extractPostlyContent({
    Caption: { rich_text: [{ plain_text: 'one video' }] },
    'Instagram Caption': { rich_text: [{ plain_text: 'ig' }] },
    'Facebook Post': { rich_text: [{ plain_text: 'fb' }] },
    ...files('Video', [{ url: 'https://cdn.example/clip.mp4', name: 'clip.mp4' }]),
  });
  const payload = buildPostlyPublishPayload(content, [
    { identifier: 'instagram', id: 'ig-1' },
    { identifier: 'facebook', id: 'fb-1' },
    { identifier: 'pinterest', id: 'pin-1' },
    { identifier: 'linkedin', id: 'li-1' },
  ]);

  assert.deepEqual(
    payload.target_platforms.map(p => p.identifier),
    ['instagram', 'facebook', 'pinterest', 'linkedin']
  );
  const instagram = payload.platform_posts.find(p => p.identifier === 'instagram');
  const facebook = payload.platform_posts.find(p => p.identifier === 'facebook');
  assert.equal(instagram?.settings?.share_as_reel, true);
  assert.equal(facebook?.settings?.share_as_reel, true);
  assert.equal(facebook?.settings?.share_as_carousel, false);
  assert.equal(payload.plan.networks.pinterest.status, 'accepted');
  assert.equal(payload.plan.networks.linkedin.status, 'accepted');
});

test('Post ID keeps real ids only; plan stays on Postly Plan', () => {
  const content = extractPostlyContent({
    Caption: { rich_text: [{ plain_text: 'png only' }] },
    ...files('Image', [{ url: 'https://cdn.example/a.png', name: 'a.png' }]),
  });
  const payload = buildPostlyPublishPayload(content, [
    { identifier: 'instagram', id: 'ig-1' },
    { identifier: 'facebook', id: 'fb-1' },
  ]);
  assert.equal(payload.plan.networks.instagram.status, 'rejected');
  assert.equal(
    payload.target_platforms.map(p => p.identifier).includes('instagram'),
    false
  );
  const ids = formatPostlyPostIds([
    { platform_name: 'facebook', status: 'published', external_id: 'fb-post' },
    { platform_name: 'instagram', status: 'failed', error: 'jpeg only' },
  ]);
  assert.equal(ids, 'facebook: fb-post');
  assert.equal(ids.includes('ERR:'), false);
  assert.equal(ids.includes('failed'), false);
  const plan = formatNetworkPlanLog(payload.plan);
  assert.match(plan, /instagram: rejected:instagram_jpeg_only kept=0/);
  assert.match(plan, /facebook: accepted:accepted kept=1/);
});

function mockNotion(existingPostIds: string, options: { getFailures?: number } = {}) {
  const patches: Array<{ properties: Record<string, any> }> = [];
  let getCalls = 0;
  let failuresLeft = options.getFailures ?? 0;
  globalThis.fetch = (async (_url, init) => {
    const method = String((init as RequestInit | undefined)?.method || 'GET').toUpperCase();
    if (method === 'GET') {
      getCalls += 1;
      if (failuresLeft > 0) {
        failuresLeft -= 1;
        return new Response('notion unavailable', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          properties: {
            'Post ID': {
              rich_text: existingPostIds ? [{ plain_text: existingPostIds }] : [],
            },
          },
        }),
        { status: 200 }
      );
    }
    patches.push(JSON.parse(String(init?.body || '{}')));
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  return { patches, getCalls: () => getCalls };
}

function planFor(targets: Array<{ identifier: string; id: string }>) {
  const content = extractPostlyContent({
    Caption: { rich_text: [{ plain_text: 'retry' }] },
    ...files('Image', [{ url: 'https://cdn.example/a.png', name: 'a.png' }]),
  });
  return buildPostlyPublishPayload(content, targets).plan;
}

test('partial retry merges new ids and preserves stored ones', async () => {
  const { patches } = mockNotion('facebook: fb-existing');
  const result = await persistPostlyResults({
    notion_page_id: 'page-partial',
    plan: planFor([
      { identifier: 'instagram', id: 'ig-1' },
      { identifier: 'facebook', id: 'fb-1' },
    ]),
    results: [
      { platform_name: 'instagram', status: 'published', external_id: 'ig-new', url: 'https://instagram.com/p/1' },
      { platform_name: 'facebook', status: 'failed', error: 'media too large' },
    ],
    postly_status: 'Failed',
    final_status: 'Error',
    postly_url: 'https://instagram.com/p/1',
  });

  assert.equal(patches.length, 1);
  const props = patches[0].properties;
  const writtenIds = (props['Post ID'].rich_text as Array<{ text: { content: string } }>)
    .map(entry => entry.text.content)
    .join('');
  assert.equal(writtenIds, 'facebook: fb-existing\ninstagram: ig-new');
  assert.equal(writtenIds.includes('ERR:'), false);
  assert.equal(writtenIds.includes('failed'), false);
  assert.equal(result.post_ids, writtenIds);
  const plan = (props['Postly Plan'].rich_text as Array<{ text: { content: string } }>)
    .map(entry => entry.text.content)
    .join('');
  assert.match(plan, /facebook: failed media too large/);
  assert.match(plan, /instagram: published id=ig-new/);
});

test('all-failed retry leaves stored Post ID untouched', async () => {
  const { patches, getCalls } = mockNotion('instagram: ig-existing\nfacebook: fb-existing');
  const result = await persistPostlyResults({
    notion_page_id: 'page-all-failed',
    plan: planFor([
      { identifier: 'instagram', id: 'ig-1' },
      { identifier: 'facebook', id: 'fb-1' },
    ]),
    results: [
      { platform_name: 'instagram', status: 'failed', error: 'rate limited' },
      { platform_name: 'facebook', status: 'failed', error: 'token expired' },
    ],
    postly_status: 'Failed',
    final_status: 'Error',
  });

  assert.equal(patches.length, 1);
  const props = patches[0].properties;
  assert.equal(Object.prototype.hasOwnProperty.call(props, 'Post ID'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(props, 'Postly URL'), false);
  assert.equal(result.post_ids, undefined);
  assert.equal(getCalls(), 0);
  const plan = (props['Postly Plan'].rich_text as Array<{ text: { content: string } }>)
    .map(entry => entry.text.content)
    .join('');
  assert.match(plan, /instagram: failed rate limited/);
  assert.match(plan, /facebook: failed token expired/);
});

test('legacy diagnostic lines in Post ID are never treated as ids', () => {
  const merged = mergePostlyPostIds('instagram: ERR: boom\nfacebook: fb-existing', [
    { platform_name: 'instagram', status: 'published', external_id: 'ig-new' },
  ]);
  assert.equal(merged, 'facebook: fb-existing\ninstagram: ig-new');
  assert.deepEqual(formatPostlyResultNotes([{ platform_name: 'x', status: 'pending' }]), 'x: pending');
});

test('mixed legacy plan lines are never parsed as ids', () => {
  const legacy = [
    'instagram: accepted:accepted kept=1',
    'facebook: trimmed:filtered_incompatible kept=2',
    'bluesky: rejected:no_media kept=0',
    'x: ERR: rate limited',
    'Missing: Caption; Image',
    'Auto queue started at 2026-10-30T00:00:00.000Z',
    'nota: revisar despues',
    'threads: 1789',
  ].join('\n');

  assert.deepEqual(Array.from(parsePostlyPostIds(legacy)), [['threads', '1789']]);
  const merged = mergePostlyPostIds(legacy, [
    { platform_name: 'instagram', status: 'published', external_id: 'ig-9' },
  ]);
  assert.equal(merged, 'threads: 1789\ninstagram: ig-9');
});

test('partial retry omits Post ID when the stored value cannot be read', async () => {
  const { patches, getCalls } = mockNotion('instagram: ig-existing', { getFailures: 2 });
  const warnings = captureWarnings();

  const result = await persistPostlyResults({
    notion_page_id: 'page-read-fails',
    plan: planFor([
      { identifier: 'instagram', id: 'ig-1' },
      { identifier: 'facebook', id: 'fb-1' },
    ]),
    results: [
      { platform_name: 'instagram', status: 'published', external_id: 'ig-new' },
      { platform_name: 'facebook', status: 'failed', error: 'media too large' },
    ],
    postly_status: 'Failed',
    final_status: 'Error',
    postly_url: 'https://instagram.com/p/1',
  });

  assert.equal(getCalls(), 2);
  assert.equal(patches.length, 1);
  const props = patches[0].properties;
  assert.equal(Object.prototype.hasOwnProperty.call(props, 'Post ID'), false);
  assert.ok(props['Postly Plan']);
  assert.ok(props['Postly Publish Status']);
  assert.ok(props['Postly URL']);
  assert.equal(result.post_ids, undefined);
  assert.equal(result.post_id_skipped, true);
  assert.ok(warnings.some(warning => warning.includes('leaving Post ID untouched')));
});

test('a failed stored Post ID read is retried once before merging', async () => {
  const { patches, getCalls } = mockNotion('facebook: fb-existing', { getFailures: 1 });

  const result = await persistPostlyResults({
    notion_page_id: 'page-read-retry',
    plan: planFor([
      { identifier: 'instagram', id: 'ig-1' },
      { identifier: 'facebook', id: 'fb-1' },
    ]),
    results: [
      { platform_name: 'instagram', status: 'published', external_id: 'ig-new' },
      { platform_name: 'facebook', status: 'failed', error: 'media too large' },
    ],
    postly_status: 'Failed',
    final_status: 'Error',
  });

  assert.equal(getCalls(), 2);
  const ids = (patches[0].properties['Post ID'].rich_text as Array<{ text: { content: string } }>)
    .map(entry => entry.text.content)
    .join('');
  assert.equal(ids, 'facebook: fb-existing\ninstagram: ig-new');
  assert.equal(result.post_id_skipped, false);
});

test('every configured platform key survives format, parse and merge', () => {
  const configured = new Set(carouselNetworkIds());
  for (const platform of resolveDefaultPostlyTargetPlatforms()) {
    configured.add(platform.identifier);
  }
  assert.ok(configured.size >= 11);

  for (const key of configured) {
    const results = [{ platform_name: key, status: 'published' as const, external_id: `id-${key}` }];
    const written = formatPostlyPostIds(results);
    const parsed = parsePostlyPostIds(written);
    const merged = mergePostlyPostIds('', results);
    const canonical = postlyPlatformKey(key);

    assert.equal(parsed.get(canonical), `id-${key}`, `parse dropped ${key}`);
    assert.equal(merged, written, `merge dropped ${key}`);
  }

  assert.equal(
    formatPostlyPostIds([{ platform_name: 'Twitter', status: 'published', external_id: '42' }]),
    'x: 42'
  );
});

test('an upstream alias is written under its configured platform key', () => {
  const written = formatPostlyPostIds([
    { platform_name: 'twitter', platform_id: '1', status: 'published', external_id: '42' },
    { platform_name: 'Instagram', platform_id: 'not-configured', status: 'published', external_id: 'ig' },
  ]);

  assert.equal(written, 'x: 42\ninstagram: ig');
  assert.deepEqual(Array.from(parsePostlyPostIds(written)), [
    ['x', '42'],
    ['instagram', 'ig'],
  ]);
});

test('historical ids from a platform removed from the config survive a merge', () => {
  const stored = [
    'instagram: 1789',
    'tumblr: abc-123',
    'Missing: Caption; Image',
    'Auto queue started at 2026-10-30T00:00:00.000Z',
    'nota: revisar despues',
  ].join('\n');

  const merged = mergePostlyPostIds(stored, [
    { platform_name: 'x', platform_id: '1', status: 'published', external_id: '9' },
  ]);

  assert.match(merged, /^instagram: 1789$/m);
  assert.match(merged, /^tumblr: abc-123$/m);
  assert.match(merged, /^x: 9$/m);
  assert.equal(merged.includes('Missing'), false);
  assert.equal(merged.includes('Auto queue'), false);
  assert.equal(merged.includes('nota'), false);
});

test('an unrecognized upstream alias persists under the configured target key', async () => {
  const page = mockNotionPage();

  await persistPostlyResults({
    notion_page_id: 'page-alias',
    plan: planFor([{ identifier: 'x', id: '1' }]),
    results: [
      { platform_name: 'x_super_app', platform_id: '1', status: 'published', external_id: '42' },
    ],
    postly_status: 'Published',
    final_status: 'Published (EN)',
  });

  const written = (page.patches[0].properties['Post ID'].rich_text as Array<{ text: { content: string } }>)
    .map(entry => entry.text.content)
    .join('');
  assert.equal(written, 'x: 42');
  assert.equal(page.stored(), 'x: 42');
});

function mockNotionPage(initialPostIds = '') {
  let stored = initialPostIds;
  const patches: Array<{ properties: Record<string, any> }> = [];
  globalThis.fetch = (async (_url, init) => {
    const method = String((init as RequestInit | undefined)?.method || 'GET').toUpperCase();
    // Latency keeps both publishes inside their read window if the writes are not serialized.
    await new Promise(resolve => setTimeout(resolve, 5));
    if (method === 'GET') {
      return new Response(
        JSON.stringify({
          properties: {
            'Post ID': { rich_text: stored ? [{ plain_text: stored }] : [] },
          },
        }),
        { status: 200 }
      );
    }
    const body = JSON.parse(String(init?.body || '{}'));
    const written = body.properties['Post ID']?.rich_text
      ?.map((entry: { text: { content: string } }) => entry.text.content)
      .join('');
    if (written !== undefined) stored = written;
    patches.push(body);
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  return { patches, stored: () => stored };
}

test('overlapping publishes for one page keep both platforms ids', async () => {
  const page = mockNotionPage();

  await Promise.all([
    persistPostlyResults({
      notion_page_id: 'page-concurrent',
      plan: planFor([{ identifier: 'instagram', id: 'ig-1' }]),
      results: [{ platform_name: 'instagram', status: 'published', external_id: 'ig-1' }],
      postly_status: 'Published',
      final_status: 'Published (EN)',
    }),
    persistPostlyResults({
      notion_page_id: 'page-concurrent',
      plan: planFor([{ identifier: 'facebook', id: 'fb-1' }]),
      results: [{ platform_name: 'facebook', status: 'published', external_id: 'fb-1' }],
      postly_status: 'Published',
      final_status: 'Published (EN)',
    }),
  ]);

  const finalIds = parsePostlyPostIds(page.stored());
  assert.equal(finalIds.get('instagram'), 'ig-1');
  assert.equal(finalIds.get('facebook'), 'fb-1');
  assert.equal(page.patches.length, 2);
});

test('lone MOV is planned as video/quicktime Reel on Instagram', () => {
  const content = extractPostlyContent({
    Caption: { rich_text: [{ plain_text: 'mov' }] },
    'Instagram Caption': { rich_text: [{ plain_text: 'ig' }] },
    ...files('Video', [{ url: 'https://cdn.example/clip.mov', name: 'clip.mov' }]),
  });
  assert.equal(content.media_type, 'video/quicktime');
  const payload = buildPostlyPublishPayload(content, [{ identifier: 'instagram', id: 'ig-1' }]);
  assert.equal(payload.target_platforms.length, 1);
  assert.equal(payload.platform_posts[0].settings?.share_as_reel, true);
  assert.equal(payload.plan.networks.instagram.media[0].type, 'video/quicktime');
});
