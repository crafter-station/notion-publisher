'use client';

// Brand selector for a draft plus the resolved route per destination.
// Resolution: draft -> brand -> network -> provider instance -> provider. Dry-run only.
import { useEffect, useState } from 'react';

type BrandRoute = { channel: string; providerLabel: string; accountLabel: string; envVarName: string; note: string; routeText: string };
type Brand = { id: string; name: string; handle: string; timezone: string; routes: BrandRoute[] };
type Resolution = { channel: string; resolved: boolean; blocked?: boolean; reason?: string; routeText?: string; note?: string; brand?: string };

export const BRAND_CHANGED_EVENT = 'open-publisher:brand-changed';

export function DraftBrandBar({ draftId, channels }: { draftId: string | null; channels: string[] }) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [brandId, setBrandId] = useState<string>('');
  const [resolutions, setResolutions] = useState<Resolution[]>([]);
  const [message, setMessage] = useState('');
  const channelKey = channels.join(',');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/brands')
      .then((r) => r.json() as Promise<{ brands?: Brand[] }>)
      .then((d) => {
        if (!cancelled) setBrands(d.brands ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!draftId) {
      return;
    }
    fetch('/api/v1/drafts/' + draftId + '/brand')
      .then((r) => r.json() as Promise<{ brandId?: string | null }>)
      .then((d) => {
        if (!cancelled) setBrandId(d.brandId ?? '');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [draftId]);

  useEffect(() => {
    let cancelled = false;
    if (!draftId || !brandId) {
      return;
    }
    const list = channelKey ? channelKey.split(',') : [];
    fetch('/api/v1/brands/resolve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ draftId, channels: list }),
    })
      .then((r) => r.json() as Promise<{ resolutions?: Resolution[]; error?: { message: string } }>)
      .then((d) => {
        if (cancelled) return;
        setResolutions(d.resolutions ?? []);
        setMessage(d.error?.message ?? '');
        window.dispatchEvent(new CustomEvent(BRAND_CHANGED_EVENT, { detail: { draftId, brandId, resolutions: (d.resolutions ?? []).map((r) => ({ ...r, brand: (d as { brand?: string }).brand })) } }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [draftId, brandId, channelKey]);

  const choose = async (next: string) => {
    if (!draftId || !next) return;
    const res = await fetch('/api/v1/drafts/' + draftId + '/brand', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ brandId: next }),
    });
    if (res.ok) {
      setBrandId(next);
      setMessage('');
    } else {
      const d = (await res.json()) as { error?: { message: string } };
      setMessage(d.error?.message ?? 'Could not set brand');
    }
  };

  const brand = brands.find((b) => b.id === brandId);
  return (
    <div className="draft-brand-bar" data-draft-brand-bar="true" data-draft-brand={brand?.name ?? ''}>
      <label>
        Brand
        <select value={brandId} onChange={(e) => void choose(e.target.value)} disabled={!draftId} data-draft-brand-select="true" aria-label="Brand for this draft">
          <option value="">{draftId ? 'Choose a brand (required)' : 'Save the draft to choose a brand'}</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name} {b.handle}</option>
          ))}
        </select>
      </label>
      {draftId && !brandId && <small className="draft-brand-required" data-draft-brand-required="true">Brand required before publishing.</small>}
      {brand && (
        <ul className="draft-brand-routes" data-draft-brand-routes="true">
          {resolutions.map((r) => (
            <li key={r.channel} data-draft-brand-route={r.channel} data-resolved={r.resolved ? 'true' : 'false'}>
              <strong>{r.channel}</strong> {r.resolved ? r.routeText : r.reason}{r.note ? ' (' + r.note + ')' : ''}
            </li>
          ))}
        </ul>
      )}
      {message && <small role="alert">{message}</small>}
    </div>
  );
}
