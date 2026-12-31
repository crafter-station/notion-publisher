#!/usr/bin/env node
// Starts the vinext dev server on an internal loopback port and exposes it on
// localhost:3000 through two loopback-only listeners (127.0.0.1 and ::1).
// Nothing listens on LAN or other interfaces.
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { loadOrCreateMasterKeyHex } from './credential-master-node.mjs';

const PUBLIC_PORT = Number(process.env.LOOPBACK_PORT || 3000);
const INTERNAL_PORT = Number(process.env.LOOPBACK_INTERNAL_PORT || 3100);
const INTERNAL_HOST = '127.0.0.1';

const token = randomUUID();
const child = spawn(
  process.execPath,
  ['node_modules/vinext/dist/cli.js', 'dev', '--port', String(INTERNAL_PORT), '--hostname', INTERNAL_HOST],
  { stdio: 'inherit', env: { ...process.env, OPEN_PUBLISHER_SCHEDULER_TOKEN: token, OPEN_PUBLISHER_MASTER_KEY: process.env.OPEN_PUBLISHER_MASTER_KEY || loadOrCreateMasterKeyHex() } },
);

function proxyRequest(req, res) {
  const upstream = http.request(
    { host: INTERNAL_HOST, port: INTERNAL_PORT, method: req.method, path: req.url, headers: req.headers },
    (up) => {
      res.writeHead(up.statusCode || 502, up.headers);
      up.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('Dev server is starting.');
  });
  req.pipe(upstream);
}

function proxyUpgrade(req, socket, head) {
  const upstream = net.connect(INTERNAL_PORT, INTERNAL_HOST, () => {
    const lines = [req.method + ' ' + req.url + ' HTTP/' + req.httpVersion];
    for (let i = 0; i < req.rawHeaders.length; i += 2) lines.push(req.rawHeaders[i] + ': ' + req.rawHeaders[i + 1]);
    upstream.write(lines.join('\r\n') + '\r\n\r\n');
    if (head && head.length) upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
}

const servers = [];
for (const host of ['127.0.0.1', '::1']) {
  const server = http.createServer(proxyRequest);
  server.on('upgrade', proxyUpgrade);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ port: PUBLIC_PORT, host, ipv6Only: host === '::1' }, resolve);
  });
  servers.push(server);
  console.log('[loopback-dev] listening on ' + (host === '::1' ? '[::1]' : host) + ':' + PUBLIC_PORT + ' -> ' + INTERNAL_HOST + ':' + INTERNAL_PORT);
}

function shutdown() {
  for (const s of servers) s.close();
  child.kill('SIGTERM');
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
child.on('exit', (code) => {
  for (const s of servers) s.close();
  process.exit(code ?? 0);
});

let ticking = false;
setInterval(async () => {
  if (ticking) return;
  ticking = true;
  try {
    const response = await fetch('http://' + INTERNAL_HOST + ':' + INTERNAL_PORT + '/api/v1/publications/tick', {
      method: 'POST', redirect: 'error', headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) console.warn('[scheduler] HTTP', response.status);
    await response.body?.cancel();
  } catch {
    console.warn('[scheduler] Local server unavailable');
  } finally {
    ticking = false;
  }
}, 15000).unref();
