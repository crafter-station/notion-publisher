// AES-GCM helpers for in-app provider secrets.
// Worker-safe (Web Crypto). Never log plaintext. Ciphertext is not a secret hint.

export type EncryptedSecret = {
  iv: string;
  ciphertext: string;
  hint: string;
};

const IV_BYTES = 12;
const KEY_BYTES = 32;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function secretHint(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.length <= 4 ? trimmed : trimmed.slice(-4);
}

export function parseMasterKey(raw: string): Uint8Array {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const bytes = new Uint8Array(KEY_BYTES);
    for (let i = 0; i < KEY_BYTES; i++) bytes[i] = parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
    return bytes;
  }
  try {
    const bytes = base64ToBytes(trimmed);
    if (bytes.byteLength === KEY_BYTES) return bytes;
  } catch {
    // Fall through to the explicit error.
  }
  throw new Error('Master key must be 32 bytes as 64 hex characters or base64.');
}

export function generateMasterKeyBytes(): Uint8Array {
  const bytes = new Uint8Array(KEY_BYTES);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function masterKeyToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function cryptoKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', asBufferSource(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptSecret(plaintext: string, masterKey: Uint8Array): Promise<EncryptedSecret> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encoded = new TextEncoder().encode(plaintext);
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(masterKey), encoded);
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(sealed)),
    hint: secretHint(plaintext),
  };
}

function asBufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(bytes);
}

export async function decryptSecret(record: EncryptedSecret, masterKey: Uint8Array): Promise<string> {
  const iv = asBufferSource(base64ToBytes(record.iv));
  const data = asBufferSource(base64ToBytes(record.ciphertext));
  const opened = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await cryptoKey(masterKey), data);
  return new TextDecoder().decode(opened);
}

export function vaultLooksPlaintext(serialized: string, secret: string): boolean {
  if (!secret.trim()) return false;
  return serialized.includes(secret);
}
