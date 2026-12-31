// Request-scoped vault overlay so setting() can stay sync.
import { AsyncLocalStorage } from 'node:async_hooks';

const vaultAls = new AsyncLocalStorage<Record<string, string>>();

export function vaultOverlay(): Record<string, string> {
  return vaultAls.getStore() ?? {};
}

export function withVault<T>(secrets: Record<string, string>, fn: () => T): T {
  return vaultAls.run(secrets, fn);
}
