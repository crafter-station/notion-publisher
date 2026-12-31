'use client';

// Brands on top of provider accounts: name, handle, logo, timezone and per-network account mapping.
import { useEffect, useState } from 'react';
import {
  refreshBrandLibrary,
  setActiveBrand,
  useBrandLibrary,
} from '../lib/active-brand';
import type { ProviderInstance } from '../lib/provider-instances';
import { ONBOARDING_CHANGED_EVENT } from '../lib/use-onboarding';

type BrandRoute = { channel: string; instanceId: string; providerLabel: string; accountLabel: string; envVarName: string; note: string; routeText: string };
type Brand = { id: string; name: string; handle: string; logo: string; timezone: string; routes: BrandRoute[] };

export function BrandsPanel() {
  const library = useBrandLibrary();
  const [brands, setBrands] = useState<Brand[]>([]);
  const [instances, setInstances] = useState<ProviderInstance[]>([]);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [editTimezone, setEditTimezone] = useState('America/Lima');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const [b, i] = await Promise.all([
      fetch('/api/v1/brands').then((r) => r.json() as Promise<{ brands?: Brand[] }>),
      fetch('/api/v1/provider-instances').then((r) => r.json() as Promise<{ instances?: ProviderInstance[] }>),
    ]);
    setBrands(b.brands ?? []);
    setInstances(i.instances ?? []);
    void refreshBrandLibrary(true);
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
  }, [library.brands.length]);

  async function saveEdit(id: string) {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/v1/brands/' + id, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          handle: editHandle.trim(),
          timezone: editTimezone.trim() || 'America/Lima',
        }),
      });
      const d = (await r.json()) as { brands?: Brand[]; error?: { message: string } };
      if (!r.ok) {
        setError(d.error?.message ?? 'Could not update brand');
      } else {
        setBrands(d.brands ?? []);
        setEditingId(null);
        await refreshBrandLibrary(true);
        window.dispatchEvent(new Event(ONBOARDING_CHANGED_EVENT));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="brands" className="provider-instances" data-brands-panel="true" aria-label="Brands">
      <header className="provider-instances-head">
        <div>
          <h2>Brands</h2>
          <p>A brand maps each network to one provider account. Drafts need a brand, and a draft never resolves to another brand&apos;s account.</p>
        </div>
        <button type="button" onClick={() => void load()}>Refresh</button>
      </header>
      <form
        className="provider-instances-add"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void fetch('/api/v1/brands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, handle }) })
            .then(async (r) => {
              const d = (await r.json()) as { brands?: Brand[]; createdId?: string; error?: { message: string } };
              if (!r.ok) setError(d.error?.message ?? 'Could not create brand');
              else {
                setBrands(d.brands ?? []);
                setName('');
                setHandle('');
                setError('');
                await refreshBrandLibrary(true);
                window.dispatchEvent(new Event(ONBOARDING_CHANGED_EVENT));
              }
            })
            .finally(() => setBusy(false));
        }}
      >
        <label>Brand name<input value={name} onChange={(e) => setName(e.target.value)} data-brand-name="true" /></label>
        <label>Handle<input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@brand" data-brand-handle="true" /></label>
        <button type="submit" disabled={busy} data-brand-create="true">Add brand</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <div className="brands-grid">
        {brands.map((b) => {
          const isActive = library.active === b.id;
          return (
            <article key={b.id} className="brand-card" data-brand-card={b.name} data-brand-active={isActive ? 'true' : undefined}>
              <header>
                {editingId === b.id ? (
                  <form
                    className="brand-card-edit"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveEdit(b.id);
                    }}
                  >
                    <input aria-label="Edit brand name" value={editName} onChange={(e) => setEditName(e.target.value)} data-brand-edit-name="true" />
                    <input aria-label="Edit brand handle" value={editHandle} onChange={(e) => setEditHandle(e.target.value)} placeholder="@handle" data-brand-edit-handle="true" />
                    <input aria-label="Edit brand timezone" value={editTimezone} onChange={(e) => setEditTimezone(e.target.value)} data-brand-edit-timezone="true" />
                    <button type="submit" disabled={busy}>Save</button>
                    <button type="button" onClick={() => setEditingId(null)} disabled={busy}>Cancel</button>
                  </form>
                ) : (
                  <>
                    <div>
                      <strong>{b.name}</strong> <small>{b.handle} · {b.timezone}</small>
                    </div>
                    <div className="brand-card-actions">
                      <button
                        type="button"
                        data-brand-activate={b.name}
                        aria-pressed={isActive}
                        onClick={() => setActiveBrand(isActive ? '' : b.id)}
                      >
                        {isActive ? 'Active' : 'Switch'}
                      </button>
                      <button
                        type="button"
                        data-brand-edit={b.name}
                        onClick={() => {
                          setEditingId(b.id);
                          setEditName(b.name);
                          setEditHandle(b.handle);
                          setEditTimezone(b.timezone);
                        }}
                      >
                        Edit
                      </button>
                    </div>
                  </>
                )}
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
              </ul>
              <small>{instances.length} provider accounts in this workspace</small>
            </article>
          );
        })}
      </div>
    </section>
  );
}
