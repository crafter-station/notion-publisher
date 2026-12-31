'use client';

// Brands on top of provider accounts: name, handle, logo, timezone and per-network account mapping.
import { useCallback, useEffect, useState } from 'react';
import { abortWithReason, isAbortError } from '../lib/abort';
import { BRANDS_UPDATED_EVENT, notifyBrandsUpdated } from '../lib/active-brand';
import type { ProviderInstance } from '../lib/provider-instances';

type BrandRoute = {
  channel: string;
  instanceId: string;
  providerLabel: string;
  accountLabel: string;
  envVarName: string;
  note: string;
  routeText: string;
  connected?: boolean;
  status?: string;
};
type Brand = {
  id: string;
  name: string;
  handle: string;
  logo: string;
  timezone: string;
  routes: BrandRoute[];
  connectedCount?: number;
  mappedCount?: number;
  connectedAccounts?: number;
  totalAccounts?: number;
};

async function readJsonSafe<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function BrandsPanel() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [instances, setInstances] = useState<ProviderInstance[]>([]);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const [brandsRes, instancesRes] = await Promise.all([
        fetch('/api/v1/brands', { signal }),
        fetch('/api/v1/provider-instances', { signal }),
      ]);
      const [b, i] = await Promise.all([
        readJsonSafe<{ brands?: Brand[]; error?: { message: string } }>(brandsRes),
        readJsonSafe<{ instances?: ProviderInstance[]; error?: { message: string } }>(instancesRes),
      ]);
      if (signal?.aborted) return;
      if (!brandsRes.ok) {
        setError(b?.error?.message ?? 'Could not load brands.');
        return;
      }
      setBrands(b?.brands ?? []);
      if (instancesRes.ok) setInstances(i?.instances ?? []);
      setError('');
    } catch (e) {
      if (!isAbortError(e, signal)) {
        setError(e instanceof Error ? e.message : 'Could not load brands.');
      }
    }
  }, []);

  useEffect(() => {
    let activeController = new AbortController();
    const fetchAll = (signal: AbortSignal) => {
      void Promise.all([
        fetch('/api/v1/brands', { signal }),
        fetch('/api/v1/provider-instances', { signal }),
      ])
        .then(async ([brandsRes, instancesRes]) => {
          const [b, i] = await Promise.all([
            readJsonSafe<{ brands?: Brand[]; error?: { message: string } }>(brandsRes),
            readJsonSafe<{ instances?: ProviderInstance[]; error?: { message: string } }>(instancesRes),
          ]);
          if (signal.aborted) return;
          if (!brandsRes.ok) {
            setError(b?.error?.message ?? 'Could not load brands.');
            return;
          }
          setBrands(b?.brands ?? []);
          if (instancesRes.ok) setInstances(i?.instances ?? []);
          setError('');
        })
        .catch((e) => {
          if (!isAbortError(e, signal)) {
            setError(e instanceof Error ? e.message : 'Could not load brands.');
          }
        });
    };
    fetchAll(activeController.signal);
    const onUpdated = () => {
      abortWithReason(activeController, 'Superseded');
      activeController = new AbortController();
      fetchAll(activeController.signal);
    };
    window.addEventListener(BRANDS_UPDATED_EVENT, onUpdated);
    window.addEventListener('op-provider-accounts', onUpdated);
    return () => {
      abortWithReason(activeController, 'Cancelled');
      window.removeEventListener(BRANDS_UPDATED_EVENT, onUpdated);
      window.removeEventListener('op-provider-accounts', onUpdated);
    };
  }, []);

  async function handleCreate() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Brand name is required.');
      setNotice('');
      return;
    }
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/v1/brands', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          handle: handle.trim(),
        }),
      });
      const data = await readJsonSafe<{
        brands?: Brand[];
        createdId?: string;
        error?: { message?: string };
      }>(response);
      if (!response.ok) {
        setError(data?.error?.message ?? 'Could not create brand.');
        return;
      }
      setBrands(data?.brands ?? []);
      setName('');
      setHandle('');
      setNotice(`Brand "${trimmedName}" added.`);
      notifyBrandsUpdated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create brand.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="provider-instances" data-brands-panel="true" aria-label="Brands">
      <header className="provider-instances-head">
        <div>
          <h2>Brands</h2>
          <p>A brand maps each network to one provider account. Drafts need a brand, and a draft never resolves to another brand&apos;s account.</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void load()}>Refresh</button>
      </header>
      <form
        className="provider-instances-add"
        onSubmit={(e) => {
          e.preventDefault();
          void handleCreate();
        }}
      >
        <label>
          Brand name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            disabled={busy}
            placeholder="e.g. Acme Studio"
            data-brand-name="true"
          />
        </label>
        <label>
          Handle
          <input
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            maxLength={60}
            disabled={busy}
            placeholder="@brand"
            data-brand-handle="true"
          />
        </label>
        <button type="submit" disabled={busy} data-brand-create="true">
          {busy ? 'Adding…' : 'Add brand'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {notice && <output>{notice}</output>}
      <div className="brands-grid">
        {brands.map((b) => {
          const connectedCount =
            typeof b.connectedCount === 'number'
              ? b.connectedCount
              : b.routes.filter((r) => r.connected).length;
          const mappedCount =
            typeof b.mappedCount === 'number' ? b.mappedCount : b.routes.length;
          const connectedAccounts = b.connectedAccounts ?? 0;
          const totalAccounts = b.totalAccounts ?? 0;
          return (
            <article key={b.id} className="brand-card" data-brand-card={b.name}>
              <header>
                <div>
                  <strong>{b.name}</strong>{' '}
                  <small>{b.handle ? b.handle + ' · ' : ''}{b.timezone}</small>
                </div>
                <div className="brand-card-counts">
                  <span
                    className={'brand-count-pill' + (connectedCount > 0 ? ' is-connected' : '')}
                    data-brand-connected-count={connectedCount}
                  >
                    {connectedCount} connected
                  </span>
                  <span
                    className="brand-count-pill"
                    data-brand-mapped-count={mappedCount}
                  >
                    {mappedCount} mapped
                  </span>
                </div>
              </header>
              <ul>
                {b.routes.map((r) => (
                  <li key={r.channel} data-brand-route={b.name + ':' + r.channel} data-route-connected={r.connected ? 'true' : 'false'}>
                    <span title={r.channel}>{r.channel}</span>
                    <span title={r.routeText}>{r.routeText}</span>
                    <code title={r.envVarName}>{r.envVarName}</code>
                    <small className={r.connected ? 'brand-route-live' : 'brand-route-missing'}>
                      {r.connected ? 'Connected' : 'Missing key'}{r.note ? ' · ' + r.note : ''}
                    </small>
                  </li>
                ))}
                {!b.routes.length && <li>No networks mapped yet.</li>}
              </ul>
              <small data-brand-accounts-summary={b.name}>
                {totalAccounts > 0
                  ? `${connectedAccounts}/${totalAccounts} brand accounts connected`
                  : `${instances.length} provider accounts in this workspace`}
              </small>
            </article>
          );
        })}
      </div>
    </section>
  );
}
