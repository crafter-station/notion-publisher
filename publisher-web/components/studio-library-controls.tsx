'use client';
import { ChannelLogo as ChannelIcon } from './brand-logo';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ListFilter, Search, X } from 'lucide-react';
import type { LibraryView } from '../lib/active-brand';

export type LibrarySort = 'updated-desc' | 'updated-asc' | 'created-desc' | 'created-asc';
export type LibraryFilters = { sort: LibrarySort; platform: string; tag: string };

const sorts: [LibrarySort, string][] = [
  ['updated-desc', 'Recently updated'],
  ['updated-asc', 'Least recently updated'],
  ['created-desc', 'Newest created'],
  ['created-asc', 'Oldest created'],
];

export function StudioLibraryControls({
  mobile = false, view, onView, query, onQuery, filters, onFilters, platforms, tags, queueCount, draftCount,
}: {
  mobile?: boolean;
  view: LibraryView;
  onView: (view: LibraryView) => void;
  query: string;
  onQuery: (value: string) => void;
  filters: LibraryFilters;
  onFilters: (value: LibraryFilters) => void;
  platforms: { id: string; name: string }[];
  tags: string[];
  queueCount: number | null;
  draftCount: number;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const active = Boolean(query.trim() || filters.platform || filters.tag || filters.sort !== 'updated-desc');

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = button.current;
      if (!el || !el.offsetParent) return;
      if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        const target = e.target as HTMLElement | null;
        if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
        const views: Record<string, LibraryView> = { Digit1: 'drafts', Digit2: 'queue', Digit3: 'posted' };
        if (views[e.code]) {
          e.preventDefault();
          onView(views[e.code]);
        }
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onView]);

  return (
    <div className="sl-controls" ref={root}>
      <div className="rail-view-tabs" data-rail-view-tabs={mobile ? undefined : 'true'} aria-label="Studio workspace views">
        <button type="button" className={'rail-view-tab' + (view === 'drafts' ? ' active' : '')}
          aria-current={view === 'drafts' ? 'page' : undefined} aria-keyshortcuts="Alt+1" title="Drafts (Alt+1)"
          onClick={() => onView('drafts')}>
          Drafts<span className="rail-view-count sl-count">{draftCount}</span>
        </button>
        <Link href="/queue" className={'rail-view-tab' + (view === 'queue' ? ' active' : '')}
          aria-current={view === 'queue' ? 'page' : undefined} aria-keyshortcuts="Alt+2" title="Queue (Alt+2)"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            onView('queue');
          }}>
          Queue{queueCount !== null && <span className="rail-view-count sl-count">{queueCount}</span>}
        </Link>
        <button type="button" className={'rail-view-tab' + (view === 'posted' ? ' active' : '')}
          aria-current={view === 'posted' ? 'page' : undefined} aria-keyshortcuts="Alt+3" title="Posted (Alt+3)"
          onClick={() => onView('posted')}>
          Posted
        </button>
      </div>
      <button ref={button} type="button" className="sl-filter-button" aria-label="Draft filters"
        aria-expanded={open} data-active={active || undefined} title="Draft filters (/)"
        onClick={() => setOpen((v) => !v)}>
        <ListFilter size={15} aria-hidden="true" />
      </button>
      {open && (
        <dialog open className="sl-filter-menu" aria-label="Draft filters">
          <div className="sl-search">
            <Search size={14} aria-hidden="true" />
            <input ref={search} aria-label={mobile ? 'Search drafts in sheet' : 'Search drafts'} placeholder="Search drafts" title="Search drafts"
              value={query} onChange={(e) => onQuery(e.target.value)} />
          </div>
          <div className="sl-filter-label">Sort</div>
          <fieldset className="sl-sort-options" aria-label="Sort">
            {sorts.map(([id, label]) => (
              <label className="sl-sort" key={id}>
                <input type="radio" name={mobile ? 'draft-sort-mobile' : 'draft-sort'} value={id}
                  checked={filters.sort === id} onChange={() => onFilters({ ...filters, sort: id })} />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="sl-filter-label">Filter</div>
          <label className="sl-field">Platforms
            <select value={filters.platform} onChange={(e) => onFilters({ ...filters, platform: e.target.value })}>
              <option value="">All platforms</option>
              {platforms.map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="sl-field">Tags
            <select value={filters.tag} onChange={(e) => onFilters({ ...filters, tag: e.target.value })} disabled={!tags.length}>
              <option value="">{tags.length ? 'All tags' : 'No tags yet'}</option>
              {tags.map((tag) => <option value={tag} key={tag}>{tag}</option>)}
            </select>
          </label>
          <div className="sl-filter-actions">
            <button type="button" onClick={() => { onQuery(''); onFilters({ sort: 'updated-desc', platform: '', tag: '' }); }}>Clear filters</button>
            <button type="button" onClick={() => { setOpen(false); button.current?.focus(); }}>Done</button>
          </div>
        </dialog>
      )}
    </div>
  );
}

export function ActiveLibraryFilters({
  query, filters, clear,
}: { query: string; filters: LibraryFilters; clear: () => void }) {
  if (!query && !filters.platform && !filters.tag) return null;
  return (
    <div className="sl-active-filters">
      <span>{[query && '"' + query + '"', filters.platform, filters.tag].filter(Boolean).join(' · ')}</span>
      <button type="button" aria-label="Clear search" onClick={clear}><X size={13} aria-hidden="true" /></button>
    </div>
  );
}

export function NewDraftChevron({
  disabled, items, onChoose, onManage,
}: {
  disabled?: boolean;
  items: { channel: string; format: string; label: string }[];
  onChoose: (channel: string, format: string) => void;
  onManage: () => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ref.current?.open) {
        e.stopPropagation();
        ref.current.open = false;
        ref.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, []);
  return (
    <details className="sl-new-menu" ref={ref}>
      <summary aria-label="New draft options" title="New draft options"><ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="sl-new-options">
        <div className="sl-filter-label">New post</div>
        {items.map((item) => (
          <button type="button" key={item.channel + item.format} disabled={disabled}
            onClick={() => { if (ref.current) ref.current.open = false; onChoose(item.channel, item.format); }}>
            <ChannelIcon id={item.channel} />{item.label}
          </button>
        ))}
        <div className="sl-filter-label">Settings</div>
        <button type="button" onClick={() => { if (ref.current) ref.current.open = false; onManage(); }}>Edit or add platforms</button>
      </div>
    </details>
  );
}

