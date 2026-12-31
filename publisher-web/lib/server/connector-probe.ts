import { env } from 'cloudflare:workers';
import {
  resolveDryRunReadiness,
  resolveNotionReadiness,
  type DryRunReadiness,
  type NotionReadiness,
} from '../connector-readiness';
import {
  candidatesFor,
  connectorIds,
  connectors,
  type Connector,
} from './orchestrator';
import { readPostizIntegrations } from './postiz-adapter';

export type ConnectorProbeStatus =
  | 'ready-dry-run'
  | 'env-missing'
  | 'configured-gated';

export type BackoffStrategy =
  | 'exponential-jitter'
  | 'fixed-cooldown'
  | 'manual-review';

export type RateLimitGuidance = {
  limitSummary: string;
  retryPolicy: string;
  maxRetries: number;
  backoffStrategy: BackoffStrategy;
};

export type FallbackRouteInfo = {
  primaryAlternative: Connector | null;
  alternatives: Connector[];
  byChannel: Record<string, Connector[]>;
  note: string;
};

export type PostizDiscoveryResult = {
  performed: boolean;
  method: 'GET';
  endpoint: '/api/public/v1/integrations';
  configured: boolean;
  reachable: boolean;
  statusCode: number | null;
  accountCount: number;
  accounts: {
    id: string;
    name: string;
    identifier: string;
    disabled: boolean;
  }[];
};

export type ConnectorProbeItem = {
  connectorId: Connector;
  layer: string;
  channels: string[];
  primaryChannels: string[];
  capabilityMode: string;
  status: ConnectorProbeStatus;
  dryRunReadiness: DryRunReadiness;
  configured: boolean;
  requiredEnvVars: string[];
  missingEnvVars: string[];
  fallbackRoute: FallbackRouteInfo;
  rateLimitGuidance: RateLimitGuidance;
  postizDiscovery?: PostizDiscoveryResult;
};

export type ConnectorProbeReport = {
  probedAt: string;
  workspaceId: string;
  scope: 'all' | Connector;
  externalMutationsPerformed: false;
  summary: {
    total: number;
    'ready-dry-run': number;
    'configured-gated': number;
    'env-missing': number;
  };
  dryRunSummary: Record<DryRunReadiness, number>;
  notion: NotionReadiness;
  items: ConnectorProbeItem[];
};

const RATE_LIMIT_GUIDANCE: Record<Connector, RateLimitGuidance> = {
  postly: {
    limitSummary:
      '5 MB per media file; keep workspace burst traffic under ~30 req/min.',
    retryPolicy:
      'Retry 429/5xx with exponential jitter; avoid re-queuing pending posts inside the block window.',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
  postiz: {
    limitSummary:
      'Postiz Public API (~30 req/min) plus upstream per-network posting quotas.',
    retryPolicy:
      'Retry read-only GET /integrations on 429/503 with exponential jitter; never auto-retry POST writes without verifying draft state.',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
  typefully: {
    limitSummary:
      'Composio Typefully draft creation; avoid concurrent writes to the same social set.',
    retryPolicy:
      'Check the durable local draft journal before retrying uncertain responses; max 2 retries on 429/5xx.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  zernio: {
    limitSummary:
      'Zernio POST /v2/posts with Idempotency-Key; honor Standard Webhooks receipts instead of retrying uncertain writes.',
    retryPolicy:
      'Retry 429/5xx with exponential jitter only after checking the post id; never auto-retry after a webhook failure.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  composio_reddit: {
    limitSummary:
      'Reddit API ~60 req/min OAuth + subreddit posting cooldowns for new/low-karma accounts.',
    retryPolicy:
      'Honor X-Ratelimit-Reset cooldowns; re-verify OAuth connection on 401 before retrying.',
    maxRetries: 2,
    backoffStrategy: 'fixed-cooldown',
  },
  composio_linkedin: {
    limitSummary:
      'LinkedIn API ~100 req/day per member token; mentions render as plain text.',
    retryPolicy:
      'Backoff on 429/5xx with exponential jitter; refresh expired OAuth tokens on 401.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  composio_telegram: {
    limitSummary:
      'Telegram Bot API: 1 msg/s per chat, 20 msg/min per group, 30 msg/s global.',
    retryPolicy:
      'Wait for Telegram retry_after seconds on HTTP 429 before retrying.',
    maxRetries: 3,
    backoffStrategy: 'fixed-cooldown',
  },
  composio_discord: {
    limitSummary:
      'Discord channel bucket ~5 req / 5s with dynamic X-RateLimit-Reset-After headers.',
    retryPolicy:
      'Pause for X-RateLimit-Reset-After on HTTP 429; never burst across identical channel buckets.',
    maxRetries: 3,
    backoffStrategy: 'fixed-cooldown',
  },
  composio_youtube: {
    limitSummary:
      'YouTube Data API default 10,000 units/day (video upload = 1,600 units).',
    retryPolicy:
      'Do not retry quotaExceeded (403) until daily PT reset; use resumable uploads for transient 5xx.',
    maxRetries: 2,
    backoffStrategy: 'manual-review',
  },
  composio_eventbrite: {
    limitSummary:
      'Eventbrite API ~2,000 req/hr per OAuth token; event creation is strictly gated.',
    retryPolicy:
      'Retry transient 429/5xx with exponential jitter; validate organization ID on 403.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  native_linkedin: {
    limitSummary:
      'LinkedIn Posts API (/rest/posts): ~100 req/day per member/org token; 3,000-char commentary limit.',
    retryPolicy:
      'Honor Retry-After on 429 with exponential jitter; refresh expired OAuth tokens on 401.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  native_threads: {
    limitSummary:
      'Threads Graph API: 250 published posts/24h per user; 500-char limit per post; two-step container then publish.',
    retryPolicy:
      'Poll container status before threads_publish; backoff on 429/5xx with exponential jitter.',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
  native_x: {
    limitSummary:
      'X API v2 write limits vary by tier (17-50 posts/24h on Free/Basic); 280-char cap.',
    retryPolicy:
      'Honor x-rate-limit-reset on 429; never auto-retry 403 duplicate content rejections.',
    maxRetries: 2,
    backoffStrategy: 'fixed-cooldown',
  },
  native_telegram: {
    limitSummary:
      'Telegram Bot API: 1 msg/s per chat, 20 msg/min per group; 10 MB photo / 50 MB video.',
    retryPolicy:
      'Honor retry_after seconds returned in HTTP 429 responses.',
    maxRetries: 3,
    backoffStrategy: 'fixed-cooldown',
  },
  native_bluesky: {
    limitSummary:
      'AT Protocol PDS: 5,000 points/hr (createRecord = 3 pts); 300 grapheme limit.',
    retryPolicy:
      'Honor ratelimit-reset header with exponential jitter; refresh session JWT on ExpiredToken.',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
  native_mastodon: {
    limitSummary:
      'Instance-configured limit (default 300 req / 5 min per token); 500-char default.',
    retryPolicy:
      'Honor X-RateLimit-Reset and send an Idempotency-Key header when live writes are enabled.',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
  native_devto: {
    limitSummary:
      'Forem / Dev.to API: ~10 write req / 30s and ~30 read req / 30s; 1-4 tags.',
    retryPolicy:
      'Wait Retry-After on HTTP 429; inspect duplicate canonical_url errors manually.',
    maxRetries: 2,
    backoffStrategy: 'fixed-cooldown',
  },
  native_hashnode: {
    limitSummary:
      'Hashnode GraphQL API: ~500 req/min per token; publishDraft stays in draft mode.',
    retryPolicy:
      'Retry transient 429/502 with exponential jitter; fix GraphQL validation errors before re-running.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  native_medium: {
    limitSummary:
      'Medium legacy integration API enforces strict daily post caps; publishStatus stays draft.',
    retryPolicy:
      'Backoff on 429; treat 403/404 token issues as manual review without retries.',
    maxRetries: 1,
    backoffStrategy: 'manual-review',
  },
  native_ghost: {
    limitSummary:
      'Ghost Admin API rate limits depend on host (typically ~100 req/min); JWT valid 5 min.',
    retryPolicy:
      'Regenerate short-lived Admin JWT on 401 and retry transient 5xx with exponential jitter.',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
  native_substack: {
    limitSummary:
      'Substack draft endpoint is session-gated and low-throughput; draft-only mode.',
    retryPolicy:
      'Do not retry 401/403 session expirations automatically; refresh session cookie manually.',
    maxRetries: 1,
    backoffStrategy: 'manual-review',
  },
  native_producthunt: {
    limitSummary:
      'Product Hunt GraphQL v2 complexity quota (~6,250 pts / 15 min); draft launches only.',
    retryPolicy:
      'Honor X-Rate-Limit-Reset; avoid retries on launch validation errors.',
    maxRetries: 2,
    backoffStrategy: 'fixed-cooldown',
  },
  native_hackernews: {
    limitSummary:
      'Local Show HN validator only (no official write API); respect HN submission cadence.',
    retryPolicy:
      'Manual submission only after local title/URL validation passes.',
    maxRetries: 0,
    backoffStrategy: 'manual-review',
  },
  native_dailydev: {
    limitSummary:
      'daily.dev Public API: 10 posts a day on free accounts across profile and squads; check the payload before publishing.',
    retryPolicy: 'Honor 429 rate limits; never retry a publish automatically.',
    maxRetries: 0,
    backoffStrategy: 'manual-review',
  },
  manual_quora: {
    limitSummary: 'No publishing API; manual copy-ready handoff.',
    retryPolicy: 'Manual posting only.',
    maxRetries: 0,
    backoffStrategy: 'manual-review',
  },
  resend_email: {
    limitSummary:
      'Resend API default 2 req/s (plan-dependent); preview does not load recipients.',
    retryPolicy:
      'Retry 429/5xx with exponential jitter and Idempotency-Key per broadcast.',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
  gumroad: {
    limitSummary:
      'Gumroad API ~60 req/min; daily autopilot quota enforced separately.',
    retryPolicy:
      'Retry transient 429/5xx with exponential jitter; verify product draft before re-uploading assets.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  github: {
    limitSummary:
      'GitHub REST API: 5,000 req/hr per PAT plus secondary mutation rate limits (~80 req/min).',
    retryPolicy:
      'Honor Retry-After and X-RateLimit-Reset; draft releases only.',
    maxRetries: 3,
    backoffStrategy: 'fixed-cooldown',
  },
  luma: {
    limitSummary:
      'Luma Public API ~100 req/min per API key; event drafts stay gated.',
    retryPolicy:
      'Retry 429/5xx with exponential jitter; validate event start/end timestamps locally first.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  restream: {
    limitSummary:
      'Creates a Restream event without starting a broadcast.',
    retryPolicy:
      'Check the provider before retrying.',
    maxRetries: 0,
    backoffStrategy: 'manual-review',
  },
  skool: {
    limitSummary:
      'MySkool creates Skool posts with POST /v1/groups/:gid/posts (posts:write). Manual handoff.',
    retryPolicy:
      'Retry read-only discovery requests with exponential jitter on 429/5xx.',
    maxRetries: 2,
    backoffStrategy: 'exponential-jitter',
  },
  once: {
    limitSummary:
      'ONCE audio distribution connector is stub-only (not yet implemented).',
    retryPolicy:
      'Manual distribution required until adapter is implemented.',
    maxRetries: 0,
    backoffStrategy: 'manual-review',
  },
  buffer: {
    limitSummary:
      'Buffer GraphQL API (api.buffer.com). Scheduled-post limits are per channel (Free = 10). No publishing webhooks.',
    retryPolicy:
      'Retry 429/5xx with exponential jitter. Do not auto-retry MutationError plan or notification failures. Poll post(id) for status.',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
  metricool: {
    limitSummary:
      'Metricool REST API is Advanced/Custom only. Per-network posting limits apply; publicationDate must be in the future.',
    retryPolicy:
      'Retry 429/5xx with exponential jitter. Do not retry 403 FREE_PLAN. Poll GET /v2/scheduler/posts/{id} (no outbound webhooks).',
    maxRetries: 3,
    backoffStrategy: 'exponential-jitter',
  },
};

function isEnvPresent(
  bindings: Record<string, unknown>,
  key: string,
): boolean {
  const value = bindings[key];
  return typeof value === 'string' && value.trim().length > 0;
}

function buildFallbackRoute(
  connectorId: Connector,
  channels: string[],
  customRules?: ReadonlyMap<string, readonly Connector[]>,
): FallbackRouteInfo {
  const byChannel: Record<string, Connector[]> = {};
  const scores = new Map<Connector, number>();

  for (const ch of channels) {
    const others = candidatesFor(ch, customRules).filter(
      (id) => id !== connectorId,
    );
    byChannel[ch] = others;
    others.forEach((alt, idx) => {
      scores.set(alt, (scores.get(alt) ?? 0) + Math.max(1, 5 - idx));
    });
  }

  const alternatives = [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id);
  const primaryAlternative = alternatives[0] ?? null;

  const note = primaryAlternative
    ? `Fallback via ${alternatives.slice(0, 3).join(', ')} across shared channels.`
    : 'No automated fallback connector; manual handoff required.';

  return {
    primaryAlternative,
    alternatives,
    byChannel,
    note,
  };
}

function resolveProbeStatus(
  capabilityMode: string,
  missingEnvVars: string[],
): ConnectorProbeStatus {
  if (capabilityMode === 'manual') {
    return 'ready-dry-run';
  }
  if (missingEnvVars.length > 0) {
    return 'env-missing';
  }
  if (capabilityMode === 'discover_only') {
    return 'ready-dry-run';
  }
  return 'configured-gated';
}

export type ProbeConnectorsOptions = {
  workspaceId: string;
  connectorId?: Connector;
  customRules?: ReadonlyMap<string, readonly Connector[]>;
  envBindings?: Record<string, unknown>;
  postizReader?: typeof readPostizIntegrations;
};

/**
 * Dry-run / read-only per-connector health probe.
 * - Reports env var NAMES only (never values).
 * - Never mutates or POSTs to any external service.
 * - For `postiz` ONLY when configured, runs the existing read-only GET
 *   `readPostizIntegrations` check.
 */
export async function probeConnectors({
  workspaceId,
  connectorId,
  customRules,
  envBindings,
  postizReader = readPostizIntegrations,
}: ProbeConnectorsOptions): Promise<ConnectorProbeReport> {
  const bindings =
    envBindings ?? (env as unknown as Record<string, unknown>);
  const allConnectors = connectors(customRules);
  const selected = connectorId
    ? allConnectors.filter((c) => c.id === connectorId)
    : allConnectors;

  const items: ConnectorProbeItem[] = await Promise.all(
    selected.map(async (c) => {
      // Re-evaluate required/missing env var NAMES strictly against bindings
      // (supports isolated unit-test bindings without leaking any values).
      const requiredEnvVars = c.configKeys.map((k) =>
        k === 'POSTIZ_BASE_URL' &&
        !isEnvPresent(bindings, 'POSTIZ_BASE_URL') &&
        isEnvPresent(bindings, 'POSTIZ_API_BASE_URL')
          ? 'POSTIZ_API_BASE_URL'
          : k,
      );
      const missingEnvVars = requiredEnvVars.filter(
        (key) => !isEnvPresent(bindings, key),
      );
      const configured = missingEnvVars.length === 0;
      const status = resolveProbeStatus(c.capabilityMode, missingEnvVars);
      const fallbackRoute = buildFallbackRoute(c.id, c.channels, customRules);
      const rateLimitGuidance = RATE_LIMIT_GUIDANCE[c.id];

      let postizDiscovery: PostizDiscoveryResult | undefined;
      if (c.id === 'postiz') {
        if (configured) {
          const discovery = await postizReader(bindings);
          if (!discovery.configured) {
            postizDiscovery = {
              performed: false,
              method: 'GET',
              endpoint: '/api/public/v1/integrations',
              configured: false,
              reachable: false,
              statusCode: null,
              accountCount: 0,
              accounts: [],
            };
          } else {
            const reachable = discovery.failed === undefined;
            postizDiscovery = {
              performed: true,
              method: 'GET',
              endpoint: '/api/public/v1/integrations',
              configured: true,
              reachable,
              statusCode: discovery.failed ?? 200,
              accountCount: discovery.accounts.length,
              accounts: discovery.accounts,
            };
          }
        } else {
          postizDiscovery = {
            performed: false,
            method: 'GET',
            endpoint: '/api/public/v1/integrations',
            configured: false,
            reachable: false,
            statusCode: null,
            accountCount: 0,
            accounts: [],
          };
        }
      }

      return {
        connectorId: c.id,
        layer: c.layer,
        channels: c.channels,
        primaryChannels: c.primaryChannels,
        capabilityMode: c.capabilityMode,
        status,
        dryRunReadiness: resolveDryRunReadiness({
          capabilityMode: c.capabilityMode,
          missingEnvVars,
        }),
        configured,
        requiredEnvVars,
        missingEnvVars,
        fallbackRoute,
        rateLimitGuidance,
        ...(postizDiscovery ? { postizDiscovery } : {}),
      };
    }),
  );

  const summary = {
    total: items.length,
    'ready-dry-run': 0,
    'configured-gated': 0,
    'env-missing': 0,
  };
  for (const item of items) {
    summary[item.status]++;
  }
  const dryRunSummary: Record<DryRunReadiness, number> = {
    ready: 0,
    'missing-config': 0,
    'not-applicable': 0,
  };
  for (const item of items) {
    dryRunSummary[item.dryRunReadiness]++;
  }

  return {
    probedAt: new Date().toISOString(),
    workspaceId,
    scope: connectorId ?? 'all',
    externalMutationsPerformed: false,
    summary,
    dryRunSummary,
    notion: resolveNotionReadiness(bindings),
    items,
  };
}

export { connectorIds };
