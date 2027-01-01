import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import { validateDraftBrand } from './brands';
import { draftFromFeedItem, parseFeed, type ParsedFeed } from '../sources/feed-parse';

// Run 24: generic RSS/JSON feed source.
// Reads a public feed URL (GET only) and turns chosen items into local drafts.
// Saved feed URLs live in a local table created on demand. Nothing is published.

type FeedRow = {
  id: string;
  url: string;
  title: string;
  format: string;
  item_count: number;
  last_status: string;
  last_checked_at: string | null;
  created_at: string;
};

async function ensureTable(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS feed_sources (
        id text PRIMARY KEY NOT NULL,
        workspace_id text NOT NULL,
        url text NOT NULL,
        title text NOT NULL DEFAULT '',
        format text NOT NULL DEFAULT '',
        item_count integer NOT NULL DEFAULT 0,
        last_status text NOT NULL DEFAULT 'not_checked',
        last_checked_at text,
        created_at text NOT NULL,
        UNIQUE (workspace_id, url)
      )`,
    )
    .run();
}

function checkUrl(raw: unknown) {
  let url: URL;
  try {
    url = new URL(typeof raw === 'string' ? raw.trim() : '');
  } catch {
    throw new ApiError(400, 'invalid_feed_url', 'Enter a valid feed URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new ApiError(400, 'invalid_feed_url', 'The feed URL must use http or https.');
  if (url.username || url.password)
    throw new ApiError(400, 'invalid_feed_url', 'Do not put credentials in the feed URL.');
  return url.toString();
}

async function readFeed(url: string): Promise<ParsedFeed & { status: number }> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { accept: 'application/rss+xml, application/atom+xml, application/feed+json, application/json, application/xml, text/xml, */*' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new ApiError(502, 'feed_unreachable', 'Could not reach the feed URL.');
  }
  if (!response.ok)
    throw new ApiError(502, 'feed_http_error', 'The feed responded with HTTP ' + response.status + '.');
  const text = (await response.text()).slice(0, 2_000_000);
  try {
    const parsed = parseFeed(text);
    if (!parsed.items.length)
      throw new ApiError(422, 'feed_empty', 'No items found. Use an RSS, Atom or JSON Feed URL.');
    return { ...parsed, status: response.status };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(422, 'feed_unreadable', 'The feed could not be parsed as RSS, Atom or JSON.');
  }
}

function serialize(row: FeedRow) {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    format: row.format,
    itemCount: row.item_count,
    lastStatus: row.last_status,
    lastCheckedAt: row.last_checked_at,
  };
}

export async function listFeeds(request: Request) {
  const ctx = await context(request);
  await ensureTable(ctx.db);
  const rows = await ctx.db
    .prepare('SELECT * FROM feed_sources WHERE workspace_id=? ORDER BY created_at')
    .bind(ctx.workspaceId)
    .all<FeedRow>();
  return respond({ items: (rows.results ?? []).map(serialize) });
}

export async function saveFeed(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureTable(ctx.db);
  const input = (await readInput(request)) as Record<string, unknown>;
  const url = checkUrl(input.url);
  const feed = await readFeed(url);
  const now = new Date().toISOString();
  await ctx.db
    .prepare(
      `INSERT INTO feed_sources (id, workspace_id, url, title, format, item_count, last_status, last_checked_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(workspace_id, url) DO UPDATE SET title=excluded.title, format=excluded.format, item_count=excluded.item_count, last_status=excluded.last_status, last_checked_at=excluded.last_checked_at`,
    )
    .bind(crypto.randomUUID(), ctx.workspaceId, url, feed.title, feed.format, feed.items.length, 'ok', now, now)
    .run();
  const row = await ctx.db
    .prepare('SELECT * FROM feed_sources WHERE workspace_id=? AND url=?')
    .bind(ctx.workspaceId, url)
    .first<FeedRow>();
  return respond({ item: row ? serialize(row) : null, feed: { format: feed.format, title: feed.title, items: feed.items } }, 201);
}

export async function deleteFeed(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  await ensureTable(ctx.db);
  await ctx.db.prepare('DELETE FROM feed_sources WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, id).run();
  return respond({ ok: true });
}

export async function previewFeed(request: Request) {
  await context(request);
  const url = checkUrl(new URL(request.url).searchParams.get('url'));
  const feed = await readFeed(url);
  return respond({ url, format: feed.format, title: feed.title, items: feed.items, readOnly: true });
}

export async function draftFromFeed(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Editing access required.');
  const input = (await readInput(request)) as Record<string, unknown>;
  const url = checkUrl(input.url);
  const itemId = typeof input.itemId === 'string' ? input.itemId : '';
  const requestedBrand = input.brandId;
  const brandId =
    requestedBrand === undefined || requestedBrand === null || requestedBrand === ''
      ? null
      : await validateDraftBrand(ctx.db, ctx.workspaceId, ctx.role, requestedBrand);
  const feed = await readFeed(url);
  const item = feed.items.find((i) => i.id === itemId);
  if (!item) throw new ApiError(404, 'feed_item_not_found', 'That item is no longer in the feed. Load it again.');
  const draft = draftFromFeedItem(item);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const insertDraft = ctx.db
    .prepare(
      'INSERT INTO drafts (id,workspace_id,title,body,versions,channel_settings,status,revision,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?,?,?)',
    )
    .bind(id, ctx.workspaceId, draft.title, draft.body, '{}', '{}', 'draft', ctx.userId, ctx.userId, now, now);
  if (brandId) {
    await ctx.db.batch([
      insertDraft,
      ctx.db
        .prepare(
          'INSERT INTO draft_brands (workspace_id, draft_id, brand_id, updated_at) VALUES (?,?,?,?) ON CONFLICT(workspace_id, draft_id) DO NOTHING',
        )
        .bind(ctx.workspaceId, id, brandId, now),
    ]);
  } else {
    await insertDraft.run();
  }
  return respond({ draft: { id, title: draft.title, body: draft.body, brandId }, source: { url, itemId, format: feed.format } }, 201);
}
