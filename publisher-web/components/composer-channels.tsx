'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Check, Plus, X } from 'lucide-react';
import { BRANDS_UPDATED_EVENT } from '../lib/active-brand';
import { ChannelLogo } from './brand-logo';
import { destinationBundles } from './destination-picker';
import { getLatestBrandContext, getServerBrandContext, subscribeBrandContext } from './draft-brand-bar';
import { channelCatalog, sortChannelIdsByPopularity, sortChannelsByPopularity } from '../lib/channels';
import {
  accountForDestination,
  collectChannelAccounts,
  destinationUsesAccount,
  resolveBundleAccounts,
  toggleChannelAccount,
  type ChannelAccount,
  type ChannelAccountBrand,
} from '../lib/channel-accounts';
import { formatFor, formatsFor, type DestinationSelection } from '../lib/destination-formats';
import { destinationRoute, unbrandedDestinationRoute } from '../lib/destination-route';
import type { DefaultConnector } from '../lib/default-provider-route';
import { suggestedConnect } from '../lib/provider-instances';
import { useProviderInstances } from '../lib/use-provider-instances';
import { findMatrixFormat, formatLimitSources, knownLimit } from '../lib/draft-limit-validation';

// Always-visible row in the composer top bar; anything else (YouTube, brand-specific
// channels, ...) stays reachable through + Channels and remains visible once selected.
const defaults = sortChannelIdsByPopularity(['Bluesky', 'Facebook', 'Instagram', 'LinkedIn', 'Mastodon', 'Threads', 'TikTok', 'X']);
type Brand = ChannelAccountBrand & { logo?: string };
export const channelLabel = (id: string) => channelCatalog.find((c) => c.id === id)?.name ?? id;

function useBrand(draftId: string | null) {
  const stored = useSyncExternalStore(subscribeBrandContext, getLatestBrandContext, getServerBrandContext);
  return stored && stored.draftId === draftId ? stored : null;
}

function AccountAvatar({ id, brandName }: { id: string; brandName?: string }) {
  return (
    <span className={'uc-avatar' + (brandName ? ' uc-account-avatar' : '')} data-account-brand={brandName}>
      <ChannelLogo id={id} size={18} />
    </span>
  );
}

function accountLine(account: ChannelAccount) {
  return account.brandName + ' · ' + account.handle + ' · ' + account.healthLabel;
}

function moveOption(event: ReactKeyboardEvent<HTMLElement>, root: Element | null) {
  if (!root) return;
  const options = [...root.querySelectorAll<HTMLElement>('[role="option"]')];
  if (!options.length) return;
  const index = options.indexOf(document.activeElement as HTMLElement);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const next = event.key === 'ArrowDown'
      ? options[Math.min(options.length - 1, Math.max(0, index) + 1)]
      : options[Math.max(0, (index < 0 ? 0 : index) - 1)];
    next?.focus();
  }
  if (event.key === 'Home') {
    event.preventDefault();
    options[0]?.focus();
  }
  if (event.key === 'End') {
    event.preventDefault();
    options[options.length - 1]?.focus();
  }
}

export function ComposerChannels({
  value, onChange, disabled, draftId, children, activeChannel, primaryChannel, onActivate, isCustom, errors,
}: {
  value: DestinationSelection[];
  onChange: (next: DestinationSelection[]) => void;
  disabled?: boolean;
  draftId: string | null;
  children?: React.ReactNode;
  // #184: selected channels act as tabs. Clicking one shows its version of the
  // post; clicking an unselected one adds it and makes it active.
  activeChannel?: string | null;
  primaryChannel?: string | null;
  onActivate?: (id: string) => void;
  isCustom?: (id: string) => boolean;
  errors?: Record<string, string[]>;
}) {
  const brandContext = useBrand(draftId);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [brandsReady, setBrandsReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    const loadBrands = () => {
      fetch('/api/v1/brands')
        .then((r) => r.ok ? r.json() as Promise<{ brands?: Brand[] }> : { brands: [] })
        .then((d) => { if (active) setBrands(d.brands ?? []); })
        .catch(() => undefined)
        .finally(() => { if (active) setBrandsReady(true); });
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
  const [popover, setPopover] = useState<string | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const [bundleId, setBundleId] = useState<string | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const directoryRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!popover) return;
    const close = (event: MouseEvent) => {
      if (!(event.target instanceof Node)) return;
      if (popoverRef.current?.contains(event.target)) return;
      if (event.target instanceof Element && event.target.closest('[data-destination-chip="' + popover + '"]')) return;
      setPopover(null);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [popover]);
  const activeBrandId = brandContext?.brandId ?? null;
  const accounts = useMemo(
    () => collectChannelAccounts(brands, instances).filter((account) => channelCatalog.some((channel) => channel.id === account.channel)),
    [brands, instances],
  );
  const selected = new Set(value.map((d) => d.channel));
  const visible = sortChannelIdsByPopularity(
    [...defaults, ...value.map((d) => d.channel).filter((id) => !defaults.includes(id))],
    channelLabel,
  );
  const queryText = query.trim().toLowerCase();
  const matchesAccount = (account: ChannelAccount) =>
    (channelLabel(account.channel) + ' ' + account.channel + ' ' + account.brandName + ' ' + account.handle + ' ' + account.providerLabel + ' ' + account.healthLabel)
      .toLowerCase()
      .includes(queryText);
  const activeAccounts = sortChannelsByPopularity(
    accounts.filter((account) => (!activeBrandId || account.brandId === activeBrandId) && matchesAccount(account)),
    (account) => account.channel,
    (account) => channelLabel(account.channel),
  );
  const otherAccounts = sortChannelsByPopularity(
    accounts.filter((account) => activeBrandId && account.brandId !== activeBrandId && matchesAccount(account)),
    (account) => account.channel,
    (account) => channelLabel(account.channel),
  );
  const catalogOnly = sortChannelsByPopularity(
    channelCatalog.filter((channel) => !accounts.some((account) => account.channel === channel.id)
      && (channel.name + ' ' + channel.id).toLowerCase().includes(queryText)),
    (channel) => channel.id,
    (channel) => channel.name,
  );
  const remove = (id: string) => onChange(value.filter((d) => d.channel !== id));
  const chooseAccount = (account: ChannelAccount) => {
    if (disabled || !account.selectable) return;
    const next = toggleChannelAccount(value, account, accounts, activeBrandId);
    onChange(next);
    if (next.some((item) => item.channel === account.channel)) onActivate?.(account.channel);
    setPopover(null);
  };
  const chooseCatalog = (id: string) => {
    if (disabled) return;
    if (selected.has(id)) onChange(value.filter((item) => item.channel !== id));
    else {
      onChange([...value, { channel: id, format: formatsFor(id)[0].id }]);
      onActivate?.(id);
    }
    setPopover(null);
  };
  const selectedAccount = (id: string) => {
    const destination = value.find((item) => item.channel === id);
    return destination ? accountForDestination(destination, accounts, activeBrandId) : undefined;
  };
  const connectPrompts = value
    .map((d) => suggestedConnect(d.channel, instances))
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .filter((row, index, all) => all.findIndex((item) => item.providerId === row.providerId && item.channel === row.channel) === index);
  const pendingBundle = destinationBundles.find((bundle) => bundle.id === bundleId) ?? null;
  const bundleRows = pendingBundle ? resolveBundleAccounts(pendingBundle.items, accounts, activeBrandId) : [];

  const renderAccount = (account: ChannelAccount) => {
    const destination = value.find((item) => item.channel === account.channel);
    const checked = destinationUsesAccount(destination, account, accounts, activeBrandId);
    const blocked = !account.selectable;
    const reason = account.blockedReason;
    return (
      <div key={account.key} className="uc-account-row">
        <button
          type="button"
          data-discovered-channel={account.channel}
          data-directory-channel={account.channel}
          data-account-option={account.key}
          data-account-channel={account.channel}
          data-account-brand={account.brandName}
          data-account-health={account.healthLabel}
          data-channel-via={account.providerLabel + ' · ' + account.handle}
          data-channel-group-brand={account.brandName}
          aria-pressed={checked}
          disabled={disabled || blocked}
          title={reason || account.statusMessage}
          onClick={() => chooseAccount(account)}
          onKeyDown={(event) => {
            moveOption(event, event.currentTarget.closest('.uc-directory-list, .uc-platform-popover'));
            if (event.key === ' ' || event.key === 'Enter') {
              event.preventDefault();
              chooseAccount(account);
            }
          }}
        >
          <AccountAvatar id={account.channel} brandName={account.brandName} />
          <span className="uc-directory-name">
            {channelLabel(account.channel)}
            <small>{account.brandName} · {account.handle} · {account.providerLabel}</small>
            {blocked && reason && <small data-account-blocked={account.key}>{reason}</small>}
          </span>
          <span className={'uc-health uc-health-' + account.healthLabel.toLowerCase().replace(/\s+/g, '-')}>{account.healthLabel}</span>
          {checked && <Check size={15} aria-hidden="true" />}
        </button>
        {account.healthLabel !== 'Connected' && (
          <Link href={'/providers/' + account.provider} className="uc-reconnect" data-account-reconnect={account.provider}>
            Reconnect
          </Link>
        )}
      </div>
    );
  };

  return (
    <section className="uc-selector" data-destination-picker="true" data-selected-destinations={value.map((d) => d.channel).join(',')} aria-label="Channel accounts">
      <div className="uc-selector-row">
        {children}
        <fieldset className="uc-accounts" aria-label="Select channels">
          {visible.map((id) => {
            const isSelected = selected.has(id);
            const tabs = Boolean(onActivate);
            const active = tabs && isSelected && activeChannel === id;
            const label = channelLabel(id);
            const issues = isSelected ? errors?.[id] ?? [] : [];
            const chosen = selectedAccount(id);
            const count = isSelected ? 1 : 0;
            const state = !isSelected || !tabs ? undefined
              : id === primaryChannel ? 'primary' : isCustom?.(id) ? 'custom' : 'synced';
            const stateText = state === 'primary' ? 'original'
              : state === 'custom' ? 'edited separately'
                : state === 'synced' ? 'synced with ' + channelLabel(primaryChannel ?? '').split(' / ')[0] : '';
            const name = !tabs ? 'Select ' + label
              : !isSelected ? 'Choose ' + label + ' account'
                : (active ? 'Editing ' : 'Edit ') + label + ' version, ' + stateText
                  + (issues.length ? ', ' + issues.length + (issues.length === 1 ? ' error' : ' errors') : '');
            return (
              <span key={id} className="uc-account-tab" data-channel-tab-wrap={id}>
                <button type="button" className="uc-account" data-destination-chip={id}
                  data-composer-tab={tabs && isSelected ? id : undefined}
                  data-channel-tab={tabs && isSelected ? id : undefined}
                  data-active-channel={active ? 'true' : undefined}
                  data-sync-state={state}
                  data-has-error={issues.length ? 'true' : undefined}
                  data-account-count={count || undefined}
                  aria-pressed={isSelected} aria-current={active ? 'true' : undefined}
                  aria-haspopup="listbox" aria-expanded={popover === id}
                  disabled={disabled}
                  aria-label={name}
                  title={label + (stateText ? ' · ' + stateText : '') + (chosen ? ' · ' + accountLine(chosen) : '')
                    + (issues.length ? '\n' + issues.join('\n') : '')}
                  onClick={(event) => {
                    if (tabs && isSelected) {
                      onActivate?.(id);
                      return;
                    }
                    const rect = event.currentTarget.getBoundingClientRect();
                    setPopoverPos({ top: rect.bottom + 6, left: Math.min(rect.left, window.innerWidth - 328) });
                    setPopover(popover === id ? null : id);
                    setOpen(false);
                  }}>
                  <AccountAvatar id={id} brandName={chosen?.brandName} />
                  {count > 0 && <span className="uc-count" data-platform-count={id}>{count}</span>}
                  {isSelected && !active && <span className="uc-check" aria-hidden="true"><Check size={10} /></span>}
                  {issues.length > 0 && <span className="uc-tab-error" data-channel-error={id} title={issues.join('\n')}>{issues.length}</span>}
                </button>
                {active && (
                  <button type="button" className="uc-tab-remove" data-channel-remove={id} disabled={disabled}
                    aria-label={'Remove ' + label} title={'Remove ' + label} onClick={() => remove(id)}>
                    <X size={9} aria-hidden="true" />
                  </button>
                )}
                {popover === id && popoverPos && createPortal(
                  <div
                    className="uc-platform-popover"
                    ref={popoverRef}
                    aria-label={label + ' accounts'}
                    data-platform-popover={id}
                    style={{ top: popoverPos.top, left: Math.max(8, popoverPos.left) }}
                  >
                    {accounts.filter((account) => account.channel === id).length === 0 && (
                      <button type="button" data-catalog-channel={id} data-directory-channel={id} aria-pressed={isSelected}
                        onClick={() => chooseCatalog(id)}>
                        Use {label} without a connected account
                      </button>
                    )}
                    {accounts.filter((account) => account.channel === id && (!activeBrandId || account.brandId === activeBrandId)).map((account) => renderAccount(account))}
                    {accounts.filter((account) => account.channel === id && activeBrandId && account.brandId !== activeBrandId).map((account) => renderAccount(account))}
                  </div>,
                  document.querySelector('.publisher') ?? document.body,
                )}
              </span>
            );
          })}
          <button type="button" className="uc-add" data-channel-add="true" aria-expanded={open}
            aria-controls="composer-channel-directory" onClick={() => { setOpen(!open); setPopover(null); }}>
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
            <input type="search" aria-label="Search channels" placeholder="Search channels or accounts" value={query} onChange={(e) => setQuery(e.target.value)} />
            <fieldset className="uc-bundles" aria-label="Channel bundles">
              {destinationBundles.map((b) => (
                <button key={b.id} type="button" data-destination-bundle={b.id} disabled={disabled}
                  aria-expanded={bundleId === b.id}
                  onClick={() => setBundleId(bundleId === b.id ? null : b.id)}>{b.label}</button>
              ))}
            </fieldset>
          </div>
          {pendingBundle && (
            <div className="uc-bundle-preview" data-bundle-preview={pendingBundle.id}>
              <p>{pendingBundle.label} selects these accounts:</p>
              <ul>
                {bundleRows.map((row) => (
                  <li key={row.channel}>
                    {channelLabel(row.channel)}
                    {row.account ? ' · ' + accountLine(row.account) : ' · no connected account on this brand'}
                  </li>
                ))}
              </ul>
              <button type="button" data-bundle-apply={pendingBundle.id} disabled={disabled}
                onClick={() => {
                  const next = [...value];
                  for (const row of bundleRows) {
                    const at = next.findIndex((item) => item.channel === row.channel);
                    const destination = row.account
                      ? { channel: row.channel, format: row.format, accountKey: row.account.key }
                      : { channel: row.channel, format: row.format };
                    if (at >= 0) next[at] = destination;
                    else next.push(destination);
                  }
                  onChange(next);
                  setBundleId(null);
                  setOpen(false);
                }}>Apply bundle</button>
            </div>
          )}
          <div className="uc-directory-list" aria-label="Channel accounts" ref={directoryRef}>
            {!brandsReady && <p data-accounts-loading="true">Loading accounts…</p>}
            {brandsReady && !accounts.length && !catalogOnly.length && <p data-accounts-empty="true">No connected accounts yet. Connect an app to choose an account.</p>}
            {activeAccounts.length > 0 && (
              <div className="uc-directory-group" data-channel-group-brand={brandContext?.brand || activeAccounts[0]?.brandName}>
                <h3>{brandContext?.brand || 'Accounts'}</h3>
                {activeAccounts.map((account) => renderAccount(account))}
              </div>
            )}
            {otherAccounts.length > 0 && (
              <details className="uc-other-brands" data-other-brands="true" open={otherOpen || Boolean(queryText) || activeAccounts.length === 0}
                onToggle={(event) => setOtherOpen(event.currentTarget.open)}>
                <summary>Other brands</summary>
                <div className="uc-directory-group">
                  {otherAccounts.map((account) => renderAccount(account))}
                </div>
              </details>
            )}
            {catalogOnly.map((channel) => (
              <button key={channel.id} type="button" data-directory-channel={channel.id} data-catalog-channel={channel.id}
                aria-pressed={selected.has(channel.id)}
                disabled={disabled} onClick={() => chooseCatalog(channel.id)}>
                <AccountAvatar id={channel.id} />
                <span className="uc-directory-name">{channel.name}<small>No connected account</small></span>
                {selected.has(channel.id) && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
            {brandsReady && queryText && !activeAccounts.length && !otherAccounts.length && !catalogOnly.length && (
              <p data-accounts-no-results="true">No matching accounts.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function ComposerChannelSettings({
  destination, draftId, defaultConnectors, disabled, onFormat, onRemove,
}: {
  destination: DestinationSelection;
  draftId: string | null;
  defaultConnectors?: DefaultConnector[];
  disabled?: boolean;
  onFormat: (format: string) => void;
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
    </div>
  );
}
