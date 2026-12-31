import { env, isReplacedTestFetch } from './provider-fetch-runtime';

// Older inventory, import and private-draft clients must also fail closed in tests.
// Node unit tests may replace fetch with an in-memory fixture.
export function providerFetch(input: RequestInfo | URL, init?: RequestInit) {
  if (
    (env as unknown as Record<string, string>).OPEN_PUBLISHER_PROVIDER_MOCK ===
      '1' &&
    !isReplacedTestFetch()
  )
    throw new Error('External provider access is disabled in tests.');
  return fetch(input, init);
}
