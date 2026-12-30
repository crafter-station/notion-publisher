#!/usr/bin/env node
// publisher-cli: agent-friendly CLI over the Open Publisher local API.
// Dry-run only. It never publishes live and never prints credentials.

const DEFAULT_BASE = 'http://localhost:3000';

const HELP = {
  name: 'publisher-cli',
  usage: 'publisher <command> [options]',
  commands: {
    health: 'Provider health from GET /api/v1/accounts/health and connector readiness from GET /api/v1/connectors',
    channels: 'Channel catalog with provider routes from GET /api/v1/channels',
    'draft create': 'Create a draft: --title <text> --body <text> [--body-file <path>]',
    simulate: 'Dry-run simulation: --draft <id> --channels <A,B,C>',
    fanout: 'Propose channels and per-channel variants: --draft <id> [--type social|launch|game|stream|music|event|article] or --body <text> [--title <text>]',
    accounts: 'Provider accounts (instances): list | add --provider <id> [--label <text>] [--env <ENV_VAR_NAME>] | rename --id <id> --label <text> | remove --id <id> | map (aggregated channel map)',
    brands: 'Brands: list | create --name <text> [--handle <text>] | set-draft --draft <id> --brand <id> | resolve --draft <id> --channels <A,B>',
    schedule: 'Dry-run schedule: --draft <id> --channels <A,B,C> --at <ISO datetime with offset>',
  },
  options: {
    '--json': 'Print one JSON object to stdout (default when stdout is not a TTY)',
    '--base <url>': 'Local server origin, default ' + DEFAULT_BASE + ' (localhost only)',
    '--help': 'Show this help',
  },
  exitCodes: { 0: 'ok', 1: 'request failed', 2: 'usage error' },
};

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const key = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
      if (eq !== -1) flags[key] = arg.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[key] = argv[++i];
      else flags[key] = true;
    } else positional.push(arg);
  }
  return { positional, flags };
}

function emit(flags, payload, human) {
  const json = flags.json === true || flags.json === 'true' || !process.stdout.isTTY;
  if (json) process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
  else process.stdout.write(human(payload) + '\n');
}

function fail(flags, code, message, exitCode = 1) {
  const payload = { ok: false, error: { code, message } };
  if (flags.json === true || !process.stdout.isTTY) process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
  else process.stderr.write(code + ': ' + message + '\n');
  process.exit(exitCode);
}

function localBase(flags) {
  const raw = typeof flags.base === 'string' ? flags.base : process.env.OPEN_PUBLISHER_URL || DEFAULT_BASE;
  const url = new URL(raw);
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw Object.assign(new Error('Only a local http://localhost server is allowed.'), { code: 'non_local_base' });
  }
  return url.origin;
}

async function localSession(base) {
  const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) throw Object.assign(new Error('Local sign-in did not return a session.'), { code: 'local_sign_in_failed' });
  return cookie;
}

async function api(base, cookie, path, method = 'GET', body) {
  const response = await fetch(base + '/api/v1/' + path, {
    method,
    headers: { cookie, origin: base, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
  });
  const text = await response.text();
  let value;
  try { value = JSON.parse(text); } catch { value = { raw: text.slice(0, 500) }; }
  if (!response.ok) {
    const err = value && value.error ? value.error : {};
    throw Object.assign(new Error(err.message || 'HTTP ' + response.status), { code: err.code || 'http_' + response.status, status: response.status });
  }
  return value;
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || positional.length === 0) {
    emit(flags, { ok: true, help: HELP }, () => [
      HELP.usage,
      ...Object.entries(HELP.commands).map(([k, v]) => '  ' + k.padEnd(14) + v),
      ...Object.entries(HELP.options).map(([k, v]) => '  ' + k.padEnd(14) + v),
    ].join('\n'));
    return;
  }
  const command = positional[0] === 'draft' && positional[1] === 'create' ? 'draft create' : positional[0];
  const sub = positional[1] || 'list';
  if (!HELP.commands[command]) fail(flags, 'unknown_command', 'Unknown command: ' + positional.join(' '), 2);

  let base;
  try { base = localBase(flags); } catch (e) { fail(flags, e.code, e.message, 2); }

  try {
    const cookie = await localSession(base);

    if (command === 'health') {
      const [accounts, connectors] = await Promise.all([
        api(base, cookie, 'accounts/health'),
        api(base, cookie, 'connectors'),
      ]);
      const payload = {
        ok: true,
        command,
        liveAllowed: false,
        summary: accounts.summary,
        accounts: accounts.items,
        connectors: (connectors.items || []).map((c) => ({
          id: c.id,
          capabilityMode: c.capabilityMode,
          configured: c.configured,
          channels: c.channels,
          gateReasons: c.gateReasons,
        })),
      };
      emit(flags, payload, (p) => [
        'Health (dry-run): ' + JSON.stringify(p.summary),
        ...p.connectors.map((c) => '  ' + c.id.padEnd(22) + c.capabilityMode.padEnd(14) + (c.configured ? 'configured' : 'keys missing')),
      ].join('\n'));
      return;
    }

    if (command === 'channels') {
      const data = await api(base, cookie, 'channels');
      const items = data.items || data.channels || data;
      emit(flags, { ok: true, command, items }, (p) => (Array.isArray(p.items) ? p.items.map((c) => '  ' + (c.name || c.id)).join('\n') : JSON.stringify(p.items)));
      return;
    }

    if (command === 'draft create') {
      let body = typeof flags.body === 'string' ? flags.body : '';
      if (typeof flags['body-file'] === 'string') {
        const { readFile } = await import('node:fs/promises');
        body = await readFile(flags['body-file'], 'utf8');
      }
      const title = typeof flags.title === 'string' ? flags.title : '';
      if (!title && !body) fail(flags, 'missing_content', 'Pass --title or --body.', 2);
      const draft = await api(base, cookie, 'drafts', 'POST', { title, body, versions: {}, channelSettings: {} });
      emit(flags, { ok: true, command, draft }, (p) => 'Draft ' + p.draft.id + ' saved (revision ' + p.draft.revision + ').');
      return;
    }

    if (command === 'fanout') {
      let title = typeof flags.title === 'string' ? flags.title : '';
      let body = typeof flags.body === 'string' ? flags.body : '';
      let contentType = typeof flags.type === 'string' ? flags.type : '';
      if (typeof flags.draft === 'string') {
        const data = await api(base, cookie, 'drafts/' + encodeURIComponent(flags.draft));
        const draft = data.draft || data;
        title = title || draft.title || '';
        body = body || draft.body || '';
        contentType = contentType || draft.channelSettings?.content_type || '';
      }
      if (!title && !body) fail(flags, 'missing_content', 'Pass --draft <id> or --body <text>.', 2);
      const result = await api(base, cookie, 'fan-out', 'POST', { title, body, contentType: contentType || 'social' });
      emit(flags, { ok: true, command, ...result }, (p) => [
        'Fan-out (' + p.provider + ', ' + p.contentType + ', dry-run):',
        ...p.proposals.map((x) => '  ' + String(x.channelName).padEnd(20) + x.reason),
      ].join('\n'));
      return;
    }

    if (command === 'schedule') {
      const draftId = typeof flags.draft === 'string' ? flags.draft : '';
      const channels = typeof flags.channels === 'string' ? flags.channels.split(',').map((c) => c.trim()).filter(Boolean) : [];
      const at = typeof flags.at === 'string' ? flags.at : '';
      if (!draftId || !channels.length || !at) fail(flags, 'missing_arguments', 'Pass --draft <id>, --channels <A,B> and --at <ISO datetime>.', 2);
      if (!/(Z|[+-]\d{2}:\d{2})$/.test(at) || Number.isNaN(Date.parse(at))) fail(flags, 'invalid_schedule', '--at must be an ISO datetime with offset, e.g. 2027-01-10T15:00:00-05:00.', 2);
      const result = await api(base, cookie, 'drafts/' + encodeURIComponent(draftId) + '/orchestrate', 'POST', { channels, scheduledAt: at });
      emit(flags, { ok: true, command, liveAllowed: false, scheduledAt: at, ...result }, (p) => [
        'Scheduled dry-run ' + (p.run?.id || '') + ' at ' + p.scheduledAt + ' status ' + (p.run?.status || ''),
        ...(p.items || []).map((i) => '  ' + String(i.channelId).padEnd(20) + String(i.connectorId).padEnd(22) + i.status),
      ].join('\n'));
      return;
    }

    if (command === 'accounts') {
      let data;
      if (sub === 'list') data = await api(base, cookie, 'provider-instances');
      else if (sub === 'add') {
        if (typeof flags.provider !== 'string') fail(flags, 'missing_arguments', 'Pass --provider <id>.', 2);
        const body = { provider: flags.provider };
        if (typeof flags.label === 'string') body.label = flags.label;
        if (typeof flags.env === 'string') body.envVarName = flags.env;
        if (typeof flags.channels === 'string') body.channels = flags.channels.split(',').map((c) => c.trim()).filter(Boolean);
        data = await api(base, cookie, 'provider-instances', 'POST', body);
      } else if (sub === 'rename') {
        if (typeof flags.id !== 'string' || typeof flags.label !== 'string') fail(flags, 'missing_arguments', 'Pass --id <id> and --label <text>.', 2);
        data = await api(base, cookie, 'provider-instances/' + encodeURIComponent(flags.id), 'PATCH', { label: flags.label });
      } else if (sub === 'remove') {
        if (typeof flags.id !== 'string') fail(flags, 'missing_arguments', 'Pass --id <id>.', 2);
        data = await api(base, cookie, 'provider-instances/' + encodeURIComponent(flags.id), 'DELETE');
      } else if (sub === 'map') data = await api(base, cookie, 'provider-instances');
      else fail(flags, 'unknown_command', 'Unknown accounts subcommand: ' + sub, 2);
      emit(flags, { ok: true, command: 'accounts ' + sub, liveAllowed: false, ...data }, (p) => sub === 'map'
        ? (p.channelMap || []).map((e) => '  ' + e.channel.padEnd(22) + e.routes.map((r) => 'via ' + r.providerLabel + ' · ' + r.accountLabel).join(', ')).join('\n')
        : (p.instances || []).map((i) => '  ' + i.id + '  ' + (i.providerLabel + ' · ' + i.label).padEnd(32) + i.envVarName.padEnd(34) + i.health + '  ' + i.channels.join(',')).join('\n'));
      return;
    }

    if (command === 'brands') {
      let data;
      if (sub === 'list') data = await api(base, cookie, 'brands');
      else if (sub === 'create') {
        if (typeof flags.name !== 'string') fail(flags, 'missing_arguments', 'Pass --name <text>.', 2);
        data = await api(base, cookie, 'brands', 'POST', { name: flags.name, handle: typeof flags.handle === 'string' ? flags.handle : '' });
      } else if (sub === 'set-draft') {
        if (typeof flags.draft !== 'string' || typeof flags.brand !== 'string') fail(flags, 'missing_arguments', 'Pass --draft <id> and --brand <id>.', 2);
        data = await api(base, cookie, 'drafts/' + encodeURIComponent(flags.draft) + '/brand', 'PUT', { brandId: flags.brand });
      } else if (sub === 'resolve') {
        if (typeof flags.draft !== 'string' || typeof flags.channels !== 'string') fail(flags, 'missing_arguments', 'Pass --draft <id> and --channels <A,B>.', 2);
        data = await api(base, cookie, 'brands/resolve', 'POST', { draftId: flags.draft, channels: flags.channels.split(',').map((c) => c.trim()).filter(Boolean) });
      } else fail(flags, 'unknown_command', 'Unknown brands subcommand: ' + sub, 2);
      emit(flags, { ok: true, command: 'brands ' + sub, liveAllowed: false, ...data }, (p) => p.brands
        ? p.brands.map((b) => '  ' + b.id + '  ' + b.name + ' ' + b.handle + '\n' + b.routes.map((r) => '      ' + r.channel.padEnd(14) + r.routeText + '  ' + r.envVarName + (r.note ? '  (' + r.note + ')' : '')).join('\n')).join('\n')
        : p.resolutions
          ? p.resolutions.map((r) => '  ' + r.channel.padEnd(14) + (r.resolved ? r.routeText + '  ' + r.envVarName : r.reason)).join('\n')
          : JSON.stringify(p));
      return;
    }

    if (command === 'simulate') {
      const draftId = typeof flags.draft === 'string' ? flags.draft : '';
      const channels = typeof flags.channels === 'string' ? flags.channels.split(',').map((c) => c.trim()).filter(Boolean) : [];
      if (!draftId || !channels.length) fail(flags, 'missing_arguments', 'Pass --draft <id> and --channels <A,B>.', 2);
      const result = await api(base, cookie, 'drafts/' + encodeURIComponent(draftId) + '/orchestrate', 'POST', { channels });
      emit(flags, { ok: true, command, liveAllowed: false, ...result }, (p) => [
        'Simulation ' + (p.run?.id || '') + ' mode ' + (p.run?.mode || '') + ' status ' + (p.run?.status || ''),
        ...(p.items || []).map((i) => '  ' + String(i.channelId).padEnd(20) + String(i.connectorId).padEnd(22) + i.status),
      ].join('\n'));
      return;
    }
  } catch (e) {
    fail(flags, e.code || 'request_failed', e.message || String(e));
  }
}

main();
