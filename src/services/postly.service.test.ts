import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PostlyService } from './postly.service';

test('Postly checks the exact account and rejects wildcard and stale targets before writing', async t => {
  const service = new PostlyService();
  const writes: unknown[] = [];
  const media = [{ url: 'https://media.invalid/photo.jpg', type: 'image/jpeg' }];
  const send = (id: string) => service.createPost({
    workspace: 'selected-workspace',
    text: 'hello',
    media,
    target_platforms: [{ identifier: 'instagram', id }],
  });
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    if (options.method === 'GET') {
      assert.equal(url, 'https://openapi.postly.ai/v1/workspaces/selected-workspace/socials');
      return Response.json({ data: [
        { id: 'account-1', target: 'instagram' },
        { id: 'account-2', target: 'instagram' },
        { id: 'account-3', target: 'instagram', connected: false },
        { id: 'account-4', target: 'tiktok' },
      ] });
    }
    assert.equal(url, 'https://openapi.postly.ai/v1/posts');
    writes.push(JSON.parse(String(options.body)));
    return Response.json({ data: { id: 'post-id' } });
  });
  for (const target of ['all', 'ALL', 'account-1,account-2', 'account-3', 'account-4', 'unknown']) {
    await assert.rejects(send(target), /Select/);
  }
  await send('account-2');
  assert.deepEqual(writes, [{
    workspace: 'selected-workspace', text: 'hello', media, publishing_mode: 'publish_now', target_platforms: 'account-2',
  }]);
});
