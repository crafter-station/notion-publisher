/**
 * Adds Slice 25 measurement columns when an existing local D1 file
 * already passed migration 0017 and has not replayed 0018 yet.
 */
type SqlStatement = {
  all<T>(): Promise<{ results?: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
  bind(...values: unknown[]): SqlStatement;
};

type SqlDatabase = {
  prepare(query: string): SqlStatement;
};

const COLUMNS = [
  ['width', 'ALTER TABLE media_uploads ADD COLUMN width INTEGER'],
  ['height', 'ALTER TABLE media_uploads ADD COLUMN height INTEGER'],
  ['duration_sec', 'ALTER TABLE media_uploads ADD COLUMN duration_sec REAL'],
] as const;

export async function applyMediaDimensionColumns(db: SqlDatabase) {
  const table = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'media_uploads'")
    .first<{ name: string }>();
  if (!table?.name) return;
  const info = await db.prepare('PRAGMA table_info(media_uploads)').all<{ name: string }>();
  const present = new Set((info.results ?? []).map((row) => row.name));
  for (const [name, ddl] of COLUMNS) {
    if (present.has(name)) continue;
    try {
      await db.prepare(ddl).run();
      present.add(name);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/duplicate column/i.test(message)) throw error;
    }
  }
  const migrations = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations'")
    .first<{ name: string }>();
  if (!migrations?.name) return;
  await db
    .prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0018_media_dimensions')")
    .run()
    .catch(() => undefined);
}

let pending: Promise<void> | null = null;

export function ensureMediaDimensionColumns(db: SqlDatabase) {
  if (!pending) {
    pending = applyMediaDimensionColumns(db).catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}
