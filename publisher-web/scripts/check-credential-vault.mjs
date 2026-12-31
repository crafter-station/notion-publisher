// Unit: AES-GCM vault never keeps plaintext at rest. Node only, no provider HTTP.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encryptSecret, decryptSecret, parseMasterKey, secretHint, vaultLooksPlaintext, generateMasterKeyBytes, masterKeyToHex } from '../lib/credential-crypto.ts';
import { loadOrCreateMasterKeyHex, masterKeyPath, fileContainsPlaintext } from './credential-master-node.mjs';

const secret = 'zernio-live-secret-VALUE-9876';
const key = generateMasterKeyBytes();
const sealed = await encryptSecret(secret, key);
assert.equal(sealed.hint, '9876');
assert.equal(secretHint(secret), '9876');
assert.equal(await decryptSecret(sealed, key), secret);
assert.equal(vaultLooksPlaintext(JSON.stringify(sealed), secret), false);
assert.doesNotMatch(sealed.ciphertext, /zernio-live-secret/);
assert.doesNotMatch(sealed.iv, /zernio-live-secret/);

const dir = mkdtempSync(join(tmpdir(), 'op-vault-'));
const savedMaster = process.env.OPEN_PUBLISHER_MASTER_KEY;
delete process.env.OPEN_PUBLISHER_MASTER_KEY;
try {
  const hex = loadOrCreateMasterKeyHex({ dataDir: dir, skipKeychain: true });
  assert.match(hex, /^[0-9a-f]{64}$/);
  const path = masterKeyPath(dir);
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.equal(fileContainsPlaintext(path, secret), false);
  assert.equal(readFileSync(path, 'utf8').trim(), hex);
  assert.deepEqual(parseMasterKey(hex), parseMasterKey(hex));
  assert.equal(masterKeyToHex(parseMasterKey(hex)), hex);
} finally {
  if (savedMaster) process.env.OPEN_PUBLISHER_MASTER_KEY = savedMaster;
  else delete process.env.OPEN_PUBLISHER_MASTER_KEY;
  rmSync(dir, { recursive: true, force: true });
}
console.log('PASS credential vault: ciphertext has no plaintext, master key file is 0600');
