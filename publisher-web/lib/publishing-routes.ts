// Derived publishing routes. Catalog, capabilities and provider lists stay the SSOT.
// This module only joins them for the Channels and Integrations surfaces.

import { channelCatalog, sortChannelsByPopularity } from './channels';
import {
  CHANNEL_FAMILIES,
  familyForChannel,
  type ChannelFamily,
} from './channel-families';
import { channelCoverageState, type CoverageState } from './coverage';
import { formatsFor } from './destination-formats';
import { providerCatalog, type ProviderCatalogEntry } from './provider-catalog';
import {
  capabilityVerified,
  providerCapabilities,
  routeForFormat,
  type ProviderCapability,
} from './provider-capabilities';

export type MappingStatus = 'verified' | 'unverified' | 'not_found' | 'unknown';

export type ChannelRouteStatus =
  | 'connected'
  | 'live'
  | 'native'
  | 'available'
  | 'planned';

export type ConnectedAccount = {
  provider: string;
  channel: string;
  name: string;
  connected: boolean;
};

export type ChannelProviderLink = {
  provider: string;
  status: MappingStatus;
  formats: readonly string[];
  sourceUrl?: string;
  checked: string;
  selectedRoutesOnly?: boolean;
};

export type ChannelRouteRow = {
  id: string;
  name: string;
  family: ChannelFamily;
  category: string;
  coverage: CoverageState;
  status: ChannelRouteStatus;
  statusLabel: string;
  preferred: { provider: string | null; label: string; reason: string };
  providers: ChannelProviderLink[];
  catalogRoutes: readonly string[];
  connectedAccounts: ConnectedAccount[];
};

export type ProviderRouteRow = {
  id: string;
  name: string;
  docsUrl: string;
  listedSourceUrl: string;
  listedChecked: string;
  channels: readonly string[];
  verifiedCount: number;
  unverifiedCount: number;
  notFoundCount: number;
  multiAccount: ProviderCatalogEntry['multiAccount'];
  freePlanQuota: ProviderCatalogEntry['freePlanQuota'];
};

function capabilityFor(provider: string, channel: string): ProviderCapability | undefined {
  return providerCapabilities.find((row) => row.provider === provider && row.channel === channel);
}

function norm(value: string) {
  return value.trim().toLowerCase().replace(/[\s/_-]+/g, '');
}

function accountMatchesChannel(
  account: ConnectedAccount,
  channel: { id: string; name: string },
): boolean {
  const raw = norm(account.channel);
  if (raw === norm(channel.id) || raw === norm(channel.name)) return true;
  if (raw === 'twitter' && channel.id === 'X') return true;
  if ((raw === 'googlebusiness' || raw === 'google_business') && channel.id === 'GoogleBusinessProfile') {
    return true;
  }
  if (raw === 'luma' && channel.id === 'LumaEventPage') return true;
  if (raw === 'gumroad' && channel.id === 'GumroadStorefront') return true;
  if (raw === 'github' && channel.id === 'GitHubReleases') return true;
  return false;
}

export function mappingStatus(providerName: string, channelId: string): MappingStatus {
  const cap = capabilityFor(providerName, channelId);
  if (cap) {
    if (cap.verified) return 'verified';
    if (cap.status === 'unverified') return 'unverified';
  }
  const entry = providerCatalog.find((row) => row.name === providerName);
  if (!entry) return 'unknown';
  if (entry.listedChannelIds.includes(channelId)) return cap ? 'unverified' : 'unknown';
  if (entry.listedStatus === 'not_found') return 'unknown';
  return 'not_found';
}

export function documentedProvidersFor(channelId: string): ChannelProviderLink[] {
  const fromCaps = providerCapabilities
    .filter((row) => row.channel === channelId)
    .map((row) => ({
      provider: row.provider,
      status: (row.verified ? 'verified' : 'unverified') as MappingStatus,
      formats: row.formats,
      sourceUrl: row.sourceUrl,
      checked: row.checked,
      selectedRoutesOnly: row.selectedRoutesOnly,
    }));
  const seen = new Set(fromCaps.map((row) => row.provider));
  const extras: ChannelProviderLink[] = [];
  for (const entry of providerCatalog) {
    if (seen.has(entry.name)) continue;
    const status = mappingStatus(entry.name, channelId);
    if (status === 'not_found' || status === 'unknown') continue;
    extras.push({
      provider: entry.name,
      status,
      formats: [],
      sourceUrl: entry.listedSourceUrl,
      checked: entry.listedChecked,
    });
  }
  return [...fromCaps, ...extras];
}

function routeStatus(
  coverage: CoverageState,
  native: boolean,
  providers: ChannelProviderLink[],
  connected: ConnectedAccount[],
): { status: ChannelRouteStatus; label: string } {
  if (connected.some((account) => account.connected)) {
    return { status: 'connected', label: 'Connected' };
  }
  if (coverage === 'covered') {
    return { status: 'live', label: 'Live route' };
  }
  if (native) {
    return { status: 'native', label: 'Native' };
  }
  const available = providers.find((row) => row.status === 'verified');
  if (available) {
    return { status: 'available', label: 'Available via ' + available.provider };
  }
  return { status: 'planned', label: coverage === 'copy_ready_handoff' ? 'Planned · copy-ready' : 'Planned' };
}

export function preferredRoute(channelId: string) {
  const format = formatsFor(channelId)[0]?.id ?? 'post';
  const decision = routeForFormat(channelId, format);
  if (decision.provider) return decision;
  const documented = documentedProvidersFor(channelId).find((row) => row.status === 'verified');
  if (documented) {
    return {
      provider: documented.provider,
      label: 'Documented: ' + documented.provider,
      reason: documented.provider + ' is documented for ' + channelId + ' and is not the default router pick.',
    };
  }
  const catalog = channelCatalog.find((row) => row.id === channelId);
  const first = catalog?.routes[0];
  if (first) {
    return {
      provider: first,
      label: 'Catalog: ' + first,
      reason: 'Catalog route ' + first + ' with no verified default capability for the composer format.',
    };
  }
  return decision;
}

export function channelRouteRows(connected: readonly ConnectedAccount[] = []): ChannelRouteRow[] {
  return sortChannelsByPopularity(
    channelCatalog.map((channel) => {
      const providers = documentedProvidersFor(channel.id);
      const coverage = channelCoverageState(channel);
      const native = (channel.routes as readonly string[]).includes('Native');
      const connectedAccounts = connected.filter((account) =>
        accountMatchesChannel(account, channel),
      );
      const { status, label } = routeStatus(coverage, native, providers, connectedAccounts);
      return {
        id: channel.id,
        name: channel.name,
        family: familyForChannel(channel.id),
        category: channel.category,
        coverage,
        status,
        statusLabel: label,
        preferred: preferredRoute(channel.id),
        providers,
        catalogRoutes: channel.routes,
        connectedAccounts,
      };
    }),
    (row) => row.id,
    (row) => row.name,
  );
}

export function providerRouteRows(): ProviderRouteRow[] {
  const catalogIds = new Set(channelCatalog.map((row) => row.id));
  return providerCatalog.map((entry) => {
    const verified = providerCapabilities.filter(
      (row) => row.provider === entry.name && row.verified && catalogIds.has(row.channel),
    );
    const unverified = providerCapabilities.filter(
      (row) => row.provider === entry.name && row.status === 'unverified' && catalogIds.has(row.channel),
    );
    const notFound = entry.listedStatus === 'not_found'
      ? 0
      : [...catalogIds].filter((id) => mappingStatus(entry.name, id) === 'not_found').length;
    return {
      id: entry.id,
      name: entry.name,
      docsUrl: entry.docsUrl,
      listedSourceUrl: entry.listedSourceUrl,
      listedChecked: entry.listedChecked,
      channels: entry.listedChannelIds.filter((id) => catalogIds.has(id)),
      verifiedCount: verified.length,
      unverifiedCount: unverified.length,
      notFoundCount: notFound,
      multiAccount: entry.multiAccount,
      freePlanQuota: entry.freePlanQuota,
    };
  });
}

export function familyCounts(rows: readonly ChannelRouteRow[] = channelRouteRows()) {
  return CHANNEL_FAMILIES.map((family) => ({
    family,
    count: rows.filter((row) => row.family === family).length,
  }));
}

export function matrixCell(providerName: string, channelId: string): {
  status: MappingStatus;
  capability?: ProviderCapability;
  sourceUrl?: string;
  checked?: string;
} {
  const cap = capabilityFor(providerName, channelId);
  const status = mappingStatus(providerName, channelId);
  const entry = providerCatalog.find((row) => row.name === providerName);
  return {
    status,
    capability: cap,
    sourceUrl: cap?.sourceUrl ?? entry?.listedSourceUrl,
    checked: cap?.checked ?? entry?.listedChecked,
  };
}

export function connectingPreview(providerName: string) {
  const entry = providerCatalog.find((row) => row.name === providerName);
  const rows = channelRouteRows();
  const listed = new Set(entry?.listedChannelIds ?? []);
  const unlocked = rows.filter((row) => listed.has(row.id) || row.providers.some((link) => link.provider === providerName && link.status === 'verified'));
  return {
    provider: providerName,
    docsUrl: entry?.docsUrl,
    listedChecked: entry?.listedChecked,
    multiAccount: entry?.multiAccount,
    freePlanQuota: entry?.freePlanQuota,
    channels: unlocked,
    families: familyCounts(unlocked),
  };
}

export function capabilityIsVerified(provider: string, channel: string, format: string) {
  return capabilityVerified(capabilityFor(provider, channel), format);
}
