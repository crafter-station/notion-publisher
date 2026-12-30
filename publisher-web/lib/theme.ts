export type AppTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'op-theme';

export function getAppTheme(): AppTheme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function toggleAppTheme(): AppTheme {
  const root = document.documentElement;
  const next: AppTheme = root.dataset.theme === 'light' ? 'dark' : 'light';
  root.dataset.theme = next;
  root.classList.toggle('dark', next === 'dark');
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // The theme still works when storage is unavailable.
  }
  return next;
}
