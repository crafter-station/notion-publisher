#!/usr/bin/env node
/**
 * Isolated Playwright UI smoke runner.
 * Starts a local vinext dev server with every *_PUBLISH_LIVE flag stripped,
 * waits until sign-in and the session API respond, runs scripts/check-ui-smoke.mjs,
 * tears the server down, and exits with the smoke script's status.
 */
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptsDir, '..');

const HOST = '127.0.0.1';
const PORT = Number(process.env.SMOKE_PORT || 3016);
const BASE_URL = `http://${HOST}:${PORT}`;
const STARTUP_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 400;

function sleep(ms) {
  return new Promise((resolvePromise) => {
    setTimeout(resolvePromise, ms);
  });
}

function buildDryRunEnv(extra = {}) {
  const cleanEnv = { ...process.env };
  for (const key of Object.keys(cleanEnv)) {
    if (key.endsWith('_PUBLISH_LIVE')) {
      delete cleanEnv[key];
    }
  }
  return {
    ...cleanEnv,
    TEST_BASE_URL: BASE_URL,
    OPEN_PUBLISHER_TEST_URL: BASE_URL,
    PUBLISHER_TEST_BASE_URL: BASE_URL,
    ...extra,
  };
}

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
      cwd: projectDir,
      env: buildDryRunEnv(),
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
  const scriptPath = resolve(scriptsDir, 'check-ui-smoke.mjs');
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd: projectDir,
      env: buildDryRunEnv(),
      stdio: 'inherit',
    });
    child.on('error', (error) => {
      console.error('[ui-smoke] Failed to start check-ui-smoke.mjs:', error);
      resolvePromise(1);
    });
    child.on('close', (code) => {
      resolvePromise(code ?? 1);
    });
  });
}

async function main() {
  console.log(
    `[ui-smoke] Starting isolated vinext dev server at ${BASE_URL} (strict dry-run)...`,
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
    console.log(`[ui-smoke] Server ready at ${BASE_URL}. Running check-ui-smoke.mjs...\n`);
    smokeCode = await runSmoke();
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    cleanedUp = true;
    await server.stop();
  }

  if (smokeCode !== 0) {
    console.error(`[ui-smoke] check-ui-smoke.mjs exited ${smokeCode}.`);
    process.exitCode = smokeCode;
    return;
  }
  console.log('[ui-smoke] PASS - 9 routes, desktop + mobile, 30 screenshots (dark + light).');
}

main().catch((error) => {
  console.error('[ui-smoke] Fatal error:', error);
  process.exitCode = 1;
});
