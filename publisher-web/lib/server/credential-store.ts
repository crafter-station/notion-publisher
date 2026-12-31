// Encrypted credential vault in D1. Ciphertext only. Master key never stored in SQLite.
import { env } from 'cloudflare:workers';
import {
  decryptSecret,
  encryptSecret,
  parseMasterKey,
  type EncryptedSecret,
} from '../credential-crypto';
import { ApiError } from './context';

export type VaultRow = {
  workspace_id: string;
  env_var_name: string;
  ciphertext: string;
  iv: string;
  hint: string;
  updated_at: string;
};

export type VaultHint = { envVarName: string; hint: string };

export async function ensureCredentialVault(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS credential_vault (
        workspace_id text NOT NULL,
        env_var_name text NOT NULL,
        ciphertext text NOT NULL,
        iv text NOT NULL,
        hint text NOT NULL,
        updated_at text NOT NULL,
        PRIMARY KEY (workspace_id, env_var_name)
      )`,
    )
    .run();
}

export function masterKeyBytes(): Uint8Array {
  const raw = (env as unknown as Record<string, unknown>).OPEN_PUBLISHER_MASTER_KEY;
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new ApiError(
      503,
      'credential_master_missing',
      'In-app secrets need OPEN_PUBLISHER_MASTER_KEY (injected by the local app).',
    );
  }
  try {
    return parseMasterKey(raw);
  } catch {
    throw new ApiError(503, 'credential_master_invalid', 'The local master key is not 32 bytes.');
  }
}

export async function listVaultHints(db: D1Database, workspaceId: string): Promise<VaultHint[]> {
  await ensureCredentialVault(db);
  const result = await db
    .prepare('SELECT env_var_name, hint FROM credential_vault WHERE workspace_id=?')
    .bind(workspaceId)
    .all<{ env_var_name: string; hint: string }>();
  return result.results.map((row) => ({ envVarName: row.env_var_name, hint: row.hint }));
}

export async function vaultHas(db: D1Database, workspaceId: string, envVarName: string): Promise<boolean> {
  await ensureCredentialVault(db);
  const row = await db
    .prepare('SELECT env_var_name FROM credential_vault WHERE workspace_id=? AND env_var_name=?')
    .bind(workspaceId, envVarName)
    .first<{ env_var_name: string }>();
  return Boolean(row);
}

export async function readVaultSecret(
  db: D1Database,
  workspaceId: string,
  envVarName: string,
): Promise<string | undefined> {
  await ensureCredentialVault(db);
  const row = await db
    .prepare('SELECT ciphertext, iv, hint FROM credential_vault WHERE workspace_id=? AND env_var_name=?')
    .bind(workspaceId, envVarName)
    .first<EncryptedSecret & { hint: string }>();
  if (!row) return undefined;
  try {
    return await decryptSecret(row, masterKeyBytes());
  } catch {
    throw new ApiError(500, 'credential_decrypt_failed', 'Could not read the saved key. Reconnect this account.');
  }
}

export async function loadVaultSecrets(db: D1Database, workspaceId: string): Promise<Record<string, string>> {
  await ensureCredentialVault(db);
  const result = await db
    .prepare('SELECT env_var_name, ciphertext, iv, hint FROM credential_vault WHERE workspace_id=?')
    .bind(workspaceId)
    .all<VaultRow>();
  const key = masterKeyBytes();
  const out: Record<string, string> = {};
  for (const row of result.results) {
    try {
      out[row.env_var_name] = await decryptSecret(
        { iv: row.iv, ciphertext: row.ciphertext, hint: row.hint },
        key,
      );
    } catch {
      throw new ApiError(500, 'credential_decrypt_failed', 'Could not read a saved key. Reconnect the affected account.');
    }
  }
  return out;
}

export async function writeVaultSecret(
  db: D1Database,
  workspaceId: string,
  envVarName: string,
  value: string,
): Promise<VaultHint> {
  const trimmed = value.trim();
  if (!trimmed) throw new ApiError(400, 'empty_secret', 'Paste a key for ' + envVarName + '.');
  if (trimmed.length > 4000) throw new ApiError(400, 'secret_too_long', 'That key is too long.');
  await ensureCredentialVault(db);
  const sealed = await encryptSecret(trimmed, masterKeyBytes());
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO credential_vault (workspace_id, env_var_name, ciphertext, iv, hint, updated_at)
       VALUES (?,?,?,?,?,?)
       ON CONFLICT(workspace_id, env_var_name) DO UPDATE SET ciphertext=excluded.ciphertext, iv=excluded.iv, hint=excluded.hint, updated_at=excluded.updated_at`,
    )
    .bind(workspaceId, envVarName, sealed.ciphertext, sealed.iv, sealed.hint, now)
    .run();
  return { envVarName, hint: sealed.hint };
}

/**
 * Statement that adds a vault row and fails when the name is taken, for use in db.batch().
 * The hint stays empty so no part of the credential reaches an API response.
 */
export async function vaultInsertStatement(
  db: D1Database,
  workspaceId: string,
  envVarName: string,
  value: string,
): Promise<D1PreparedStatement> {
  const sealed = await encryptSecret(value.trim(), masterKeyBytes());
  return db
    .prepare('INSERT INTO credential_vault (workspace_id, env_var_name, ciphertext, iv, hint, updated_at) VALUES (?,?,?,?,?,?)')
    .bind(workspaceId, envVarName, sealed.ciphertext, sealed.iv, '', new Date().toISOString());
}

export async function deleteVaultSecrets(db: D1Database, workspaceId: string, envVarNames: string[]) {
  if (!envVarNames.length) return;
  await ensureCredentialVault(db);
  for (const name of envVarNames) {
    await db
      .prepare('DELETE FROM credential_vault WHERE workspace_id=? AND env_var_name=?')
      .bind(workspaceId, name)
      .run();
  }
}
