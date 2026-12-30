import assert from 'node:assert/strict';
import {
  resolveDryRunReadiness,
  resolveNotionReadiness,
} from '../lib/connector-readiness.ts';

// Mocked probe: no network, no real keys. Placeholder strings only.
let networkCalls = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => {
  networkCalls++;
  throw new Error('readiness probe must never perform network calls');
};

const PLACEHOLDER = 'mock-placeholder-not-a-real-key';

const PRIMARY_PROVIDERS = {
  typefully: {
    capabilityMode: 'live_gated',
    keys: [
      'COMPOSIO_API_KEY',
      'COMPOSIO_USER_ID',
      'COMPOSIO_TYPEFULLY_CONNECTED_ACCOUNT_ID',
    ],
  },
  postly: {
    capabilityMode: 'live_gated',
    keys: ['POSTLY_API_KEY', 'POSTLY_WORKSPACE_ID'],
  },
  composio_linkedin: {
    capabilityMode: 'live_gated',
    keys: [
      'COMPOSIO_API_KEY',
      'COMPOSIO_USER_ID',
      'COMPOSIO_LINKEDIN_CONNECTED_ACCOUNT_ID',
    ],
  },
  native_x: { capabilityMode: 'live_gated', keys: ['X_USER_ACCESS_TOKEN'] },
  native_bluesky: {
    capabilityMode: 'live_gated',
    keys: ['BLUESKY_IDENTIFIER', 'BLUESKY_APP_PASSWORD'],
  },
  native_linkedin: {
    capabilityMode: 'live_gated',
    keys: ['LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_AUTHOR_URN'],
  },
  native_threads: {
    capabilityMode: 'live_gated',
    keys: ['THREADS_ACCESS_TOKEN', 'THREADS_USER_ID'],
  },
};

function missing(keys, bindings) {
  return keys.filter(
    (key) =>
      typeof bindings[key] !== 'string' || bindings[key].trim().length === 0,
  );
}

for (const [id, provider] of Object.entries(PRIMARY_PROVIDERS)) {
  const empty = {};
  assert.equal(
    resolveDryRunReadiness({
      capabilityMode: provider.capabilityMode,
      missingEnvVars: missing(provider.keys, empty),
    }),
    'missing-config',
    id + ' without keys must report missing-config',
  );

  const configured = Object.fromEntries(
    provider.keys.map((key) => [key, PLACEHOLDER]),
  );
  assert.equal(
    resolveDryRunReadiness({
      capabilityMode: provider.capabilityMode,
      missingEnvVars: missing(provider.keys, configured),
    }),
    'ready',
    id + ' with keys present and live gate off must report ready for dry-run',
  );

  const partial = { ...configured };
  delete partial[provider.keys[provider.keys.length - 1]];
  assert.equal(
    resolveDryRunReadiness({
      capabilityMode: provider.capabilityMode,
      missingEnvVars: missing(provider.keys, partial),
    }),
    'missing-config',
    id + ' with a partial key set must report missing-config',
  );
}

assert.equal(
  resolveDryRunReadiness({ capabilityMode: 'stub_only', missingEnvVars: ['ONCE_API_KEY'] }),
  'not-applicable',
);
assert.equal(
  resolveDryRunReadiness({ capabilityMode: 'dry_run_only', missingEnvVars: [] }),
  'ready',
);

assert.equal(resolveNotionReadiness({}).dryRunReadiness, 'missing-config');
assert.equal(resolveNotionReadiness({}).mode, 'fixture-fallback');
const notion = resolveNotionReadiness({
  NOTION_TOKEN: PLACEHOLDER,
  NOTION_DATABASE_ID: PLACEHOLDER,
});
assert.equal(notion.dryRunReadiness, 'ready');
assert.equal(notion.mode, 'live-read-configured');
assert.equal(notion.writeback, 'blocked');
assert.deepEqual(notion.missingEnvVars, []);
assert(!JSON.stringify(notion).includes(PLACEHOLDER), 'Notion readiness must not echo values');

assert.equal(networkCalls, 0, 'No network calls allowed');
globalThis.fetch = originalFetch;

console.log(
  '[check-go-live-readiness] PASS - Typefully, Postly, Composio, native X, native Bluesky, native LinkedIn, native Threads, and Notion report ready for dry-run with mocked keys and the live gate off (0 network calls).',
);
