import { registerBuiltInAdapters } from './builtin-adapters';
import { registerLiveBufferAndMetricool } from '../buffer-metricool-orchestration';
import { registerZernioAdapter } from '../server/zernio/adapter';

registerBuiltInAdapters();
registerLiveBufferAndMetricool();
registerZernioAdapter();

export type {
  AccountQuota,
  AccountStatus,
  AdapterContext,
  AdapterImplementation,
  AdapterKind,
  DiscoveredChannel,
  MediaKind,
  ProviderAdapter,
  ProviderQuotaPlan,
  QuotaPeriod,
  RouteAccount,
  RouteFallback,
  RouteNeed,
  RoutePick,
  RouteReceipt,
} from './types';
export { registerProviderAdapter, getProviderAdapter, listProviderAdapters, declaredChannels, normalizeChannelRows } from './registry';
export { pickRoute, routeReceipt, remainingPosts, remainingChannels, accountHasChannel, fallbackOrder } from './router';
export { routeText } from './route-text';
export { toRouteAccount, defaultQuotaFor } from './accounts';
