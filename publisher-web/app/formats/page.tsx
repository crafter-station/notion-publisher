'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Badge } from '../../components/ui/badge';
import { Input } from '../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { ChannelLogo } from '../../components/brand-logo';
import { channelCatalog } from '../../lib/channels';
import { formatMatrix, NO_DATA, type ChannelFormat } from '../../lib/formats';
import './formats.css';

function UnknownBadge() {
  return <Badge variant="outline" className="formats-unknown" data-format-unknown="true">{NO_DATA}</Badge>;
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

function LimitValue({ kind, label, value, format }: {
  kind: 'chars' | 'media' | 'duration';
  label: string;
  value: number | string | undefined;
  format: ChannelFormat;
}) {
  const unknown = value === undefined || value === NO_DATA;
  const links = sourceLinks(format.source);
  let urls: string[] = [];
  if (!unknown) {
    urls = links;
    if (format.source.includes(' and ') && links.length === 2) {
      urls = kind === 'media' ? [links[1]] : [links[0]];
    }
  }
  return (
    <div className="formats-value" data-format-limit={kind}>
      <span className="formats-value-main">
        <span className="formats-limit-label">{label}</span>
        {unknown ? <UnknownBadge /> : <strong>{typeof value === 'number' ? value.toLocaleString('en-US') : value}</strong>}
      </span>
      <span className="formats-evidence">
        {urls.length > 0 ? <Sources urls={urls} /> : <span>No official source</span>}
        <span>Checked <time dateTime={format.checked}>{format.checked}</time></span>
      </span>
    </div>
  );
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export default function FormatsPage() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [category, setCategory] = useState('');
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
  });

  return (
    <div className="op op-page formats-page" data-formats-page="true">
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Channels</span>
          <h1>Channel formats and limits</h1>
          <p>Read-only reference. Known limits come from official sources. A <Badge variant="outline" className="formats-unknown">{NO_DATA}</Badge> badge means no official value was found.</p>
        </div>
        <div className="op-row formats-links">
          <Link href="/connectors" className="op-button">Connectors and channels</Link>
          <Link href="/" className="op-button">Back to composer</Link>
        </div>
      </div>

      <div className="op-card formats-filters">
        <label htmlFor="formats-search">
          <span>Search channels</span>
          <Input id="formats-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by channel name" data-formats-search="true" />
        </label>
        <label htmlFor="formats-channel">
          <span>Channel</span>
          <NativeSelect id="formats-channel" value={selected} onChange={(e) => setSelected(e.target.value)} data-formats-channel-filter="true">
            <NativeSelectOption value="">All channels</NativeSelectOption>
            {[...entries].sort((a, b) => a.name.localeCompare(b.name)).map((e) => (
              <NativeSelectOption key={e.channel} value={e.channel}>{e.name}</NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label htmlFor="formats-category">
          <span>Category</span>
          <NativeSelect id="formats-category" value={category} onChange={(e) => setCategory(e.target.value)} data-formats-category-filter="true">
            <NativeSelectOption value="">All categories</NativeSelectOption>
            {categories.map((c) => <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}
          </NativeSelect>
        </label>
        {(query || selected || category) && (
          <button type="button" className="op-button" onClick={() => { setQuery(''); setSelected(''); setCategory(''); }}>Clear filters</button>
        )}
      </div>

      <output className="formats-count" data-formats-count={visible.length}>
        {visible.length} of {entries.length} channels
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
            <Table className="formats-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Format</TableHead>
                  <TableHead>Characters</TableHead>
                  <TableHead>Media</TableHead>
                  <TableHead>Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entry.formats.map((format) => (
                  <TableRow key={format.id} data-format={format.id}>
                    <TableCell>
                      <strong>{format.label}</strong>
                      <div className="formats-required">
                        Required:{' '}
                        {format.required.length === 0 || format.required.includes(NO_DATA) ? <UnknownBadge /> : format.required.join(', ')}
                      </div>
                      {format.note && (
                        <div className="formats-note">
                          <span>{format.note}</span>
                          <span className="formats-evidence">
                            {sourceLinks(format.source).length > 0
                              ? <Sources urls={sourceLinks(format.source)} />
                              : <span>No official source</span>}
                            <span>Checked <time dateTime={format.checked}>{format.checked}</time></span>
                          </span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell><LimitValue kind="chars" label="Characters" value={format.limits.chars} format={format} /></TableCell>
                    <TableCell><LimitValue kind="media" label="Media" value={format.limits.media} format={format} /></TableCell>
                    <TableCell><LimitValue kind="duration" label="Duration" value={format.limits.duration} format={format} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        ))}
      </div>
    </div>
  );
}
