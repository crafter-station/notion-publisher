import { z } from 'zod';
import {
  DEFAULT_SCHEDULING_WINDOWS,
  EVERGREEN_CADENCES,
  EvergreenWindowError,
  LIMA_TIMEZONE,
  mergeSchedulingWindows,
  normalizeChannels,
  simulateEvergreenSchedule,
  type EvergreenCadence,
  type SchedulingWindow,
} from '../evergreen-windows';
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';

const DAY = z.number().int().min(0).max(6);
const CADENCE = z.enum(EVERGREEN_CADENCES);
const CHANNEL = z.string().trim().min(1).max(80);

const windowPutSchema = z.strictObject({
  channel: CHANNEL,
  timezone: z.literal(LIMA_TIMEZONE).optional(),
  allowedDays: z.array(DAY).min(1).max(7),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  quietHoursNote: z.string().trim().max(240).optional(),
  maxPerDay: z.number().int().min(1).max(24),
  dryRunOnly: z.literal(true).optional(),
  liveAllowed: z.literal(false).optional(),
});

const ruleFields = {
  title: z.string().trim().min(1).max(160),
  cadence: CADENCE,
  channels: z.array(CHANNEL).min(1).max(12),
  maxRepeats: z.number().int().min(1).max(12),
  cooldownDays: z.number().int().min(1).max(60),
  preferredHourLima: z.number().int().min(0).max(23),
  draftId: z.string().trim().min(1).max(80).nullable().optional(),
  active: z.boolean().optional(),
  dryRunOnly: z.literal(true).optional(),
  liveAllowed: z.literal(false).optional(),
};

const createRuleSchema = z.strictObject(ruleFields);

const patchRuleSchema = z.strictObject({
  title: ruleFields.title.optional(),
  cadence: ruleFields.cadence.optional(),
  channels: ruleFields.channels.optional(),
  maxRepeats: ruleFields.maxRepeats.optional(),
  cooldownDays: ruleFields.cooldownDays.optional(),
  preferredHourLima: ruleFields.preferredHourLima.optional(),
  draftId: ruleFields.draftId,
  active: ruleFields.active,
  dryRunOnly: ruleFields.dryRunOnly,
  liveAllowed: ruleFields.liveAllowed,
});

const previewSchema = z.strictObject({
  ruleId: z.string().trim().min(1).max(80).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  cadence: CADENCE.optional(),
  channels: z.array(CHANNEL).min(1).max(12).optional(),
  maxRepeats: z.number().int().min(1).max(12).optional(),
  cooldownDays: z.number().int().min(1).max(60).optional(),
  preferredHourLima: z.number().int().min(0).max(23).optional(),
  startIsoUtc: z.iso.datetime({ offset: true }).optional(),
  dryRunOnly: z.literal(true).optional(),
  liveAllowed: z.literal(false).optional(),
});

type WindowRow = {
  id: string;
  team_id: string;
  channel: string;
  timezone: string;
  allowed_days_json: string;
  start_hour: number;
  end_hour: number;
  quiet_hours_note: string;
  max_per_day: number;
  updated_at: string;
};

type RuleRow = {
  id: string;
  team_id: string;
  draft_id: string | null;
  title: string;
  cadence: string;
  channels_json: string;
  max_repeats: number;
  cooldown_days: number;
  preferred_hour_lima: number;
  active: number;
  dry_run_only: number;
  created_at: string;
  updated_at: string;
};

export type EvergreenRuleRecord = {
  id: string;
  teamId: string;
  draftId: string | null;
  title: string;
  cadence: EvergreenCadence;
  channels: string[];
  maxRepeats: number;
  cooldownDays: number;
  preferredHourLima: number;
  active: boolean;
  dryRunOnly: true;
  createdAt: string;
  updatedAt: string;
};

const FLAGS = {
  dryRunOnly: true as const,
  liveAllowed: false as const,
  externalCallsMade: 0 as const,
};

const RULE_ID = /^[A-Za-z0-9_-]{1,80}$/;

let ensured: Promise<void> | null = null;

function editorGuard(role: string) {
  if (role === 'approver') {
    throw new ApiError(
      403,
      'editor_required',
      'Esta accion requiere acceso de edicion.',
    );
  }
}

function invalid(code: string, message: string): never {
  throw new ApiError(400, code, message);
}

function asWindowError(error: unknown, code: string): never {
  if (error instanceof EvergreenWindowError) {
    const separation = error.message.includes('separate channels');
    invalid(separation ? 'channel_separation' : code, error.message);
  }
  throw error;
}

async function ensureOnce(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS channel_scheduling_windows (
        id text PRIMARY KEY NOT NULL,
        team_id text NOT NULL,
        channel text NOT NULL,
        timezone text DEFAULT 'America/Lima' NOT NULL,
        allowed_days_json text NOT NULL,
        start_hour integer NOT NULL,
        end_hour integer NOT NULL,
        quiet_hours_note text DEFAULT '' NOT NULL,
        max_per_day integer NOT NULL,
        updated_at text NOT NULL,
        CONSTRAINT channel_scheduling_windows_timezone CHECK(timezone = 'America/Lima'),
        CONSTRAINT channel_scheduling_windows_hours CHECK(start_hour >= 0 AND start_hour <= 23 AND end_hour >= 1 AND end_hour <= 24 AND end_hour > start_hour),
        CONSTRAINT channel_scheduling_windows_max CHECK(max_per_day >= 1 AND max_per_day <= 24)
      )`,
    )
    .run();
  await db
    .prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS channel_scheduling_windows_team_channel
       ON channel_scheduling_windows (team_id, channel)`,
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS evergreen_rules (
        id text PRIMARY KEY NOT NULL,
        team_id text NOT NULL,
        draft_id text,
        title text NOT NULL,
        cadence text NOT NULL,
        channels_json text NOT NULL,
        max_repeats integer NOT NULL,
        cooldown_days integer NOT NULL,
        preferred_hour_lima integer NOT NULL,
        active integer DEFAULT 1 NOT NULL,
        dry_run_only integer DEFAULT 1 NOT NULL,
        created_at text NOT NULL,
        updated_at text NOT NULL,
        CONSTRAINT evergreen_rules_cadence CHECK(cadence IN ('daily', 'weekly', 'biweekly', 'monthly')),
        CONSTRAINT evergreen_rules_bounds CHECK(max_repeats BETWEEN 1 AND 12 AND cooldown_days BETWEEN 1 AND 60 AND preferred_hour_lima BETWEEN 0 AND 23),
        CONSTRAINT evergreen_rules_flags CHECK(active IN (0, 1) AND dry_run_only = 1)
      )`,
    )
    .run();
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS evergreen_rules_team_updated
       ON evergreen_rules (team_id, updated_at)`,
    )
    .run();
  const migrations = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations'",
    )
    .first<{ name: string }>()
    .catch(() => null);
  if (migrations?.name) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0017_evergreen_and_windows')",
      )
      .run()
      .catch(() => undefined);
  }
}

export function ensureEvergreenTables(db: D1Database) {
  if (!ensured) {
    ensured = ensureOnce(db).catch((error) => {
      ensured = null;
      throw error;
    });
  }
  return ensured;
}

function parseDays(raw: string): number[] | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    const days = [...new Set(parsed)].filter(
      (day): day is number => Number.isInteger(day) && day >= 0 && day <= 6,
    );
    return days.length ? days.sort((a, b) => a - b) : null;
  } catch {
    return null;
  }
}

function mapWindow(row: WindowRow): SchedulingWindow | null {
  if (row.timezone !== LIMA_TIMEZONE) return null;
  const allowedDays = parseDays(row.allowed_days_json);
  if (!allowedDays) return null;
  if (row.end_hour <= row.start_hour) return null;
  return {
    id: row.id,
    teamId: row.team_id,
    channel: row.channel,
    timezone: LIMA_TIMEZONE,
    allowedDays,
    startHour: row.start_hour,
    endHour: row.end_hour,
    quietHoursNote: row.quiet_hours_note,
    maxPerDay: row.max_per_day,
    updatedAt: row.updated_at,
    source: 'saved',
  };
}

function mapRule(row: RuleRow): EvergreenRuleRecord | null {
  if (row.dry_run_only !== 1) return null;
  if (!(EVERGREEN_CADENCES as readonly string[]).includes(row.cadence)) return null;
  let channels: string[];
  try {
    channels = normalizeChannels(JSON.parse(row.channels_json) as string[]);
  } catch {
    return null;
  }
  return {
    id: row.id,
    teamId: row.team_id,
    draftId: row.draft_id,
    title: row.title,
    cadence: row.cadence as EvergreenCadence,
    channels,
    maxRepeats: row.max_repeats,
    cooldownDays: row.cooldown_days,
    preferredHourLima: row.preferred_hour_lima,
    active: row.active === 1,
    dryRunOnly: true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function loadSavedWindows(db: D1Database, teamId: string) {
  await ensureEvergreenTables(db);
  const rows = await db
    .prepare(
      `SELECT id, team_id, channel, timezone, allowed_days_json, start_hour, end_hour,
              quiet_hours_note, max_per_day, updated_at
       FROM channel_scheduling_windows
       WHERE team_id = ?
       ORDER BY channel ASC`,
    )
    .bind(teamId)
    .all<WindowRow>();
  return rows.results.flatMap((row) => {
    const mapped = mapWindow(row);
    return mapped ? [mapped] : [];
  });
}

function publicWindow(window: SchedulingWindow) {
  return {
    id: window.id ?? null,
    teamId: window.teamId ?? null,
    channel: window.channel,
    timezone: LIMA_TIMEZONE,
    allowedDays: window.allowedDays,
    startHour: window.startHour,
    endHour: window.endHour,
    quietHoursNote: window.quietHoursNote,
    maxPerDay: window.maxPerDay,
    source: window.source ?? 'default',
    updatedAt: window.updatedAt ?? null,
  };
}

function requireRuleId(id: string) {
  const trimmed = id.trim();
  if (!RULE_ID.test(trimmed)) invalid('invalid_evergreen_rule', 'ID de regla no valido.');
  return trimmed;
}

async function assertDraft(db: D1Database, teamId: string, draftId: string | null) {
  if (!draftId) return;
  const row = await db
    .prepare('SELECT id FROM drafts WHERE id = ? AND workspace_id = ?')
    .bind(draftId, teamId)
    .first<{ id: string }>();
  if (!row) {
    throw new ApiError(404, 'draft_not_found', 'No se encontro el borrador.');
  }
}

async function readRule(db: D1Database, teamId: string, id: string) {
  const row = await db
    .prepare(
      `SELECT id, team_id, draft_id, title, cadence, channels_json, max_repeats,
              cooldown_days, preferred_hour_lima, active, dry_run_only, created_at, updated_at
       FROM evergreen_rules
       WHERE team_id = ? AND id = ?`,
    )
    .bind(teamId, id)
    .first<RuleRow>();
  if (!row) {
    throw new ApiError(404, 'evergreen_rule_not_found', 'No se encontro la regla evergreen.');
  }
  const mapped = mapRule(row);
  if (!mapped) invalid('invalid_evergreen_rule', 'La regla guardada no es valida.');
  return mapped;
}

export async function listSchedulingWindows(request: Request) {
  const ctx = await context(request);
  const saved = await loadSavedWindows(ctx.db, ctx.workspaceId);
  const windows = mergeSchedulingWindows(saved).map(publicWindow);
  return respond({
    timezone: LIMA_TIMEZONE,
    windows,
    ...FLAGS,
  });
}

export async function upsertSchedulingWindow(request: Request) {
  const ctx = await context(request, true);
  editorGuard(ctx.role);
  const parsed = windowPutSchema.safeParse(await readInput(request));
  if (!parsed.success) {
    invalid(
      'invalid_scheduling_window',
      'Revisa el canal, los dias y el rango horario de America/Lima.',
    );
  }
  const body = parsed.data;
  if (body.endHour <= body.startHour || new Set(body.allowedDays).size !== body.allowedDays.length) {
    invalid(
      'invalid_scheduling_window',
      'La hora final debe ser mayor que la inicial y los dias no pueden repetirse.',
    );
  }
  let channel: string;
  try {
    channel = normalizeChannels([body.channel])[0];
  } catch (error) {
    asWindowError(error, 'invalid_scheduling_window');
  }
  await ensureEvergreenTables(ctx.db);
  const allowedDays = [...new Set(body.allowedDays)].sort((a, b) => a - b);
  const note =
    body.quietHoursNote ??
    `Ventana personalizada de ${channel} en America/Lima.`;
  const now = new Date().toISOString();
  const existing = await ctx.db
    .prepare(
      'SELECT id FROM channel_scheduling_windows WHERE team_id = ? AND channel = ?',
    )
    .bind(ctx.workspaceId, channel)
    .first<{ id: string }>();
  const id = existing?.id ?? crypto.randomUUID();
  if (existing) {
    await ctx.db
      .prepare(
        `UPDATE channel_scheduling_windows
         SET timezone = ?, allowed_days_json = ?, start_hour = ?, end_hour = ?,
             quiet_hours_note = ?, max_per_day = ?, updated_at = ?
         WHERE team_id = ? AND id = ?`,
      )
      .bind(
        LIMA_TIMEZONE,
        JSON.stringify(allowedDays),
        body.startHour,
        body.endHour,
        note,
        body.maxPerDay,
        now,
        ctx.workspaceId,
        id,
      )
      .run();
  } else {
    await ctx.db
      .prepare(
        `INSERT INTO channel_scheduling_windows
          (id, team_id, channel, timezone, allowed_days_json, start_hour, end_hour,
           quiet_hours_note, max_per_day, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        ctx.workspaceId,
        channel,
        LIMA_TIMEZONE,
        JSON.stringify(allowedDays),
        body.startHour,
        body.endHour,
        note,
        body.maxPerDay,
        now,
      )
      .run();
  }
  const window: SchedulingWindow = {
    id,
    teamId: ctx.workspaceId,
    channel,
    timezone: LIMA_TIMEZONE,
    allowedDays,
    startHour: body.startHour,
    endHour: body.endHour,
    quietHoursNote: note,
    maxPerDay: body.maxPerDay,
    source: 'saved',
    updatedAt: now,
  };
  return respond({ window: publicWindow(window), ...FLAGS });
}

export async function listEvergreenRules(request: Request) {
  const ctx = await context(request);
  await ensureEvergreenTables(ctx.db);
  const rows = await ctx.db
    .prepare(
      `SELECT id, team_id, draft_id, title, cadence, channels_json, max_repeats,
              cooldown_days, preferred_hour_lima, active, dry_run_only, created_at, updated_at
       FROM evergreen_rules
       WHERE team_id = ?
       ORDER BY updated_at DESC, title ASC`,
    )
    .bind(ctx.workspaceId)
    .all<RuleRow>();
  const rules = rows.results.flatMap((row) => {
    const mapped = mapRule(row);
    return mapped ? [mapped] : [];
  });
  return respond({ rules, ...FLAGS });
}

export async function createEvergreenRule(request: Request) {
  const ctx = await context(request, true);
  editorGuard(ctx.role);
  const parsed = createRuleSchema.safeParse(await readInput(request));
  if (!parsed.success) {
    invalid(
      'invalid_evergreen_rule',
      'Revisa titulo, cadencia, canales y limites de la regla evergreen.',
    );
  }
  const body = parsed.data;
  let channels: string[];
  try {
    channels = normalizeChannels(body.channels);
  } catch (error) {
    asWindowError(error, 'invalid_evergreen_rule');
  }
  const draftId = body.draftId ?? null;
  await ensureEvergreenTables(ctx.db);
  await assertDraft(ctx.db, ctx.workspaceId, draftId);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const active = body.active === false ? 0 : 1;
  await ctx.db
    .prepare(
      `INSERT INTO evergreen_rules
        (id, team_id, draft_id, title, cadence, channels_json, max_repeats, cooldown_days,
         preferred_hour_lima, active, dry_run_only, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .bind(
      id,
      ctx.workspaceId,
      draftId,
      body.title,
      body.cadence,
      JSON.stringify(channels),
      body.maxRepeats,
      body.cooldownDays,
      body.preferredHourLima,
      active,
      now,
      now,
    )
    .run();
  const rule: EvergreenRuleRecord = {
    id,
    teamId: ctx.workspaceId,
    draftId,
    title: body.title,
    cadence: body.cadence,
    channels,
    maxRepeats: body.maxRepeats,
    cooldownDays: body.cooldownDays,
    preferredHourLima: body.preferredHourLima,
    active: active === 1,
    dryRunOnly: true,
    createdAt: now,
    updatedAt: now,
  };
  return respond({ rule, ...FLAGS }, 201);
}

export async function updateEvergreenRule(request: Request, id: string) {
  const ctx = await context(request, true);
  editorGuard(ctx.role);
  const ruleId = requireRuleId(id);
  const parsed = patchRuleSchema.safeParse(await readInput(request));
  if (!parsed.success) {
    invalid('invalid_evergreen_rule', 'La actualizacion de la regla no es valida.');
  }
  const body = parsed.data;
  const keys = Object.keys(body).filter(
    (key) => key !== 'dryRunOnly' && key !== 'liveAllowed',
  );
  if (!keys.length) {
    invalid('invalid_evergreen_rule', 'Indica al menos un campo para actualizar.');
  }
  await ensureEvergreenTables(ctx.db);
  const current = await readRule(ctx.db, ctx.workspaceId, ruleId);
  let channels = current.channels;
  if (body.channels) {
    try {
      channels = normalizeChannels(body.channels);
    } catch (error) {
      asWindowError(error, 'invalid_evergreen_rule');
    }
  }
  const draftId = body.draftId === undefined ? current.draftId : body.draftId;
  await assertDraft(ctx.db, ctx.workspaceId, draftId);
  const next = {
    title: body.title ?? current.title,
    cadence: body.cadence ?? current.cadence,
    channels,
    maxRepeats: body.maxRepeats ?? current.maxRepeats,
    cooldownDays: body.cooldownDays ?? current.cooldownDays,
    preferredHourLima: body.preferredHourLima ?? current.preferredHourLima,
    active: body.active === undefined ? current.active : body.active,
    draftId,
  };
  const now = new Date().toISOString();
  const updated = await ctx.db
    .prepare(
      `UPDATE evergreen_rules
       SET draft_id = ?, title = ?, cadence = ?, channels_json = ?, max_repeats = ?,
           cooldown_days = ?, preferred_hour_lima = ?, active = ?, dry_run_only = 1,
           updated_at = ?
       WHERE team_id = ? AND id = ?`,
    )
    .bind(
      next.draftId,
      next.title,
      next.cadence,
      JSON.stringify(next.channels),
      next.maxRepeats,
      next.cooldownDays,
      next.preferredHourLima,
      next.active ? 1 : 0,
      now,
      ctx.workspaceId,
      ruleId,
    )
    .run();
  if (!updated.meta?.changes) {
    throw new ApiError(404, 'evergreen_rule_not_found', 'No se encontro la regla evergreen.');
  }
  const rule: EvergreenRuleRecord = {
    ...current,
    ...next,
    dryRunOnly: true,
    updatedAt: now,
  };
  return respond({ rule, ...FLAGS });
}

export async function deleteEvergreenRule(request: Request, id: string) {
  const ctx = await context(request, true);
  editorGuard(ctx.role);
  const ruleId = requireRuleId(id);
  await ensureEvergreenTables(ctx.db);
  const deleted = await ctx.db
    .prepare('DELETE FROM evergreen_rules WHERE team_id = ? AND id = ?')
    .bind(ctx.workspaceId, ruleId)
    .run();
  if (!deleted.meta?.changes) {
    throw new ApiError(404, 'evergreen_rule_not_found', 'No se encontro la regla evergreen.');
  }
  return respond({ deleted: true, id: ruleId, ...FLAGS });
}

export async function previewEvergreenSchedule(request: Request) {
  const ctx = await context(request);
  const parsed = previewSchema.safeParse(await readInput(request));
  if (!parsed.success) {
    invalid(
      'invalid_evergreen_preview',
      'La simulacion evergreen solo acepta un calendario dry-run.',
    );
  }
  const body = parsed.data;
  await ensureEvergreenTables(ctx.db);
  const saved = await loadSavedWindows(ctx.db, ctx.workspaceId);
  let input: {
    ruleId: string;
    title?: string;
    cadence: EvergreenCadence;
    channels: string[];
    maxRepeats: number;
    cooldownDays: number;
    preferredHourLima: number;
    startIsoUtc?: string;
  };
  if (body.ruleId) {
    const rule = await readRule(ctx.db, ctx.workspaceId, requireRuleId(body.ruleId));
    input = {
      ruleId: rule.id,
      title: rule.title,
      cadence: rule.cadence,
      channels: rule.channels,
      maxRepeats: rule.maxRepeats,
      cooldownDays: rule.cooldownDays,
      preferredHourLima: rule.preferredHourLima,
      startIsoUtc: body.startIsoUtc,
    };
  } else {
    if (
      !body.cadence ||
      !body.channels ||
      body.maxRepeats === undefined ||
      body.cooldownDays === undefined ||
      body.preferredHourLima === undefined
    ) {
      invalid(
        'invalid_evergreen_preview',
        'Indica ruleId o cadencia, canales, repeticiones, espera y hora de Lima.',
      );
    }
    input = {
      ruleId: 'inline',
      title: body.title,
      cadence: body.cadence,
      channels: body.channels,
      maxRepeats: body.maxRepeats,
      cooldownDays: body.cooldownDays,
      preferredHourLima: body.preferredHourLima,
      startIsoUtc: body.startIsoUtc,
    };
  }
  try {
    const simulation = simulateEvergreenSchedule(input, [
      ...DEFAULT_SCHEDULING_WINDOWS,
      ...saved,
    ]);
    return respond(simulation);
  } catch (error) {
    asWindowError(error, 'invalid_evergreen_preview');
  }
}
