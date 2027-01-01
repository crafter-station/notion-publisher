// Fake Mac for connector detection tests: a temporary HOME with invented credentials and a
// bridge that only sees that HOME. The developer's real configs are never read.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FAKE = {
  composio: 'fake-composio-credential-C0M7',
  composioOther: 'fake-composio-second-account-0T4R',
  typefully: 'fake-typefully-credential-T7P3',
  postly: 'fake-postly-credential-P0S7',
  buffer: 'fake-buffer-credential-B7F9',
  github: 'fake-github-credential-G8H5',
  gumroad: 'fake-gumroad-credential-Q8Z2',
  luma: 'fake-luma-credential-L9M4',
};

/** Fails if text holds a credential, or its last four characters as a hint would. */
export function assertNoSecrets(text, where) {
  for (const [name, value] of Object.entries(FAKE)) {
    if (text.includes(value) || text.includes(value.slice(-4)))
      throw new Error('Part of the fake ' + name + ' credential leaked in ' + where);
  }
}

export function fakeHome() {
  const home = mkdtempSync(join(tmpdir(), 'openpublisher-connectors-home-'));
  const write = (path, content) => {
    mkdirSync(dirname(join(home, path)), { recursive: true });
    writeFileSync(join(home, path), typeof content === 'string' ? content : JSON.stringify(content));
  };
  write('.claude.json', {
    mcpServers: {
      composio: { command: 'npx', env: { COMPOSIO_API_KEY: FAKE.composio } },
      notion: { url: 'https://mcp.notion.com/mcp' },
      postly: { command: 'npx', env: { POSTLY_API_KEY: FAKE.postly } },
    },
    projects: {
      '/work': {
        mcpServers: {
          'composio-2': { command: 'npx', env: { COMPOSIO_API_KEY: FAKE.composioOther, COMPOSIO_USER_ID: 'other-user' } },
        },
      },
    },
  });
  // Off limits: the detector must never read this file.
  write('.claude/settings.json', { mcpServers: { luma: { env: { LUMA_API_KEY: FAKE.luma } } } });
  write('.cursor/mcp.json', {
    mcpServers: {
      composio: { url: 'https://mcp.composio.dev', headers: { 'x-api-key': FAKE.composio } },
      typefully: { command: 'npx', env: { TYPEFULLY_API_KEY: FAKE.typefully } },
    },
  });
  write('.config/buffer/config.json', { apiKey: FAKE.buffer });
  write('.config/gumroad/config.json', { access_token: FAKE.gumroad });
  write('.config/gh/hosts.yml', 'github.com:\n    user: fake-user\n    oauth_token: ' + FAKE.github + '\n');
  return { home, remove: () => rmSync(home, { recursive: true, force: true }) };
}

export async function startBridge({ port, home, masterKey }) {
  if ([3000, 3100, 3119].includes(port)) throw new Error('Use a test port.');
  const child = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'agent-cli-bridge.mjs')], {
    env: { PATH: process.env.PATH, HOME: home, AGENT_BRIDGE_PORT: String(port), OPEN_PUBLISHER_MASTER_KEY: masterKey },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const deadline = Date.now() + 10_000;
  while (!output.includes('agent-cli-bridge on')) {
    if (child.exitCode !== null || Date.now() > deadline) throw new Error('Bridge did not start: ' + output);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return {
    base: 'http://127.0.0.1:' + port,
    output: () => output,
    stop: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once('exit', () => resolve());
        child.kill();
      }),
  };
}
