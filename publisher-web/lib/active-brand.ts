'use client';
import { useSyncExternalStore } from 'react';

export type LibraryBrandRoute = {
  channel: string;
  instanceId?: string;
  provider: string;
  providerLabel: string;
  accountLabel: string;
  envVarName?: string;
  note?: string;
  routeText: string;
};

export type LibraryBrand = {
  id: string;
  name: string;
  handle: string;
  logo: string;
  timezone: string;
  routes: LibraryBrandRoute[];
};
export type LibraryPublication = {
  id: string; draftId: string; status: string; error: string | null; due: string | null;
  updated: string; channel: string; brandId: string | null;
};
export type LibraryView = 'drafts' | 'queue' | 'posted';
type State = {
  active: string;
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
export const UNASSIGNED_BRAND = '__unassigned__';
export const ACTIVE_BRAND_CHANGED_EVENT = 'open-publisher:active-brand-changed';

const initial: State = { active: '', brands: [], assignments: {}, publications: [], extraDrafts: [], loaded: false, error: '' };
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
export function getActiveBrand() {
  if (typeof window === 'undefined') return '';
  return state.active;
}
export function setActiveBrand(active: string) {
  try {
    if (active) localStorage.setItem(KEY, active);
    else localStorage.removeItem(KEY);
  } catch {
    // The current session still uses the selected brand.
  }
  emit({ active });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACTIVE_BRAND_CHANGED_EVENT, { detail: { active } }));
  }
}

export async function refreshBrandLibrary(includeBrands = false) {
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
      emit({ brands });
    }
    const r = await fetch('/api/v1/brands/library');
    if (!r.ok) throw new Error('Could not load brand assignments.');
    const d = (await r.json()) as { assignments: Record<string, string>; publications: LibraryPublication[]; extraDrafts: State['extraDrafts'] };
    if (seq !== sequence) return;
    const active =
      state.active &&
      state.active !== UNASSIGNED_BRAND &&
      state.brands.length > 0 &&
      !state.brands.some((b) => b.id === state.active)
        ? ''
        : state.active;
    if (active !== state.active) {
      try {
        localStorage.removeItem(KEY);
      } catch {
        // ignore storage errors
      }
    }
    emit({ extraDrafts: d.extraDrafts ?? [], assignments: d.assignments, publications: d.publications, loaded: true, error: '', active });
  } catch (e) {
    if (seq === sequence) emit({ error: e instanceof Error ? e.message : 'Could not load brands.' });
  }
}

function onStorage(e: StorageEvent) {
  if (e.key === KEY || e.key === null) {
    const active = readStored();
    emit({ active });
    window.dispatchEvent(new CustomEvent(ACTIVE_BRAND_CHANGED_EVENT, { detail: { active } }));
  }
}
function onRefresh() { void refreshBrandLibrary(); }
function onFocus() { void refreshBrandLibrary(true); }

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!initialized) {
    initialized = true;
    const stored = readStored();
    if (stored !== state.active) {
      state = { ...state, active: stored };
      queueMicrotask(() => {
        for (const l of listeners) l();
      });
    }
  }
  users++;
  if (users === 1) {
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    window.addEventListener('open-publisher:publications-changed', onRefresh);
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
      window.clearInterval(timer);
    }
  };
}
const subscribeStore = subscribe;

export function useBrandLibrary() {
  return useSyncExternalStore(subscribeStore, () => state, () => initial);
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
