import { sites } from '@openai/sites-vite-plugin';
import tailwindcss from '@tailwindcss/postcss';
import vinext from 'vinext';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import hostingConfig from './.openai/hosting.json' with { type: 'json' };

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  '00000000-0000-4000-8000-000000000000';

const { d1, r2 } = hostingConfig;

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === 'seatbelt';

const localBindingConfig = {
  vars: Object.fromEntries(
    ['OPEN_PUBLISHER_PROVIDER_MOCK', 'OPEN_PUBLISHER_MOCK_KEYS', 'OPEN_PUBLISHER_AI_MOCK',
     'OPEN_PUBLISHER_AGENT_CLI_MOCK', 'AGENT_BRIDGE_PORT',
     'OPEN_PUBLISHER_SCHEDULER_TOKEN', 'OPEN_PUBLISHER_MOCK_MULTIPLE', 'OPEN_PUBLISHER_MOCK_MISSING', 'OPEN_PUBLISHER_MOCK_FAILURE',
     'OPEN_PUBLISHER_MASTER_KEY']
      .filter(key => process.env[key]).map(key => [key, process.env[key]!])),
  main: 'vinext/server/fetch-handler',
  compatibility_flags: ['nodejs_compat'],
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: 'site-creator-d1',
          database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: 'site-creator-r2',
        },
      ]
    : [],
};

export default defineConfig(async () => {
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= 'false';
  process.env.WRANGLER_LOG_PATH ??= '.wrangler/logs';
  process.env.MINIFLARE_REGISTRY_PATH ??= '.wrangler/registry';

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import('@cloudflare/vite-plugin');

  return {
    css: { postcss: { plugins: [
      tailwindcss()] } },
    resolve: {
      alias: {
        // pkce-challenge 5.0.1 has no "workerd"/"default" export condition, so the
        // Cloudflare rsc dependency optimizer cannot resolve it on a cold cache.
        'pkce-challenge': fileURLToPath(
          new URL('./node_modules/pkce-challenge/dist/index.node.js', import.meta.url),
        ),
      },
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        '@base-ui/react',
        'clsx',
        'class-variance-authority',
        'cmdk',
        'embla-carousel-react',
        'input-otp',
        'react-day-picker',
        'react-markdown',
        'react-resizable-panels',
        'recharts',
        'tailwind-merge',
      ],
    },
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    plugins: [
    {
      name: 'provider-fetch-worker',
      enforce: 'pre' as const,
      resolveId(source: string, importer?: string) {
        if (
          source === './provider-fetch-runtime' &&
          importer?.split('?')[0].endsWith('/lib/server/provider-fetch.ts')
        )
          return fileURLToPath(
            new URL('./lib/server/provider-fetch-worker.ts', import.meta.url),
          );
      },
    },
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] },
        config: localBindingConfig,
      }),
    ],
  };
});
