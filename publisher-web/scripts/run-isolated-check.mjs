#!/usr/bin/env node
/**
 * Runs one browser check against an isolated test server (copied sources,
 * temporary database, mock transport), then stops the server.
 * Usage: node scripts/run-isolated-check.mjs check-composer-synced-tabs-e2e.mjs
 * Port: CHECK_PORT (default 3099).
 */
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptsDir, '..');

const HOST = '127.0.0.1';
const PORT = Number(process.env.CHECK_PORT || 3099);
const CHECK = process.argv[2];
if (!CHECK || !/^check-[\w-]+\.mjs$/.test(CHECK)) throw new Error('Pass a scripts/check-*.mjs file name.');
const BASE_URL = `http://${HOST}:${PORT}`;
const STARTUP_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 400;

function sleep(ms) {
  return new Promise((resolvePromise) => {
    setTimeout(resolvePromise, ms);
  });
}

import { testServer, verifyIsolation } from './test-server.mjs';
const isolated = testServer(projectDir, BASE_URL);

function startDevServer() {
  const vinextCli = resolve(projectDir, 'node_modules/vinext/dist/cli.js');
  const logs = [];
  const appendLog = (chunk) => {
    const text = chunk.toString('utf8');
    logs.push(text);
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
      try {
        child.kill('SIGTERM');
      } catch {
        // Process already exited.
      }
    }
    const deadline = Date.now() + 5000;
    while (!exited && Date.now() < deadline) {
      await sleep(100);
    }
    if (!exited) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        try {
          child.kill('SIGKILL');
        } catch {
          // Process already exited.
        }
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
      throw new Error(
        `vinext dev exited early (code=${String(server.getExitCode())})\n${server.getRecentLogs()}`,
      );
    }
    try {
      const res = await fetch(`${BASE_URL}/signin-with-chatgpt?return_to=/`, {
        redirect: 'manual',
      });
      if (res.status >= 200 && res.status < 400 && res.headers.get('set-cookie')) {
        const probe = await fetch(`${BASE_URL}/api/v1/session`, {
          redirect: 'manual',
        });
        if (probe.status === 200 || probe.status === 401) {
          return;
        }
        lastError = `session probe returned HTTP ${probe.status}`;
      } else {
        lastError = `auth probe returned HTTP ${res.status}`;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(
    `Timed out waiting for ${BASE_URL} (${lastError})\n${server.getRecentLogs()}`,
  );
}

function runSmoke() {
  const scriptPath = resolve(scriptsDir, CHECK);
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd: projectDir,
      // CHECK_SCREENS_DIR keeps screenshots after the temporary test directory is removed.
      env: { ...isolated.env, ...(process.env.CHECK_SCREENS_DIR ? { CHECK_SCREENS_DIR: process.env.CHECK_SCREENS_DIR } : {}) },
      stdio: 'inherit',
    });
    child.on('error', (error) => {
      console.error('[check] Failed to start ' + CHECK + ':', error);
      resolvePromise(1);
    });
    child.on('close', (code) => {
      resolvePromise(code ?? 1);
    });
  });
}

async function main() {
  console.log(
    `[check] Starting isolated vinext dev server at ${BASE_URL} (mock transport)...`,
  );
  const server = startDevServer();

  let cleanedUp = false;
  const cleanupSync = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    const pid = server.child.pid;
    if (pid && !server.hasExited()) {
      try {
        process.kill(-pid, 'SIGTERM');
      } catch {
        // Ignore if already terminated.
      }
    }
  };

  const onSignal = (signal) => {
    cleanupSync();
    process.exit(signal === 'SIGINT' ? 130 : 143);
  };

  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  process.once('exit', cleanupSync);

  let smokeCode = 1;
  try {
    await waitForServerReady(server);
    await verifyIsolation(BASE_URL,isolated.env);
    console.log(`[check] Server ready at ${BASE_URL}. Running ${CHECK}...\n`);
    smokeCode = await runSmoke();
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    cleanedUp = true;
    await server.stop();
  }

  if (smokeCode !== 0) {
    console.error(`[check] ${CHECK} exited ${smokeCode}.`);
    process.exitCode = smokeCode;
    return;
  }
  console.log(`[check] PASS ${CHECK}`);
}

main().catch((error) => {
  console.error('[check] Fatal error:', error);
  process.exitCode = 1;
});
