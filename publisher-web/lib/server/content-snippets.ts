import { z } from 'zod';
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import { canonical, candidatesFor } from './orchestrator';

export const SNIPPET_CATEGORIES = [
  'cta',
  'hashtags',
  'first_comment',
  'bio',
  'general',
] as const;

export type SnippetCategory = (typeof SNIPPET_CATEGORIES)[number];

export type ContentSnippetRecord = {
  id: string;
  name: string;
  category: SnippetCategory;
  content: string;
  channelScope: string | null;
  builtIn: boolean;
  createdBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

type SnippetRow = {
  id: string;
  name: string;
  category: string;
  content: string;
  channel_scope: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export const BUILT_IN_CONTENT_SNIPPETS: readonly ContentSnippetRecord[] = [
  {
    id: 'builtin-cta-newsletter',
    name: 'CTA Newsletter',
    category: 'cta',
    content:
      'Suscribete a la newsletter semanal para recibir guias practicas y lanzamientos: https://crafterstation.com/newsletter',
    channelScope: null,
    builtIn: true,
    createdBy: null,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'builtin-hashtags-builders',
    name: 'Hashtags Builders',
    category: 'hashtags',
    content: '#buildinpublic #opensource #devtools #indiehackers',
    channelScope: null,
    builtIn: true,
    createdBy: null,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'builtin-first-comment-link',
    name: 'Primer comentario con enlace',
    category: 'first_comment',
    content:
      'Enlace completo, demo y codigo aqui: https://crafterstation.com/open-publisher',
    channelScope: null,
    builtIn: true,
    createdBy: null,
    createdAt: null,
    updatedAt: null,
  },
];

const BUILT_IN_SNIPPET_IDS = new Set(
  BUILT_IN_CONTENT_SNIPPETS.map((snippet) => snippet.id),
);

const createSnippetSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  category: z.enum(SNIPPET_CATEGORIES).optional(),
  content: z.string().trim().min(1).max(2000),
  channelScope: z.string().trim().max(80).nullable().optional(),
});

function parseCategory(raw: string): SnippetCategory {
  return (SNIPPET_CATEGORIES as readonly string[]).includes(raw)
    ? (raw as SnippetCategory)
    : 'general';
}

function mapRow(row: SnippetRow): ContentSnippetRecord {
  const scope = row.channel_scope.trim();
  return {
    id: row.id,
    name: row.name,
    category: parseCategory(row.category),
    content: row.content,
    channelScope: scope ? canonical(scope) : null,
    builtIn: false,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listContentSnippets(request: Request) {
  const ctx = await context(request);
  const url = new URL(request.url);
  const categoryParam = url.searchParams.get('category')?.trim() ?? '';
  const channelParam = url.searchParams.get('channel')?.trim() ?? '';

  if (
    categoryParam &&
    !(SNIPPET_CATEGORIES as readonly string[]).includes(categoryParam)
  ) {
    throw new ApiError(
      400,
      'invalid_snippet_category',
      'Categoria de snippet no valida.',
    );
  }

  const normalizedChannel = channelParam ? canonical(channelParam) : '';

  const rows = await ctx.db
    .prepare(
      `SELECT id, name, category, content, channel_scope, created_by, created_at, updated_at
       FROM content_snippets
       WHERE workspace_id=?
       ORDER BY updated_at DESC, name ASC`,
    )
    .bind(ctx.workspaceId)
    .all<SnippetRow>();

  const merged = [...BUILT_IN_CONTENT_SNIPPETS, ...rows.results.map(mapRow)];
  const items = merged.filter((item) => {
    if (categoryParam && item.category !== categoryParam) return false;
    if (
      normalizedChannel &&
      item.channelScope &&
      item.channelScope !== normalizedChannel
    ) {
      return false;
    }
    return true;
  });

  return respond({
    items,
    liveAllowed: false,
  });
}

export async function createContentSnippet(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') {
    throw new ApiError(
      403,
      'editor_required',
      'Crear snippets reutilizables requiere acceso de edicion.',
    );
  }

  const parsed = createSnippetSchema.safeParse(await readInput(request));
  if (!parsed.success) {
    throw new ApiError(
      400,
      'invalid_snippet',
      'Indica un nombre, categoria valida y contenido de hasta 2000 caracteres.',
    );
  }

  let normalizedScope = '';
  if (parsed.data.channelScope && parsed.data.channelScope.trim()) {
    const ch = canonical(parsed.data.channelScope.trim());
    if (!candidatesFor(ch).length) {
      throw new ApiError(
        400,
        'unsupported_channel',
        `El canal ${parsed.data.channelScope} no tiene conectores compatibles.`,
      );
    }
    normalizedScope = ch;
  }

  const category: SnippetCategory = parsed.data.category ?? 'general';
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await ctx.db
    .prepare(
      `INSERT INTO content_snippets
        (id, workspace_id, name, category, content, channel_scope, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      ctx.workspaceId,
      parsed.data.name,
      category,
      parsed.data.content,
      normalizedScope,
      ctx.userId,
      now,
      now,
    )
    .run();

  const snippet: ContentSnippetRecord = {
    id,
    name: parsed.data.name,
    category,
    content: parsed.data.content,
    channelScope: normalizedScope || null,
    builtIn: false,
    createdBy: ctx.userId,
    createdAt: now,
    updatedAt: now,
  };

  return respond({ ...snippet, liveAllowed: false }, 201);
}

export async function deleteContentSnippet(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') {
    throw new ApiError(
      403,
      'editor_required',
      'Eliminar snippets reutilizables requiere acceso de edicion.',
    );
  }

  const trimmedId = id.trim();
  if (!trimmedId) {
    throw new ApiError(400, 'invalid_snippet_id', 'ID de snippet no valido.');
  }
  if (BUILT_IN_SNIPPET_IDS.has(trimmedId)) {
    throw new ApiError(
      400,
      'builtin_snippet_readonly',
      'Los snippets integrados son de solo lectura y no se pueden eliminar.',
    );
  }

  const deleted = await ctx.db
    .prepare('DELETE FROM content_snippets WHERE workspace_id=? AND id=?')
    .bind(ctx.workspaceId, trimmedId)
    .run();
  if (!deleted.meta?.changes) {
    throw new ApiError(
      404,
      'snippet_not_found',
      'No se encontro el snippet reutilizable.',
    );
  }

  return respond({ deleted: true, id: trimmedId, liveAllowed: false });
}
