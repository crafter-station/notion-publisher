import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { validateChannelCaption } from '../lib/caption-validator.ts';
import {
  FIRST_COMMENT_CHANNELS,
  parseChannelSettings,
  resolveFirstComment,
} from '../lib/channel-settings.ts';
import { compilePostizDryRunPayload } from '../lib/postiz-dry-run.ts';
import {
  applyUtmToText,
  buildChannelUtmUrl,
  slugifyUtm,
} from '../lib/utm-builder.ts';
import { api } from './dispatch-fixture.mjs';
import { base } from './local-test-url.mjs';

// 1. Deterministic UTM Link Builder checks (zero network calls)
assert.equal(slugifyUtm('Lanzamiento Q2 2026!'), 'lanzamiento-q2-2026');
assert.equal(slugifyUtm('  Café & Código -- Perú  '), 'cafe-codigo-peru');

const preservedUrl = buildChannelUtmUrl(
  'https://crafterstation.com/open-publisher?ref=hero&tab=docs#demo',
  {
    channelId: 'X / Twitter',
    campaign: 'Lanzamiento Slice 13',
    content: 'Primer Bloque',
  },
);
const parsedPreserved = new URL(preservedUrl);
assert.equal(parsedPreserved.searchParams.get('ref'), 'hero');
assert.equal(parsedPreserved.searchParams.get('tab'), 'docs');
assert.equal(parsedPreserved.searchParams.get('utm_source'), 'x');
assert.equal(parsedPreserved.searchParams.get('utm_medium'), 'social');
assert.equal(
  parsedPreserved.searchParams.get('utm_campaign'),
  'lanzamiento-slice-13',
);
assert.equal(parsedPreserved.searchParams.get('utm_content'), 'primer-bloque');
assert.equal(parsedPreserved.hash, '#demo');

for (const newsletterCh of ['Email', 'Substack', 'Ghost']) {
  const built = new URL(
    buildChannelUtmUrl('https://crafterstation.com/news', {
      channelId: newsletterCh,
      campaign: 'Weekly Digest',
    }),
  );
  assert.equal(
    built.searchParams.get('utm_medium'),
    'newsletter',
    `${newsletterCh} must default utm_medium to newsletter`,
  );
  assert.equal(
    built.searchParams.get('utm_source'),
    newsletterCh.toLowerCase(),
  );
}

const rawCopy =
  'Lee la guia en https://crafterstation.com/docs?lang=es#top, prueba la demo (https://crafterstation.com/demo). ' +
  'Tambien mira https://en.wikipedia.org/wiki/TypeScript_(language).';
const taggedCopy = applyUtmToText(rawCopy, {
  channelId: 'LinkedIn',
  campaign: 'Launch 2026',
});
assert.equal(taggedCopy.updatedUrls, 3);
assert(
  taggedCopy.text.includes(
    'https://crafterstation.com/docs?lang=es&utm_source=linkedin&utm_medium=social&utm_campaign=launch-2026#top,',
  ),
  'Comma after URL with query + hash must be preserved cleanly',
);
assert(
  taggedCopy.text.includes(
    '(https://crafterstation.com/demo?utm_source=linkedin&utm_medium=social&utm_campaign=launch-2026).',
  ),
  'Closing parenthesis and period after URL must be preserved cleanly',
);
assert(
  taggedCopy.text.includes(
    'https://en.wikipedia.org/wiki/TypeScript_(language)?utm_source=linkedin&utm_medium=social&utm_campaign=launch-2026.',
  ),
  'Balanced parentheses inside URL path must stay intact while trailing period stays outside',
);
assert.deepEqual(
  applyUtmToText(rawCopy, { channelId: 'LinkedIn', campaign: 'Launch 2026' }),
  taggedCopy,
  'UTM tagging must be deterministic',
);
assert.equal(
  applyUtmToText('Texto sin enlaces.', { channelId: 'X', campaign: 'test' })
    .updatedUrls,
  0,
);

// 2. First-Comment settings & caption validation checks
assert.deepEqual([...FIRST_COMMENT_CHANNELS], [
  'X',
  'LinkedIn',
  'Instagram',
  'Threads',
  'Bluesky',
  'YouTube',
  'Mastodon',
]);
const parsedSettings = parseChannelSettings({
  first_comment_X: 'Demo aqui: https://crafterstation.com',
  first_comment_LinkedIn: 'Mas detalles en el primer comentario.',
});
assert.equal(
  resolveFirstComment(parsedSettings, 'X'),
  'Demo aqui: https://crafterstation.com',
);
assert.equal(
  resolveFirstComment(parsedSettings, 'LinkedIn'),
  'Mas detalles en el primer comentario.',
);
assert.equal(resolveFirstComment(parsedSettings, 'Devto'), '');

assert.equal(
  validateChannelCaption('X', 'Post principal', {
    firstComment: 'Auto-plug corto',
  }).valid,
  true,
);
const overLimitFc = validateChannelCaption('X', 'Post principal', {
  firstComment: 'x'.repeat(281),
});
assert.equal(overLimitFc.valid, false);
assert(overLimitFc.errors.some((e) => e.includes('280')));

const placeholderFc = validateChannelCaption('LinkedIn', 'Post principal', {
  firstComment: 'Ver [link] aqui',
});
assert.equal(placeholderFc.valid, false);

const unsupportedFc = validateChannelCaption('Devto', '# Body', {
  tags: ['web'],
  firstComment: 'No aplica en Dev.to',
});
assert.equal(unsupportedFc.valid, true);
assert(unsupportedFc.warnings.some((w) => w.includes('not supported')));

// Postiz payload keeps existing contract when firstComment is omitted, includes it when present
const postizWithoutFc = compilePostizDryRunPayload({
  channelId: 'X',
  integrationId: 'int-1',
  title: 'Test',
  text: 'Hello X',
});
assert.equal('firstComment' in postizWithoutFc.payload, false);
const postizWithFc = compilePostizDryRunPayload({
  channelId: 'X',
  integrationId: 'int-1',
  title: 'Test',
  text: 'Hello X',
  settings: { first_comment_X: 'Plug link: https://crafterstation.com' },
});
assert.equal(
  postizWithFc.payload.firstComment,
  'Plug link: https://crafterstation.com',
);

// 3. Content Snippets D1 CRUD API checks
assert.equal((await fetch(base + '/api/v1/snippets')).status, 401);
const initialList = await api('snippets');
assert.equal(initialList.liveAllowed, undefined);
assert(Array.isArray(initialList.items) && initialList.items.length >= 3);
for (const expectedId of [
  'builtin-cta-newsletter',
  'builtin-hashtags-builders',
  'builtin-first-comment-link',
]) {
  const found = initialList.items.find((item) => item.id === expectedId);
  assert(found && found.builtIn === true, `Missing built-in ${expectedId}`);
}

const filteredCta = await api('snippets?category=cta');
assert(filteredCta.items.every((item) => item.category === 'cta'));
await api('snippets?category=unknown', 'GET', undefined, 400);

const createdSnippet = await api(
  'snippets',
  'POST',
  {
    name: 'CTA Demo Slice 13',
    category: 'cta',
    content: 'Prueba la demo local en https://crafterstation.com/demo',
    channelScope: 'X',
  },
  201,
);
assert.equal(createdSnippet.builtIn, false);
assert.equal(createdSnippet.channelScope, 'X');
assert.equal(createdSnippet.liveAllowed, undefined);

const afterCreate = await api('snippets?channel=X');
assert(afterCreate.items.some((item) => item.id === createdSnippet.id));
const otherChannel = await api('snippets?channel=LinkedIn');
assert(!otherChannel.items.some((item) => item.id === createdSnippet.id));

// Built-in snippets cannot be deleted
await api('snippets/builtin-cta-newsletter', 'DELETE', undefined, 400);

// Custom snippet deletes cleanly and 404s on repeat
const deleted = await api('snippets/' + createdSnippet.id, 'DELETE', undefined, 200);
assert.equal(deleted.deleted, true);
await api('snippets/' + createdSnippet.id, 'DELETE', undefined, 404);

// 4. Dry-run orchestration includes firstComment when present, omits when absent, validates length
const draftWithPlug = await api(
  'drafts',
  'POST',
  {
    title: 'Slice 13 First Comment Check',
    body: 'Lanzamiento en https://crafterstation.com/open-publisher',
    versions: {
      X: 'Hilo corto en X',
      LinkedIn: 'Post detallado en LinkedIn',
      Threads: 'Resumen en Threads',
    },
    channelSettings: {
      first_comment_X: 'Enlace directo: https://crafterstation.com/x',
      first_comment_LinkedIn: 'Recurso completo en este primer comentario.',
      first_comment_Threads: 'Mas contexto aqui.',
    },
  },
  201,
);
const orchWithPlug = await api(
  'drafts/' + draftWithPlug.id + '/orchestrate',
  'POST',
  {
    channels: ['X', 'LinkedIn', 'Threads'],
    preferredConnectors: {
      X: 'native_x',
      LinkedIn: 'composio_linkedin',
      Threads: 'postiz',
    },
  },
  201,
);
assert.equal(
  orchWithPlug.items[0].payloadPreview.firstComment,
  'Enlace directo: https://crafterstation.com/x',
);
assert.equal(
  orchWithPlug.items[1].payloadPreview.firstComment,
  'Recurso completo en este primer comentario.',
);
assert.equal(
  orchWithPlug.items[2].payloadPreview.firstComment,
  'Mas contexto aqui.',
);
assert(orchWithPlug.items.every((item) => item.captionValidation.valid));

const draftWithoutPlug = await api(
  'drafts',
  'POST',
  {
    title: 'Slice 13 No First Comment',
    body: 'Sin auto-plug',
    versions: { X: 'Solo texto en X' },
    channelSettings: {},
  },
  201,
);
const orchWithoutPlug = await api(
  'drafts/' + draftWithoutPlug.id + '/orchestrate',
  'POST',
  { channels: ['X'], preferredConnectors: { X: 'native_x' } },
  201,
);
assert.equal('firstComment' in orchWithoutPlug.items[0].payloadPreview, false);

const draftOverLimitPlug = await api(
  'drafts',
  'POST',
  {
    title: 'Slice 13 Over Limit First Comment',
    body: 'Texto valido',
    versions: { X: 'Texto valido en X' },
    channelSettings: { first_comment_X: 'a'.repeat(290) },
  },
  201,
);
const orchOverLimit = await api(
  'drafts/' + draftOverLimitPlug.id + '/orchestrate',
  'POST',
  { channels: ['X'], preferredConnectors: { X: 'native_x' } },
  201,
);
assert.equal(orchOverLimit.items[0].captionValidation.valid, false);
assert(orchOverLimit.items[0].gateReasons.includes('invalid_caption'));

// 5. MCP list_content_snippets check over Streamable HTTP
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', {
  redirect: 'manual',
});
const headers = {
  cookie: login.headers.get('set-cookie').split(';')[0],
  origin: base,
  'Content-Type': 'application/json',
};
const tokenRes = await fetch(base + '/api/v1/tokens', {
  method: 'POST',
  headers,
  body: JSON.stringify({ name: 'Slice 13 MCP check', access: 'read' }),
});
assert.equal(tokenRes.status, 201);
const token = await tokenRes.json();
const client = new Client({ name: 'slice-13-check', version: '1.0.0' });
try {
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + '/api/v1/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + token.token } },
    }),
  );
  const tools = await client.listTools();
  const snippetTool = tools.tools.find(
    (t) => t.name === 'list_content_snippets',
  );
  assert(snippetTool, 'list_content_snippets MCP tool must be registered');
  assert.equal(snippetTool.annotations.readOnlyHint, true);
  const res = await client.callTool({
    name: 'list_content_snippets',
    arguments: { category: 'first_comment' },
  });
  assert(!res.isError);
  assert.equal(res.structuredContent.liveAllowed, undefined);
  assert(
    res.structuredContent.items.some(
      (i) => i.id === 'builtin-first-comment-link',
    ),
  );
} finally {
  await client.close();
  await fetch(base + '/api/v1/tokens/' + token.id, {
    method: 'DELETE',
    headers: { cookie: headers.cookie, origin: base },
  });
}

console.log(
  'Slice 13 checks passed: UTM builder, snippets D1 CRUD + MCP, first-comment validation and dry-run payload inclusion.',
);
