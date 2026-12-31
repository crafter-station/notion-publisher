#!/usr/bin/env node
// Node-only master key: macOS Keychain first, then a 0600 file in the app data dir.
// Never prints the key. Used by the local test/dev harness to inject OPEN_PUBLISHER_MASTER_KEY.
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';

const SERVICE = 'openpublisher.master-key';
const ACCOUNT = 'openpublisher';

export function dataDir(override) {
  if (override) return resolve(override);
  if (process.env.OPEN_PUBLISHER_DATA_DIR) return resolve(process.env.OPEN_PUBLISHER_DATA_DIR);
  return join(homedir(), '.open-publisher');
}

export function masterKeyPath(dir) {
  return join(dataDir(dir), 'credential-master.key');
}

function readKeychain() {
  if (process.platform !== 'darwin') return '';
  try {
    const value = execFileSync('security', ['find-generic-password', '-s', SERVICE, '-w'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return value.trim();
  } catch {
    return '';
  }
}

function writeKeychain(hex) {
  if (process.platform !== 'darwin') return false;
  try {
    execFileSync('security', ['add-generic-password', '-U', '-s', SERVICE, '-a', ACCOUNT, '-w', hex], {
      stdio: ['ignore', 'ignore', 'ignore'],
    });
    return true;
  } catch {
    return false;
  }
}

function readFileKey(path) {
  if (!existsSync(path)) return '';
  const mode = statSync(path).mode & 0o777;
  if (mode !== 0o600) chmodSync(path, 0o600);
  return readFileSync(path, 'utf8').trim();
}

function writeFileKey(path, hex) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, hex, { encoding: 'utf8', mode: 0o600 });
  chmodSync(path, 0o600);
}

export function loadOrCreateMasterKeyHex(options = {}) {
  const fromEnv = (process.env.OPEN_PUBLISHER_MASTER_KEY || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(fromEnv)) return fromEnv;
  const path = masterKeyPath(options.dataDir);
  const fromKeychain = options.skipKeychain ? '' : readKeychain();
  if (/^[0-9a-fA-F]{64}$/.test(fromKeychain)) {
    if (!existsSync(path)) writeFileKey(path, fromKeychain);
    return fromKeychain;
  }
  const fromFile = readFileKey(path);
  if (/^[0-9a-fA-F]{64}$/.test(fromFile)) {
    if (!options.skipKeychain) writeKeychain(fromFile);
    return fromFile;
  }
  const hex = randomBytes(32).toString('hex');
  writeFileKey(path, hex);
  if (!options.skipKeychain) writeKeychain(hex);
  return hex;
}

export function fileContainsPlaintext(path, secret) {
  if (!existsSync(path) || !secret) return false;
  return readFileSync(path, 'utf8').includes(secret);
}
