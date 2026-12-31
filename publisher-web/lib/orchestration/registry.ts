import type { DiscoveredChannel, ProviderAdapter } from './types';

const adapters = new Map<string, ProviderAdapter>();

/** Register or replace an adapter. Same id overwrites the built-in preview so live modules can plug in. */
export function registerProviderAdapter(adapter: ProviderAdapter): ProviderAdapter {
  adapters.set(adapter.id, adapter);
  return adapter;
}

export function getProviderAdapter(id: string): ProviderAdapter | undefined {
  return adapters.get(id);
}

export function listProviderAdapters(): ProviderAdapter[] {
  return [...adapters.values()].sort(
    (a, b) => a.fallbackRank - b.fallbackRank || a.id.localeCompare(b.id, 'en'),
  );
}

export function declaredChannels(adapter: ProviderAdapter): DiscoveredChannel[] {
  return adapter.supportedChannels.map((id) => ({
    id,
    nativeId: id,
    source: 'declared' as const,
  }));
}

export function normalizeChannelRows(
  adapter: ProviderAdapter,
  raw: readonly unknown[],
  source: DiscoveredChannel['source'] = 'discovered',
): DiscoveredChannel[] {
  const allowed = new Set(adapter.supportedChannels);
  const out: DiscoveredChannel[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    const parsed = parseChannelRow(row);
    if (!parsed || !allowed.has(parsed.id) || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    out.push({ ...parsed, source });
  }
  return out;
}

function parseChannelRow(row: unknown): Omit<DiscoveredChannel, 'source'> | null {
  if (typeof row === 'string') {
    const id = row.trim();
    return id ? { id, nativeId: id } : null;
  }
  if (!row || typeof row !== 'object') return null;
  const value = row as Record<string, unknown>;
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  if (!id) return null;
  const nativeId = typeof value.nativeId === 'string' && value.nativeId.trim() ? value.nativeId.trim() : id;
  const handle = typeof value.handle === 'string' ? value.handle : undefined;
  const displayName = typeof value.displayName === 'string' ? value.displayName : undefined;
  return { id, nativeId, handle, displayName };
}
