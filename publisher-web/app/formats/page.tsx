'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChannelLogo } from '../../components/brand-logo';
import { channelCatalog, sortChannelsByPopularity } from '../../lib/channels';
import { formatLimitKind, formatMatrix, NO_DATA, type ChannelFormat } from '../../lib/formats';
import { formatLimitSources } from '../../lib/draft-limit-validation';
import { formatLimitState, matchesDataFilter, requiredUnknown, type FormatDataFilter } from '../../lib/format-display';
import { providerCapabilities } from '../../lib/provider-capabilities';
import './formats.css';

function UnknownBadge() {
  return <span className="op-tag formats-unknown" data-format-unknown="true">{NO_DATA}</span>;
}

function KindBadge({ kind }: { kind: ReturnType<typeof formatLimitKind> }) {
  switch (kind) {
    case 'official':
      return <span className="op-tag formats-kind" data-format-kind-badge="official">Official</span>;
    case 'consensus':
      return <span className="op-tag formats-kind formats-kind-consensus" data-format-kind-badge="consensus">Consensus</span>;
    case 'unknown':
      return null;
    default: {
      const exhaustive: never = kind;
      throw new Error('Unhandled format limit kind: ' + String(exhaustive));
    }
  }
}

function sourceLinks(source: string): string[] {
  return source.split(' and ').filter((url) => url.startsWith('https://'));
}

function Sources({ urls }: { urls: string[] }) {
  return (
    <>
      {urls.map((url, index) => (
        <a key={url} href={url} target="_blank" rel="noopener noreferrer">
          {new URL(url).hostname}{urls.length > 1 ? ' (' + (index + 1) + ')' : ''}
        </a>
      ))}
    </>
  );
}

function LimitValue({ kind, label, channel, format, showDetails }: {
  kind: 'chars' | 'media' | 'duration';
  label: string;
  channel: string;
  format: ChannelFormat;
  showDetails: boolean;
}) {
  const value = format.limits[kind];
  const display = formatLimitState(channel, format, kind);
  const unknown = display.state === 'unknown';
  const urls = display.state === 'known' ? formatLimitSources(format, kind) : [];
  const searched = format.searched?.[kind] ?? [];
  const evidenceKind = formatLimitKind(format, kind);
  return (
    <div className="formats-value" data-format-limit={kind} data-format-state={display.state} data-format-kind={evidenceKind}>
      <span className="formats-value-main">
        <span className="formats-limit-label">{label}</span>
        {display.state === 'na' ? (
          <span className="op-tag" data-format-na="true">Not applicable</span>
        ) : unknown ? <UnknownBadge /> : (
          <>
            <strong>{typeof value === 'number' ? value.toLocaleString('en-US') : value}</strong>
            <KindBadge kind={evidenceKind} />
          </>
        )}
      </span>
      {display.state === 'na' && (
        <span className="formats-evidence formats-inline">
          <span>{display.exception.reason}</span>
          <Sources urls={[display.exception.source]} />
          <span hidden={!showDetails}>Checked <time dateTime={display.exception.checked}>{display.exception.checked}</time></span>
        </span>
      )}
      {display.state === 'known' && (
        <span className="formats-evidence formats-inline">
          {urls.length > 0 ? <Sources urls={urls} /> : <span>No official source</span>}
          {format.conflict?.[kind] && (
            <span className="formats-conflict" data-format-conflict={kind}>{format.conflict[kind]}</span>
          )}
          {format.archived?.[kind] && (
            <>
              <span className="op-tag formats-unknown formats-archived" data-format-archived={kind}>archived official</span>
              <span className="formats-archived-note">{format.archived[kind]}</span>
            </>
          )}
          <span hidden={!showDetails}>Checked <time dateTime={format.checked}>{format.checked}</time></span>
        </span>
      )}
      {unknown && (
        searched.length > 0 ? (
          <details className="formats-searched formats-unknown-details" data-format-searched={kind} hidden={!showDetails}>
            <summary>Search details</summary>
            <span className="formats-evidence">
              {searched.map((url) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{url}</a>)}
              <span>Checked <time dateTime={format.checked}>{format.checked}</time></span>
            </span>
          </details>
        ) : (
          <span className="formats-evidence" hidden={!showDetails}>
            <span>No official source</span>
            <span>Checked <time dateTime={format.checked}>{format.checked}</time></span>
          </span>
        )
      )}
    </div>
  );
}

const extraChannelNames: Record<string, string> = {
  CrazyGames: 'CrazyGames',
  Poki: 'Poki',
  Newgrounds: 'Newgrounds',
  EpicGames: 'Epic Games Store',
  ApplePodcasts: 'Apple Podcasts',
  Meetup: 'Meetup',
  Partiful: 'Partiful',
};

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export default function FormatsPage() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [category, setCategory] = useState('');
  const [dataFilter, setDataFilter] = useState<FormatDataFilter>('');
  const [showDetails, setShowDetails] = useState(false);
  const [providerFilter, setProviderFilter] = useState('');
  const [providerStatus, setProviderStatus] = useState('');
  const entries = useMemo(() => formatMatrix.map((entry) => {
    const catalog = channelCatalog.find((c) => c.id === entry.channel);
    return { ...entry, name: catalog?.name ?? entry.channel, category: catalog?.category ?? '' };
  }), []);
  const categories = [...new Set(entries.map((e) => e.category).filter(Boolean))];
  const q = normalize(query);
  const visible = entries.filter((entry) => {
    if (selected && entry.channel !== selected) return false;
    if (category && entry.category !== category) return false;
    if (!query.trim()) return true;
    if (!q) return entry.name.toLowerCase().includes(query.trim().toLowerCase());
    return normalize(entry.name).includes(q) || normalize(entry.channel).includes(q);
  }).map((entry) => ({
    ...entry,
    formats: entry.formats.filter((format) => matchesDataFilter(entry.channel, format, dataFilter)),
  })).filter((entry) => entry.formats.length > 0);
  const visibleFormats = visible.reduce((sum, entry) => sum + entry.formats.length, 0);
  const totalFormats = entries.reduce((sum, entry) => sum + entry.formats.length, 0);

  return (
    <div className="op op-page formats-page" data-formats-page="true">
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Channels</span>
          <h1>Channel formats and limits</h1>
          <p>Read-only reference. Known limits are labeled <strong>Official</strong> or <strong>Consensus</strong> (three or more independent 2025–2026 sources). A <span className="op-tag formats-unknown">{NO_DATA}</span> badge means fewer than three agreeing sources were found. <strong>Not applicable</strong> means the format does not contain that type of content.</p>
        </div>
        <div className="op-row formats-links">
          <Link href="/connectors" className="op-button">Connectors and channels</Link>
          <Link href="/" className="op-button">Back to composer</Link>
        </div>
      </div>

      <div className="op-card formats-filters">
        <label htmlFor="formats-search">
          <span>Search channels</span>
          <input id="formats-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by channel name" data-formats-search="true" />
        </label>
        <label htmlFor="formats-channel">
          <span>Channel</span>
          <select id="formats-channel" value={selected} onChange={(e) => setSelected(e.target.value)} data-formats-channel-filter="true">
            <option value="">All channels</option>
            {sortChannelsByPopularity(entries, (e) => e.channel, (e) => e.name).map((e) => (
              <option key={e.channel} value={e.channel}>{e.name}</option>
            ))}
          </select>
        </label>
        <label htmlFor="formats-category">
          <span>Category</span>
          <select id="formats-category" value={category} onChange={(e) => setCategory(e.target.value)} data-formats-category-filter="true">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label htmlFor="formats-data">
          <span>Limit data</span>
          <select id="formats-data" value={dataFilter} onChange={(e) => setDataFilter(e.target.value as FormatDataFilter)} data-formats-data-filter="true">
            <option value="">All formats</option>
            <option value="missing">Any missing value</option>
            <option value="chars">Missing character limit</option>
            <option value="media">Missing media limit</option>
            <option value="duration">Missing duration limit</option>
            <option value="required">Missing required fields</option>
            <option value="complete">All limits known or not applicable</option>
            <option value="archived">Uses archived sources</option>
          </select>
        </label>
      </div>
      <div className="formats-view-options">
        <label>
          <input type="checkbox" checked={showDetails} onChange={(e) => setShowDetails(e.target.checked)} data-formats-details="true" />
          Show verification details
        </label>
        <span>Includes check dates, unknown required fields and pages searched without finding a value.</span>
        {(query || selected || category || dataFilter) && (
          <button type="button" className="op-button" onClick={() => { setQuery(''); setSelected(''); setCategory(''); setDataFilter(''); }}>Clear filters</button>
        )}
      </div>

      <output className="formats-count" data-formats-count={visible.length}>
        {visible.length} of {entries.length} channels · <span data-formats-visible={visibleFormats}>{visibleFormats}</span> of {totalFormats} formats
      </output>

      {visible.length === 0 && (
        <div className="op-card formats-empty" data-formats-empty="true">No channels match these filters.</div>
      )}

      <div className="formats-list">
        {visible.map((entry) => (
          <section key={entry.channel} className="op-card formats-channel" data-formats-channel={entry.channel} aria-labelledby={'formats-' + entry.channel}>
            <header className="formats-channel-head">
              <ChannelLogo id={entry.channel} size={20} />
              <h2 id={'formats-' + entry.channel}>{entry.name}</h2>
              {entry.category && <span className="op-tag">{entry.category}</span>}
            </header>
            <table className="formats-table">
              <thead>
                <tr>
                  <th>Format</th>
                  <th>Characters</th>
                  <th>Media</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {entry.formats.map((format) => (
                  <tr key={format.id} data-format={format.id}>
                    <td>
                      <strong>{format.label}</strong>
                      {(!requiredUnknown(format) || showDetails) && (
                        <div className="formats-required">
                          Required:{' '}
                          {requiredUnknown(format) ? <UnknownBadge /> : format.required.join(', ')}
                        </div>
                      )}
                      {format.note && !Object.values(format.archived ?? {}).includes(format.note) && (
                        <div className="formats-note">
                          <span>{format.note}</span>
                          {(format.noteSource || showDetails) && (
                            <span className="formats-evidence formats-inline">
                              {format.noteSource
                                ? <Sources urls={[...new Set(sourceLinks(format.noteSource))]} />
                                : sourceLinks(format.source).length > 0
                                ? <Sources urls={sourceLinks(format.source)} />
                                : <span>No official source</span>}
                              <span hidden={!showDetails}>Checked <time dateTime={format.checked}>{format.checked}</time></span>
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td><LimitValue kind="chars" label="Characters" channel={entry.channel} format={format} showDetails={showDetails} /></td>
                    <td><LimitValue kind="media" label="Media" channel={entry.channel} format={format} showDetails={showDetails} /></td>
                    <td><LimitValue kind="duration" label="Duration" channel={entry.channel} format={format} showDetails={showDetails} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <details className="op-card formats-providers" data-provider-capabilities="true" id="providers">
        <summary>Provider capabilities</summary>
        <p>Documented means the provider&apos;s official documentation confirms the format. It does not confirm a live delivery.</p>
        <div className="formats-provider-filters">
          <label htmlFor="provider-filter">
            <span>Provider</span>
            <select id="provider-filter" value={providerFilter} onChange={(e) => setProviderFilter(e.target.value)} data-provider-filter="true">
              <option value="">All providers</option>
              {[...new Set(providerCapabilities.map((c) => c.provider))].sort().map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label htmlFor="provider-status-filter">
            <span>Documentation</span>
            <select id="provider-status-filter" value={providerStatus} onChange={(e) => setProviderStatus(e.target.value)} data-provider-status-filter="true">
              <option value="">All entries</option>
              <option value="documented">Documented</option>
              <option value="unverified">Has unverified formats</option>
            </select>
          </label>
        </div>
        <table className="formats-table formats-provider-table">
          <thead>
            <tr><th>Provider</th><th>Channel</th><th>Documented formats</th><th>Unverified formats</th><th>Source</th></tr>
          </thead>
          <tbody>
            {providerCapabilities
              .filter((c) => (!selected || c.channel === selected) && (!providerFilter || c.provider === providerFilter))
              .filter((c) => {
                if (providerStatus === 'documented') return c.verified;
                if (providerStatus === 'unverified') return !c.verified || Boolean(c.unverifiedFormats?.length || c.unconfirmedFormats?.length);
                return true;
              })
              .map((c) => {
                const documented = c.verified ? c.formats.filter((f) => !c.unverifiedFormats?.includes(f)) : [];
                const unverified = [...(c.verified ? c.unverifiedFormats ?? [] : c.formats.length ? c.formats : ['channel']), ...(c.unconfirmedFormats ?? [])];
                return (
                  <tr key={c.provider + ':' + c.channel} data-provider-capability={c.provider} data-capability-channel={c.channel}>
                    <td>{c.provider}</td>
                    <td>{channelCatalog.find((ch) => ch.id === c.channel)?.name ?? extraChannelNames[c.channel] ?? c.channel}</td>
                    <td>{documented.length ? documented.join(', ') : 'None'}</td>
                    <td>
                      {unverified.length ? (c.verified ? 'unverified: ' : 'no hallado (unverified): ') + unverified.join(', ') : 'None recorded'}
                      {unverified.length > 0 && c.searched && c.searched.length > 0 && (
                        <details className="formats-searched" data-capability-searched="true">
                          <summary>searched: {c.searched.length} {c.searched.length === 1 ? 'page' : 'pages'}</summary>
                          {c.searched.map((url) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{url}</a>)}
                        </details>
                      )}
                    </td>
                    <td>
                      <span className="formats-evidence">
                        {c.sourceUrl ? <Sources urls={[c.sourceUrl, ...(c.additionalSourceUrls ?? [])]} /> : <span>No official source</span>}
                        <span className="formats-provider-description">{c.source}</span>
                        <span>Checked <time dateTime={c.checked}>{c.checked}</time></span>
                      </span>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </details>

    </div>
  );
}
