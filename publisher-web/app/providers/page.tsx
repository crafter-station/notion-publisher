'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { ProviderLogo, ChannelLogo } from '../../components/brand-logo';
import {
  defaultEnvVarName,
  providerDefinitions,
  type ChannelMapEntry,
  type ProviderInstance,
} from '../../lib/provider-instances';
import type { AccountQuota } from '../../lib/orchestration/types';

type AdapterDoc = {
  id: string;
  label: string;
  envBase: string;
  implementation: string;
  fallbackRank: number;
  supportedChannels: string[];
  quota: { channelLimit: number | null; postLimit: number | null; period: string };
};

type Payload = {
  instances: ProviderInstance[];
  channelMap: ChannelMapEntry[];
  adapters?: AdapterDoc[];
};

type Brand = { id: string; name: string };

async function call(method: string, path: string, body?: unknown): Promise<Payload> {
  const res = await fetch('/api/v1/provider-instances' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json()) as Payload & { error?: { message: string } };
  if (!res.ok) throw new Error(data.error?.message ?? SIGN_IN_REQUIRED);
  return data;
}

function quotaLabel(quota?: AccountQuota) {
  if (!quota) return 'No quota recorded';
  const channels = quota.channelLimit == null ? 'unlimited channels' : quota.channelsUsed + '/' + quota.channelLimit + ' channels';
  const posts = quota.postLimit == null ? 'unlimited posts' : quota.postsUsed + '/' + quota.postLimit + ' posts';
  return channels + ' · ' + posts + ' / ' + quota.period;
}

function statusLabel(inst: ProviderInstance) {
  switch (inst.status) {
    case 'connected':
      return 'Connected';
    case 'error':
      return 'Error';
    case 'missing_env':
      return 'Missing key';
    case 'disconnected':
      return 'Disconnected';
    case undefined:
      return inst.health === 'configured' ? 'Connected' : inst.health === 'missing_env' ? 'Missing key' : 'Unchecked';
    default: {
      const _exhaustive: never = inst.status;
      return _exhaustive;
    }
  }
}

export default function ProvidersPage() {
  const [data, setData] = useState<Payload>({ instances: [], channelMap: [] });
  const [brands, setBrands] = useState<Brand[]>([]);
  const [provider, setProvider] = useState('zernio');
  const [label, setLabel] = useState('');
  const [brandId, setBrandId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/provider-instances')
      .then((res) => (res.ok ? (res.json() as Promise<Payload>) : Promise.reject(new Error(SIGN_IN_REQUIRED))))
      .then((next) => {
        if (!cancelled && Array.isArray(next.instances)) setData(next);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load providers');
      });
    fetch('/api/v1/brands')
      .then((r) => (r.ok ? (r.json() as Promise<{ brands?: Brand[] }>) : { brands: [] }))
      .then((d) => {
        if (!cancelled) setBrands(d.brands ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async (fn: () => Promise<Payload>) => {
    setBusy(true);
    setError('');
    try {
      setData(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const adapters = data.adapters ?? providerDefinitions.map((p) => ({
    id: p.id,
    label: p.label,
    envBase: p.envBase,
    implementation: p.status,
    fallbackRank: 500,
    supportedChannels: p.channels,
    quota: { channelLimit: null, postLimit: null, period: 'plan' },
  }));
  const grouped = useMemo(() => adapters.map((adapter) => ({
    adapter,
    accounts: data.instances.filter((i) => i.provider === adapter.id),
  })), [adapters, data.instances]);
  const countFor = (id: string) => data.instances.filter((i) => i.provider === id).length;
  const nextEnv = defaultEnvVarName(provider, countFor(provider) + 1);
  const brandName = (id?: string | null) => brands.find((b) => b.id === id)?.name ?? 'Unassigned';

  if (error === SIGN_IN_REQUIRED && !data.instances.length) {
    return (
      <div className="providers-page">
        <LocalSignIn />
      </div>
    );
  }

  return (
    <div className="providers-page" data-providers-page="true">
      <header className="providers-hero">
        <div>
          <p className="providers-kicker">Connections</p>
          <h1>Providers</h1>
          <p>
            Open Publisher routes each post through a provider account. Add several accounts of the same provider
            (for example three free Zernio accounts) to unlock more channels without storing secrets. Only environment
            variable names are stored.
          </p>
        </div>
        <Link href="/connectors" className="op-button">Advanced connectors</Link>
      </header>

      <form
        className="providers-add"
        data-provider-instance-add="true"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() =>
            call('POST', '', {
              provider,
              label: label.trim() || undefined,
              brandId: brandId || undefined,
            }),
          ).then(() => setLabel(''));
        }}
      >
        <label>
          Provider
          <select value={provider} onChange={(e) => setProvider(e.target.value)} data-provider-instance-provider="true">
            {adapters.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </label>
        <label>
          Account label
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={'Account ' + (countFor(provider) + 1)} data-provider-instance-label="true" />
        </label>
        <label>
          Brand
          <select value={brandId} onChange={(e) => setBrandId(e.target.value)} data-provider-account-brand="true">
            <option value="">Unassigned</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </label>
        <small data-provider-instance-next-env="true">Env var: {nextEnv}</small>
        <button type="submit" disabled={busy} data-provider-instance-submit="true">
          {countFor(provider) ? 'Add another account' : 'Add account'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}

      <ul className="providers-list">
        {grouped.map(({ adapter, accounts }) => (
          <li key={adapter.id} className="provider-card" data-provider-card={adapter.id}>
            <button type="button" className="provider-card-head" onClick={() => setOpenId(openId === adapter.id ? null : adapter.id)} aria-expanded={openId === adapter.id}>
              <ProviderLogo id={adapter.id} size={22} />
              <div>
                <strong>{adapter.label}</strong>
                <small>
                  {accounts.length ? accounts.length + (accounts.length === 1 ? ' account' : ' accounts') : 'No accounts yet'}
                  {adapter.quota.channelLimit != null ? ' · free plan ' + adapter.quota.channelLimit + ' channels' : ''}
                </small>
              </div>
              <span className="provider-card-meta">{adapter.implementation}</span>
            </button>
            {(openId === adapter.id || accounts.length > 0) && (
              <ul className="provider-account-list">
                {accounts.map((inst) => (
                  <li key={inst.id} data-provider-account={inst.id} data-provider-instance={inst.id} data-provider-instance-provider-id={inst.provider}>
                    <div className="provider-account-row">
                      <strong data-provider-instance-name="true">{inst.label}</strong>
                      <span className={'provider-status is-' + (inst.status ?? inst.health)} data-account-status={inst.status ?? inst.health} data-provider-instance-health={inst.health}>
                        {statusLabel(inst)}
                      </span>
                      <span data-account-quota="true">{quotaLabel(inst.quota)}</span>
                      <code data-provider-instance-env="true">{inst.envVarName}</code>
                      <small>{brandName(inst.brandId)}</small>
                      <button type="button" disabled={busy} data-provider-discover={inst.id} onClick={() => void run(() => call('POST', '/' + inst.id + '/discover', {}))}>
                        Discover channels
                      </button>
                      <button type="button" disabled={busy} data-provider-instance-remove="true" onClick={() => void run(() => call('DELETE', '/' + inst.id))}>
                        Remove
                      </button>
                    </div>
                    <div className="provider-account-channels" data-provider-instance-channels="true">
                      {(inst.discoveredChannels?.length ? inst.discoveredChannels.map((c) => c.id) : inst.channels).map((id) => (
                        <span key={id} data-discovered-channel={id}>
                          <ChannelLogo id={id} size={12} />
                          {id}
                        </span>
                      ))}
                      {!(inst.discoveredChannels?.length || inst.channels.length) && <small>No channels discovered yet.</small>}
                    </div>
                  </li>
                ))}
                {!accounts.length && <li className="providers-empty">Add the first {adapter.label} account above.</li>}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
