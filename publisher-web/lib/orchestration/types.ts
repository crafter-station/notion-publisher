// Open Publisher orchestration types. Client-safe: no secrets, no I/O.
// Credentials are referenced by environment variable NAME only.

export type MediaKind = 'text' | 'image' | 'video' | 'carousel' | 'thread';

export type AdapterKind = 'social' | 'events' | 'games' | 'other';

export type AdapterImplementation = 'existing' | 'preview adapter' | 'stub';

export type AccountStatus = 'connected' | 'error' | 'missing_env' | 'disconnected' | 'invalid_key';

export type QuotaPeriod = 'plan' | 'day' | 'month';

export type ProviderQuotaPlan = {
  /** Max connected channels on the free (or current) plan. null = unlimited. */
  channelLimit: number | null;
  /** Max posts in the quota period. null = unlimited. */
  postLimit: number | null;
  period: QuotaPeriod;
};

export type AccountQuota = ProviderQuotaPlan & {
  channelsUsed: number;
  postsUsed: number;
};

export type DiscoveredChannel = {
  id: string;
  nativeId: string;
  handle?: string;
  displayName?: string;
  source: 'discovered' | 'declared' | 'mock';
};

export type AdapterContext = {
  accountId: string;
  envVarName: string;
  /** True when tests set OPEN_PUBLISHER_PROVIDER_MOCK. Never live-publishes. */
  mock: boolean;
  /** Optional mock native rows supplied by tests. */
  mockedChannels?: readonly unknown[];
};

/**
 * Plug-in contract for a publishing provider.
 * Other adapters (Zernio, Metricool, Buffer, …) register one of these.
 * discoverChannels must never publish and must never return secret values.
 */
export type ProviderAdapter = {
  id: string;
  label: string;
  envBase: string;
  /** Lower wins when quota and capability tie. See FALLBACK_ORDER. */
  fallbackRank: number;
  kind: AdapterKind;
  implementation: AdapterImplementation;
  supportedChannels: string[];
  media: MediaKind[];
  scheduling: boolean;
  quota: ProviderQuotaPlan;
  /**
   * Return the channels this account can post to.
   * Default implementations are pure (declared or mocked channels).
   * Live HTTP belongs in a server wrapper that then calls normalizeChannels.
   */
  discoverChannels(ctx: AdapterContext): DiscoveredChannel[];
  /** Optional dry-run payload. Existing Typefully/Postly publish paths stay in orchestrator.ts. */
  buildPreview?: (input: {
    text: string;
    channels: string[];
    envVarName: string;
    scheduledAt?: string | null;
  }) => unknown;
};

export type RouteAccount = {
  id: string;
  provider: string;
  providerLabel: string;
  label: string;
  envVarName: string;
  brandId: string | null;
  status: AccountStatus;
  statusMessage?: string;
  channels: string[];
  discoveredChannels: DiscoveredChannel[];
  position: number;
  quota: AccountQuota;
};

export type RouteNeed = {
  brandId?: string | null;
  channel: string;
  media?: MediaKind;
  scheduled?: boolean;
  preferredAccountId?: string;
  preferredProviders?: string[];
};

export type RouteFallback = {
  accountId: string;
  provider: string;
  label: string;
  reason: string;
};

export type RoutePick = {
  account: RouteAccount;
  chip: string;
  explanation: string;
  fallbacks: RouteFallback[];
};

export type RouteReceipt = {
  via: string;
  accountId: string;
  provider: string;
  providerLabel: string;
  accountLabel: string;
  envVarName: string;
  channel: string;
  nativeChannelId?: string;
  explanation: string;
  fallbacks: RouteFallback[];
  quota: { postsRemaining: number | null; channelsRemaining: number | null };
};
