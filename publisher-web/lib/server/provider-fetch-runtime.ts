// Node unit tests replace global fetch with local fixtures.
// The Vite plugin substitutes the Cloudflare worker runtime for this module.
const runtime = globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
};
export const env: Record<string, unknown> = {
  get OPEN_PUBLISHER_PROVIDER_MOCK() {
    return runtime.process?.env?.OPEN_PUBLISHER_PROVIDER_MOCK ?? '';
  },
};

const initialNodeFetch = globalThis.fetch;
export function isReplacedTestFetch() {
  return globalThis.fetch !== initialNodeFetch;
}
