#!/usr/bin/env node
// Runs the connector import journey against an isolated app, database, HOME and bridge.
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeHome, startBridge } from './local-connectors-fixture.mjs';
import { testServer, verifyIsolation } from './test-server.mjs';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptsDir, '..');
const port = Number(process.env.LOCAL_CONNECTORS_E2E_PORT || 3026);
const bridgePort = Number(process.env.LOCAL_CONNECTORS_BRIDGE_PORT || 3126);
const base = 'http://127.0.0.1:' + port;

const isolated = testServer(projectDir, base);
isolated.env.AGENT_BRIDGE_PORT = String(bridgePort);
const fixture = fakeHome();
let logs = '';
const server = spawn(
  process.execPath,
  [resolve(projectDir, 'node_modules/vinext/dist/cli.js'), 'dev', '--port', String(port), '--hostname', '127.0.0.1'],
  { cwd: isolated.cwd, env: isolated.env, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
);
server.stdout.on('data', (chunk) => (logs += chunk));
server.stderr.on('data', (chunk) => (logs += chunk));
const stopServer = (signal) => {
  if (!server.pid) return;
  try {
    process.kill(-server.pid, signal);
  } catch {
    // Already stopped.
  }
};
process.once('exit', () => stopServer('SIGKILL'));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(1));

try {
  const deadline = Date.now() + 60_000;
  for (;;) {
    if (server.exitCode !== null || Date.now() > deadline) throw new Error('App did not start\n' + logs.slice(-4000));
    const ready = await fetch(base + '/api/v1/session').catch(() => null);
    if (ready?.status === 401) break;
    await new Promise((done) => setTimeout(done, 400));
  }
  await verifyIsolation(base, isolated.env);
  const { runJourney } = await import('./check-local-connectors-e2e.mjs');
  await runJourney({
    base,
    dataDir: isolated.cwd,
    appLogs: () => logs,
    startBridge: () => startBridge({ port: bridgePort, home: fixture.home, masterKey: isolated.env.OPEN_PUBLISHER_MASTER_KEY }),
    bridgePort,
  });
} catch (error) {
  console.error(error);
  console.error(logs.slice(-3000));
  process.exitCode = 1;
} finally {
  stopServer('SIGTERM');
  fixture.remove();
}
process.exit();
