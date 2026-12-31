#!/usr/bin/env node
// Loopback bridge that lets the local dev server detect and call local agent CLIs.
// The Cloudflare dev runtime cannot spawn processes, so this Node process does it.
// It binds 127.0.0.1 only, never reads credential files, and reports login state
// only from each CLI's own status command.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.AGENT_BRIDGE_PORT || 3119);
const AGENTS = [
  { id: 'claude', label: 'Claude Code', bin: 'claude', statusArgs: ['auth', 'status'], generate: (p) => ['-p', p] },
  { id: 'codex', label: 'Codex CLI', bin: 'codex', statusArgs: ['login', 'status'], generate: (p) => ['exec', '--skip-git-repo-check', p] },
  { id: 'gemini', label: 'Gemini CLI', bin: 'gemini', statusArgs: null, generate: (p) => ['-p', p] },
];

function resolveBin(bin) {
  const home = os.homedir();
  for (const dir of (process.env.PATH || '').split(path.delimiter).concat([path.join(home, '.local/bin'), path.join(home, '.npm-global/bin'), '/opt/homebrew/bin', '/usr/local/bin'])) {
    if (dir && existsSync(path.join(dir, bin))) return path.join(dir, bin);
  }
  return null;
}

function run(file, args, timeoutMs, separateErrors = false) {
  return new Promise((resolve) => {
    const child = spawn(file, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NO_COLOR: '1' } });
    let out = '';
    let errorOut = '';
    const timer = setTimeout(() => { child.kill(); resolve({ code: -1, out }); }, timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => { if (separateErrors) errorOut += d; else out += d; });
    child.on('error', (e) => { clearTimeout(timer); resolve({ code: -2, out: e.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? -1, out: code === 0 ? out : out + errorOut }); });
  });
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
    const file = resolveBin(a.bin);
    if (!file) {
      agents.push({ id: a.id, label: a.label, command: a.bin, installed: false, version: null, login: 'unknown', loginCheck: 'Not found on PATH or common install folders.' });
      continue;
    }
    const v = await run(file, ['--version'], 8000);
    let login = 'unknown';
    let loginCheck = 'No status command for this CLI; use Test to confirm.';
    if (a.statusArgs) {
      const s = await run(file, a.statusArgs, 15000);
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
  const file = resolveBin(a.bin);
  if (!file) return { ok: false, text: '', message: a.label + ' is not installed.' };
  const r = await run(file, a.generate(prompt), 120000, true);
  if (r.code !== 0) return { ok: false, text: '', message: a.label + ' exited with code ' + r.code + '. Check that it is logged in.' };
  return { ok: true, text: r.out.trim(), message: 'Generated with ' + a.label + ' using your local subscription.' };
}

http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'GET' && req.url === '/agents') {
    res.end(JSON.stringify(await detect()));
    return;
  }
  if (req.method === 'POST' && req.url === '/run') {
    let body = '';
    for await (const chunk of req) body += chunk;
    let data = {};
    try { data = JSON.parse(body || '{}'); } catch {}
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
