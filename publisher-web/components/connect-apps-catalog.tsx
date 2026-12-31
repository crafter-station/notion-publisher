'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { LocalSignIn, SIGN_IN_REQUIRED } from './local-sign-in';
import { ProviderLogo } from './brand-logo';
import { CATEGORY_FILTERS, type ProviderCategory } from '../lib/credential-fields';
import {
  accountStatusLabel,
  accountStatusTone,
  isConnectedAccount,
  quotaLine,
  unlocksLine,
  type AdapterDoc,
} from '../lib/connect-status';
import { channel } from '../lib/channel-labels';
import { envVarHumanLabel } from '../lib/env-labels';
import type { ProviderInstance } from '../lib/provider-instances';

type Payload = {
  instances: ProviderInstance[];
  adapters?: AdapterDoc[];
};

async function loadProviders(): Promise<Payload> {
  const res = await fetch('/api/v1/provider-instances');
  if (!res.ok) throw new Error(SIGN_IN_REQUIRED);
  return res.json() as Promise<Payload>;
}

export function ConnectAppsCatalog({ embedded = false }: { embedded?: boolean }) {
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
      {!embedded && (
        <header className="providers-hero">
          <div>
            <p className="providers-kicker">Channels and integrations</p>
            <h1>Connect apps</h1>
            <p>
              Choose a provider, connect an account from this app, and unlock its channels. Keys stay on this device.
            </p>
          </div>
        </header>
      )}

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
                <ProviderLogo id={adapter.id} size={32} />
                <div className="connect-app-copy">
                  <span className="connect-app-title-row">
                    <strong>{adapter.label}</strong>
                    <span className="connect-app-badge">{adapter.authBadge ?? 'API key'}</span>
                  </span>
                  <p>{adapter.blurb ?? adapter.label}</p>
                </div>
              </Link>
              <div className="connect-app-meta">
                <span className="connect-app-chip">{adapter.category ?? 'Other'}</span>
                <span data-unlocks-count={adapter.supportedChannels.length}>{unlocksLine(adapter.supportedChannels.length)}</span>
              </div>
              <div className="connect-app-accounts">
                {accounts.length > 0 && (
                  <ul className="provider-account-list connect-app-account-summary">
                    {accounts.map((inst) => (
                      <li key={inst.id} data-provider-account={inst.id} data-provider-instance={inst.id} data-provider-instance-provider-id={inst.provider}>
                        <div className="provider-account-row">
                          <strong data-provider-instance-name="true">{inst.label}</strong>
                          <span className={'provider-status is-' + accountStatusTone(inst.status ?? inst.health)} data-account-status={inst.status ?? inst.health} data-provider-instance-health={inst.health}>
                            {accountStatusLabel(inst)}
                          </span>
                          <code data-provider-instance-env="true" title={inst.envVarName}>{envVarHumanLabel(inst.envVarName)}</code>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="connect-app-quota">{quotaLine(adapter.quota, adapter.supportedChannels.length)}</p>
            </li>
          );
        })}
        {!grouped.length && <li className="providers-empty">{tab === 'yours' ? 'No connected apps yet.' : 'No apps match that search.'}</li>}
      </ul>
    </div>
  );
}
