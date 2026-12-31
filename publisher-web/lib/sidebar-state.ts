'use client';

export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'open-publisher:sidebar-collapsed';
export const OPEN_PUBLISHER_TOGGLE_SIDEBAR_EVENT = 'open-publisher:toggle-sidebar';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

let initialized = false;
let collapsedState = false;
const listeners = new Set<() => void>();

export function readSidebarCollapsed(storage?: StorageLike | null): boolean {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return false;
  try {
    return target.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(
  collapsed: boolean,
  storage?: StorageLike | null,
): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return;
  try {
    if (collapsed) target.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, '1');
    else target.removeItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
  } catch {
    // Keep the current state in memory when storage is unavailable.
  }
}

export function syncSidebarDomAttribute(collapsed: boolean): void {
  if (typeof document === 'undefined') return;
  if (collapsed) {
    document.documentElement.dataset.sidebarCollapsed = 'true';
  } else {
    delete document.documentElement.dataset.sidebarCollapsed;
  }
}

function ensureInitialized(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  collapsedState = readSidebarCollapsed();
}

function emit(): void {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent): void {
  if (event.key === SIDEBAR_COLLAPSED_STORAGE_KEY || event.key === null) {
    collapsedState = readSidebarCollapsed();
    syncSidebarDomAttribute(collapsedState);
    emit();
  }
}

export function subscribeSidebarCollapsed(listener: () => void): () => void {
  ensureInitialized();
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function getSidebarCollapsedSnapshot(): boolean {
  ensureInitialized();
  return collapsedState;
}

export function getSidebarCollapsedServerSnapshot(): boolean {
  return false;
}

export function setSidebarCollapsed(collapsed: boolean): void {
  initialized = true;
  collapsedState = collapsed;
  writeSidebarCollapsed(collapsed);
  syncSidebarDomAttribute(collapsed);
  emit();
}

export function toggleSidebarCollapsed(): boolean {
  ensureInitialized();
  const next = !collapsedState;
  setSidebarCollapsed(next);
  return next;
}
