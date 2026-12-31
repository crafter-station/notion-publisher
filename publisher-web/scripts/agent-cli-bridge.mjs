#!/usr/bin/env node
// Loopback bridge that lets the local dev server detect and call local agent CLIs.
// The Cloudflare dev runtime cannot spawn processes, so this Node process does it.
// It binds 127.0.0.1 only and reports login state only from each CLI's own status command.
// It also lists connectors configured on this Mac (names only) and, for an explicit
// import, returns that one credential encrypted with the vault master key.
// Requests sent by web pages are rejected.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadOrCreateMasterKeyHex } from './credential-master-node.mjs';

const PORT = Number(process.env.AGENT_BRIDGE_PORT || 3119);
const AGY_BIN = 'agy';
const AGY_MODEL = 'gemini-4-neon-low';
const AGENT_RUN_TIMEOUT_MS = 90000;

const AGENTS = [
  {
    id: 'claude',
    label: 'Claude Code',
    bin: 'claude',
    statusArgs: ['auth', 'status'],
    generate: (p) => ['-p', p, '--setting-sources', 'local', '--output-format', 'text'],
  },
  {
    id: 'codex',
    label: 'Codex CLI',
    bin: 'codex',
    statusArgs: ['login', 'status'],
    generate: (p) => ['exec', '--skip-git-repo-check', p],
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    bin: 'gemini',
    statusArgs: null,
    generate: (p) => ['-p', p],
  },
];



function firstJsonObject(text) {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === String.fromCharCode(92)) escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function parseAgyOutput(out) {
  const trimmed = String(out || '').trim();
  const start = trimmed.indexOf('{');
  if (start >= 0) {
    try {
      const blob = firstJsonObject(trimmed);
      if (!blob) throw new Error('no json');
      const data = JSON.parse(blob);
      if (data && typeof data === 'object' && ('response' in data || 'status' in data || 'error' in data)) {
        return {
          text: typeof data.response === 'string' ? data.response.trim() : '',
          error: typeof data.error === 'string' ? data.error.trim() : '',
          status: typeof data.status === 'string' ? data.status : '',
          reason: typeof data.finished_reason === 'string' ? data.finished_reason : '',
        };
      }
    } catch {}
  }
  return { text: trimmed, error: '', status: '', reason: '' };
}

function geminiFailureMessage(parsed, code, usageText) {
  const detail = parsed.error || parsed.reason || parsed.status || ('exit ' + code);
  const five = /Gemini Models\s+Five Hour Limit Remaining\s+(\d+(?:\.\d+)?)%/i.exec(usageText || '');
  const quota = five && Number(five[1]) === 0
    ? ' Gemini five-hour limit remaining is 0%.'
    : '';
  return 'Gemini via agy returned no text: ' + detail + '.' + quota;
}

function agyGenerateArgs(prompt) {
  return [
    '-p',
    prompt,
    '--model',
    AGY_MODEL,
    '--output-format',
    'json',
    '--print-timeout',
    '75s',
    '--disable-slash-commands',
  ];
}

function discoverOrcaClaudeConfigDir() {
  if (process.env.CLAUDE_CONFIG_DIR && process.env.CLAUDE_CONFIG_DIR.trim()) {
    return null;
  }
  const home = process.env.HOME || os.homedir();
  if (!home) return null;
  const profilesRoot = path.join(home, 'Library', 'Application Support', 'orca', 'claude-profiles');
  let entries;
  try {
    entries = readdirSync(profilesRoot, { withFileTypes: true });
  } catch {
    return null;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const candidateHome = path.join(profilesRoot, entry.name, 'home');
    if (existsSync(path.join(candidateHome, '.claude.json'))) {
      return candidateHome;
    }
  }
  return null;
}

function claudeEnv() {
  const dir = discoverOrcaClaudeConfigDir();
  return dir ? { CLAUDE_CONFIG_DIR: dir } : undefined;
}

function resolveBin(bin) {
  const home = os.homedir();
  for (const dir of (process.env.PATH || '').split(path.delimiter).concat([path.join(home, '.local/bin'), path.join(home, '.npm-global/bin'), '/opt/homebrew/bin', '/usr/local/bin'])) {
    if (dir && existsSync(path.join(dir, bin))) return path.join(dir, bin);
  }
  return null;
}

function run(file, args, timeoutMs, separateErrors = false, extraEnv) {
  return new Promise((resolve) => {
    const child = spawn(file, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NO_COLOR: '1', ...extraEnv },
    });
    let out = '';
    let errorOut = '';
    const timer = setTimeout(() => { child.kill(); resolve({ code: -1, out: separateErrors ? out + errorOut : out }); }, timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => { if (separateErrors) errorOut += d; else out += d; });
    child.on('error', (e) => { clearTimeout(timer); resolve({ code: -2, out: e.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? -1, out: code === 0 && out.trim() ? out : out + errorOut }); });
  });
}

function inferAgyLogin(code, out) {
  const text = out.toLowerCase();
  if (/not logged in|not authenticated|unauthenticated|sign in|login required/.test(text)) {
    return 'logged-out';
  }
  const geminiLines = out.split(/\r?\n/).filter((line) => /gemini\s+models/i.test(line));
  if (geminiLines.length > 0) {
    const percentages = [];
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

function inferLogin(id, code, out) {
  const text = out.toLowerCase();
  if (id === 'claude') {
    if (/"loggedin"\s*:\s*true/.test(text)) return 'logged-in';
    if (/"loggedin"\s*:\s*false/.test(text)) return 'logged-out';
  }
  if (/not logged in/.test(text)) return 'logged-out';
  if (/logged in/.test(text)) return 'logged-in';
  if (code !== 0 && /login|sign in|auth/.test(text)) return 'logged-out';
  return 'unknown';
}

async function detect() {
  const agents = [];
  for (const a of AGENTS) {
    if (a.id === 'gemini') {
      const agyFile = resolveBin(AGY_BIN);
      if (agyFile) {
        const v = await run(agyFile, ['--version'], 8000);
        if (v.code === 0) {
          const s = await run(agyFile, ['usage'], 15000);
          agents.push({
            id: a.id,
            label: a.label,
            command: AGY_BIN,
            installed: true,
            version: v.out.trim().split('\n')[0].slice(0, 60),
            login: inferAgyLogin(s.code, s.out),
            loginCheck: AGY_BIN + ' usage',
          });
          continue;
        }
      }
    }
    const file = resolveBin(a.bin);
    if (!file) {
      agents.push({ id: a.id, label: a.label, command: a.bin, installed: false, version: null, login: 'unknown', loginCheck: 'Not found on PATH or common install folders.' });
      continue;
    }
    const extraEnv = a.id === 'claude' ? claudeEnv() : undefined;
    const v = await run(file, ['--version'], 8000, false, extraEnv);
    let login = 'unknown';
    let loginCheck = 'No status command for this CLI; use Test to confirm.';
    if (a.statusArgs) {
      const s = await run(file, a.statusArgs, 15000, false, extraEnv);
      login = inferLogin(a.id, s.code, s.out);
      loginCheck = a.bin + ' ' + a.statusArgs.join(' ');
    }
    agents.push({ id: a.id, label: a.label, command: a.bin, installed: v.code === 0, version: v.code === 0 ? v.out.trim().split('\n')[0].slice(0, 60) : null, login, loginCheck });
  }
  return { agents, runtime: 'bridge' };
}

async function generate(id, prompt) {
  const a = AGENTS.find((x) => x.id === id);
  if (!a) return { ok: false, text: '', message: 'Unknown agent CLI.' };
  if (id === 'gemini') {
    const agyFile = resolveBin(AGY_BIN);
    if (agyFile) {
      const r = await run(agyFile, agyGenerateArgs(prompt), AGENT_RUN_TIMEOUT_MS, true);
      const parsed = parseAgyOutput(r.out);
      if (parsed.text) {
        return { ok: true, text: parsed.text, message: 'Generated with ' + a.label + ' using your local subscription.', model: AGY_MODEL };
      }
      const usage = await run(agyFile, ['usage'], 15000);
      return { ok: false, text: '', message: geminiFailureMessage(parsed, r.code, usage.out), model: AGY_MODEL };
    }
  }
  const file = resolveBin(a.bin);
  if (!file) return { ok: false, text: '', message: a.label + ' is not installed.' };
  const extraEnv = id === 'claude' ? claudeEnv() : undefined;
  const r = await run(file, a.generate(prompt), AGENT_RUN_TIMEOUT_MS, true, extraEnv);
  if (r.code !== 0) return { ok: false, text: '', message: a.label + ' exited with code ' + r.code + '. Check that it is logged in.' };
  return { ok: true, text: r.out.trim(), message: 'Generated with ' + a.label + ' using your local subscription.' };
}

const MAX_BODY_BYTES = 1_000_000;
const ALLOWED_HOSTS = new Set(['127.0.0.1:' + PORT, 'localhost:' + PORT]);

// Browsers attach Origin or Sec-Fetch-Site to requests made by pages; the app's server does not.
// The Host check stops DNS rebinding, where a page's own hostname resolves to 127.0.0.1.
function fromWebPage(req) {
  const site = req.headers['sec-fetch-site'];
  return Boolean(req.headers.origin) || (site !== undefined && site !== 'none') || !ALLOWED_HOSTS.has(req.headers.host || '');
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

// The detector is TypeScript shared with the app, so load it through tsx on first use.
let connectorModules;
function loadConnectorModules() {
  connectorModules ??= (async () => {
    const { tsImport } = await import('tsx/esm/api');
    const [detect, seal, vault] = await Promise.all([
      tsImport('../lib/server/local-connector-detect.ts', import.meta.url),
      tsImport('../lib/bridge-seal.ts', import.meta.url),
      tsImport('../lib/credential-crypto.ts', import.meta.url),
    ]);
    return { ...detect, ...seal, ...vault };
  })();
  connectorModules.catch(() => { connectorModules = undefined; });
  return connectorModules;
}

async function listLocalConnectors() {
  const { detectLocalConnectors } = await loadConnectorModules();
  return { status: 200, body: { items: (await detectLocalConnectors()).items } };
}

async function extractLocalConnector(data) {
  const detectionId = typeof data?.detectionId === 'string' ? data.detectionId : '';
  const nonce = typeof data?.nonce === 'string' ? data.nonce : '';
  if (!detectionId || nonce.length < 16) return { status: 400, body: { error: 'invalid_request' } };
  const { extractLocalConnectorSecrets, sealBridgePayload, parseMasterKey } = await loadConnectorModules();
  const found = await extractLocalConnectorSecrets(detectionId);
  if (!found) return { status: 404, body: { error: 'detection_not_found' } };
  if (!Object.keys(found.credentials).length) return { status: 409, body: { error: 'no_credential' } };
  const sealed = await sealBridgePayload(
    { nonce, detectionId, credentials: found.credentials },
    parseMasterKey(loadOrCreateMasterKeyHex()),
  );
  return { status: 200, body: { sealed } };
}

async function answerConnectors(res, operation) {
  let result;
  try {
    result = await operation();
  } catch {
    // Never forward the reason: parser and process errors can quote file contents.
    result = { status: 500, body: { error: 'local_connectors_failed' } };
  }
  res.statusCode = result.status;
  res.end(JSON.stringify(result.body));
}

http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (fromWebPage(req)) {
    res.statusCode = 403;
    res.end(JSON.stringify({ error: 'forbidden' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/local-connectors') {
    await answerConnectors(res, listLocalConnectors);
    return;
  }
  if (req.method === 'POST' && req.url === '/local-connectors/extract') {
    const data = await readJson(req);
    await answerConnectors(res, () => extractLocalConnector(data));
    return;
  }
  if (req.method === 'GET' && req.url === '/agents') {
    res.end(JSON.stringify(await detect()));
    return;
  }
  if (req.method === 'POST' && req.url === '/run') {
    const data = (await readJson(req)) ?? {};
    const prompt = String(data.prompt || 'Reply with the single word: ready');
    const result = prompt.length > 100000
      ? { ok: false, text: '', message: 'The prompt is too long.' }
      : await generate(data.agent, prompt);
    res.statusCode = result.ok ? 200 : 502;
    res.end(JSON.stringify(result));
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'not found' }));
}).listen(PORT, '127.0.0.1', () => console.log('agent-cli-bridge on http://127.0.0.1:' + PORT));
