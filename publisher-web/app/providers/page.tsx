'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { ProviderLogo, ChannelLogo } from '../../components/brand-logo';
import { CATEGORY_FILTERS, type ProviderCategory } from '../../lib/credential-fields';
import { accountStatusLabel, accountStatusTone, isConnectedAccount, type AdapterDoc } from '../../lib/connect-status';
import type { ProviderInstance } from '../../lib/provider-instances';
import type { AccountQuota } from '../../lib/orchestration/types';

type Payload = {
  instances: ProviderInstance[];
  adapters?: AdapterDoc[];
};

async function loadProviders(): Promise<Payload> {
  const res = await fetch('/api/v1/provider-instances');
  if (!res.ok) throw new Error(SIGN_IN_REQUIRED);
  return res.json() as Promise<Payload>;
}

function quotaLine(quota?: AccountQuota | AdapterDoc['quota']) {
  if (!quota) return 'No quota recorded';
  const channels = quota.channelLimit == null ? 'unlimited channels' : quota.channelLimit + ' channels on the free plan';
  const posts = 'postLimit' in quota && quota.postLimit != null ? quota.postLimit + ' posts / ' + quota.period : 'unlimited posts';
  return channels + ' · ' + posts;
}

export default function ConnectAppsPage() {
  const [data, setData] = useState<Payload>({ instances: [] });
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'all' | 'yours'>('all');
  const [category, setCategory] = useState<'All' | ProviderCategory>('All');

  useEffect(() => {
    let cancelled = false;
    loadProviders()
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load apps');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const grouped = useMemo(() => {
    const adapters = data.adapters ?? [];
    const q = query.trim().toLowerCase();
    return adapters
      .filter((adapter) => (category === 'All' ? true : adapter.category === category))
      .filter((adapter) => {
        if (!q) return true;
        return (adapter.label + ' ' + (adapter.blurb ?? '') + ' ' + adapter.supportedChannels.join(' ')).toLowerCase().includes(q);
      })
      .map((adapter) => ({
        adapter,
        accounts: data.instances.filter((i) => i.provider === adapter.id),
      }))
      .filter(({ accounts }) => (tab === 'yours' ? accounts.some(isConnectedAccount) : true));
  }, [data.adapters, data.instances, query, tab, category]);

  if (error === SIGN_IN_REQUIRED && !data.instances.length) {
    return (
      <div className="providers-page connect-apps-page">
        <LocalSignIn />
      </div>
    );
  }

  return (
    <div className="providers-page connect-apps-page" data-providers-page="true" data-connect-apps-page="true">
      <header className="providers-hero">
        <div>
          <p className="providers-kicker">Channels and integrations</p>
          <h1>Connect apps</h1>
          <p>
            Choose a provider, connect an account from this app, and unlock its channels. Keys stay on this device.
          </p>
        </div>
        <div className="connect-apps-hero-actions">
          <Link href="/channels">Channel map</Link>
          <Link href="/connectors" className="op-button">Advanced connectors</Link>
        </div>
      </header>

      <div className="connect-apps-toolbar">
        <div className="connect-apps-tabs" role="tablist" aria-label="App views">
          <button type="button" role="tab" aria-selected={tab === 'all'} data-connect-tab="all" onClick={() => setTab('all')}>
            All
          </button>
          <button type="button" role="tab" aria-selected={tab === 'yours'} data-connect-tab="yours" onClick={() => setTab('yours')}>
            Your apps
          </button>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search apps"
          aria-label="Search apps"
          data-connect-search="true"
        />
      </div>
      <fieldset className="connect-apps-filters">
        <legend className="sr-only">Categories</legend>
        <button type="button" aria-pressed={category === 'All'} onClick={() => setCategory('All')}>All</button>
        {CATEGORY_FILTERS.map((item) => (
          <button key={item} type="button" aria-pressed={category === item} data-connect-category={item} onClick={() => setCategory(item)}>
            {item}
          </button>
        ))}
      </fieldset>
      {error && error !== SIGN_IN_REQUIRED && <p role="alert">{error}</p>}

      <ul className="connect-apps-grid">
        {grouped.map(({ adapter, accounts }) => {
          return (
            <li key={adapter.id} className="connect-app-card" data-provider-card={adapter.id}>
              <Link href={'/providers/' + adapter.id} className="connect-app-card-link" data-provider-detail={adapter.id}>
                <ProviderLogo id={adapter.id} size={28} />
                <div>
                  <strong>{adapter.label}</strong>
                  <p>{adapter.blurb ?? adapter.label}</p>
                </div>
                <span className="connect-app-badge">{adapter.authBadge ?? 'API key'}</span>
              </Link>
              <div className="connect-app-meta">
                <span className="connect-app-chip">{adapter.category ?? 'Other'}</span>
                <span data-unlocks-count={adapter.supportedChannels.length}>Unlocks {adapter.supportedChannels.length} channels</span>
              </div>
              {accounts.length > 0 && (
                <ul className="provider-account-list">
                  {accounts.map((inst) => (
                    <li key={inst.id} data-provider-account={inst.id} data-provider-instance={inst.id} data-provider-instance-provider-id={inst.provider}>
                      <div className="provider-account-row">
                        <strong data-provider-instance-name="true">{inst.label}</strong>
                        <span className={'provider-status is-' + accountStatusTone(inst.status ?? inst.health)} data-account-status={inst.status ?? inst.health} data-provider-instance-health={inst.health}>
                          {accountStatusLabel(inst)}
                        </span>
                        <code data-provider-instance-env="true">{inst.envVarName}</code>
                      </div>
                      <div className="provider-account-channels" data-provider-instance-channels="true">
                        {(inst.discoveredChannels?.length ? inst.discoveredChannels.map((c) => c.id) : inst.channels).map((id) => (
                          <span key={id} data-discovered-channel={id}>
                            <ChannelLogo id={id} size={12} />
                            {id}
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="connect-app-quota">{quotaLine(adapter.quota)}</p>
            </li>
          );
        })}
        {!grouped.length && <li className="providers-empty">{tab === 'yours' ? 'No connected apps yet.' : 'No apps match that search.'}</li>}
      </ul>
    </div>
  );
}
