import { capabilityVerified, providerCapabilities, routeForFormat, type RouteDecision } from './provider-capabilities';
import { aggregateChannelMap, pickInstanceRoute, providerDefinitions, routeText, type ProviderInstance } from './provider-instances';
import { defaultConnectorFromCatalog, previewProviderForConnector, type DefaultConnector } from './default-provider-route';

export type BrandRouteResolution = {
  channel: string;
  resolved: boolean;
  blocked?: boolean;
  reason?: string;
  routeText?: string;
  explanation?: string;
  brand?: string;
  provider?: string;
  providerLabel?: string;
};

export type BrandRouteContext = {
  brandId?: string;
  draftId?: string | null;
  brand: string;
  handle?: string;
  complete?: boolean;
  resolutions: Record<string, BrandRouteResolution>;
};

export type DestinationRoute = {
  detail: RouteDecision;
  chip: string | null;
  chipSource: 'brand' | 'instance' | null;
  instanceId?: string;
  explanation?: string;
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

function selectedDetail(channel: string, format: string, provider: string, providerLabel: string, selection: string): RouteDecision {
  const ids = new Set([normalize(provider), normalize(providerLabel)]);
  const capability = providerCapabilities.find((c) => c.channel === channel && ids.has(normalize(c.provider)));
  let support: string;
  if (capability && capabilityVerified(capability, format)) {
    support = providerLabel + ' supports ' + channel + ' ' + format + '.';
  } else if (capability) {
    support = 'Unverified: ' + providerLabel + ' support for ' + channel + ' ' + format + ' is not confirmed by the recorded provider documentation.';
  } else {
    support = 'Unverified: no capability is recorded for ' + providerLabel + ' on ' + channel + ' ' + format + '.';
  }
  return { provider: providerLabel, label: 'Route: ' + providerLabel, reason: selection + ' ' + support };
}

/** One decision drives both the destination detail and its route chip. */
export function destinationRoute(
  channel: string,
  format: string,
  context: BrandRouteContext | null,
  instances: ProviderInstance[],
): DestinationRoute {
  if (context) {
    const r = context.resolutions[channel];
    if (!r) {
      return {
        detail: { provider: null, label: 'Resolving route', reason: 'Waiting for ' + context.brand + ' route for ' + channel + '.' },
        chip: null,
        chipSource: null,
      };
    }
    if (!r.resolved || r.blocked || !r.routeText) {
      const reason = r.reason || (context.brand + ' has no account mapped for ' + channel + '. Manual handoff.');
      return {
        detail: { provider: null, label: r.blocked ? 'Blocked' : 'Manual handoff', reason },
        chip: null,
        chipSource: null,
      };
    }
    const parsedProvider = r.routeText.startsWith('via ') ? r.routeText.slice(4).split(' · ')[0] : r.routeText;
    const providerLabel = r.providerLabel || parsedProvider;
    const provider = r.provider || providerLabel;
    const selection = r.explanation || ('Selected for ' + (r.brand || context.brand) + '.');
    return {
      detail: selectedDetail(channel, format, provider, providerLabel, selection),
      chip: r.routeText,
      chipSource: 'brand',
      explanation: r.explanation,
    };
  }
  const picked = pickInstanceRoute(channel, instances);
  if (picked) {
    const selection = picked.explanation
      ? picked.explanation
      : 'Default account ' + picked.accountLabel + '.';
    return {
      detail: selectedDetail(channel, format, picked.provider, picked.providerLabel, selection),
      chip: routeText(picked.providerLabel, picked.accountLabel),
      chipSource: 'instance',
      instanceId: picked.instanceId,
      explanation: picked.explanation,
    };
  }
  return { detail: routeForFormat(channel, format), chip: null, chipSource: null };
}

export type BrandPreviewRouteLabel = { text: string; title: string };

export function defaultInstanceRoute(channel: string, connector: string | undefined, instances: ProviderInstance[]): string | null {
  if (!connector) return null;
  const instanceProvider = connector.startsWith('composio_') ? 'composio' : connector === 'skool' ? 'myskool' : connector;
  const matches = (aggregateChannelMap(instances).find((e) => e.channel === channel)?.routes ?? [])
    .filter((r) => r.provider === instanceProvider)
    .sort((a, b) => Number(b.health === 'configured') - Number(a.health === 'configured'));
  return matches[0] ? routeText(matches[0].providerLabel, matches[0].accountLabel) : null;
}

export function unbrandedDestinationRoute(
  channel: string,
  format: string,
  instances: ProviderInstance[],
  catalog: readonly DefaultConnector[] | undefined,
): DestinationRoute {
  const connector = catalog?.length ? defaultConnectorFromCatalog(catalog, channel, format) : undefined;
  if (!connector) return destinationRoute(channel, format, null, instances);
  const provider = previewProviderForConnector(connector);
  const custom = catalog?.some((c) => c.customPrimaryChannels?.includes(channel));
  const chip = defaultInstanceRoute(channel, connector, instances);
  return {
    detail: selectedDetail(channel, format, provider, provider,
      custom ? 'Workspace routing rule.' : 'Default dispatch route for drafts without a brand.'),
    chip,
    chipSource: chip ? 'instance' : null,
  };
}

/** Deduplicate provider/route text for Composer preview pills (e.g. "Typefully" + "via Typefully · distilledbrew" -> "Typefully · distilledbrew"). */
export function formatPreviewRouteLabel(connectorName: string, instanceRoute?: string | null): string {
  const cleanProvider = connectorName.trim();
  if (!instanceRoute) return cleanProvider;
  const cleanedRoute = instanceRoute.trim().replace(/^via\s+/i, '');
  if (!cleanedRoute) return cleanProvider;
  const parts = cleanedRoute
    .split(/\s*·\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return cleanProvider;
  if (cleanProvider && parts[0].toLowerCase() === cleanProvider.toLowerCase()) {
    return parts.join(' · ');
  }
  return cleanProvider ? `${cleanProvider} · ${parts.join(' · ')}` : parts.join(' · ');
}

/** Visible route label for visual previews of a branded draft. */
export function brandPreviewRouteLabel(channel: string, context: BrandRouteContext): BrandPreviewRouteLabel {
  const r = context.resolutions[channel];
  if (!r) return { text: 'Resolving route', title: 'Waiting for ' + context.brand + ' route for ' + channel + '.' };
  if (!r.resolved || r.blocked || !r.routeText) {
    return {
      text: r.blocked ? 'Blocked' : 'Manual handoff',
      title: r.reason || (context.brand + ' has no account mapped for ' + channel + '. Manual handoff.'),
    };
  }
  const parsed = r.routeText.startsWith('via ') ? r.routeText.slice(4).split(' · ')[0] : r.routeText;
  const provider = r.providerLabel || r.provider || parsed;
  const concise = formatPreviewRouteLabel(provider, r.routeText);
  return { text: 'Route · ' + provider + ' · ' + (r.brand || context.brand), title: 'Route · ' + concise };
}

/** Dispatch connector for a resolved brand route, or null when the brand has no usable route. */
export function brandConnector(channel: string, context: BrandRouteContext | null): string | null {
  const r = context?.resolutions[channel];
  if (!r || !r.resolved || r.blocked || !r.routeText) return null;
  const parsed = r.routeText.startsWith('via ') ? r.routeText.slice(4).split(' · ')[0] : r.routeText;
  const raw = (r.provider || r.providerLabel || parsed).trim();
  const normalized = raw.toLowerCase();
  const definition = providerDefinitions.find((p) => p.id === normalized || p.label.toLowerCase() === normalized);
  const provider = definition?.id ?? normalized;
  if (provider === 'composio') return 'composio_' + (channel === 'Eventbrite' ? 'eventbrite' : channel.toLowerCase());
  if (provider === 'myskool') return 'skool';
  return provider || null;
}

/** Initial batch selection: use the composer's destinations, leaving branded manual handoffs out. */
export function draftBatchSelection(
  requested: readonly string[],
  available: readonly string[],
  brand: BrandRouteContext | null,
  pinned = false,
): { selected: string[]; omitted: string[] } {
  const selected: string[] = [];
  const omitted: string[] = [];
  for (const channel of new Set(requested)) {
    const resolution = brand?.resolutions[channel];
    const manual = Boolean(brand && !pinned && (!resolution?.resolved || resolution.blocked || !resolution.routeText));
    if (available.includes(channel) && !manual) selected.push(channel);
    else omitted.push(channel);
  }
  return { selected, omitted };
}
