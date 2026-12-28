import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import {
  chunkNotionRichText,
  NOTION_RICH_TEXT_LIMIT,
  NOTION_RICH_TEXT_MAX_ENTRIES,
  updatePostlyMetadata,
} from './notion.service';

const originalFetch = globalThis.fetch;
const originalWarn = console.warn;

afterEach(() => {
  globalThis.fetch = originalFetch;
  console.warn = originalWarn;
});

type RichTextProperty = { rich_text?: Array<{ text: { content: string } }> };

function captureWarnings() {
  const warnings: string[] = [];
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(arg => String(arg)).join(' '));
  };
  return warnings;
}

function hasLoneSurrogate(value: string) {
  return /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value);
}

test('chunkNotionRichText keeps every id and stays under the cap', () => {
  const ids = Array.from(
    { length: 60 },
    (_, i) => `network-${String(i).padStart(2, '0')}: id-${'x'.repeat(60)}-${i}`
  ).join('\n');
  assert.ok(ids.length > NOTION_RICH_TEXT_LIMIT * 2);

  const chunks = chunkNotionRichText(ids);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= NOTION_RICH_TEXT_LIMIT, `chunk over cap: ${chunk.length}`);
  }
  assert.equal(chunks.join(''), ids);
  for (const line of ids.split('\n')) {
    assert.equal(chunks.join('').includes(line), true);
  }
});

test('chunkNotionRichText never splits surrogate pairs or grapheme clusters', () => {
  const emoji = '👩‍👩‍👧‍👦';
  const accented = 'e\u0301';
  const line = `instagram: id-${emoji}-${accented}\n`;
  const value = line.repeat(Math.ceil(NOTION_RICH_TEXT_LIMIT / 4)) + 'facebook: tail-id';

  const chunks = chunkNotionRichText(value);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks.join(''), value);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= NOTION_RICH_TEXT_LIMIT);
    assert.equal(hasLoneSurrogate(chunk), false, 'chunk split a surrogate pair');
  }
});

test('chunkNotionRichText prefers line boundaries', () => {
  const first = `${'a'.repeat(1995)}\n`;
  const second = 'b'.repeat(20);
  const chunks = chunkNotionRichText(first + second);
  assert.deepEqual(chunks, [first, second]);
});

test('chunkNotionRichText returns every entry past the Notion cap instead of dropping ids', () => {
  const value = Array.from({ length: 104 }, () => 'y'.repeat(2000)).join('\n');
  const chunks = chunkNotionRichText(value);
  assert.ok(chunks.length > NOTION_RICH_TEXT_MAX_ENTRIES);
  assert.equal(chunks.join(''), value);
});

test('a grapheme wider than one entry is split loudly, not silently', () => {
  const warnings = captureWarnings();
  const giant = `a${'\u0301'.repeat(2000)}`;
  assert.equal(Array.from(giant).length > NOTION_RICH_TEXT_LIMIT, true);

  const chunks = chunkNotionRichText(giant);
  assert.equal(chunks.join(''), giant);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every(chunk => chunk.length <= NOTION_RICH_TEXT_LIMIT));
  assert.ok(warnings.some(warning => warning.includes('grapheme')));
});

test('updatePostlyMetadata chunks a long Post ID instead of dropping ids', async () => {
  const patches: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (_url, init) => {
    patches.push(JSON.parse(String(init?.body || '{}')));
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const ids = Array.from({ length: 40 }, (_, i) => `network-${String(i).padStart(2, '0')}: id-${'z'.repeat(60)}`).join('\n');
  assert.ok(ids.length > NOTION_RICH_TEXT_LIMIT);

  const result = await updatePostlyMetadata('page-long-ids', {
    postly_status: 'Failed',
    postly_url: 'https://example.com/post',
    post_id: ids,
    postly_plan: 'instagram: rejected:no_media kept=0',
    final_status: 'Error',
  });

  assert.equal(result.success, true);
  assert.equal(patches.length, 1);
  const properties = patches[0].properties as Record<string, RichTextProperty>;
  const entries = properties['Post ID'].rich_text ?? [];
  assert.ok(entries.length >= 2);
  for (const entry of entries) {
    assert.ok(entry.text.content.length <= NOTION_RICH_TEXT_LIMIT);
  }
  assert.equal(entries.map(entry => entry.text.content).join(''), ids);
  assert.ok(properties['Postly Publish Status']);
  assert.ok(properties['Postly URL']);
  assert.ok(properties['Postly Plan']);
  assert.ok(properties['Status']);
});

test('updatePostlyMetadata retries without Postly Plan when the property is missing', async () => {
  const patches: Array<{ properties: Record<string, unknown> }> = [];
  const warnings = captureWarnings();
  globalThis.fetch = (async (_url, init) => {
    const body = JSON.parse(String(init?.body || '{}'));
    patches.push(body);
    if (patches.length === 1) {
      return new Response(
        JSON.stringify({
          object: 'error',
          status: 400,
          code: 'validation_error',
          message: 'Postly Plan is not a property that exists.',
        }),
        { status: 400 }
      );
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const result = await updatePostlyMetadata('page-missing-plan', {
    postly_status: 'Published',
    postly_url: 'https://instagram.com/p/abc',
    post_id: 'instagram: 1789',
    postly_plan: 'instagram: published id=1789',
    final_status: 'Published (EN)',
  });

  assert.equal(result.success, true);
  const skipped = (result as { skipped?: string[] }).skipped;
  assert.deepEqual(skipped, ['Postly Plan']);
  assert.equal(patches.length, 2);
  assert.ok(Object.prototype.hasOwnProperty.call(patches[0].properties, 'Postly Plan'));
  assert.equal(Object.prototype.hasOwnProperty.call(patches[1].properties, 'Postly Plan'), false);
  const retried = patches[1].properties as Record<string, RichTextProperty | unknown>;
  assert.deepEqual((retried['Post ID'] as RichTextProperty).rich_text?.map(e => e.text.content), ['instagram: 1789']);
  assert.ok(retried['Postly Publish Status']);
  assert.ok(retried['Postly URL']);
  assert.ok(retried['Status']);
  assert.ok(warnings.some(warning => warning.includes('Postly Plan rejected')));
});

test('updatePostlyMetadata retries without Postly Plan when the property is mistyped', async () => {
  const patches: Array<{ properties: Record<string, unknown> }> = [];
  const warnings = captureWarnings();
  globalThis.fetch = (async (_url, init) => {
    const body = JSON.parse(String(init?.body || '{}'));
    patches.push(body);
    if (patches.length === 1) {
      return new Response(
        JSON.stringify({
          object: 'error',
          status: 400,
          code: 'validation_error',
          message: 'Postly Plan is expected to be rich_text.',
        }),
        { status: 400 }
      );
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const result = await updatePostlyMetadata('page-typed-plan', {
    postly_status: 'Failed',
    final_status: 'Error',
    post_id: 'instagram: 1789\nfacebook: 42',
    postly_plan: 'facebook: failed timeout',
  });

  assert.equal(result.success, true);
  assert.equal(patches.length, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(patches[1].properties, 'Postly Plan'), false);
  assert.deepEqual(
    (patches[1].properties['Post ID'] as RichTextProperty).rich_text?.map(e => e.text.content),
    ['instagram: 1789\nfacebook: 42']
  );
  assert.ok(warnings.some(warning => warning.includes('Postly Plan rejected')));
});

test('updatePostlyMetadata does not retry when another property is rejected', async () => {
  const patches: unknown[] = [];
  const warnings = captureWarnings();
  globalThis.fetch = (async (_url, init) => {
    patches.push(JSON.parse(String(init?.body || '{}')));
    return new Response(
      JSON.stringify({
        object: 'error',
        status: 400,
        code: 'validation_error',
        message: 'Post ID is expected to be rich_text.',
      }),
      { status: 400 }
    );
  }) as typeof fetch;

  const result = await updatePostlyMetadata('page-bad-id', {
    postly_status: 'Published',
    post_id: 'instagram: 1',
    postly_plan: 'instagram: published id=1',
  });

  assert.equal(result.success, false);
  assert.equal(patches.length, 1);
  assert.equal((result as { skipped?: string[] }).skipped, undefined);
  assert.equal(warnings.some(warning => warning.includes('retrying without it')), false);
});

test('updatePostlyMetadata refuses to truncate a Post ID past the entry cap', async () => {
  const patches: Array<{ properties: Record<string, unknown> }> = [];
  const warnings = captureWarnings();
  globalThis.fetch = (async (_url, init) => {
    patches.push(JSON.parse(String(init?.body || '{}')));
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const huge = Array.from({ length: 105 }, () => 'x'.repeat(NOTION_RICH_TEXT_LIMIT)).join('\n');

  const result = await updatePostlyMetadata('page-overflow', {
    postly_status: 'Published',
    postly_url: 'https://instagram.com/p/1',
    post_id: huge,
    postly_plan: 'instagram: published id=1',
    final_status: 'Published (EN)',
  });

  assert.equal(result.success, true);
  assert.deepEqual((result as { skipped?: string[] }).skipped, ['Post ID']);
  assert.equal(patches.length, 1);
  const props = patches[0].properties;
  assert.equal(Object.prototype.hasOwnProperty.call(props, 'Post ID'), false);
  assert.ok(props['Postly Plan']);
  assert.ok(props['Postly Publish Status']);
  assert.ok(props['Postly URL']);
  assert.ok(props['Status']);
  assert.ok(warnings.some(warning => warning.includes('Post ID needs')));
});

test('queue and missing notes go to Postly Plan, not Post ID', async () => {
  const patches: Array<{ properties: Record<string, unknown> }> = [];
  globalThis.fetch = (async (_url, init) => {
    patches.push(JSON.parse(String(init?.body || '{}')));
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  await updatePostlyMetadata('page-queue', {
    postly_status: 'In progress',
    postly_plan: 'Auto queue started at 2026-10-30T00:00:00.000Z',
  });
  await updatePostlyMetadata('page-missing', {
    postly_status: 'Failed',
    final_status: 'Error',
    postly_plan: 'Missing: Caption; Image',
  });

  assert.equal(patches.length, 2);
  const queueProps = patches[0].properties as Record<string, unknown>;
  const missingProps = patches[1].properties as Record<string, unknown>;
  assert.equal(Object.prototype.hasOwnProperty.call(queueProps, 'Post ID'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(missingProps, 'Post ID'), false);
  assert.ok(queueProps['Postly Plan']);
  assert.ok(missingProps['Postly Plan']);
});

test('queue start and missing-content notes write Postly Plan in source', () => {
  const queue = fs.readFileSync(path.join(__dirname, 'postly-queue.service.ts'), 'utf8');
  const webhook = fs.readFileSync(path.join(__dirname, '../controllers/webhooks.controller.ts'), 'utf8');
  assert.match(queue, /postly_plan: `Auto queue started at/);
  assert.equal(queue.includes('post_id: `Auto queue started at'), false);
  assert.match(webhook, /postly_plan: `Missing:/);
  assert.equal(webhook.includes('post_id: `Missing:'), false);
});

test('optional Postly diagnostics can both be absent without losing publication IDs', async () => {
  const patches: any[] = [];
  captureWarnings();
  globalThis.fetch = async (_, init) => {
    const { properties } = JSON.parse(String(init?.body));
    patches.push(properties);
    const missing = ['Postly Error', 'Postly Plan'].find(key => properties[key]);
    return missing
      ? new Response(JSON.stringify({ message: missing + ' is not a property that exists.' }), { status: 400 })
      : new Response('{}');
  };
  const result = await updatePostlyMetadata('legacy', {
    post_id: 'instagram: 123', postly_error: '', postly_plan: 'instagram: published',
  });
  assert.equal(result.success, true);
  assert.deepEqual(result.skipped, ['Postly Error', 'Postly Plan']);
  assert.deepEqual(Object.keys(patches[2]), ['Post ID']);
});
