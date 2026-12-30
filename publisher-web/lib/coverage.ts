import { channelCatalog } from './channels';

// Channel coverage for the onboarding meter.
// "Covered" means the channel has a route through an existing provider
// (Typefully via Composio, Postly, Composio, MySkool, Luma, Gumroad, GitHub,
// Restream, ONCE) or an existing native route. Postiz is compatibility only,
// so Postiz-only channels are "Route ready, credentials pending".

export type CoverageState =
  | 'covered'
  | 'credentials_pending'
  | 'native_coming_next'
  | 'copy_ready_handoff';

export const coverageLabels: Record<CoverageState, string> = {
  covered: 'Provider route',
  credentials_pending: 'Route ready, credentials pending',
  native_coming_next: 'Native, coming next',
  copy_ready_handoff: 'Copy-ready handoff',
};

type CatalogEntry = {
  id: string;
  name: string;
  routes: readonly string[];
  availability?: string;
};

export function channelCoverageState(channel: CatalogEntry): CoverageState {
  if (channel.availability === 'native, coming next') return 'native_coming_next';
  if (channel.availability === 'copy-ready handoff') return 'copy_ready_handoff';
  const providerRoutes = channel.routes.filter((route) => route !== 'Postiz');
  return providerRoutes.length ? 'covered' : 'credentials_pending';
}

export type CoverageRow = {
  id: string;
  name: string;
  routes: readonly string[];
  state: CoverageState;
};

export function coverageRows(): CoverageRow[] {
  return (channelCatalog as readonly CatalogEntry[]).map((channel) => ({
    id: channel.id,
    name: channel.name,
    routes: channel.routes,
    state: channelCoverageState(channel),
  }));
}

export function coverageSummary(mcpMapped: readonly string[] = []) {
  const mapped = new Set(mcpMapped);
  const rows = coverageRows().map((row) =>
    row.state !== 'covered' && mapped.has(row.id) ? { ...row, state: 'covered' as CoverageState } : row,
  );
  const count = (state: CoverageState) => rows.filter((r) => r.state === state).length;
  return {
    covered: count('covered'),
    total: rows.length,
    credentialsPending: count('credentials_pending'),
    nativeComingNext: count('native_coming_next'),
    copyReadyHandoff: count('copy_ready_handoff'),
    mcpMapped: rows.filter((r) => r.state === 'covered' && mapped.has(r.id)).length,
  };
}
