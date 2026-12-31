'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Check, Feather, Plus, X } from 'lucide-react';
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

const defaults = sortChannelIdsByPopularity(['Facebook', 'Instagram', 'YouTube', 'TikTok', 'LinkedIn', 'X', 'Threads']);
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
  const mapped = brand?.routes.map((r) => r.channel).filter((id) => channelCatalog.some((c) => c.id === id)) ?? [];
  const autoChannels = discoveredByBrand.find((g) => g.id === brand?.id)?.channels.map((c) => c.id) ?? [];
  const primary = sortChannelIdsByPopularity(
    (mapped.length || autoChannels.length
      ? [...mapped, ...autoChannels, ...defaults].filter((id, i, all) => all.indexOf(id) === i)
      : defaults).slice(0, Math.max(6, Math.min(8, mapped.length || autoChannels.length))),
    channelLabel,
  );
  const visible = sortChannelIdsByPopularity(
    [...primary, ...value.map((d) => d.channel).filter((id) => !primary.includes(id))],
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

export function ComposerTabs({
  channels, original, channel, versions, onChange, errors, iconOnly,
}: {
  channels: string[];
  original: boolean;
  channel: string;
  versions: Record<string, string>;
  onChange: (id: string | null) => void;
  errors?: Record<string, string[]>;
  iconOnly?: boolean;
}) {
  const ids: (string | null)[] = [null, ...sortChannelIdsByPopularity(channels, channelLabel)];
  return (
    <div className="uc-tabs" role="tablist" tabIndex={-1} aria-label="Edit copy" onKeyDown={(e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const current = original ? 0 : Math.max(0, ids.indexOf(channel));
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1
        : (current + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
      onChange(ids[next]);
      const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons[next]?.focus();
    }}>
      {ids.map((id) => {
        const active = id === null ? original : !original && channel === id;
        const label = id === null ? 'All / Original' : channelLabel(id);
        return (
          <button key={id ?? 'original'} type="button" role="tab" id={'composer-tab-' + (id ?? 'original')}
            data-composer-tab={id ?? 'original'} aria-selected={active} tabIndex={active ? 0 : -1}
            data-has-error={id !== null && errors?.[id]?.length ? 'true' : undefined}
            aria-controls="composer-copy-panel" title={label} onClick={() => onChange(id)}>
            {id === null
              ? iconOnly
                ? <Feather size={16} aria-hidden="true" />
                : 'All/Original'
              : <>
                  <ChannelLogo id={id} size={iconOnly ? 18 : 14} />
                  {!iconOnly && <span className="uc-tab-label">{channelLabel(id)}</span>}
                  {errors?.[id]?.length ? (
                    <span
                      className="uc-channel-error"
                      data-channel-error={id}
                      title={errors[id].join('\n')}
                      aria-label={label + ' has ' + errors[id].length + (errors[id].length === 1 ? ' error' : ' errors')}
                    >!</span>
                  ) : (versions[id] !== undefined || versions['postiz_' + id] !== undefined) && <span className="uc-custom-dot" aria-label="Custom copy" />}
                </>}
          </button>
        );
      })}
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
