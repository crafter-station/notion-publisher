#!/usr/bin/env node
/**
 * Unified Slice 8-27 dry-run verification runner for publisher-web.
 * Starts an isolated local vinext dev server, waits for readiness, executes
 * each verification script in dry-run mode, prints a PASS/FAIL summary,
 * tears down the server cleanly on exit or error, and exits non-zero on failure.
 */
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptsDir, '..');

const HOST = '127.0.0.1';
const PORT = Number(process.env.VERIFICATION_PORT || 3018);
const BASE_URL = `http://${HOST}:${PORT}`;
const STARTUP_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 400;

const CHECKS = [
  'check-delivery.mjs',
  'check-buffer-metricool-adapters.mjs',
  'check-buffer-metricool-e2e.mjs',
  'check-zernio-adapter.mjs',
  'check-publications.mjs',
  'check-calendar-and-stagger.mjs',
  'check-copy-adapter-and-presets.mjs',
  'check-analytics.mjs',
  'check-native-adapters.mjs',
  'check-native-linkedin-threads.mjs',
  'check-native-composer-options.mjs',
  'check-queue-dry-run-status-copy.mjs',
  'check-no-dryrun-ui.mjs',
  'check-notion-bridge.mjs',
  'check-postiz-and-notion-bridge.mjs',
  'check-snippets-utm-plug.mjs',
  'check-safety-and-slots.mjs',
  'check-connector-probe.mjs',
  'check-go-live-readiness.mjs',
  'check-demo-seed.mjs',
  'check-handoff-export.mjs',
  'check-mcp.mjs',
  'check-mcp-http.mjs',
  'check-evergreen-and-windows.mjs',
  'check-reviews-and-roles.mjs',
  'check-slices-18-21-coverage.mjs',
  'check-media-library-and-campaigns.mjs',
  'check-dedup-and-fallback.mjs',
  'check-media-dimensions.mjs',
  'check-team-mcp.mjs',
  'check-media-variant-plan.mjs',
  'check-all-50-channels-dry-run.mjs',
  'check-brand-logos.mjs',
  'check-channel-order.mjs',
  'check-connect-status.mjs',
  'check-byo-mcp-and-cli.mjs',
  'check-feed-source.mjs',
  'check-ai-draft.mjs',
  'check-ai-actions.mjs',
  'check-agent-cli.mjs',
  'check-agent-cli-unit.mjs',
  'check-local-connector-bridge.mjs',
  'check-local-connector-channels.mjs',
  'check-agents-page.mjs',
  'check-provider-instances-brands.mjs',
  'check-brands-two-typefully.mjs',
  'check-onboarding.mjs',
  'check-destination-route-unit.mjs',
  'check-channel-sync-unit.mjs',
  'check-channel-accounts-unit.mjs',
  'check-channel-accounts-e2e.mjs',
  'check-orchestration-router.mjs',
  'check-credential-vault.mjs',
  'check-provider-connect.mjs',
  'check-provider-connect-e2e.mjs',
  'check-orchestration-quota.mjs',
  'check-default-provider-route.mjs',
  'check-draft-batch-selection.mjs',
  'check-formats-matrix.mjs',
  'check-provider-capabilities.mjs',
  'check-channel-override.mjs',
  'check-draft-limit-validation.mjs',
  'check-channel-capabilities.mjs',
  'check-publishing-routes.mjs',
  'check-channels-integrations-e2e.mjs',
  'check-validate-post.mjs',
  'check-draft-media-validation.mjs',
  'check-composer-validation-badges.mjs',
  'check-format-display.mjs',
  'check-consensus-limits.mjs',
  'check-formats-consensus-badges.mjs',
  'check-provider-dry-run.mjs',
  'check-event-fanout.mjs',
  'check-restream-preview.mjs',
  'check-platform-text.mjs',
  'check-priority-bugs-unit.mjs',
  'check-issue-159-e2e.mjs',
];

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
        // Confirm D1 / API layer responds cleanly before running checks.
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

function runCheck(scriptName) {
  const scriptPath = resolve(scriptsDir, scriptName);
  const startedAt = Date.now();

  return new Promise((resolvePromise) => {
    let stdout = '';
    let stderr = '';

    const child = spawn(process.execPath, ['--import', 'tsx', scriptPath], {
      cwd: projectDir,
      env: isolated.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (error) => {
      resolvePromise({
        scriptName,
        ok: false,
        code: 1,
        durationMs: Date.now() - startedAt,
        stdout: stdout.trim(),
        stderr: `${stderr}\n${error.message}`.trim(),
      });
    });

    child.on('close', (code) => {
      resolvePromise({
        scriptName,
        ok: code === 0,
        code: code ?? 1,
        durationMs: Date.now() - startedAt,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      });
    });
  });
}

async function main() {
  console.log(
    `[verify-suite] Starting isolated vinext dev server at ${BASE_URL} (mock transport)...`,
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

  const results = [];

  try {
    await waitForServerReady(server);
    await verifyIsolation(BASE_URL,isolated.env);
    console.log(
      `[verify-suite] Server ready at ${BASE_URL}. Running ${CHECKS.length} Slice 8-27 checks...\n`,
    );

    for (const scriptName of CHECKS) {
      const result = await runCheck(scriptName);
      results.push(result);
      const statusLabel = result.ok ? 'PASS' : 'FAIL';
      const seconds = (result.durationMs / 1000).toFixed(2);
      console.log(`[${statusLabel}] ${scriptName} (${seconds}s)`);
      if (result.stdout) {
        const lastLine = result.stdout.split('\n').at(-1);
        if (lastLine) console.log(`       ${lastLine}`);
      }
      if (!result.ok) {
        if (result.stderr) {
          console.error(`       stderr:\n${result.stderr}`);
        } else if (result.stdout) {
          console.error(`       stdout:\n${result.stdout}`);
        }
      }
    }
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    cleanedUp = true;
    await server.stop();
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  const totalMs = results.reduce((sum, r) => sum + r.durationMs, 0);

  console.log('\n=== Open Publisher Verification Summary (Slices 8-27) ===');
  for (const r of results) {
    console.log(
      `  ${r.ok ? 'PASS' : 'FAIL'}  ${r.scriptName.padEnd(38)} ${(r.durationMs / 1000).toFixed(2)}s`,
    );
  }
  console.log(
    `\nResult: ${passed}/${CHECKS.length} passed, ${failed} failed (${(totalMs / 1000).toFixed(2)}s total).`,
  );

  if (failed > 0 || passed !== CHECKS.length) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('[verify-suite] Fatal error:', error);
  process.exitCode = 1;
});
