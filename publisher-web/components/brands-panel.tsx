'use client';

// Brands on top of provider accounts: name, handle, logo, timezone and per-network account mapping.
import { useEffect, useState } from 'react';
import type { ProviderInstance } from '../lib/provider-instances';

type BrandRoute = { channel: string; instanceId: string; providerLabel: string; accountLabel: string; envVarName: string; note: string; routeText: string };
type Brand = { id: string; name: string; handle: string; logo: string; timezone: string; routes: BrandRoute[]; unassigned?: string[] };

export function BrandsPanel() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [instances, setInstances] = useState<ProviderInstance[]>([]);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const [b, i] = await Promise.all([
      fetch('/api/v1/brands').then((r) => r.json() as Promise<{ brands?: Brand[] }>),
      fetch('/api/v1/provider-instances').then((r) => r.json() as Promise<{ instances?: ProviderInstance[] }>),
    ]);
    setBrands(b.brands ?? []);
    setInstances(i.instances ?? []);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/v1/brands').then((r) => r.json() as Promise<{ brands?: Brand[] }>),
      fetch('/api/v1/provider-instances').then((r) => r.json() as Promise<{ instances?: ProviderInstance[] }>),
    ])
      .then(([b, i]) => {
        if (cancelled) return;
        setBrands(b.brands ?? []);
        setInstances(i.instances ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="provider-instances" data-brands-panel="true" aria-label="Brands">
      <header className="provider-instances-head">
        <div>
          <h2>Brands</h2>
          <p>A brand maps each network to one provider account. Drafts need a brand, and a draft never resolves to another brand&apos;s account. Dry-run only.</p>
        </div>
        <button type="button" onClick={() => void load()}>Refresh</button>
      </header>
      <form
        className="provider-instances-add"
        onSubmit={(e) => {
          e.preventDefault();
          void fetch('/api/v1/brands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, handle }) })
            .then(async (r) => {
              const d = (await r.json()) as { brands?: Brand[]; error?: { message: string } };
              if (!r.ok) setError(d.error?.message ?? 'Could not create brand');
              else {
                setBrands(d.brands ?? []);
                setName('');
                setHandle('');
                setError('');
              }
            });
        }}
      >
        <label>Brand name<input value={name} onChange={(e) => setName(e.target.value)} data-brand-name="true" /></label>
        <label>Handle<input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@brand" data-brand-handle="true" /></label>
        <button type="submit" data-brand-create="true">Add brand</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <div className="brands-grid">
        {brands.map((b) => (
          <article key={b.id} className="brand-card" data-brand-card={b.name}>
            <header>
              <strong>{b.name}</strong> <small>{b.handle} · {b.timezone}</small>
            </header>
            <ul>
              {b.routes.map((r) => (
                <li key={r.channel} data-brand-route={b.name + ':' + r.channel}>
                  <span title={r.channel}>{r.channel}</span>
                  <span title={r.routeText}>{r.routeText}</span>
                  <code title={r.envVarName}>{r.envVarName}</code>
                  {r.note && <small>{r.note}</small>}
                </li>
              ))}
              {!b.routes.length && <li>No networks mapped yet.</li>}
              {(b.unassigned ?? []).map((c) => (
                <li key={'unassigned-' + c} data-brand-unassigned={b.name + ':' + c}>
                  <span title={c}>{c}</span>
                  <span title="Unassigned: choose a provider account">Unassigned</span>
                  <code></code>
                </li>
              ))}
            </ul>
            <small>{instances.length} provider accounts in this workspace</small>
          </article>
        ))}
      </div>
    </section>
  );
}
