// Encrypts credentials handed from the local bridge to the app.
// Both processes hold the vault master key, so other local software that calls the
// bridge receives ciphertext it cannot open.
import { decryptSecret, encryptSecret } from './credential-crypto';

export type SealedPayload = { iv: string; ciphertext: string };
export type BridgeSecretPayload = {
  nonce: string;
  detectionId: string;
  credentials: Record<string, string>;
};

// A separate key keeps bridge messages and vault rows from being interchangeable.
async function bridgeKey(masterKey: Uint8Array): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', new Uint8Array(masterKey), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(0),
      info: new TextEncoder().encode('open-publisher/local-bridge/v1'),
    },
    base,
    256,
  );
  return new Uint8Array(bits);
}

export async function sealBridgePayload(payload: BridgeSecretPayload, masterKey: Uint8Array): Promise<SealedPayload> {
  // encryptSecret also returns the last characters as a hint. Drop it.
  const { iv, ciphertext } = await encryptSecret(JSON.stringify(payload), await bridgeKey(masterKey));
  return { iv, ciphertext };
}

/** Throws when the key differs, the message was altered, or it answers another request. */
export async function openBridgePayload(
  sealed: SealedPayload,
  masterKey: Uint8Array,
  expected: { nonce: string; detectionId: string },
): Promise<Record<string, string>> {
  const text = await decryptSecret({ ...sealed, hint: '' }, await bridgeKey(masterKey));
  const payload = JSON.parse(text) as BridgeSecretPayload;
  if (payload.nonce !== expected.nonce || payload.detectionId !== expected.detectionId)
    throw new Error('Bridge payload mismatch');
  return payload.credentials;
}
