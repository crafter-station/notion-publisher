#!/usr/bin/env node
/**
 * Isolated Playwright runner for Issue #132 (Automatic first-run onboarding & brand switcher).
 * Starts an isolated vinext dev server on a temporary directory (os.tmpdir()),
 * runs scripts/check-onboarding-brand-switcher-e2e.mjs, and tears down cleanly.
 */
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { testServer, verifyIsolation } from './test-server.mjs';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptsDir, '..');

const HOST = '127.0.0.1';
const PORT = Number(process.env.ONBOARDING_E2E_PORT || 3022);
const BASE_URL = `http://${HOST}:${PORT}`;
const STARTUP_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 400;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const isolated = testServer(projectDir, BASE_URL);

function startDevServer() {
  const vinextCli = resolve(projectDir, 'node_modules/vinext/dist/cli.js');
  const logs = [];
  const appendLog = (chunk) => {
    logs.push(chunk.toString('utf8'));
    if (logs.length > 80) logs.shift();
  };
  const child = spawn(
    process.execPath,
    [vinextCli, 'dev', '--port', String(PORT), '--hostname', HOST],
    {
      cwd: isolated.cwd,
      env: isolated.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    },
  );
  child.stdout?.on('data', appendLog);
  child.stderr?.on('data', appendLog);
  let exited = false;
  let exitCode = null;
  child.on('exit', (code) => {
    exited = true;
    exitCode = code;
  });
  async function stop() {
    if (exited || child.killed) return;
    const pid = child.pid;
    if (!pid) return;
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try { child.kill('SIGTERM'); } catch {}
    }
    const deadline = Date.now() + 5000;
    while (!exited && Date.now() < deadline) await sleep(100);
    if (!exited) {
      try { process.kill(-pid, 'SIGKILL'); } catch {
        try { child.kill('SIGKILL'); } catch {}
      }
    }
  }
  return {
    child,
    stop,
    hasExited: () => exited,
    getExitCode: () => exitCode,
    getRecentLogs: () => logs.join('').trim(),
  };
}

async function waitForServerReady(server) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  let lastError = 'server did not respond';
  while (Date.now() < deadline) {
    if (server.hasExited()) {
      throw new Error(`vinext dev exited early (code=${String(server.getExitCode())})\n${server.getRecentLogs()}`);
    }
    try {
      const res = await fetch(`${BASE_URL}/signin-with-chatgpt?return_to=/`, { redirect: 'manual' });
      if (res.status >= 200 && res.status < 400 && res.headers.get('set-cookie')) {
        const probe = await fetch(`${BASE_URL}/api/v1/session`, { redirect: 'manual' });
        if (probe.status === 200 || probe.status === 401) return;
        lastError = `session probe returned HTTP ${probe.status}`;
      } else {
        lastError = `auth probe returned HTTP ${res.status}`;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`Timed out waiting for ${BASE_URL} (${lastError})\n${server.getRecentLogs()}`);
}

const server = startDevServer();
let cleanedUp = false;
const cleanupSync = () => {
  if (cleanedUp) return;
  cleanedUp = true;
  const pid = server.child.pid;
  if (pid && !server.hasExited()) {
    try { process.kill(-pid, 'SIGTERM'); } catch {}
  }
};
process.once('SIGINT', () => { cleanupSync(); process.exit(130); });
process.once('SIGTERM', () => { cleanupSync(); process.exit(143); });
process.once('exit', cleanupSync);

try {
  await waitForServerReady(server);
  await verifyIsolation(BASE_URL, isolated.env);
  const code = await new Promise((resolvePromise) => {
    const child = spawn(
      process.execPath,
      [resolve(scriptsDir, 'check-onboarding-brand-switcher-e2e.mjs')],
      { cwd: projectDir, env: isolated.env, stdio: 'inherit' },
    );
    child.on('error', () => resolvePromise(1));
    child.on('close', (c) => resolvePromise(c ?? 1));
  });
  if (code !== 0) process.exitCode = code;
} finally {
  cleanedUp = true;
  await server.stop();
}
