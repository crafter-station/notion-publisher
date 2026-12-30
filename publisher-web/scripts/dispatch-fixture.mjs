import assert from 'node:assert/strict';
import { base } from './local-test-url.mjs';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
  redirect: 'manual',
});
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert(cookie, 'Local sign-in required');
export async function api(path, method = 'GET', body, expected = 200) {
  const binary = body instanceof Uint8Array;
  const init = {
    method,
    headers: {
      cookie,
      origin: base,
      'Content-Type': binary ? 'application/octet-stream' : 'application/json',
      connection: 'close',
    },
    redirect: 'error',
  };
  if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
    init.body = binary ? body : JSON.stringify(body);
  }
  const response = await fetch(base + '/api/v1/' + path, init);
  const value = await response.json();
  assert.equal(
    response.status,
    expected,
    method +
      ' ' +
      path +
      ' ' +
      response.status +
      ' ' +
      (value.error?.code ?? ''),
  );
  return value;
}
export const draftInput = {
  title: 'Dispatch test',
  body: 'Shared copy',
  versions: {
    X: 'One\n\n\n\nTwo',
    postiz_X: 'Postiz override',
    Reddit: 'Community copy',
  },
  channelSettings: {
    reddit_subreddit: 'test',
    github_repo: 'TheVeller/example',
    github_tag: 'v1.0',
    gumroad_price_cents: '500',
    gumroad_tags: 'a,b',
    event_start: '2030-09-10T12:00:00Z',
    event_end: '2030-09-10T13:00:00Z',
    event_location: 'Lima',
  },
};
