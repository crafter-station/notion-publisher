export type AgentCliId = 'claude' | 'codex' | 'gemini';
export type AgentLogin = 'logged-in' | 'logged-out' | 'unknown';
export type AgentMockScenario = 'none' | 'one' | 'all' | 'unavailable';

export type AgentCliCatalogEntry = {
  id: AgentCliId;
  label: string;
  bin: string;
  statusArgs: string[] | null;
  generateArgs: (prompt: string) => string[];
  installCommand: string;
  loginCommand: string;
  mockModel: string;
  mockLatencyMs: number;
};

export type AgentCliStatus = {
  id: AgentCliId;
  label: string;
  command: string;
  installed: boolean;
  version: string | null;
  login: AgentLogin;
  loginCheck: string;
  installCommand: string;
  loginCommand: string;
};

export const AGENT_IDS: AgentCliId[] = ['claude', 'codex', 'gemini'];

export const AGENT_CATALOG: AgentCliCatalogEntry[] = [
  {
    id: 'claude',
    label: 'Claude Code',
    bin: 'claude',
    statusArgs: ['auth', 'status'],
    generateArgs: (p) => ['-p', p, '--setting-sources', 'local', '--output-format', 'text'],
    installCommand: 'npm install -g @anthropic-ai/claude-code',
    loginCommand: 'claude auth login',
    mockModel: 'claude-opus-4-5',
    mockLatencyMs: 48,
  },
  {
    id: 'codex',
    label: 'Codex CLI',
    bin: 'codex',
    statusArgs: ['login', 'status'],
    generateArgs: (p) => ['exec', '--skip-git-repo-check', p],
    installCommand: 'npm install -g @openai/codex',
    loginCommand: 'codex login',
    mockModel: 'gpt-5.2',
    mockLatencyMs: 52,
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    bin: 'gemini',
    statusArgs: null,
    generateArgs: (p) => ['-p', p],
    installCommand: 'npm install -g @google/gemini-cli',
    loginCommand: 'gemini',
    mockModel: 'gemini-3-pro',
    mockLatencyMs: 61,
  },
];

export const AGENT_FEATURES = [
  {
    id: 'refine',
    label: 'Refine',
    detail: 'Edit one post from a preset or a custom prompt. Already in the composer.',
    status: 'ready' as const,
    href: '/',
  },
  {
    id: 'cascade',
    label: 'Whole-cascade adaptation',
    detail: 'Adapt the original to every selected channel in one pass.',
    status: 'planned' as const,
    spec: 'v0.3.2',
  },
  {
    id: 'chat',
    label: 'Composer chat',
    detail: 'Chat beside the draft and apply a reply to the original or a channel.',
    status: 'planned' as const,
    spec: 'v0.3.3',
  },
  {
    id: 'suggest',
    label: 'Channel suggestions',
    detail: 'Ask which channels fit this piece before you add them.',
    status: 'planned' as const,
    spec: 'v0.3.2',
  },
] as const;

export const AGENT_ACCESS = [
  {
    id: 'cli',
    label: 'CLI',
    status: 'ready' as const,
    detail: 'Local commands against this workspace.',
  },
  {
    id: 'api',
    label: 'Local API',
    status: 'ready' as const,
    detail: 'HTTP on this origin. Create a personal token in Settings.',
  },
  {
    id: 'mcp',
    label: 'MCP',
    status: 'ready' as const,
    detail: 'stdio bridge for Claude Code, Codex, and Cursor.',
  },
  {
    id: 'mac',
    label: 'Mac app',
    status: 'planned' as const,
    spec: 'v1.0.2',
    detail: 'A wrapper that starts the local server and the agent bridge.',
  },
] as const;

export function isAgentCliId(value: string): value is AgentCliId {
  return AGENT_IDS.includes(value as AgentCliId);
}

export function parseMockScenario(value: unknown): AgentMockScenario | null {
  if (value === 'none' || value === 'one' || value === 'all' || value === 'unavailable') return value;
  if (value === '1') return 'one';
  return null;
}

function catalogStatus(
  entry: AgentCliCatalogEntry,
  installed: boolean,
  login: AgentLogin,
  version: string | null,
  loginCheck: string,
): AgentCliStatus {
  return {
    id: entry.id,
    label: entry.label,
    command: entry.bin,
    installed,
    version,
    login,
    loginCheck,
    installCommand: entry.installCommand,
    loginCommand: entry.loginCommand,
  };
}

export function mockAgentDetection(scenario: AgentMockScenario): {
  agents: AgentCliStatus[];
  runtime: 'mock' | 'unavailable';
} {
  switch (scenario) {
    case 'unavailable':
      return {
        runtime: 'unavailable',
        agents: AGENT_CATALOG.map((entry) =>
          catalogStatus(entry, false, 'unknown', null, 'Local process execution is not available in this runtime.'),
        ),
      };
    case 'none':
      return {
        runtime: 'mock',
        agents: AGENT_CATALOG.map((entry) => catalogStatus(entry, false, 'unknown', null, 'mock')),
      };
    case 'one':
      return {
        runtime: 'mock',
        agents: AGENT_CATALOG.map((entry, index) =>
          catalogStatus(
            entry,
            index < 2,
            index === 0 ? 'logged-in' : index === 1 ? 'logged-out' : 'unknown',
            index < 2 ? '1.0.0' : null,
            'mock',
          ),
        ),
      };
    case 'all':
      return {
        runtime: 'mock',
        agents: AGENT_CATALOG.map((entry) => catalogStatus(entry, true, 'logged-in', '1.0.0', 'mock')),
      };
    default: {
      const _exhaustive: never = scenario;
      return _exhaustive;
    }
  }
}

export type AgentRunResult = {
  ok: boolean;
  text: string;
  message: string;
  latencyMs: number;
  model: string | null;
};

export function mockRunResult(id: AgentCliId, prompt: string, scenario: AgentMockScenario): AgentRunResult {
  const entry = AGENT_CATALOG.find((item) => item.id === id);
  if (!entry) return { ok: false, text: '', message: 'Unknown agent CLI.', latencyMs: 0, model: null };
  if (scenario === 'unavailable') {
    return { ok: false, text: '', message: 'No agent CLI is available.', latencyMs: 0, model: null };
  }
  const status = mockAgentDetection(scenario).agents.find((item) => item.id === id);
  if (!status?.installed) {
    return { ok: false, text: '', message: entry.label + ' is not installed.', latencyMs: 0, model: null };
  }
  if (status.login === 'logged-out') {
    return {
      ok: false,
      text: '',
      message: entry.label + ' is not logged in. Run: ' + entry.loginCommand,
      latencyMs: 0,
      model: null,
    };
  }
  return {
    ok: true,
    text: '[mock ' + entry.label + '] ' + prompt.slice(0, 80),
    message: 'Answered with ' + entry.label + ' using your local subscription.',
    latencyMs: entry.mockLatencyMs,
    model: entry.mockModel,
  };
}

export function inferModel(id: AgentCliId, out: string): string | null {
  const text = out.trim();
  switch (id) {
    case 'claude': {
      const match = text.match(/claude-[a-z0-9][a-z0-9.-]*/i);
      return match ? match[0] : null;
    }
    case 'codex': {
      const match = text.match(/gpt-[a-z0-9][a-z0-9.-]*/i);
      return match ? match[0] : null;
    }
    case 'gemini': {
      const match = text.match(/gemini-[a-z0-9][a-z0-9.-]*/i);
      return match ? match[0] : null;
    }
    default: {
      const _exhaustive: never = id;
      return _exhaustive;
    }
  }
}

export function orderAgentIds(preferred: AgentCliId | 'auto', fallback: AgentCliId[]): AgentCliId[] {
  const seen = new Set<AgentCliId>();
  const ordered: AgentCliId[] = [];
  if (preferred !== 'auto') {
    ordered.push(preferred);
    seen.add(preferred);
  }
  for (const id of fallback) {
    if (!isAgentCliId(id) || seen.has(id)) continue;
    ordered.push(id);
    seen.add(id);
  }
  for (const id of AGENT_IDS) {
    if (seen.has(id)) continue;
    ordered.push(id);
  }
  return ordered;
}
