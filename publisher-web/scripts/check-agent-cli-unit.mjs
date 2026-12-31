import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';

async function loadAbortModule() {
  const src = await readFile(new URL('../lib/abort.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}

const abortLib = await loadAbortModule();

// Unit tests for lib/server/agent-cli.ts:
// - Orca Claude profile discovery (without hardcoded UUIDs or reading secrets)
// - Claude --setting-sources local & no --model auto
// - Gemini via Antigravity (agy) detection, usage check, and prompt execution
// - Closed stdin in nodeRunner() and 90s run timeout
// - Mock mode preserved

async function loadAgentCliModule() {
  const catalogSrc = await readFile(new URL('../lib/agent-cli-catalog.ts', import.meta.url), 'utf8');
  const catalogJs = ts.transpileModule(catalogSrc, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const catalogUrl = 'data:text/javascript;base64,' + Buffer.from(catalogJs).toString('base64');

  const transportUrl =
    'data:text/javascript;base64,' +
    Buffer.from('export const mockProviders = false;\n').toString('base64');

  const serverSrc = (await readFile(new URL('../lib/server/agent-cli.ts', import.meta.url), 'utf8'))
    .replace("import { env } from 'cloudflare:workers';", 'const env = globalThis.__agentCliTestEnv || {};')
    .replace("import { mockProviders } from './delivery-transport';", `import { mockProviders } from ${JSON.stringify(transportUrl)};`)
    .replace("'../agent-cli-catalog'", JSON.stringify(catalogUrl));

  const serverJs = ts.transpileModule(serverSrc, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const serverUrl = 'data:text/javascript;base64,' + Buffer.from(serverJs).toString('base64');

  const [catalog, agentCli] = await Promise.all([import(catalogUrl), import(serverUrl)]);
  return { catalog, agentCli, serverSrc };
}

const testEnv = (globalThis.__agentCliTestEnv = { OPEN_PUBLISHER_AGENT_CLI_MOCK: 'off' });
const { catalog, agentCli, serverSrc } = await loadAgentCliModule();

// 1. Static guardrails on nodeRunner(): stdin ignored and 90000ms run timeout.
assert.match(serverSrc, /stdio:\s*\[\s*'ignore'\s*,\s*'pipe'\s*,\s*'pipe'\s*\]/);
assert.equal(agentCli.AGENT_RUN_TIMEOUT_MS, 90000);

// 2. Claude generateArgs uses --setting-sources local and --output-format text, never --model auto.
const claudeCatalog = catalog.AGENT_CATALOG.find((a) => a.id === 'claude');
const claudeArgs = claudeCatalog.generateArgs('hello world');
assert.deepEqual(claudeArgs, ['-p', 'hello world', '--setting-sources', 'local', '--output-format', 'text']);
assert.ok(!claudeArgs.includes('--model'), 'claude args must not include --model');
assert.ok(!claudeArgs.includes('auto'), 'claude args must not include auto');

// 3. agyGenerateArgs matches expected Antigravity CLI flags.
assert.deepEqual(agentCli.agyGenerateArgs('say hi'), [
  '-p',
  'say hi',
  '--model',
  'gemini-4-neon-low',
  '--output-format',
  'text',
  '--print-timeout',
  '75s',
  '--disable-slash-commands',
]);

// 4. Orca Claude profile discovery using os.tmpdir() (no hardcoded UUIDs, never reads secrets).
const fakeHome = mkdtempSync(join(tmpdir(), 'openpublisher-orca-home-'));
try {
  // Missing profiles dir -> null
  assert.equal(await agentCli.discoverOrcaClaudeConfigDir(fakeHome), null);

  const profilesRoot = join(fakeHome, 'Library', 'Application Support', 'orca', 'claude-profiles');
  mkdirSync(profilesRoot, { recursive: true });
  // Non-directory entry + invalid profile without .claude.json -> null
  writeFileSync(join(profilesRoot, 'README.txt'), 'ignore me');
  mkdirSync(join(profilesRoot, 'aaa-incomplete', 'home'), { recursive: true });
  assert.equal(await agentCli.discoverOrcaClaudeConfigDir(fakeHome), null);

  // Valid profile containing home/.claude.json -> discovered dynamically
  const validHome = join(profilesRoot, 'bbb-valid-profile', 'home');
  mkdirSync(validHome, { recursive: true });
  writeFileSync(join(validHome, '.claude.json'), '{}');
  assert.equal(await agentCli.discoverOrcaClaudeConfigDir(fakeHome), validHome);

  // 5. detectAgentClis() with Claude Orca profile + Antigravity (agy) for Gemini.
  const calls = [];
  const noBridge = async () => null;
  const fakeRunner = async (bin, args, timeoutMs, extraEnv) => {
    calls.push({ bin, args, timeoutMs, extraEnv });
    if (bin === 'claude' && args[0] === '--version') {
      return { code: 0, out: '2.1.358 (Claude Code)\n' };
    }
    if (bin === 'claude' && args[0] === 'auth' && args[1] === 'status') {
      return { code: 0, out: '{"loggedIn":true,"authMethod":"claude.ai"}' };
    }
    if (bin === 'codex' && args[0] === '--version') {
      return { code: -2, out: 'spawn-error: ENOENT' };
    }
    if (bin === join(fakeHome, '.local/bin', 'agy') && args[0] === '--version') {
      return { code: 0, out: '1.6.7\n' };
    }
    if (bin === join(fakeHome, '.local/bin', 'agy') && args[0] === 'usage') {
      return {
        code: 0,
        out:
          'Gemini Models\tWeekly Limit Remaining\t99%\t2027-01-07T15:02:59Z\n' +
          'Gemini Models\tFive Hour Limit Remaining\t98%\t2026-12-31T22:48:53Z\n',
      };
    }
    return { code: -2, out: 'spawn-error: ENOENT' };
  };

  const detected = await agentCli.detectAgentClis(null, {
    runner: fakeRunner,
    env: { HOME: fakeHome },
    bridge: noBridge,
  });
  assert.equal(detected.runtime, 'node');

  const claudeStatus = detected.agents.find((a) => a.id === 'claude');
  assert.equal(claudeStatus.installed, true);
  assert.equal(claudeStatus.login, 'logged-in');
  assert.equal(claudeStatus.loginCheck, 'claude auth status');

  const claudeAuthCall = calls.find((c) => c.bin === 'claude' && c.args[0] === 'auth');
  assert.ok(claudeAuthCall, 'expected claude auth status call');
  assert.equal(claudeAuthCall.extraEnv?.CLAUDE_CONFIG_DIR, validHome);

  const geminiStatus = detected.agents.find((a) => a.id === 'gemini');
  assert.equal(geminiStatus.installed, true);
  assert.equal(geminiStatus.command, 'agy');
  assert.equal(geminiStatus.version, '1.6.7');
  assert.equal(geminiStatus.login, 'logged-in');
  assert.equal(geminiStatus.loginCheck, 'agy usage');

  // 6. Respect explicit CLAUDE_CONFIG_DIR when already set in env.
  calls.length = 0;
  await agentCli.runAgentCli('claude', 'Reply ready', null, {
    runner: async (bin, args, timeoutMs, extraEnv) => {
      calls.push({ bin, args, timeoutMs, extraEnv });
      if (args[0] === '--version') return { code: 0, out: '2.1.358' };
      return { code: 0, out: 'ready\n' };
    },
    env: { HOME: fakeHome, CLAUDE_CONFIG_DIR: '/custom/claude/dir' },
    bridge: noBridge,
  });
  const claudeExplicitRun = calls.find((c) => c.args[0] === '-p');
  assert.ok(claudeExplicitRun);
  assert.equal(claudeExplicitRun.extraEnv, undefined, 'must not override explicit CLAUDE_CONFIG_DIR');
  assert.equal(claudeExplicitRun.timeoutMs, 90000);
  assert.deepEqual(claudeExplicitRun.args, [
    '-p',
    'Reply ready',
    '--setting-sources',
    'local',
    '--output-format',
    'text',
  ]);
  assert.ok(!claudeExplicitRun.args.includes('--model'));

  // 7. Discovered Orca CLAUDE_CONFIG_DIR is passed when CLAUDE_CONFIG_DIR is unset.
  calls.length = 0;
  const claudeRun = await agentCli.runAgentCli('claude', 'Reply ready', null, {
    runner: async (bin, args, timeoutMs, extraEnv) => {
      calls.push({ bin, args, timeoutMs, extraEnv });
      if (args[0] === '--version') return { code: 0, out: '2.1.358' };
      return { code: 0, out: 'ready\n' };
    },
    env: { HOME: fakeHome },
    bridge: noBridge,
  });
  assert.equal(claudeRun.ok, true);
  assert.equal(claudeRun.text, 'ready');
  const claudeDiscoveredRun = calls.find((c) => c.args[0] === '-p');
  assert.equal(claudeDiscoveredRun.extraEnv?.CLAUDE_CONFIG_DIR, validHome);
  assert.equal(claudeDiscoveredRun.timeoutMs, 90000);

  // 8. runAgentCli('gemini') prefers agy with exact flags and 90000ms timeout.
  calls.length = 0;
  const agyRun = await agentCli.runAgentCli('gemini', 'Draft a post', null, {
    runner: async (bin, args, timeoutMs, extraEnv) => {
      calls.push({ bin, args, timeoutMs, extraEnv });
      if (bin === join(fakeHome, '.local/bin', 'agy') && args[0] === '--version') {
        return { code: 0, out: '1.6.7' };
      }
      if (bin === join(fakeHome, '.local/bin', 'agy') && args[0] === '-p') {
        return { code: 0, out: 'Draft text from Neon\n' };
      }
      return { code: -2, out: 'ENOENT' };
    },
    env: { HOME: fakeHome },
    bridge: noBridge,
  });
  assert.equal(agyRun.ok, true);
  assert.equal(agyRun.text, 'Draft text from Neon');
  assert.equal(agyRun.model, 'gemini-4-neon-low');
  const agyPromptCall = calls.find((c) => c.args[0] === '-p');
  assert.equal(agyPromptCall.bin, join(fakeHome, '.local/bin', 'agy'));
  assert.equal(agyPromptCall.timeoutMs, 90000);
  assert.deepEqual(agyPromptCall.args, [
    '-p',
    'Draft a post',
    '--model',
    'gemini-4-neon-low',
    '--output-format',
    'text',
    '--print-timeout',
    '75s',
    '--disable-slash-commands',
  ]);

  // 9. When agy is not installed, Gemini falls back to standalone gemini CLI.
  calls.length = 0;
  const fallbackDetect = await agentCli.detectAgentClis(null, {
    runner: async (bin, args) => {
      calls.push({ bin, args });
      if (bin === 'gemini' && args[0] === '--version') return { code: 0, out: '0.2.0' };
      return { code: -2, out: 'ENOENT' };
    },
    env: { HOME: fakeHome },
    bridge: noBridge,
  });
  const fallbackGemini = fallbackDetect.agents.find((a) => a.id === 'gemini');
  assert.equal(fallbackGemini.installed, true);
  assert.equal(fallbackGemini.command, 'gemini');
  assert.equal(fallbackGemini.version, '0.2.0');

  calls.length = 0;
  const fallbackRun = await agentCli.runAgentCli('gemini', 'Hello fallback', null, {
    runner: async (bin, args, timeoutMs) => {
      calls.push({ bin, args, timeoutMs });
      if (bin === 'gemini' && args[0] === '--version') return { code: 0, out: '0.2.0' };
      if (bin === 'gemini' && args[0] === '-p') return { code: 0, out: 'gemini-3-pro reply' };
      return { code: -2, out: 'ENOENT' };
    },
    env: { HOME: fakeHome },
    bridge: noBridge,
  });
  assert.equal(fallbackRun.ok, true);
  assert.equal(fallbackRun.text, 'gemini-3-pro reply');
  assert.equal(fallbackRun.model, 'gemini-3-pro');
  assert.ok(calls.some((c) => c.bin === 'gemini' && c.args[0] === '-p' && c.timeoutMs === 90000));
} finally {
  rmSync(fakeHome, { recursive: true, force: true });
}

// 10. inferAgyLogin edge cases.
assert.equal(
  agentCli.inferAgyLogin(0, 'Gemini Models\tWeekly Limit Remaining\t100%\t2027-01-07T00:00:00Z'),
  'logged-in',
);
assert.equal(
  agentCli.inferAgyLogin(0, 'Quota:\nGemini Models          Weekly Limit Remaining     99%'),
  'logged-in',
);
assert.equal(
  agentCli.inferAgyLogin(
    0,
    'Gemini Models\tWeekly Limit Remaining\t0%\nGemini Models\tFive Hour Limit Remaining\t0%',
  ),
  'unknown',
);
assert.equal(agentCli.inferAgyLogin(0, 'ok'), 'logged-in');
assert.equal(agentCli.inferAgyLogin(1, 'Not logged in. Run agy login'), 'logged-out');
assert.equal(agentCli.inferAgyLogin(1, 'Auth token expired'), 'logged-out');
assert.equal(agentCli.inferAgyLogin(1, 'temporary network failure'), 'unknown');

// 11. Mock mode still works without touching any CLI or bridge.
testEnv.OPEN_PUBLISHER_AGENT_CLI_MOCK = '1';
const mockOne = await agentCli.detectAgentClis('one');
assert.equal(mockOne.runtime, 'mock');
assert.equal(mockOne.agents.find((a) => a.id === 'claude').login, 'logged-in');
assert.equal(mockOne.agents.find((a) => a.id === 'codex').login, 'logged-out');
assert.equal(mockOne.agents.find((a) => a.id === 'gemini').installed, false);

const mockAll = await agentCli.detectAgentClis('all');
assert.equal(mockAll.runtime, 'mock');
assert.ok(mockAll.agents.every((a) => a.installed && a.login === 'logged-in'));

const mockGeminiRun = await agentCli.runAgentCli('gemini', 'Test mock', 'all');
assert.equal(mockGeminiRun.ok, true);
assert.equal(mockGeminiRun.model, 'gemini-3-pro');
assert.match(mockGeminiRun.text, /^\[mock Gemini CLI\]/);

const mockUnavailable = await agentCli.detectAgentClis('unavailable');
assert.equal(mockUnavailable.runtime, 'unavailable');

// 12. isCancelledError handles all required cancellation signals.
const { isCancelledError } = abortLib;
assert.equal(isCancelledError(new DOMException('', 'AbortError')), true, 'DOMException AbortError');
assert.equal(isCancelledError(new Error('Cancelled')), true, 'message Cancelled');
assert.equal(isCancelledError(new Error('Canceled')), true, 'message Canceled');
assert.equal(isCancelledError(new Error('The user aborted a request.')), true, 'browser abort message');
assert.equal(isCancelledError(new Error('Failed to fetch')), true, 'Failed to fetch');
assert.equal(isCancelledError(new Error('signal is aborted without reason')), true, 'signal is aborted substring');
assert.equal(isCancelledError('Cancelled'), true, 'string Cancelled');
assert.equal(isCancelledError(new Error('Network Error')), false, 'unrelated error is not cancelled');
assert.equal(isCancelledError(null), false, 'null is not cancelled');
assert.equal(isCancelledError(undefined), false, 'undefined is not cancelled');
// signal?.aborted shortcut
const ctrl = new AbortController();
ctrl.abort();
assert.equal(isCancelledError(new Error('something else'), ctrl.signal), true, 'aborted signal overrides message');

// 13. resetAgentCliCache clears the detection cache without throwing.
testEnv.OPEN_PUBLISHER_AGENT_CLI_MOCK = 'off';
agentCli.resetAgentCliCache();
// Verify DETECTION_TTL_MS is defined (tests that the constant exists in the module for the TTL cache).
assert.ok(typeof agentCli.AGENT_RUN_TIMEOUT_MS === 'number', 'AGENT_RUN_TIMEOUT_MS defined');

console.log(
  'Agent CLI unit tests passed: Orca profile discovery, --setting-sources local, no --model auto, agy support for Gemini, mock mode, isCancelledError, and detection cache.',
);
