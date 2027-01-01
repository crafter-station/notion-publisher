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

export const AGY_BIN = 'agy';
export const AGY_MODEL = 'gemini-4-neon-low';
export const AGENT_RUN_TIMEOUT_MS = 90000;

const resolved = new Map<AgentCliId, string>();
const resolvedBackend = new Map<AgentCliId, string>();
const BRIDGE = 'http://127.0.0.1:3119';
const MOCK_HEADER = 'x-open-publisher-agent-cli-mock';

const DETECTION_TTL_MS = 45_000;
type DetectionResult = { agents: AgentCliStatus[]; runtime: 'node' | 'mock' | 'unavailable' | 'bridge' };
let detectionCache: { result: DetectionResult; expiresAt: number } | null = null;
let detectionInFlight: Promise<DetectionResult> | null = null;

export type RunnerResult = { code: number; out: string };
export type Runner = (
  bin: string,
  args: string[],
  timeoutMs: number,
  extraEnv?: Record<string, string>,
) => Promise<RunnerResult | null>;

export type AgentCliRuntimeDeps = {
  runner?: Runner | null;
  discoverClaudeConfigDir?: () => Promise<string | null>;
  env?: Record<string, string | undefined>;
  bridge?: (body: { agent: AgentCliId; prompt: string } | null) => Promise<unknown>;
};

export function resetAgentCliCache(): void {
  resolved.clear();
  resolvedBackend.clear();
  detectionCache = null;
  detectionInFlight = null;
}


export function parseAgyOutput(out: string): { text: string; error: string; status: string; reason: string } {
  const trimmed = out.trim();
  const start = trimmed.indexOf('{');
  if (start >= 0) {
    try {
      const data = JSON.parse(trimmed.slice(start)) as { response?: unknown; error?: unknown; status?: unknown; finished_reason?: unknown };
      if (data && typeof data === 'object' && ('response' in data || 'status' in data || 'error' in data)) {
        return {
          text: typeof data.response === 'string' ? data.response.trim() : '',
          error: typeof data.error === 'string' ? data.error.trim() : '',
          status: typeof data.status === 'string' ? data.status : '',
          reason: typeof data.finished_reason === 'string' ? data.finished_reason : '',
        };
      }
    } catch {
      // Fall through to plain text.
    }
  }
  return { text: trimmed, error: '', status: '', reason: '' };
}

export function agyGenerateArgs(prompt: string): string[] {
  return [
    '-p',
    prompt,
    '--model',
    AGY_MODEL,
    '--output-format',
    'text',
    '--print-timeout',
    '75s',
    '--disable-slash-commands',
  ];
}

export async function discoverOrcaClaudeConfigDir(homeDir?: string): Promise<string | null> {
  try {
    const fs = await import(/* @vite-ignore */ 'node:fs');
    const path = await import(/* @vite-ignore */ 'node:path');
    const os = await import(/* @vite-ignore */ 'node:os');
    const home = homeDir || process.env?.HOME || os.homedir();
    if (!home) return null;
    const profilesRoot = path.join(home, 'Library', 'Application Support', 'orca', 'claude-profiles');
    let entries: Array<{ name: string; isDirectory: () => boolean; isSymbolicLink: () => boolean }>;
    try {
      entries = fs.readdirSync(profilesRoot, { withFileTypes: true });
    } catch {
      return null;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
      const candidateHome = path.join(profilesRoot, entry.name, 'home');
      // Only check existence; never read or return credential file contents.
      if (fs.existsSync(path.join(candidateHome, '.claude.json'))) {
        return candidateHome;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function resolveClaudeEnv(deps?: AgentCliRuntimeDeps): Promise<Record<string, string> | undefined> {
  const runtimeEnv = deps?.env ?? (typeof process !== 'undefined' ? process.env : undefined);
  if (runtimeEnv?.CLAUDE_CONFIG_DIR?.trim()) return undefined;
  const discovered = deps?.discoverClaudeConfigDir
    ? await deps.discoverClaudeConfigDir()
    : await discoverOrcaClaudeConfigDir(runtimeEnv?.HOME);
  return discovered ? { CLAUDE_CONFIG_DIR: discovered } : undefined;
}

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

async function nodeRunner(): Promise<Runner | null> {
  try {
    const cp = await import(/* @vite-ignore */ 'node:child_process');
    return (bin, args, timeoutMs, extraEnv) =>
      new Promise((resolve) => {
        try {
          const child = cp.spawn(bin, args, {
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, NO_COLOR: '1', ...extraEnv },
          });
          let out = '';
          let errorOut = '';
          const timer = setTimeout(() => {
            child.kill();
            resolve({ code: -1, out: out + errorOut });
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

export function inferAgyLogin(code: number, out: string): AgentCliStatus['login'] {
  const text = out.toLowerCase();
  if (/not logged in|not authenticated|unauthenticated|sign in|login required/.test(text)) {
    return 'logged-out';
  }
  const geminiLines = out.split(/\r?\n/).filter((line) => /gemini\s+models/i.test(line));
  if (geminiLines.length > 0) {
    const percentages: number[] = [];
    for (const line of geminiLines) {
      for (const match of line.matchAll(/(\d+(?:\.\d+)?)\s*%/g)) {
        percentages.push(Number(match[1]));
      }
    }
    if (percentages.length > 0) {
      return percentages.some((pct) => pct > 0) ? 'logged-in' : 'unknown';
    }
  }
  if (code === 0) return 'logged-in';
  if (/login|sign in|auth/.test(text)) return 'logged-out';
  return 'unknown';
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

function searchDirs(home: string): string[] {
  const dirs = ['/opt/homebrew/bin', '/usr/local/bin'];
  if (home) return [home + '/.local/bin', home + '/.npm-global/bin', ...dirs];
  return dirs;
}

async function probeBin(
  run: Runner,
  bin: string,
  home: string,
  extraEnv?: Record<string, string>,
): Promise<{ bin: string; version: RunnerResult | null }> {
  let version = await run(bin, ['--version'], 8000, extraEnv);
  if (version && version.code === 0) return { bin, version };
  for (const dir of searchDirs(home)) {
    const candidate = dir + '/' + bin;
    const attempt = await run(candidate, ['--version'], 8000, extraEnv);
    if (attempt && attempt.code === 0) return { bin: candidate, version: attempt };
    if (attempt) version = attempt;
  }
  return { bin, version };
}

function runtimeHome(deps?: AgentCliRuntimeDeps): string {
  const runtimeEnv = deps?.env ?? (typeof process !== 'undefined' ? process.env : undefined);
  return runtimeEnv?.HOME || '';
}

async function detectAgentClisCore(
  deps: AgentCliRuntimeDeps | undefined,
): Promise<DetectionResult> {
  const bridge = deps?.bridge ?? fromBridge;
  const bridged = await bridge(null);
  if (bridged) {
    const data = bridged as { agents?: AgentCliStatus[]; runtime?: 'bridge' };
    return {
      runtime: 'bridge',
      agents: AGENT_CATALOG.map((entry) => {
        const found = data.agents?.find((item) => item.id === entry.id);
        return {
          id: entry.id,
          label: entry.label,
          command: found?.command ?? entry.bin,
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
  const useCache = deps?.runner === undefined;
  const run = deps?.runner !== undefined ? deps.runner : await nodeRunner();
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
  const home = runtimeHome(deps);
  const agents: AgentCliStatus[] = [];
  for (const a of AGENT_CATALOG) {
    if (a.id === 'gemini') {
      const agyProbe = await probeBin(run, AGY_BIN, home);
      if (agyProbe.version && agyProbe.version.code === 0) {
        if (useCache) {
          resolved.set('gemini', agyProbe.bin);
          resolvedBackend.set('gemini', AGY_BIN);
        }
        const status = await run(agyProbe.bin, ['usage'], 15000);
        const login = status ? inferAgyLogin(status.code, status.out) : 'unknown';
        agents.push({
          id: a.id,
          label: a.label,
          command: AGY_BIN,
          installed: true,
          version: agyProbe.version.out.trim().split('\n')[0].slice(0, 60),
          login,
          loginCheck: AGY_BIN + ' usage',
          installCommand: a.installCommand,
          loginCommand: a.loginCommand,
        });
        continue;
      }
      const geminiProbe = await probeBin(run, a.bin, home);
      const installed = !!geminiProbe.version && geminiProbe.version.code === 0;
      if (installed && useCache) {
        resolved.set('gemini', geminiProbe.bin);
        resolvedBackend.set('gemini', a.bin);
      }
      agents.push({
        id: a.id,
        label: a.label,
        command: a.bin,
        installed,
        version: installed ? geminiProbe.version!.out.trim().split('\n')[0].slice(0, 60) : null,
        login: 'unknown',
        loginCheck: 'No status command for this CLI; use Test to confirm.',
        installCommand: a.installCommand,
        loginCommand: a.loginCommand,
      });
      continue;
    }

    const extraEnv = a.id === 'claude' ? await resolveClaudeEnv(deps) : undefined;
    const probe = await probeBin(run, a.bin, home, extraEnv);
    const installed = !!probe.version && probe.version.code === 0;
    if (installed && useCache) {
      resolved.set(a.id, probe.bin);
      resolvedBackend.set(a.id, a.bin);
    }
    let login: AgentCliStatus['login'] = 'unknown';
    let loginCheck = 'No status command for this CLI; use Test to confirm.';
    if (installed && a.statusArgs) {
      const status = await run(probe.bin, a.statusArgs, 10000, extraEnv);
      if (status) login = inferLogin(a.id, status.code, status.out);
      loginCheck = a.bin + ' ' + a.statusArgs.join(' ');
    }
    agents.push({
      id: a.id,
      label: a.label,
      command: a.bin,
      installed,
      version: installed ? probe.version!.out.trim().split('\n')[0].slice(0, 60) : null,
      login,
      loginCheck,
      installCommand: a.installCommand,
      loginCommand: a.loginCommand,
    });
  }
  return { agents, runtime: 'node' };
}

export async function detectAgentClis(
  override?: string | null,
  deps?: AgentCliRuntimeDeps,
): Promise<DetectionResult> {
  const scenario = mockScenario(override);
  if (scenario) {
    const mocked = mockAgentDetection(scenario);
    return { agents: mocked.agents, runtime: mocked.runtime === 'unavailable' ? 'unavailable' : 'mock' };
  }
  if (deps === undefined) {
    if (detectionCache && Date.now() < detectionCache.expiresAt) return detectionCache.result;
    if (detectionInFlight) return detectionInFlight;
    detectionInFlight = detectAgentClisCore(undefined).then((result) => {
      detectionCache = { result, expiresAt: Date.now() + DETECTION_TTL_MS };
      detectionInFlight = null;
      return result;
    }).catch((err: unknown) => {
      detectionInFlight = null;
      throw err;
    });
    return detectionInFlight;
  }
  return detectAgentClisCore(deps);
}

export async function runAgentCli(
  id: AgentCliId,
  prompt: string,
  override?: string | null,
  deps?: AgentCliRuntimeDeps,
): Promise<AgentRunResult> {
  const agent = AGENT_CATALOG.find((a) => a.id === id);
  if (!agent) return { ok: false, text: '', message: 'Unknown agent CLI.', latencyMs: 0, model: null };
  const scenario = mockScenario(override);
  if (scenario) return mockRunResult(id, prompt, scenario);
  const started = Date.now();
  const bridge = deps?.bridge ?? fromBridge;
  const bridgedRun = await bridge({ agent: id, prompt });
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
  const useCache = deps?.runner === undefined;
  const run = deps?.runner !== undefined ? deps.runner : await nodeRunner();
  if (!run) return { ok: false, text: '', message: 'Local process execution is not available in this runtime.', latencyMs: 0, model: null };

  const home = runtimeHome(deps);
  let bin: string;
  let args: string[];
  let extraEnv: Record<string, string> | undefined;
  let fallbackModel: string | null = null;

  if (id === 'gemini') {
    const cachedAgy = useCache && resolvedBackend.get('gemini') === AGY_BIN ? resolved.get('gemini') : undefined;
    const agyProbe = cachedAgy ? { bin: cachedAgy, version: { code: 0, out: '' } } : await probeBin(run, AGY_BIN, home);
    if (agyProbe.version && agyProbe.version.code === 0) {
      if (useCache) {
        resolved.set('gemini', agyProbe.bin);
        resolvedBackend.set('gemini', AGY_BIN);
      }
      bin = agyProbe.bin;
      args = agyGenerateArgs(prompt);
      fallbackModel = AGY_MODEL;
    } else {
      const cachedGemini = useCache && resolvedBackend.get('gemini') === agent.bin ? resolved.get('gemini') : undefined;
      if (cachedGemini) {
        bin = cachedGemini;
      } else {
        const geminiProbe = await probeBin(run, agent.bin, home);
        bin = geminiProbe.bin;
        if (geminiProbe.version?.code === 0 && useCache) {
          resolved.set('gemini', geminiProbe.bin);
          resolvedBackend.set('gemini', agent.bin);
        }
      }
      args = agent.generateArgs(prompt);
    }
  } else {
    extraEnv = id === 'claude' ? await resolveClaudeEnv(deps) : undefined;
    const cachedBin = useCache ? resolved.get(id) : undefined;
    if (cachedBin) {
      bin = cachedBin;
    } else {
      const probe = await probeBin(run, agent.bin, home, extraEnv);
      bin = probe.bin;
      if (probe.version?.code === 0 && useCache) {
        resolved.set(id, probe.bin);
        resolvedBackend.set(id, agent.bin);
      }
    }
    args = agent.generateArgs(prompt);
  }

  const result = await run(bin, args, AGENT_RUN_TIMEOUT_MS, extraEnv);
  const latencyMs = Date.now() - started;
  if (!result) return { ok: false, text: '', message: agent.label + ' is not installed.', latencyMs, model: null };
  if (id === 'gemini' && fallbackModel === AGY_MODEL) {
    const parsed = parseAgyOutput(result.out);
    if (parsed.text) {
      return {
        ok: true,
        text: parsed.text,
        message: 'Answered with ' + agent.label + ' using your local subscription.',
        latencyMs,
        model: inferModel(id, parsed.text) ?? fallbackModel,
      };
    }
    const usage = await run(bin, ['usage'], 15000);
    const detail = parsed.error || parsed.reason || parsed.status || ('exit ' + result.code);
    const five = /Gemini Models\s+Five Hour Limit Remaining\s+(\d+(?:\.\d+)?)%/i.exec(usage?.out || '');
    const quota = five && Number(five[1]) === 0 ? ' Gemini five-hour limit remaining is 0%.' : '';
    return {
      ok: false,
      text: '',
      message: 'Gemini via agy returned no text: ' + detail + '.' + quota,
      latencyMs,
      model: AGY_MODEL,
    };
  }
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
    model: inferModel(id, text) ?? fallbackModel,
  };
}
