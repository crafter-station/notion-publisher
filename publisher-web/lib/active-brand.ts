'use client';
import { useSyncExternalStore } from 'react';

export type LibraryBrand = {
  id: string;
  name: string;
  handle: string;
  logo: string;
  timezone: string;
  routes: {
    channel: string;
    provider: string;
    providerLabel: string;
    accountLabel: string;
    routeText: string;
    connected?: boolean;
  }[];
  connectedCount?: number;
  mappedCount?: number;
  connectedAccounts?: number;
  totalAccounts?: number;
};
export type LibraryPublication = {
  id: string; draftId: string; status: string; error: string | null; due: string | null;
  updated: string; channel: string; brandId: string | null;
};
export type LibraryView = 'drafts' | 'queue' | 'posted';
type CachedBrand = Pick<LibraryBrand, 'id' | 'name' | 'handle' | 'logo'>;
type State = {
  active: string;
  cachedBrand: CachedBrand | null;
  brands: LibraryBrand[];
  assignments: Record<string, string>;
  publications: LibraryPublication[];
  extraDrafts: {
    id: string; title: string; body: string; status?: string; versions?: Record<string, string>;
    updated_at?: string; created_at?: string; channelSettings?: Record<string, string>;
  }[];
  loaded: boolean;
  error: string;
};
const KEY = 'open-publisher:active-brand';
const CACHE_KEY = 'open-publisher:active-brand-meta';
export const UNASSIGNED_BRAND = '__unassigned__';
export const BRANDS_UPDATED_EVENT = 'open-publisher:brands-updated';
export const ACTIVE_BRAND_CHANGED_EVENT = 'open-publisher:active-brand-changed';

export function notifyBrandsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(BRANDS_UPDATED_EVENT));
  }
  void refreshBrandLibrary(true);
}

const initial: State = { active: '', cachedBrand: null, brands: [], assignments: {}, publications: [], extraDrafts: [], loaded: false, error: '' };
let state = initial;
let initialized = false;
let sequence = 0;
let users = 0;
let timer: number | undefined;
const listeners = new Set<() => void>();

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}
function readStored() {
  try { return localStorage.getItem(KEY) ?? ''; } catch { return state.active; }
}
function readCachedBrand(): CachedBrand | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedBrand> | null;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.name === 'string') {
      return {
        id: parsed.id,
        name: parsed.name,
        handle: typeof parsed.handle === 'string' ? parsed.handle : '',
        logo: typeof parsed.logo === 'string' ? parsed.logo : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}
function writeCachedBrand(brand: CachedBrand | null) {
  try {
    if (brand) localStorage.setItem(CACHE_KEY, JSON.stringify(brand));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    // Keep the current brand metadata in memory.
  }
}
function ensureClientState() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  const active = readStored();
  const cached = readCachedBrand();
  state = {
    ...state,
    active,
    cachedBrand: cached && cached.id === active ? cached : null,
  };
}
export function getActiveBrand() {
  if (typeof window === 'undefined') return '';
  ensureClientState();
  return state.active;
}
export function setActiveBrand(active: string) {
  ensureClientState();
  const matched = state.brands.find((b) => b.id === active);
  const cachedBrand = matched
    ? { id: matched.id, name: matched.name, handle: matched.handle, logo: matched.logo }
    : active && state.cachedBrand?.id === active
      ? state.cachedBrand
      : null;
  try {
    if (active) localStorage.setItem(KEY, active);
    else localStorage.removeItem(KEY);
  } catch {
    // The current session still uses the selected brand.
  }
  writeCachedBrand(cachedBrand);
  emit({ active, cachedBrand });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACTIVE_BRAND_CHANGED_EVENT, { detail: { active } }));
  }
}

export async function refreshBrandLibrary(includeBrands = false) {
  ensureClientState();
  const seq = ++sequence;
  try {
    if (includeBrands || !state.brands.length) {
      const r = await fetch('/api/v1/brands');
      if (!r.ok) {
        if (r.status === 401) return;
        throw new Error('Could not load brands.');
      }
      const d = (await r.json()) as { brands?: LibraryBrand[] };
      if (seq !== sequence) return;
      const brands = [...(d.brands ?? [])].sort((a, b) => {
        const order = ['TheVeller', 'DistilledBrew', 'Crafter Station'];
        const ai = order.indexOf(a.name), bi = order.indexOf(b.name);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.name.localeCompare(b.name);
      });
      const matched = brands.find((b) => b.id === state.active);
      const cachedBrand = matched
        ? { id: matched.id, name: matched.name, handle: matched.handle, logo: matched.logo }
        : state.cachedBrand;
      if (matched) writeCachedBrand(cachedBrand);
      emit({ brands, cachedBrand });
    }
    const r = await fetch('/api/v1/brands/library');
    if (!r.ok) throw new Error('Could not load brand assignments.');
    const d = (await r.json()) as { assignments: Record<string, string>; publications: LibraryPublication[]; extraDrafts: State['extraDrafts'] };
    if (seq !== sequence) return;
    const active = state.active && state.active !== UNASSIGNED_BRAND && !state.brands.some((b) => b.id === state.active)
      ? '' : state.active;
    const matched = state.brands.find((b) => b.id === active);
    const cachedBrand = matched
      ? { id: matched.id, name: matched.name, handle: matched.handle, logo: matched.logo }
      : null;
    writeCachedBrand(cachedBrand);
    emit({ extraDrafts: d.extraDrafts ?? [], assignments: d.assignments, publications: d.publications, loaded: true, error: '', active, cachedBrand });
  } catch (e) {
    if (seq === sequence) emit({ error: e instanceof Error ? e.message : 'Could not load brands.' });
  }
}

function onStorage(e: StorageEvent) {
  if (e.key === KEY || e.key === CACHE_KEY || e.key === null) {
    const active = readStored();
    const cached = readCachedBrand();
    emit({ active, cachedBrand: cached && cached.id === active ? cached : null });
  }
}
function onRefresh() { void refreshBrandLibrary(); }
function onFocus() { void refreshBrandLibrary(true); }

function subscribe(listener: () => void) {
  listeners.add(listener);
  ensureClientState();
  users++;
  if (users === 1) {
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    window.addEventListener('open-publisher:publications-changed', onRefresh);
    window.addEventListener(BRANDS_UPDATED_EVENT, onFocus);
    window.addEventListener('op-provider-accounts', onFocus);
    timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshBrandLibrary();
    }, 30000);
    void refreshBrandLibrary(true);
  }
  return () => {
    listeners.delete(listener);
    users--;
    if (users === 0) {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('open-publisher:publications-changed', onRefresh);
      window.removeEventListener(BRANDS_UPDATED_EVENT, onFocus);
      window.removeEventListener('op-provider-accounts', onFocus);
      window.clearInterval(timer);
    }
  };
}
const subscribeStore = subscribe;

function getClientSnapshot() {
  ensureClientState();
  return state;
}

export function useBrandLibrary() {
  return useSyncExternalStore(subscribeStore, getClientSnapshot, () => initial);
}

export function matchesBrand(active: string, draftId: string | null | undefined, assignments: Record<string, string>) {
  if (!active) return true;
  const brand = draftId ? assignments[draftId] : undefined;
  if (active === UNASSIGNED_BRAND) return !brand;
  return brand === active;
}

export function publicationMatchesBrand(active: string, p: Pick<LibraryPublication, 'draftId' | 'brandId'>, assignments: Record<string, string>) {
  if (!active) return true;
  if (p.brandId) return p.brandId === active;
  return matchesBrand(active, p.draftId, assignments);
}

export function draftLibraryView(publications: LibraryPublication[]): LibraryView {
  if (publications.some((p) => p.status === 'scheduled' || p.status === 'sending')) return 'queue';
  if (publications.some((p) => p.status === 'sent')) return 'posted';
  return 'drafts';
}

export function useBrandFilter() {
  const library = useBrandLibrary();
  return {
    library,
    draft: (id: string | null | undefined) => matchesBrand(library.active, id, library.assignments),
  };
}
