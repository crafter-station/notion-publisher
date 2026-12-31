import { context, handle, respond, ApiError, database } from '../../../../../lib/server/context';
import { readInput } from '../../../../../lib/server/drafts';

export const dynamic = 'force-dynamic';

async function setup(request: Request, write: boolean, id: string) {
  const ctx = await context(request, write);
  if (write && ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  if (!id) throw new ApiError(400, 'invalid_input', 'Save the draft before storing its chat.');
  const db = database();
  const draft = await db.prepare('SELECT id FROM drafts WHERE workspace_id = ? AND id = ?').bind(ctx.workspaceId, id).first();
  if (!draft) throw new ApiError(404, 'not_found', 'Draft not found.');
  await db.prepare('CREATE TABLE IF NOT EXISTS ai_chats (workspace_id TEXT NOT NULL, draft_id TEXT NOT NULL, messages TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (workspace_id, draft_id))').run();
  return { ctx, db };
}

export const GET = (request: Request) => handle(async () => {
  const id = new URL(request.url).searchParams.get('draftId') ?? '';
  const { ctx, db } = await setup(request, false, id);
  const row = await db.prepare('SELECT messages FROM ai_chats WHERE workspace_id = ? AND draft_id = ?')
    .bind(ctx.workspaceId, id).first<{ messages: string }>();
  return respond({ messages: row ? JSON.parse(row.messages) : [] });
});

export const PUT = (request: Request) => handle(async () => {
  const raw = await readInput(request) as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object' || typeof raw.draftId !== 'string' || !Array.isArray(raw.messages) || raw.messages.length > 40) {
    throw new ApiError(400, 'invalid_input', 'Invalid chat.');
  }
  const { ctx, db } = await setup(request, true, raw.draftId);
  const messages = raw.messages.map((m: unknown) => {
    const item = m as Record<string, unknown> | null;
    if (!item || (item.role !== 'user' && item.role !== 'assistant') || typeof item.content !== 'string' || item.content.length > 20000) {
      throw new ApiError(400, 'invalid_input', 'Invalid chat message.');
    }
    return {
      role: item.role,
      content: item.content,
      source: typeof item.source === 'string' ? item.source.slice(0, 500) : '',
      createdAt: typeof item.createdAt === 'string' ? item.createdAt.slice(0, 40) : new Date().toISOString(),
    };
  });
  if (!messages.length) {
    await db.prepare('DELETE FROM ai_chats WHERE workspace_id = ? AND draft_id = ?').bind(ctx.workspaceId, raw.draftId).run();
  } else {
    await db.prepare('INSERT INTO ai_chats (workspace_id, draft_id, messages, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(workspace_id, draft_id) DO UPDATE SET messages = excluded.messages, updated_at = excluded.updated_at')
      .bind(ctx.workspaceId, raw.draftId, JSON.stringify(messages), new Date().toISOString()).run();
  }
  return respond({ messages });
});
