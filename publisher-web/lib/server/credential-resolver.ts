// Single credential resolver for every adapter.
// In-app vault first, then Worker/env bindings (CI and .dev.vars still work).
import { env } from 'cloudflare:workers';
import { loadVaultSecrets, vaultHas } from './credential-store';
import { withVault } from './credential-overlay';

export function envBinding(name: string): string {
  const value = (env as unknown as Record<string, unknown>)[name];
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

export function envConfigured(name: string): boolean {
  return Boolean(envBinding(name));
}

export async function credentialPresent(
  db: D1Database,
  workspaceId: string,
  name: string,
): Promise<boolean> {
  if (await vaultHas(db, workspaceId, name)) return true;
  return envConfigured(name);
}

export async function resolveCredential(
  db: D1Database,
  workspaceId: string,
  name: string,
): Promise<string | undefined> {
  const vault = await loadVaultSecrets(db, workspaceId);
  if (vault[name]?.trim()) return vault[name].trim();
  const bound = envBinding(name);
  return bound || undefined;
}

/** Overlay decrypted vault values onto env-style bindings. Vault wins on name clashes. */
export async function envWithCredentials(
  db: D1Database,
  workspaceId: string,
): Promise<Record<string, unknown>> {
  const vault = await loadVaultSecrets(db, workspaceId);
  return { ...(env as unknown as Record<string, unknown>), ...vault };
}

export async function optionalVault(
  db: D1Database | undefined,
  workspaceId: string,
): Promise<Record<string, string>> {
  if (!db || !workspaceId) return {};
  try {
    return await loadVaultSecrets(db, workspaceId);
  } catch {
    return {};
  }
}

export async function runWithVault<T>(
  db: D1Database | undefined,
  workspaceId: string,
  fn: () => T | Promise<T>,
): Promise<T> {
  const secrets = await optionalVault(db, workspaceId);
  return withVault(secrets, fn);
}

export function mergeCredentials(
  bindings: Record<string, unknown>,
  vault: Record<string, string>,
): Record<string, unknown> {
  return { ...bindings, ...vault };
}
