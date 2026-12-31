// Shared default routing for previews and preview dispatch when no brand route applies.
import { capabilityVerified, providerCapabilities } from './provider-capabilities';
import { formatFor, parseDestinations } from './destination-formats';
import { provider as connectorName } from './channel-labels';

const previewNames: Record<string, string> = {
  postly: 'Postly',
  typefully: 'Typefully',
  postiz: 'Postiz',
  luma: 'Luma',
  once: 'ONCE',
  restream: 'Restream',
  skool: 'MySkool',
  zernio: 'Zernio',
  native_hackernews: 'Hacker News',
};
const preferredAlternatives = ['postly', 'typefully', 'postiz'];

export function previewProviderForConnector(connector: string): string {
  if (connector === 'manual_quora') return 'Manual handoff';
  return previewNames[connector] ?? connectorName(connector);
}

export function defaultFormat(channel: string, destinations: string | undefined): string {
  return formatFor(channel, parseDestinations(destinations).find((d) => d.channel === channel)?.format ?? '').id;
}

export function documentedDefault<T extends string>(
  channel: string,
  format: string,
  candidates: readonly T[],
  custom = false,
): T | undefined {
  const first = candidates[0];
  if (!first || custom) return first;
  const documented = (connector: string) =>
    capabilityVerified(
      providerCapabilities.find((c) => c.channel === channel && c.provider === previewProviderForConnector(connector)),
      format,
    );
  if (documented(first)) return first;
  for (const preferred of preferredAlternatives) {
    const match = candidates.find((c) => c === preferred);
    if (match && documented(match)) return match;
  }
  return candidates.find((c) => documented(c)) ?? first;
}

export type DefaultConnector = {
  id: string;
  channels: string[];
  primaryChannels: string[];
  customPrimaryChannels?: string[];
};

export function defaultConnectorFromCatalog(
  catalog: readonly DefaultConnector[],
  channel: string,
  format: string,
): string | undefined {
  const ordered = catalog
    .filter((c) => c.channels.includes(channel))
    .sort((a, b) => Number(b.primaryChannels.includes(channel)) - Number(a.primaryChannels.includes(channel)));
  return documentedDefault(
    channel,
    format,
    ordered.map((c) => c.id),
    ordered.some((c) => c.customPrimaryChannels?.includes(channel)),
  );
}
