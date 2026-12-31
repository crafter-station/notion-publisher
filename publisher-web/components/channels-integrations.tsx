'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { ChannelLogo, ProviderLogo } from './brand-logo';
import { CHANNEL_FAMILIES, type ChannelFamily } from '../lib/channel-families';
import {
  channelRouteRows,
  connectingPreview,
  familyCounts,
  matrixCell,
  providerRouteRows,
  type ChannelRouteRow,
  type ChannelRouteStatus,
  type ConnectedAccount,
  type MappingStatus,
} from '../lib/publishing-routes';
import { providerCatalog } from '../lib/provider-catalog';
import type { Connector } from './dispatch-ui';
import { routes as connectorRoutes, provider as providerLabel } from './dispatch-ui';

type StudioMode = 'full' | 'routes';
type ViewMode = 'channels' | 'matrix';

const STATUS_FILTERS: { id: 'all' | ChannelRouteStatus; label: string }[] = [
  { id: 'all', label: 'All statuses' },
  { id: 'connected', label: 'Connected' },
  { id: 'live', label: 'Live' },
  { id: 'available', label: 'Available' },
  { id: 'native', label: 'Native' },
  { id: 'planned', label: 'Planned' },
];

function mappingMark(status: MappingStatus) {
  switch (status) {
    case 'verified':
      return { glyph: '●', title: 'Verified on official docs' };
    case 'unverified':
      return { glyph: '◐', title: 'Documented as unverified' };
    case 'not_found':
      return { glyph: '○', title: 'Not found on the official list' };
    case 'unknown':
      return { glyph: '·', title: 'No complete official list' };
    default: {
      const exhaustive: never = status;
      return { glyph: '·', title: String(exhaustive) };
    }
  }
}

function providerKey(name: string) {
  return name.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function ChannelsIntegrationsStudio({
  mode = 'full',
  connectors = [],
  connectedAccounts = [],
}: {
  mode?: StudioMode;
  connectors?: Connector[];
  connectedAccounts?: ConnectedAccount[];
}) {
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<'all' | ChannelFamily>('all');
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]['id']>('all');
  const [provider, setProvider] = useState('all');
  const [view, setView] = useState<ViewMode>(mode === 'routes' ? 'matrix' : 'channels');

  const rows = useMemo(() => channelRouteRows(connectedAccounts), [connectedAccounts]);
  const providers = useMemo(() => providerRouteRows(), []);
  const counts = useMemo(() => familyCounts(rows), [rows]);
  const preview = provider === 'all' ? null : connectingPreview(provider);

  const visible = rows.filter((row) => {
    if (family !== 'all' && row.family !== family) return false;
    if (status !== 'all' && row.status !== status) return false;
    if (provider !== 'all') {
      const listed = preview?.channels.some((item) => item.id === row.id);
      const linked = row.providers.some((link) => link.provider === provider);
      if (!listed && !linked) return false;
    }
    const hay = (row.name + ' ' + row.id + ' ' + row.family + ' ' + row.providers.map((p) => p.provider).join(' ')).toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  const matrixProviders = provider === 'all'
    ? providers.filter((item) => item.channels.length > 0).slice(0, 12)
    : providers.filter((item) => item.name === provider);

  return (
    <section
      className="op-channels-studio"
      data-channels-integrations="true"
      data-publishing-routes="true"
      aria-label="Channels and publishing routes"
    >
      <header className="op-channels-studio-head">
        <div>
          <span className="op-kicker">
            {mode === 'routes' ? 'PROVIDERS / PUBLISHING ROUTES' : 'CHANNELS AND INTEGRATIONS'}
          </span>
          <h2>{mode === 'routes' ? 'What each provider can publish' : 'Channels and integrations'}</h2>
          <p>
            {rows.length} destinations in {CHANNEL_FAMILIES.length} families. Mappings use official docs with a source and date. Incomplete lists stay unknown. Missing stays not found.
          </p>
          <Link href="/formats" className="op-inline-link" data-formats-link="true">
            View channel formats and limits
          </Link>
          {' · '}
          <Link href="/providers" className="op-inline-link">
            Connect apps
          </Link>
        </div>
        <div className="op-channels-studio-counts" aria-label="Family counts">
          {counts.map((item) => (
            <span key={item.family}>
              {item.count}
              <small>{item.family}</small>
            </span>
          ))}
        </div>
      </header>

      <div className="op-channels-toolbar">
        <label className="op-search">
          <Search size={16} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search channels or providers"
            aria-label="Search channels or connectors"
          />
        </label>
        <select aria-label="Family" value={family} onChange={(event) => setFamily(event.target.value as typeof family)}>
          <option value="all">All families</option>
          {counts.map((item) => (
            <option key={item.family} value={item.family}>
              {item.family} ({item.count})
            </option>
          ))}
        </select>
        <select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
          {STATUS_FILTERS.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
        <select aria-label="Provider" value={provider} onChange={(event) => setProvider(event.target.value)} data-provider-filter="true">
          <option value="all">All providers</option>
          {providers.map((item) => (
            <option key={item.id} value={item.name}>{item.name}</option>
          ))}
        </select>
        <div className="op-channels-view-toggle" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'channels'} onClick={() => setView('channels')}>Channels</button>
          <button type="button" aria-pressed={view === 'matrix'} onClick={() => setView('matrix')}>Matrix</button>
        </div>
        <small>
          {visible.length} of {rows.length}
        </small>
      </div>

      {preview && (
        <aside className="op-channels-preview" data-provider-preview="true">
          <div>
            <ProviderLogo id={providerKey(preview.provider)} size={20} monochrome />
            <div>
              <strong>What you get by connecting {preview.provider}</strong>
              <p>
                {preview.channels.length} catalog channels
                {preview.listedChecked ? ' · list checked ' + preview.listedChecked : ''}
                {preview.docsUrl ? (
                  <>
                    {' · '}
                    <a href={preview.docsUrl} target="_blank" rel="noreferrer">Official list</a>
                  </>
                ) : null}
              </p>
            </div>
          </div>
          <dl>
            <div>
              <dt>Multi-account</dt>
              <dd>
                {preview.multiAccount?.supported === true
                  ? preview.multiAccount.note
                  : preview.multiAccount?.supported === false
                    ? 'No'
                    : 'Not found'}
              </dd>
            </div>
            <div>
              <dt>Free-plan quota</dt>
              <dd>{preview.freePlanQuota?.text ?? 'Not found'}</dd>
            </div>
          </dl>
          <ul>
            {preview.channels.map((channel) => (
              <li key={channel.id}>
                <ChannelLogo id={channel.id} size={14} monochrome />
                {channel.name}
              </li>
            ))}
          </ul>
        </aside>
      )}

      {view === 'matrix' ? (
        <div className="op-route-matrix-wrap" data-route-matrix="true">
          <table className="op-route-matrix">
            <thead>
              <tr>
                <th>Channel</th>
                {matrixProviders.map((item) => (
                  <th key={item.id} title={item.name}>
                    <ProviderLogo id={item.id} size={14} monochrome />
                    <span>{item.name}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.id}>
                  <th>
                    <ChannelLogo id={row.id} size={16} monochrome />
                    {row.name}
                  </th>
                  {matrixProviders.map((item) => {
                    const cell = matrixCell(item.name, row.id);
                    const mark = mappingMark(cell.status);
                    return (
                      <td key={item.id} data-map={cell.status} title={mark.title + (cell.sourceUrl ? ' · ' + cell.sourceUrl : '')}>
                        <span>{mark.glyph}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="op-route-legend">
            <span>● Verified</span>
            <span>◐ Unverified</span>
            <span>○ Not found</span>
            <span>· No complete list</span>
          </p>
        </div>
      ) : (
        <div className="op-channel-family-list">
          {(family === 'all' ? CHANNEL_FAMILIES : [family]).map((group) => {
            const items = visible.filter((row) => row.family === group);
            if (!items.length) return null;
            return (
              <section key={group} className="op-channel-family">
                <h3>
                  {group}
                  <span>{items.length}</span>
                </h3>
                <ul>
                  {items.map((row) => (
                    <ChannelRouteCard key={row.id} row={row} connectors={connectors} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {mode === 'full' && (
        <section className="op-provider-index" aria-label="Providers">
          <h3>Providers</h3>
          <div className="op-provider-index-grid">
            {providers.map((item) => (
              <button
                type="button"
                key={item.id}
                className={provider === item.name ? 'is-active' : undefined}
                onClick={() => setProvider(provider === item.name ? 'all' : item.name)}
              >
                <ProviderLogo id={item.id} size={18} monochrome />
                <strong>{item.name}</strong>
                <span>{item.verifiedCount} verified · {item.channels.length} listed</span>
                <small>
                  Multi-account: {item.multiAccount.supported === true ? 'yes' : item.multiAccount.supported === false ? 'no' : 'not found'}
                </small>
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

function ChannelRouteCard({
  row,
  connectors,
}: {
  row: ChannelRouteRow;
  connectors: Connector[];
}) {
  const live = connectors.length ? connectorRoutes(connectors, row.id) : [];
  const primary = live[0];
  return (
    <li className="op-channel-route-card" data-channel-row={row.id} data-channel-status={row.status}>
      <div className="op-channel-route-title">
        <ChannelLogo id={row.id} size={22} monochrome />
        <div>
          <strong>{row.name}</strong>
          <small>{row.family}</small>
        </div>
        <em data-status={row.status}>{row.statusLabel}</em>
      </div>
      <p>
        Preferred route: {row.preferred.provider ?? 'Manual handoff'}
        {primary ? ' · Connector: ' + providerLabel(primary.id) : ''}
      </p>
      <div className="op-channel-route-tags">
        {row.providers.map((link) => (
          <span key={link.provider} data-map={link.status} title={(link.sourceUrl ?? '') + ' · ' + link.checked}>
            <ProviderLogo id={providerKey(link.provider)} size={12} monochrome />
            {link.provider}
          </span>
        ))}
        {!row.providers.length && <span data-map="unknown">No documented provider</span>}
      </div>
      {row.connectedAccounts.length > 0 && (
        <p className="op-channel-accounts">
          {row.connectedAccounts.filter((account) => account.connected).length} connected account{row.connectedAccounts.filter((account) => account.connected).length === 1 ? '' : 's'}
        </p>
      )}
    </li>
  );
}
