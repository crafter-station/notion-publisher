'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Feather, Plus, X } from 'lucide-react';
import { BRANDS_UPDATED_EVENT } from '../lib/active-brand';
import { ChannelLogo } from './brand-logo';
import { destinationBundles } from './destination-picker';
import { getLatestBrandContext, getServerBrandContext, subscribeBrandContext } from './draft-brand-bar';
import { channelCatalog, sortChannelIdsByPopularity, sortChannelsByPopularity } from '../lib/channels';
import { formatFor, formatsFor, type DestinationSelection } from '../lib/destination-formats';
import { destinationRoute, unbrandedDestinationRoute } from '../lib/destination-route';
import type { DefaultConnector } from '../lib/default-provider-route';
import { suggestedConnect } from '../lib/provider-instances';
import { useProviderInstances } from '../lib/use-provider-instances';
import { findMatrixFormat, formatLimitSources, knownLimit } from '../lib/draft-limit-validation';

// Always-visible row in the composer top bar; anything else (YouTube, brand-specific
// channels, ...) stays reachable through + Channels and remains visible once selected.
const defaults = sortChannelIdsByPopularity(['Bluesky', 'Facebook', 'Instagram', 'LinkedIn', 'Mastodon', 'Threads', 'TikTok', 'X']);
type Brand = { id: string; name: string; handle: string; logo?: string; routes: { channel: string; accountLabel: string; providerLabel: string }[] };
export const channelLabel = (id: string) => channelCatalog.find((c) => c.id === id)?.name ?? id;

function useBrand(draftId: string | null) {
  const stored = useSyncExternalStore(subscribeBrandContext, getLatestBrandContext, getServerBrandContext);
  return stored && stored.draftId === draftId ? stored : null;
}

function AccountAvatar({ id, brand }: { id: string; brand: Brand | null }) {
  const mapped = brand?.routes.find((r) => r.channel === id);
  return (
    <span className={'uc-avatar' + (mapped ? ' uc-account-avatar' : '')} data-account-brand={mapped && brand ? brand.name : undefined}>
      <ChannelLogo id={id} size={18} />
    </span>
  );
}

export function ComposerChannels({
  value, onChange, disabled, draftId, children,
}: {
  value: DestinationSelection[];
  onChange: (next: DestinationSelection[]) => void;
  disabled?: boolean;
  draftId: string | null;
  children?: React.ReactNode;
}) {
  const brandContext = useBrand(draftId);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    const loadBrands = () => {
      fetch('/api/v1/brands')
        .then((r) => r.ok ? r.json() as Promise<{ brands?: Brand[] }> : { brands: [] })
        .then((d) => { if (active) setBrands(d.brands ?? []); })
        .catch(() => undefined);
    };
    loadBrands();
    window.addEventListener(BRANDS_UPDATED_EVENT, loadBrands);
    return () => {
      active = false;
      window.removeEventListener(BRANDS_UPDATED_EVENT, loadBrands);
    };
  }, [brandContext?.brandId]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  const instances = useProviderInstances();
  const brand = brandContext ? brands.find((b) => b.id === brandContext.brandId) ?? null : null;
  const selected = new Set(value.map((d) => d.channel));
  const discoveredByBrand = brands.map((item) => ({
    id: item.id,
    name: item.name,
    channels: sortChannelsByPopularity(
      [
        ...item.routes.map((r) => ({
          id: r.channel,
          via: r.providerLabel + ' · ' + r.accountLabel,
        })),
        ...instances
          .filter((inst) => inst.brandId === item.id)
          .flatMap((inst) =>
            (inst.discoveredChannels?.length ? inst.discoveredChannels : inst.channels.map((id) => ({ id }))).map((ch) => ({
              id: typeof ch === 'string' ? ch : ch.id,
              via: inst.providerLabel + ' · ' + inst.label,
            })),
          ),
      ].filter((row, i, all) => channelCatalog.some((c) => c.id === row.id) && all.findIndex((x) => x.id === row.id) === i),
      (row) => row.id,
      (row) => channelLabel(row.id),
    ),
  }));
  const visible = sortChannelIdsByPopularity(
    [...defaults, ...value.map((d) => d.channel).filter((id) => !defaults.includes(id))],
    channelLabel,
  );
  const toggle = (id: string) => {
    if (selected.has(id)) onChange(value.filter((d) => d.channel !== id));
    else onChange([...value, { channel: id, format: formatsFor(id)[0].id }]);
  };
  const account = (id: string) => {
    if (brand) {
      const route = brand.routes.find((r) => r.channel === id);
      if (route) return brand.name + (brand.handle ? ' ' + brand.handle : '') + ' · ' + route.providerLabel + ' · ' + route.accountLabel;
    }
    for (const group of discoveredByBrand) {
      const found = group.channels.find((c) => c.id === id);
      if (found) return group.name + ' · ' + found.via;
    }
    return brand ? 'Manual handoff' : '';
  };
  const matches = sortChannelsByPopularity(
    channelCatalog.filter((c) => (c.name + ' ' + c.id + ' ' + account(c.id)).toLowerCase().includes(query.trim().toLowerCase())),
    (c) => c.id,
    (c) => c.name,
  );
  const connectPrompts = value
    .map((d) => suggestedConnect(d.channel, instances))
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .filter((row, index, all) => all.findIndex((item) => item.providerId === row.providerId && item.channel === row.channel) === index);
  return (
    <section className="uc-selector" data-destination-picker="true" data-selected-destinations={value.map((d) => d.channel).join(',')} aria-label="Channel accounts">
      <div className="uc-selector-row">
        {children}
        <fieldset className="uc-accounts" aria-label="Select channels">
          {visible.map((id) => (
            <button key={id} type="button" className="uc-account" data-destination-chip={id}
              aria-pressed={selected.has(id)} disabled={disabled}
              aria-label={'Select ' + channelLabel(id)}
              title={channelLabel(id) + (account(id) ? ' · ' + account(id) : '')}
              onClick={() => toggle(id)}>
              <AccountAvatar id={id} brand={brand} />
              {selected.has(id) && <span className="uc-check" aria-hidden="true"><Check size={10} /></span>}
            </button>
          ))}
          <button type="button" className="uc-add" data-channel-add="true" aria-expanded={open}
            aria-controls="composer-channel-directory" onClick={() => setOpen(!open)}>
            {open ? <X size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
            <span>Channels</span>
          </button>
        </fieldset>
      </div>
      {connectPrompts.length > 0 && (
        <div className="connect-inline-list" data-connect-inline-list="true">
          {connectPrompts.map((row) => (
            <Link
              key={row.providerId + row.channel}
              href={'/providers/' + row.providerId}
              className="connect-inline"
              data-connect-inline={row.providerId}
              data-connect-channel={row.channel}
            >
              Connect {row.providerLabel} to post to {channelLabel(row.channel)}
            </Link>
          ))}
        </div>
      )}
      {open && (
        <div className="uc-directory" id="composer-channel-directory">
          <div className="uc-directory-head">
            <input type="search" aria-label="Search channels" placeholder="Search channels" value={query} onChange={(e) => setQuery(e.target.value)} />
            <fieldset className="uc-bundles" aria-label="Channel bundles">
              {destinationBundles.map((b) => (
                <button key={b.id} type="button" data-destination-bundle={b.id} disabled={disabled}
                  onClick={() => {
                    const next = [...value];
                    for (const item of b.items) {
                      const at = next.findIndex((d) => d.channel === item.channel);
                      if (at >= 0) next[at] = item;
                      else next.push(item);
                    }
                    onChange(next);
                    setOpen(false);
                  }}>{b.label}</button>
              ))}
            </fieldset>
          </div>
          <div className="uc-directory-list">
            {discoveredByBrand.filter((g) => g.channels.some((c) => matches.some((m) => m.id === c.id))).map((group) => (
              <div key={group.id} className="uc-directory-group" data-channel-group-brand={group.name}>
                <h3>{group.name}</h3>
                {group.channels.filter((c) => matches.some((m) => m.id === c.id)).map((row) => {
                  const c = channelCatalog.find((item) => item.id === row.id);
                  if (!c) return null;
                  return (
                    <button key={group.id + row.id} type="button" data-discovered-channel={c.id} data-channel-via={row.via}
                      aria-pressed={selected.has(c.id)} disabled={disabled} onClick={() => toggle(c.id)}>
                      <AccountAvatar id={c.id} brand={brands.find((b) => b.id === group.id) ?? brand} />
                      <span className="uc-directory-name">{c.name}<small>{group.name} · {row.via}</small></span>
                      {selected.has(c.id) && <Check size={15} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ))}
            {matches.map((c) => (
              <button key={c.id} type="button" data-directory-channel={c.id} aria-pressed={selected.has(c.id)}
                disabled={disabled} onClick={() => toggle(c.id)}>
                <AccountAvatar id={c.id} brand={brand} />
                <span className="uc-directory-name">{c.name}{account(c.id) && <small>{account(c.id)}</small>}</span>
                {selected.has(c.id) && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
            {!matches.length && <p>No matching channels.</p>}
          </div>
        </div>
      )}
    </section>
  );
}

// One compact menu in the first post's brand header that switches which copy is
// being edited (the shared original or a per-channel version). Channel selection
// itself lives in the top bar. Items keep data-composer-tab and stay mounted
// (hidden) while the menu is closed so scripts can still find them.
export function ComposerCopyMenu({
  channels, original, channel, versions, onChange, errors,
}: {
  channels: string[];
  original: boolean;
  channel: string;
  versions: Record<string, string>;
  onChange: (id: string | null) => void;
  errors?: Record<string, string[]>;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const ids: (string | null)[] = [null, ...sortChannelIdsByPopularity(channels, channelLabel)];
  const current = original ? null : channel;
  const currentLabel = current === null ? 'Original' : channelLabel(current);
  const custom = (id: string) => versions[id] !== undefined || versions['postiz_' + id] !== undefined;
  const errorCount = (id: string) => errors?.[id]?.length ?? 0;
  const channelsWithErrors = channels.filter((id) => errorCount(id) > 0).length;
  const items = () => [...(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];

  useEffect(() => {
    if (!open) return;
    const checked = items().find((item) => item.getAttribute('aria-checked') === 'true');
    (checked ?? items()[0])?.focus();
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const choose = (id: string | null) => {
    onChange(id);
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div className="uc-copy-menu" ref={root} data-composer-copy-menu-root="true">
      <button ref={trigger} type="button" className="uc-copy-menu-trigger" data-composer-copy-menu="true"
        data-copy-current={current ?? 'original'}
        data-has-error={channelsWithErrors > 0 ? 'true' : undefined}
        aria-haspopup="menu" aria-expanded={open} aria-controls="composer-copy-menu"
        aria-label={'Editing ' + currentLabel + ' copy. Choose which copy to edit'
          + (channelsWithErrors ? ' (' + channelsWithErrors + (channelsWithErrors === 1 ? ' channel has' : ' channels have') + ' errors)' : '')}
        title={'Editing: ' + currentLabel}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            event.preventDefault();
            setOpen(false);
          } else if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setOpen(true);
          }
        }}>
        {current === null ? <Feather size={15} aria-hidden="true" /> : <ChannelLogo id={current} size={16} />}
        <ChevronDown size={12} aria-hidden="true" className="uc-copy-menu-chevron" />
        {channelsWithErrors > 0
          ? <span className="uc-copy-menu-error" aria-hidden="true">{channelsWithErrors}</span>
          : current !== null && custom(current) && <span className="uc-custom-dot" aria-hidden="true" />}
      </button>
      <div className="uc-copy-menu-list" id="composer-copy-menu" role="menu" aria-label="Edit copy" tabIndex={-1} hidden={!open}
        onKeyDown={(event) => {
          if (event.key === 'Escape' || event.key === 'Tab') {
            if (event.key === 'Escape') event.preventDefault();
            setOpen(false);
            if (event.key === 'Escape') trigger.current?.focus();
            return;
          }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const list = items();
          const at = list.indexOf(document.activeElement as HTMLButtonElement);
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1
            : (at + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
          list[next]?.focus();
        }}>
        {ids.map((id) => {
          const active = id === current;
          const label = id === null ? 'Original' : channelLabel(id);
          const count = id === null ? 0 : errorCount(id);
          return (
            <button key={id ?? 'original'} type="button" role="menuitemradio" id={'composer-tab-' + (id ?? 'original')}
              data-composer-tab={id ?? 'original'} aria-checked={active} tabIndex={-1}
              data-has-error={count ? 'true' : undefined}
              title={count ? errors![id!].join('\n') : label}
              onClick={() => choose(id)}>
              <span className="uc-copy-menu-icon">
                {id === null ? <Feather size={15} aria-hidden="true" /> : <ChannelLogo id={id} size={16} />}
              </span>
              <span className="uc-copy-menu-label">
                {label}
                {id === null && <span className="uc-copy-menu-hint">All channels</span>}
              </span>
              {id !== null && (count ? (
                <span
                  className="uc-channel-error"
                  data-channel-error={id}
                  title={errors![id].join('\n')}
                  aria-label={label + ' has ' + count + (count === 1 ? ' error' : ' errors')}
                >!</span>
              ) : custom(id) && <span className="uc-custom-dot" aria-label="Custom copy" />)}
              {active && <Check size={14} aria-hidden="true" className="uc-copy-menu-check" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ComposerChannelSettings({
  destination, draftId, defaultConnectors, disabled, custom, onFormat, onRestore, onRemove,
}: {
  destination: DestinationSelection;
  draftId: string | null;
  defaultConnectors?: DefaultConnector[];
  disabled?: boolean;
  custom: boolean;
  onFormat: (format: string) => void;
  onRestore: () => void;
  onRemove: () => void;
}) {
  const instances = useProviderInstances();
  const brand = useBrand(draftId);
  const id = destination.channel;
  const formats = formatsFor(id);
  const format = formatFor(id, destination.format);
  const { detail, chip, chipSource, instanceId } = brand
    ? destinationRoute(id, format.id, brand, instances)
    : unbrandedDestinationRoute(id, format.id, instances, defaultConnectors);
  const documented = findMatrixFormat(destination);
  const limit = documented?.limits.chars;
  return (
    <div className="uc-channel-settings" data-destination-row={id} data-destination-format={format.id}>
      <div className="uc-channel-options">
        {formats.length > 1 ? (
          <select aria-label={'Format for ' + channelLabel(id)} data-destination-format-select={id}
            disabled={disabled} value={format.id} onChange={(e) => onFormat(e.target.value)}>
            {formats.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        ) : <span>{format.label}</span>}
        <details className="uc-route-details">
          <summary>
            <span data-destination-route={id} data-route-provider={detail.provider ?? 'manual'}>{chip ?? detail.label}</span>
          </summary>
          <div>
            <p data-route-explanation={id}>{detail.reason}</p>
            {chip && <p data-destination-instance-route={id} data-route-brand={chipSource === 'brand' ? brand?.brand : undefined}
              data-route-instance={chipSource === 'instance' ? instanceId : undefined}>{chip}</p>}
            <p data-destination-limit={id}>
              {!documented || !knownLimit(limit) || !formatLimitSources(documented, 'chars').length
                ? 'Text limit: no hallado'
                : (typeof limit === 'number' ? limit.toLocaleString('en-US') + ' chars' : limit)
                  + (documented.limitKinds?.chars === 'consensus' ? ' (consensus)' : '')
                  + (documented.archived?.chars ? ' (archived official)' : '')}
            </p>
            {format.note && <p>{format.note}</p>}
            <Link href="/formats" data-formats-link="true">Formats and limits</Link>
          </div>
        </details>
        <button type="button" className="uc-text-button" disabled={disabled} onClick={onRemove} aria-label={'Remove ' + channelLabel(id)}>Remove</button>
      </div>
      <div className="uc-copy-state">
        <span>{custom ? 'Custom copy' : 'Uses original copy'}</span>
        {custom && <button type="button" className="uc-text-button" disabled={disabled} onClick={onRestore}>Restore original</button>}
      </div>
    </div>
  );
}
