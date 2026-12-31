'use client';

// Brand selector for a draft plus the resolved route per destination.
// Resolution: draft -> brand -> network -> provider instance -> provider.
import { useEffect, useState } from 'react';
import { BRANDS_UPDATED_EVENT, refreshBrandLibrary } from '../lib/active-brand';
import type { BrandRouteContext, BrandRouteResolution } from '../lib/destination-route';

type BrandRoute = { instanceId?: string; provider?: string; channel: string; providerLabel: string; accountLabel: string; envVarName: string; note: string; routeText: string };
type Brand = { id: string; name: string; handle: string; timezone: string; routes: BrandRoute[] };
type Resolution = BrandRouteResolution & { note?: string };

export const BRAND_CHANGED_EVENT = 'open-publisher:brand-changed';

type BrandEventDetail = { draftId: string | null; brandId?: string; brand?: string; handle?: string; complete?: boolean; resolutions: Resolution[] };
let latestBrandEvent: BrandEventDetail | null = null;

function publishBrandEvent(detail: BrandEventDetail) {
  latestBrandEvent = detail;
  if (detail.brandId) {
    const resolutions: Record<string, BrandRouteResolution> = {};
    for (const r of detail.resolutions) resolutions[r.channel] = r;
    latestBrandContext = {
      draftId: detail.draftId,
      brandId: detail.brandId,
      brand: detail.brand || detail.resolutions.find((r) => r.brand)?.brand || 'this brand',
      handle: detail.handle,
      complete: detail.complete,
      resolutions,
    };
  } else {
    latestBrandContext = null;
  }
  window.dispatchEvent(new CustomEvent(BRAND_CHANGED_EVENT, { detail }));
}

let latestBrandContext: BrandRouteContext | null = null;

/** Lets a destination picker that mounts after the brand bar recover the latest route resolution. */
export function subscribeBrandContext(listener: () => void) {
  window.addEventListener(BRAND_CHANGED_EVENT, listener);
  return () => window.removeEventListener(BRAND_CHANGED_EVENT, listener);
}

export function getLatestBrandContext(): BrandRouteContext | null {
  return latestBrandContext;
}

export function getServerBrandContext(): BrandRouteContext | null {
  return null;
}
export function DraftBrandBar({ draftId, channels, pendingBrand = '', onPendingBrand, disabled = false }: {
  draftId: string | null;
  channels: string[];
  pendingBrand?: string;
  onPendingBrand?: (id: string) => void;
  disabled?: boolean;
}) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [brandId, setBrandId] = useState<string>('');
  const [resolutions, setResolutions] = useState<Resolution[]>([]);
  const [message, setMessage] = useState('');
  const channelKey = channels.join(',');
  const selectedBrandId = draftId ? brandId : pendingBrand;

  useEffect(() => {
    let cancelled = false;
    const loadBrands = () => {
      fetch('/api/v1/brands')
        .then((r) => r.json() as Promise<{ brands?: Brand[] }>)
        .then((d) => {
          if (!cancelled) setBrands(d.brands ?? []);
        })
        .catch(() => undefined);
    };
    loadBrands();
    window.addEventListener(BRANDS_UPDATED_EVENT, loadBrands);
    return () => {
      cancelled = true;
      window.removeEventListener(BRANDS_UPDATED_EVENT, loadBrands);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!draftId) {
      queueMicrotask(() => { if (!cancelled) setBrandId(''); });
      return () => { cancelled = true; };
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
      publishBrandEvent({ draftId, resolutions: [] });
      return;
    }
    const list = channelKey ? channelKey.split(',') : [];
    // Do not show the previous brand's route while a different brand is resolving.
    if (latestBrandEvent?.draftId !== draftId || latestBrandEvent?.brandId !== brandId) {
      const name = 'this brand';
      publishBrandEvent({ draftId, brandId, brand: name, resolutions: [] });
    }
    fetch('/api/v1/brands/resolve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ draftId, channels: list }),
    })
      .then((r) => r.json() as Promise<{ brand?: string; handle?: string; resolutions?: Resolution[]; error?: { message: string } }>)
      .then((d) => {
        if (cancelled) return;
        const resolutions = (d.resolutions ?? []).map((r) => ({ ...r, brand: d.brand }));
        setResolutions(d.resolutions ?? []);
        setMessage(d.error?.message ?? '');
        publishBrandEvent({
          draftId,
          brandId,
          brand: d.brand,
          handle: d.handle,
          complete: Boolean(d.brand),
          resolutions: d.error
            ? list.map((channel) => ({ channel, resolved: false, brand: d.brand, reason: d.error?.message }))
            : resolutions,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setResolutions([]);
        publishBrandEvent({
          draftId,
          brandId,
          resolutions: list.map((channel) => ({ channel, resolved: false, reason: 'Could not resolve the brand route.' })),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [draftId, brandId, channelKey]);

  useEffect(() => {
    if (draftId) return;
    const pending = brands.find((b) => b.id === pendingBrand);
    if (!pending) {
      publishBrandEvent({ draftId: null, resolutions: [] });
      return;
    }
    const list = channelKey ? channelKey.split(',') : [];
    const preview: Resolution[] = list.map((channel) => {
      const route = pending.routes.find((r) => r.channel === channel);
      const elsewhere = route && brands.some((b) => b.id !== pending.id && b.routes.some((r) => r.instanceId && r.instanceId === route.instanceId));
      if (!route) return { channel, resolved: false, brand: pending.name, reason: pending.name + ' has no account mapped for ' + channel + '. Manual handoff.' };
      if (elsewhere) return { channel, resolved: false, blocked: true, brand: pending.name, reason: "Guard: this route points to another brand's account." };
      return { channel, resolved: true, brand: pending.name, provider: route.provider, providerLabel: route.providerLabel, routeText: route.routeText };
    });
    publishBrandEvent({ draftId: null, brandId: pending.id, brand: pending.name, handle: pending.handle, complete: true, resolutions: preview });
    queueMicrotask(() => setResolutions(preview));
  }, [draftId, pendingBrand, brands, channelKey]);

  const choose = async (next: string) => {
    if (!draftId) {
      onPendingBrand?.(next);
      return;
    }
    if (!next) return;
    const res = await fetch('/api/v1/drafts/' + draftId + '/brand', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ brandId: next }),
    });
    if (res.ok) {
      setBrandId(next);
      setMessage('');
      void refreshBrandLibrary();
    } else {
      const d = (await res.json()) as { error?: { message: string } };
      setMessage(d.error?.message ?? 'Could not set brand');
    }
  };

  const brand = brands.find((b) => b.id === selectedBrandId);
  const shownResolutions = draftId ? resolutions : listForPreview(brands, pendingBrand, channelKey);
  return (
    <div className="draft-brand-bar" data-draft-brand-bar="true" data-draft-brand={brand?.name ?? ''}>
      <label>
        Brand
        <select value={selectedBrandId} onChange={(e) => void choose(e.target.value)} disabled={disabled} data-draft-brand-select="true" aria-label="Brand for this draft">
          <option value="">Choose a brand</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name} {b.handle}</option>
          ))}
        </select>
      </label>
      {brand && (
        <details className="uc-brand-routes"><summary>Brand routes</summary>
        <ul className="draft-brand-routes" data-draft-brand-routes="true">
          {shownResolutions.map((r) => (
            <li key={r.channel} data-draft-brand-route={r.channel} data-resolved={r.resolved ? 'true' : 'false'}>
              <strong>{r.channel}</strong> {r.resolved ? r.routeText : r.reason}{r.note ? ' (' + r.note + ')' : ''}
            </li>
          ))}
        </ul>
        </details>
      )}
      {message && <small role="alert">{message}</small>}
    </div>
  );
}

function listForPreview(brands: Brand[], id: string, channelKey: string): Resolution[] {
  const brand = brands.find((b) => b.id === id);
  if (!brand || !channelKey) return [];
  return channelKey.split(',').map((channel) => {
    const route = brand.routes.find((r) => r.channel === channel);
    return route
      ? { channel, resolved: true, routeText: route.routeText, note: route.note }
      : { channel, resolved: false, reason: brand.name + ' has no account mapped for ' + channel + '. Manual handoff.' };
  });
}
