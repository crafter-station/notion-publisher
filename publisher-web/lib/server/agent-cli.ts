import { mockProviders } from './delivery-transport';
import { env } from 'cloudflare:workers';
// Subscription-first AI: detect local agent CLIs and run generation through them.
// Login state is inferred only from each CLI's own status command output.
// Credential files and tokens are never read, copied or returned.

export type AgentCliId = 'claude' | 'codex' | 'gemini';

export type AgentCliStatus = {
  id: AgentCliId;
  label: string;
  command: string;
  installed: boolean;
  version: string | null;
  login: 'logged-in' | 'logged-out' | 'unknown';
  loginCheck: string;
};

const AGENTS: { id: AgentCliId; label: string; bin: string; statusArgs: string[] | null; generateArgs: (prompt: string) => string[] }[] = [
  { id: 'claude', label: 'Claude Code', bin: 'claude', statusArgs: ['auth', 'status'], generateArgs: (p) => ['-p', p] },
  { id: 'codex', label: 'Codex CLI', bin: 'codex', statusArgs: ['login', 'status'], generateArgs: (p) => ['exec', '--skip-git-repo-check', p] },
  { id: 'gemini', label: 'Gemini CLI', bin: 'gemini', statusArgs: null, generateArgs: (p) => ['-p', p] },
];

const resolved = new Map<AgentCliId, string>();
const BRIDGE = 'http://127.0.0.1:3119';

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

function mockMode(): boolean {
  const bound = (env as unknown as Record<string, unknown> | undefined)?.OPEN_PUBLISHER_AGENT_CLI_MOCK;
  const v = typeof bound === 'string' ? bound : typeof process !== 'undefined' ? process.env?.OPEN_PUBLISHER_AGENT_CLI_MOCK : undefined;
  // Isolated checks may opt in to one real agent call while publishing remains mocked.
  if (v === 'off') return false;
  return mockProviders || v === '1' || v === 'unavailable';
}

function agentsUnavailable(): boolean {
  const bound = (env as unknown as Record<string, unknown> | undefined)?.OPEN_PUBLISHER_AGENT_CLI_MOCK;
  return bound === 'unavailable' || (typeof process !== 'undefined' && process.env?.OPEN_PUBLISHER_AGENT_CLI_MOCK === 'unavailable');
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
  if (code !== 0 && /login|sign in|auth/.test(text)) return 'logged-out';
  return 'unknown';
}

export async function detectAgentClis(): Promise<{ agents: AgentCliStatus[]; runtime: 'node' | 'mock' | 'unavailable' | 'bridge' }> {
  if (mockMode()) {
    return {
      runtime: 'mock',
      agents: agentsUnavailable() ? AGENTS.map((a) => ({
        id: a.id, label: a.label, command: a.bin, installed: false, version: null,
        login: 'logged-out' as const, loginCheck: 'mock',
      })) : AGENTS.map((a, i) => ({
        id: a.id,
        label: a.label,
        command: a.bin,
        installed: i < 2,
        version: i < 2 ? 'mock-1.0.0' : null,
        login: i === 0 ? 'logged-in' : i === 1 ? 'logged-out' : 'unknown',
        loginCheck: 'mock',
      })),
    };
  }
  const bridged = await fromBridge(null);
  if (bridged) return bridged as { agents: AgentCliStatus[]; runtime: 'bridge' };
  const run = await nodeRunner();
  if (!run) {
    return {
      runtime: 'unavailable',
      agents: AGENTS.map((a) => ({ id: a.id, label: a.label, command: a.bin, installed: false, version: null, login: 'unknown', loginCheck: 'Local process execution is not available in this runtime.' })),
    };
  }
  const agents: AgentCliStatus[] = [];
  for (const a of AGENTS) {
    let version = await run(a.bin, ['--version'], 8000);
    if (!version || version.code !== 0) {
      const home = process.env?.HOME || '';
      for (const dir of [home + '/.local/bin', home + '/.npm-global/bin', '/opt/homebrew/bin', '/usr/local/bin']) {
        const attempt = await run(dir + '/' + a.bin, ['--version'], 8000);
        if (attempt && attempt.code === 0) { version = attempt; resolved.set(a.id, dir + '/' + a.bin); break; }
        if (attempt) version = attempt;
      }
    }
    const installed = !!version && version.code === 0;
    let login: AgentCliStatus['login'] = 'unknown';
    let loginCheck = 'No status command for this CLI; use Test to confirm.';
    if (installed && a.statusArgs) {
      const status = await run(a.bin, a.statusArgs, 10000);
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
    });
  }
  return { agents, runtime: 'node' };
}

export async function runAgentCli(id: AgentCliId, prompt: string): Promise<{ ok: boolean; text: string; message: string }> {
  const agent = AGENTS.find((a) => a.id === id);
  if (!agent) return { ok: false, text: '', message: 'Unknown agent CLI.' };
  if (mockMode() && agentsUnavailable()) return { ok: false, text: '', message: 'No agent CLI is available.' };
  if (mockMode()) return { ok: true, text: '[mock ' + agent.label + '] ' + prompt.slice(0, 80), message: 'Mock agent CLI response (tests).' };
  const bridgedRun = await fromBridge({ agent: id, prompt });
  if (bridgedRun) return bridgedRun as { ok: boolean; text: string; message: string };
  const run = await nodeRunner();
  if (!run) return { ok: false, text: '', message: 'Local process execution is not available in this runtime.' };
  const result = await run(agent.bin, agent.generateArgs(prompt), 90000);
  if (!result) return { ok: false, text: '', message: agent.label + ' is not installed.' };
  if (result.code !== 0) return { ok: false, text: '', message: agent.label + ' exited with code ' + result.code + '. Check that it is logged in.' };
  return { ok: true, text: result.out.trim(), message: 'Generated with ' + agent.label + ' using your local subscription.' };
}
