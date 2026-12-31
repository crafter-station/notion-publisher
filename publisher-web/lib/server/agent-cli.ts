import { mockProviders } from './delivery-transport';
import { env } from 'cloudflare:workers';
import {
  AGENT_CATALOG,
  inferModel,
  mockAgentDetection,
  mockRunResult,
  parseMockScenario,
  type AgentCliId,
  type AgentCliStatus,
  type AgentMockScenario,
  type AgentRunResult,
} from '../agent-cli-catalog';

export type { AgentCliId, AgentCliStatus, AgentRunResult } from '../agent-cli-catalog';

// Subscription-first AI: detect local agent CLIs and run generation through them.
// Login state is inferred only from each CLI's own status command output.
// Credential files and tokens are never read, copied or returned.

const resolved = new Map<AgentCliId, string>();
const BRIDGE = 'http://127.0.0.1:3119';
const MOCK_HEADER = 'x-open-publisher-agent-cli-mock';

async function fromBridge(body: { agent: AgentCliId; prompt: string } | null): Promise<unknown> {
  try {
    const response = body
      ? await fetch(BRIDGE + '/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      : await fetch(BRIDGE + '/agents');
    if (!response.ok && !body) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function mockFlag(): unknown {
  const bound = (env as unknown as Record<string, unknown> | undefined)?.OPEN_PUBLISHER_AGENT_CLI_MOCK;
  if (typeof bound === 'string') return bound;
  if (typeof process !== 'undefined') return process.env?.OPEN_PUBLISHER_AGENT_CLI_MOCK;
  return undefined;
}

export function mockScenario(override?: string | null): AgentMockScenario | null {
  const flag = mockFlag();
  if (flag === 'off') return null;
  const fromFlag = parseMockScenario(flag);
  const fromOverride = parseMockScenario(override);
  if (fromFlag) return fromOverride ?? fromFlag;
  if (mockProviders) return fromOverride ?? 'one';
  return null;
}

export function mockScenarioFromRequest(request: Request): string | null {
  return request.headers.get(MOCK_HEADER);
}

type Runner = (bin: string, args: string[], timeoutMs: number) => Promise<{ code: number; out: string } | null>;

async function nodeRunner(): Promise<Runner | null> {
  try {
    const cp = await import(/* @vite-ignore */ 'node:child_process');
    return (bin, args, timeoutMs) =>
      new Promise((resolve) => {
        try {
          const child = cp.spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NO_COLOR: '1' } });
          let out = '';
          let errorOut = '';
          const timer = setTimeout(() => {
            child.kill();
            resolve({ code: -1, out });
          }, timeoutMs);
          child.stdout.on('data', (d: Uint8Array) => (out += String(d)));
          child.stderr.on('data', (d: Uint8Array) => (errorOut += String(d)));
          child.on('error', (e: Error) => {
            clearTimeout(timer);
            resolve({ code: -2, out: 'spawn-error: ' + e.message });
          });
          child.on('close', (code: number | null) => {
            clearTimeout(timer);
            resolve({ code: code ?? -1, out: code === 0 && out.trim() ? out : out + errorOut });
          });
        } catch (e) {
          resolve({ code: -3, out: 'throw: ' + String(e) });
        }
      });
  } catch {
    return null;
  }
}

function inferLogin(id: AgentCliId, code: number, out: string): AgentCliStatus['login'] {
  const text = out.toLowerCase();
  if (id === 'claude') {
    if (/"loggedin"\s*:\s*true/.test(text) || /logged in/.test(text)) return 'logged-in';
    if (/"loggedin"\s*:\s*false/.test(text) || /not logged in/.test(text)) return 'logged-out';
  }
  if (id === 'codex') {
    if (/not logged in/.test(text)) return 'logged-out';
    if (/logged in/.test(text)) return 'logged-in';
  }
  if (id === 'gemini') {
    if (/not logged in|not authenticated/.test(text)) return 'logged-out';
    if (/logged in|authenticated/.test(text)) return 'logged-in';
  }
  if (code !== 0 && /login|sign in|auth/.test(text)) return 'logged-out';
  return 'unknown';
}

function binFor(id: AgentCliId, fallback: string): string {
  return resolved.get(id) || fallback;
}

export async function detectAgentClis(
  override?: string | null,
): Promise<{ agents: AgentCliStatus[]; runtime: 'node' | 'mock' | 'unavailable' | 'bridge' }> {
  const scenario = mockScenario(override);
  if (scenario) {
    const mocked = mockAgentDetection(scenario);
    return { agents: mocked.agents, runtime: mocked.runtime === 'unavailable' ? 'unavailable' : 'mock' };
  }
  const bridged = await fromBridge(null);
  if (bridged) {
    const data = bridged as { agents?: AgentCliStatus[]; runtime?: 'bridge' };
    return {
      runtime: 'bridge',
      agents: AGENT_CATALOG.map((entry) => {
        const found = data.agents?.find((item) => item.id === entry.id);
        return {
          id: entry.id,
          label: entry.label,
          command: entry.bin,
          installed: found?.installed ?? false,
          version: found?.version ?? null,
          login: found?.login ?? 'unknown',
          loginCheck: found?.loginCheck ?? entry.bin,
          installCommand: entry.installCommand,
          loginCommand: entry.loginCommand,
        };
      }),
    };
  }
  const run = await nodeRunner();
  if (!run) {
    return {
      runtime: 'unavailable',
      agents: AGENT_CATALOG.map((a) => ({
        id: a.id,
        label: a.label,
        command: a.bin,
        installed: false,
        version: null,
        login: 'unknown',
        loginCheck: 'Local process execution is not available in this runtime.',
        installCommand: a.installCommand,
        loginCommand: a.loginCommand,
      })),
    };
  }
  const agents: AgentCliStatus[] = [];
  for (const a of AGENT_CATALOG) {
    let version = await run(a.bin, ['--version'], 8000);
    if (!version || version.code !== 0) {
      const home = process.env?.HOME || '';
      for (const dir of [home + '/.local/bin', home + '/.npm-global/bin', '/opt/homebrew/bin', '/usr/local/bin']) {
        const attempt = await run(dir + '/' + a.bin, ['--version'], 8000);
        if (attempt && attempt.code === 0) {
          version = attempt;
          resolved.set(a.id, dir + '/' + a.bin);
          break;
        }
        if (attempt) version = attempt;
      }
    }
    const installed = !!version && version.code === 0;
    let login: AgentCliStatus['login'] = 'unknown';
    let loginCheck = 'No status command for this CLI; use Test to confirm.';
    if (installed && a.statusArgs) {
      const status = await run(binFor(a.id, a.bin), a.statusArgs, 10000);
      if (status) login = inferLogin(a.id, status.code, status.out);
      loginCheck = a.bin + ' ' + a.statusArgs.join(' ');
    }
    agents.push({
      id: a.id,
      label: a.label,
      command: a.bin,
      installed,
      version: installed ? version!.out.trim().split('\n')[0].slice(0, 60) : null,
      login,
      loginCheck,
      installCommand: a.installCommand,
      loginCommand: a.loginCommand,
    });
  }
  return { agents, runtime: 'node' };
}

export async function runAgentCli(id: AgentCliId, prompt: string, override?: string | null): Promise<AgentRunResult> {
  const agent = AGENT_CATALOG.find((a) => a.id === id);
  if (!agent) return { ok: false, text: '', message: 'Unknown agent CLI.', latencyMs: 0, model: null };
  const scenario = mockScenario(override);
  if (scenario) return mockRunResult(id, prompt, scenario);
  const started = Date.now();
  const bridgedRun = await fromBridge({ agent: id, prompt });
  if (bridgedRun) {
    const payload = bridgedRun as { ok?: boolean; text?: string; message?: string; model?: string };
    return {
      ok: !!payload.ok,
      text: payload.text || '',
      message: payload.message || '',
      latencyMs: Date.now() - started,
      model: payload.model || inferModel(id, payload.text || ''),
    };
  }
  const run = await nodeRunner();
  if (!run) return { ok: false, text: '', message: 'Local process execution is not available in this runtime.', latencyMs: 0, model: null };
  const result = await run(binFor(id, agent.bin), agent.generateArgs(prompt), 90000);
  const latencyMs = Date.now() - started;
  if (!result) return { ok: false, text: '', message: agent.label + ' is not installed.', latencyMs, model: null };
  if (result.code !== 0) {
    return {
      ok: false,
      text: '',
      message: agent.label + ' exited with code ' + result.code + '. Check that it is logged in.',
      latencyMs,
      model: null,
    };
  }
  const text = result.out.trim();
  return {
    ok: true,
    text,
    message: 'Answered with ' + agent.label + ' using your local subscription.',
    latencyMs,
    model: inferModel(id, text),
  };
}
