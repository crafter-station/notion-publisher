#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { testServer, verifyIsolation } from './test-server.mjs';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptsDir, '..');
const HOST = '127.0.0.1';
const PORT = Number(process.env.CAPABILITY_CHECK_PORT || 3021);
const BASE_URL = `http://${HOST}:${PORT}`;
const isolated = testServer(projectDir, BASE_URL);

const CHECKS = [
  'check-formats-matrix.mjs',
  'check-channel-capabilities.mjs',
  'check-validate-post.mjs',
  'check-draft-limit-validation.mjs',
  'check-composer-validation-badges.mjs',
  'check-consensus-limits.mjs',
  'check-formats-consensus-badges.mjs',
];

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function startDevServer() {
  const vinextCli = resolve(projectDir, 'node_modules/vinext/dist/cli.js');
  const logs = [];
  const child = spawn(
    process.execPath,
    [vinextCli, 'dev', '--port', String(PORT), '--hostname', HOST],
    { cwd: isolated.cwd, env: isolated.env, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  );
  const append = (chunk) => {
    logs.push(chunk.toString('utf8'));
    if (logs.length > 80) logs.shift();
  };
  child.stdout?.on('data', append);
  child.stderr?.on('data', append);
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
      try { child.kill('SIGTERM'); } catch { /* already gone */ }
    }
    const deadline = Date.now() + 5000;
    while (!exited && Date.now() < deadline) await sleep(100);
    if (!exited) {
      try { process.kill(-pid, 'SIGKILL'); } catch {
        try { child.kill('SIGKILL'); } catch { /* already gone */ }
      }
    }
  }
  return { child, stop, hasExited: () => exited, getExitCode: () => exitCode, getRecentLogs: () => logs.join('').trim() };
}

async function waitForServerReady(server) {
  const deadline = Date.now() + 60_000;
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
      } else lastError = `auth probe returned HTTP ${res.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await sleep(400);
  }
  throw new Error(`Timed out waiting for ${BASE_URL} (${lastError})\n${server.getRecentLogs()}`);
}

function runCheck(scriptName) {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [resolve(scriptsDir, scriptName)], {
      cwd: projectDir,
      env: isolated.env,
      stdio: 'inherit',
    });
    child.on('close', (code) => resolvePromise(code ?? 1));
    child.on('error', () => resolvePromise(1));
  });
}

const server = startDevServer();
try {
  await waitForServerReady(server);
  await verifyIsolation(BASE_URL, isolated.env);
  for (const script of CHECKS) {
    console.log('\n[capability-map] ' + script);
    const code = await runCheck(script);
    if (code !== 0) process.exit(code);
  }
  console.log('\n[capability-map] PASS');
} finally {
  await server.stop();
}
