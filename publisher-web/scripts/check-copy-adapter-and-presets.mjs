import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { validateChannelCaption } from '../lib/caption-validator.ts';
import { adaptCopyForChannel } from '../lib/copy-adapter.ts';
import { threadPosts } from '../lib/thread-content.ts';
import { api } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

// 1. Deterministic local copy adapter assertions (zero LLM / zero network calls)
const longCopy =
  'Lanzamos Open Publisher para orquestar publicaciones multicanal desde una sola base de borradores. [embed video] ' +
  'Cada canal recibe validacion de limites, seleccion inteligente de archivos y previsualizacion realista antes de simular. ' +
  'El enrutamiento combina Typefully, Postly, Composio y conectores nativos manteniendo strict dry-run por defecto. ' +
  'Ademas puedes guardar presets reutilizables de campana para lanzar en X, LinkedIn, Bluesky, Mastodon, Threads y Dev.to sin repetir configuracion.';

// 1a. X (>280 chars splits into numbered thread parts <= 280 chars each, compatible with thread-content.ts)
const xAdapted = adaptCopyForChannel({
  title: 'Lanzamiento Open Publisher',
  body: longCopy,
  channelId: 'X',
});
assert(xAdapted.threadParts && xAdapted.threadParts.length >= 2, 'Long X copy must split into multiple thread parts');
assert.equal(xAdapted.adaptedText.includes('[embed video]'), false);
const parsedParts = threadPosts(xAdapted.adaptedText);
assert.deepEqual(parsedParts, xAdapted.threadParts);
for (let i = 0; i < parsedParts.length; i += 1) {
  const part = parsedParts[i];
  assert(
    part.startsWith(`${i + 1}/${parsedParts.length} `),
    `Part ${i + 1} must start with "${i + 1}/${parsedParts.length} "`,
  );
  assert(
    Array.from(part).length <= 280,
    `Part ${i + 1} exceeds 280 chars (${Array.from(part).length})`,
  );
}
const xValidation = validateChannelCaption('X', xAdapted.adaptedText, {
  connectorId: 'typefully',
});
assert.equal(xValidation.valid, true, 'Adapted X thread must pass Typefully validation');
// Deterministic check: calling twice returns identical result
assert.deepEqual(
  adaptCopyForChannel({
    title: 'Lanzamiento Open Publisher',
    body: longCopy,
    channelId: 'X',
  }),
  xAdapted,
);

// 1b. Bluesky (<= 300 chars with ellipsis + warning when condensed)
const bskyAdapted = adaptCopyForChannel({
  title: 'Lanzamiento Open Publisher',
  body: longCopy,
  channelId: 'Bluesky',
});
assert(Array.from(bskyAdapted.adaptedText).length <= 300, 'Bluesky copy must be <= 300 chars');
assert(bskyAdapted.adaptedText.endsWith('...'), 'Condensed Bluesky copy must end with ellipsis');
assert.equal(bskyAdapted.adaptedText.includes('[embed video]'), false);
assert(bskyAdapted.warnings.length >= 1, 'Condensed Bluesky copy must emit warning');
assert.equal(
  validateChannelCaption('Bluesky', bskyAdapted.adaptedText).valid,
  true,
);

// 1c. Threads & Mastodon (<= 500 chars)
for (const ch of ['Threads', 'Mastodon']) {
  const res = adaptCopyForChannel({
    title: 'Lanzamiento Open Publisher',
    body: longCopy + ' ' + longCopy,
    channelId: ch,
  });
  assert(Array.from(res.adaptedText).length <= 500, `${ch} copy must be <= 500 chars`);
  assert(res.warnings.length >= 1, `${ch} condensed copy must emit warning`);
  assert.equal(validateChannelCaption(ch, res.adaptedText).valid, true);
}

// 1d. LinkedIn (keeps full copy <= 3000 chars, strips [embed video], reports hook/fold ~210)
const liAdapted = adaptCopyForChannel({
  title: 'Lanzamiento Open Publisher',
  body: longCopy,
  channelId: 'LinkedIn',
});
assert.equal(liAdapted.adaptedText.includes('[embed video]'), false);
assert(
  liAdapted.changes.some((c) => c.includes('210')),
  'LinkedIn adaptation must report ~210 char hook/fold length',
);
assert.equal(validateChannelCaption('LinkedIn', liAdapted.adaptedText).valid, true);

// 1e. Dev.to (strips [embed video], extracts up to 4 clean alphanumeric tags, passes validateChannelCaption)
const devtoAdapted = adaptCopyForChannel({
  title: 'Orquestacion TypeScript y Cloudflare D1 para publicadores',
  body: 'Guia tecnica con #NextJS #OpenSource y ejemplo practico.\n\n[embed video]\n\nTodo corre en modo dry-run.',
  channelId: 'DevTo',
});
assert.equal(devtoAdapted.channelId, 'Devto');
assert.equal(devtoAdapted.adaptedText.includes('[embed video]'), false);
assert(Array.isArray(devtoAdapted.suggestedTags));
assert(devtoAdapted.suggestedTags.length >= 1 && devtoAdapted.suggestedTags.length <= 4);
for (const tag of devtoAdapted.suggestedTags) {
  assert(/^[a-z0-9]{2,30}$/.test(tag), `Invalid Dev.to tag: ${tag}`);
}
const devtoValidation = validateChannelCaption('Devto', devtoAdapted.adaptedText, {
  title: 'Orquestacion TypeScript y Cloudflare D1 para publicadores',
  tags: devtoAdapted.suggestedTags,
});
assert.equal(
  devtoValidation.valid,
  true,
  `Adapted Dev.to copy must pass validateChannelCaption: ${devtoValidation.errors.join('; ')}`,
);

// 1f. Additional channels: Discord, Telegram, Reddit, Instagram, TikTok, Email
const discordRes = adaptCopyForChannel({
  title: 'Evento',
  body: 'Hola comunidad. '.repeat(200),
  channelId: 'Discord',
});
assert(Array.from(discordRes.adaptedText).length <= 2000);
assert(discordRes.warnings.length >= 1);

const emailRes = adaptCopyForChannel({
  title: '',
  body: 'Newsletter semanal [embed video]',
  channelId: 'Email',
});
assert.equal(emailRes.adaptedText.includes('[embed video]'), false);
assert(emailRes.warnings.length >= 1);

// 1g. Slice 11 developer, newsletter, and launch channels
for (const ch of ['Hashnode', 'Medium', 'Ghost']) {
  const adapted = adaptCopyForChannel({
    title: 'Guia practica de arquitectura local con TypeScript',
    body: 'Ejemplo tecnico con #TypeScript #Cloudflare #OpenSource.\n\n[embed video]',
    channelId: ch,
  });
  assert.equal(adapted.channelId, ch);
  assert.equal(adapted.adaptedText.includes('[embed video]'), false);
  assert(Array.isArray(adapted.suggestedTags));
  assert(adapted.suggestedTags.length >= 1 && adapted.suggestedTags.length <= 5);
  assert.equal(
    validateChannelCaption(ch, adapted.adaptedText, {
      title: 'Guia practica de arquitectura local con TypeScript',
      tags: adapted.suggestedTags,
    }).valid,
    true,
  );
}

const substackRes = adaptCopyForChannel({
  title: 'Edicion #11: Publicador local multicanal',
  body: 'Resumen semanal en Markdown.\n\n[embed video]',
  channelId: 'Substack',
});
assert.equal(substackRes.adaptedText.includes('[embed video]'), false);
assert.equal(
  validateChannelCaption('Substack', substackRes.adaptedText, {
    title: 'Edicion #11: Publicador local multicanal',
  }).valid,
  true,
);

const phRes = adaptCopyForChannel({
  title: 'Open Publisher',
  body: longCopy + ' ' + longCopy,
  channelId: 'Product Hunt',
});
assert.equal(phRes.channelId, 'ProductHunt');
assert(Array.from(phRes.adaptedText).length <= 500);
assert(Array.from(phRes.adaptedText).length > 260);
assert(phRes.suggestedTags && phRes.suggestedTags.length <= 3);
assert(phRes.warnings.length >= 1);
assert.equal(
  validateChannelCaption('ProductHunt', phRes.adaptedText, {
    connectorId: 'native_producthunt',
    title: 'Open Publisher',
    tagline: 'Local-first multichannel dry-run publisher',
    tags: phRes.suggestedTags,
  }).valid,
  true,
);

const hnNoisy = adaptCopyForChannel({
  title: 'INSANE MIND-BLOWING LAUNCH TOOL!!!',
  body: 'Check our #opensource project for local dry-run.',
  channelId: 'Hacker News',
});
assert.equal(hnNoisy.channelId, 'HackerNews');
assert.equal(hnNoisy.adaptedText.includes('#opensource'), false);
assert(hnNoisy.warnings.length >= 3);
const hnClean = validateChannelCaption('HackerNews', 'Built a local dry-run router.', {
  title: 'Show HN: Open Publisher local dry-run router',
});
assert.equal(hnClean.valid, true);
assert.equal(hnClean.warnings.length, 0);

// 2. API CRUD for /api/v1/presets
const listed = await api('presets');
assert.equal(listed.liveAllowed, undefined);
assert(Array.isArray(listed.items));
const builtIns = listed.items.filter((p) => p.builtIn);
assert.equal(builtIns.length, 3, 'Expected 3 built-in starter presets');

const launchPreset = builtIns.find((p) => p.name === 'Lanzamiento producto');
assert(launchPreset, 'Missing Lanzamiento producto starter preset');
assert.deepEqual(launchPreset.channels, [
  'X',
  'LinkedIn',
  'Threads',
  'Bluesky',
  'Mastodon',
  'Devto',
]);
assert.equal(launchPreset.staggerMode, 'stagger_15m');

const brewPreset = builtIns.find((p) => p.name === 'Distilled Brew');
assert(brewPreset, 'Missing Distilled Brew starter preset');
assert.deepEqual(brewPreset.channels, ['X', 'Telegram']);
assert.deepEqual(brewPreset.preferredConnectors, {
  X: 'native_x',
  Telegram: 'native_telegram',
});
assert.equal(brewPreset.staggerMode, 'same');

const eventsPreset = builtIns.find((p) => p.name === 'Comunidad y eventos');
assert(eventsPreset, 'Missing Comunidad y eventos starter preset');
assert.deepEqual(eventsPreset.channels, [
  'LumaEventPage',
  'Discord',
  'Telegram',
  'LinkedIn',
]);
assert.equal(eventsPreset.staggerMode, 'lima_windows');

// Built-in delete MUST be rejected with 400
const rejectedBuiltInDelete = await api(
  'presets/' + encodeURIComponent(launchPreset.id),
  'DELETE',
  undefined,
  400,
);
assert.equal(rejectedBuiltInDelete.error.code, 'builtin_preset_readonly');

// Create custom preset (also testing DevTo alias canonicalization)
const presetName = 'Preset E2E ' + Date.now().toString(36);
const created = await api(
  'presets',
  'POST',
  {
    name: presetName,
    description: 'Preset temporal de verificacion',
    channels: ['X', 'DevTo', 'LinkedIn'],
    preferredConnectors: {
      X: 'typefully',
      DevTo: 'native_devto',
    },
    staggerMode: 'stagger_30m',
  },
  201,
);
assert.equal(created.liveAllowed, undefined);
assert.equal(created.builtIn, false);
assert.equal(created.name, presetName);
assert.deepEqual(created.channels, ['X', 'Devto', 'LinkedIn']);
assert.deepEqual(created.preferredConnectors, {
  X: 'typefully',
  Devto: 'native_devto',
});
assert.equal(created.staggerMode, 'stagger_30m');

// List confirms custom preset is persisted
const afterCreate = await api('presets');
assert(
  afterCreate.items.some((p) => p.id === created.id && p.name === presetName),
  'Created preset must be returned by GET /api/v1/presets',
);

// 3. MCP list_campaign_presets returns built-in + custom presets cleanly
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
  redirect: 'manual',
});
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert(cookie, 'Local sign-in required for MCP check');
const tokenHeaders = {
  cookie,
  origin: base,
  'Content-Type': 'application/json',
  connection: 'close',
};
const issued = await fetch(base + '/api/v1/tokens', {
  method: 'POST',
  headers: tokenHeaders,
  body: JSON.stringify({ name: 'Presets MCP test', access: 'read' }),
});
assert.equal(issued.status, 201);
const token = await issued.json();
const mcpClient = new Client({ name: 'presets-mcp-check', version: '1.0.0' });
try {
  await mcpClient.connect(
    new StreamableHTTPClientTransport(new URL(base + '/api/v1/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + token.token } },
    }),
  );
  const tools = await mcpClient.listTools();
  const presetTool = tools.tools.find((t) => t.name === 'list_campaign_presets');
  assert(presetTool, 'MCP list_campaign_presets tool must be registered');
  assert.equal(presetTool.annotations.readOnlyHint, true);

  const mcpRes = await mcpClient.callTool({
    name: 'list_campaign_presets',
    arguments: {},
  });
  assert(!mcpRes.isError, 'MCP list_campaign_presets must succeed');
  const payload = mcpRes.structuredContent;
  assert.equal(payload.liveAllowed, undefined);
  assert(Array.isArray(payload.items));
  assert(payload.items.filter((p) => p.builtIn).length === 3);
  assert(payload.items.some((p) => p.id === created.id));
} finally {
  await mcpClient.close();
  const revoke = await fetch(base + '/api/v1/tokens/' + token.id, {
    method: 'DELETE',
    headers: tokenHeaders,
  });
  assert.equal(revoke.status, 200);
}

// Delete custom preset and confirm removal
const deleted = await api(
  'presets/' + encodeURIComponent(created.id),
  'DELETE',
);
assert.equal(deleted.deleted, true);
assert.equal(deleted.id, created.id);
assert.equal(deleted.liveAllowed, undefined);

const afterDelete = await api('presets');
assert.equal(
  afterDelete.items.some((p) => p.id === created.id),
  false,
  'Deleted custom preset must no longer appear in GET /api/v1/presets',
);

console.log(
  'Copy adapter unit checks (X thread, Bluesky, Threads/Mastodon, LinkedIn, Dev.to), /api/v1/presets CRUD, and MCP list_campaign_presets passed.',
);
