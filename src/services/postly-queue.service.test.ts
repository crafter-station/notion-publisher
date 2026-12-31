import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processNextPostlyQueueItem } from './postly-queue.service';

test('legacy Postly queue cannot deliver unconfirmed Notion rows', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error('Postly must not be called');
  }) as typeof fetch;
  try {
    const result = await processNextPostlyQueueItem();
    assert.equal(result.status, 'skipped');
    assert.equal(result.called_publish, false);
    assert.equal(typeof result.reason, 'string');
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
