import { z } from 'zod';
import { ApiError, context, handle, respond } from '../../../../../lib/server/context';
import { executeDryRun } from '../../../../../lib/server/dispatch-queue';
import { parseDraft, readInput } from '../../../../../lib/server/drafts';
import { schedule } from '../../../../../lib/server/orchestrator';

export const dynamic = 'force-dynamic';

const importItemSchema = z.strictObject({
  title: z.string().max(200),
  body: z.string().max(100000),
  channels: z.array(z.string().trim().min(1).max(80)).max(64).optional(),
  versions: z
    .record(z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/), z.string().max(100000))
    .optional(),
  channelSettings: z.record(z.string(), z.string()).optional(),
  scheduledAt: schedule.optional(),
  orchestrateDryRun: z.boolean().optional(),
});

const jsonImportSchema = z.strictObject({
  format: z.literal('json').optional(),
  orchestrateDryRun: z.boolean().optional(),
  items: z.array(importItemSchema).min(1).max(50),
});

const csvImportSchema = z.strictObject({
  format: z.literal('csv'),
  csv: z.string().min(1).max(500000).optional(),
  text: z.string().min(1).max(500000).optional(),
  orchestrateDryRun: z.boolean().optional(),
});

const ALLOWED_SETTING_KEYS = new Set([
  'reddit_title',
  'reddit_subreddit',
  'reddit_kind',
  'reddit_link',
  'reddit_flair',
  'devto_tags',
  'gumroad_price_cents',
  'gumroad_tags',
  'github_repo',
  'github_tag',
  'event_start',
  'event_end',
  'event_location',
  'mastodon_visibility',
  'tiktok_method',
  'tiktok_privacy',
]);

function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    throw new ApiError(400, 'invalid_import', 'El CSV contiene comillas sin cerrar.');
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  return rows;
}

function parseBool(value: string): boolean | undefined {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return undefined;
  if (['true', '1', 'yes', 'si', 'sí'].includes(normalized)) return true;
  if (['false', '0', 'no'].includes(normalized)) return false;
  throw new ApiError(
    400,
    'invalid_import',
    `Valor booleano inválido en CSV: ${value}`,
  );
}

function csvToItems(csvText: string): z.infer<typeof importItemSchema>[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new ApiError(
      400,
      'invalid_import',
      'El CSV debe incluir fila de encabezados y al menos una campaña.',
    );
  }
  const headers = rows[0].map((h) => h.trim());
  const normalizedHeaders = headers.map((h) => h.toLowerCase());
  const titleIdx = normalizedHeaders.indexOf('title');
  const bodyIdx = normalizedHeaders.indexOf('body');
  if (titleIdx === -1 || bodyIdx === -1) {
    throw new ApiError(
      400,
      'invalid_import',
      'El CSV requiere las columnas title y body.',
    );
  }
  const dataRows = rows.slice(1);
  if (dataRows.length > 50) {
    throw new ApiError(
      400,
      'invalid_import',
      'El lote admite hasta 50 campañas por importación.',
    );
  }
  return dataRows.map((cells, rowIndex) => {
    const get = (idx: number) => (idx >= 0 ? (cells[idx] ?? '') : '');
    const title = get(titleIdx).trim();
    const body = get(bodyIdx);
    const versions: Record<string, string> = {};
    const channelSettings: Record<string, string> = {};
    let channels: string[] | undefined;
    let scheduledAt: string | null | undefined;
    let orchestrateDryRun: boolean | undefined;

    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      const lower = normalizedHeaders[c];
      const rawValue = cells[c] ?? '';
      const trimmed = rawValue.trim();
      if (!trimmed || c === titleIdx || c === bodyIdx) continue;
      if (lower === 'channels') {
        const split = trimmed
          .split(/[|;,]/)
          .map((item) => item.trim())
          .filter(Boolean);
        if (split.length) channels = split;
      } else if (lower === 'scheduledat' || lower === 'scheduled_at') {
        scheduledAt = trimmed;
      } else if (
        lower === 'orchestratedryrun' ||
        lower === 'orchestrate_dry_run'
      ) {
        orchestrateDryRun = parseBool(trimmed);
      } else if (header.startsWith('version_') && header.length > 8) {
        const channelKey = header.slice(8);
        versions[channelKey] = rawValue;
      } else if (ALLOWED_SETTING_KEYS.has(lower)) {
        channelSettings[lower] = trimmed;
      }
    }

    const candidate = {
      title,
      body,
      ...(channels ? { channels } : {}),
      ...(Object.keys(versions).length ? { versions } : {}),
      ...(Object.keys(channelSettings).length ? { channelSettings } : {}),
      ...(scheduledAt !== undefined ? { scheduledAt } : {}),
      ...(orchestrateDryRun !== undefined ? { orchestrateDryRun } : {}),
    };
    const checked = importItemSchema.safeParse(candidate);
    if (!checked.success) {
      throw new ApiError(
        400,
        'invalid_import',
        `Fila CSV ${rowIndex + 2} inválida: revisa título, texto, canales o fecha ISO.`,
      );
    }
    return checked.data;
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const ctx = await context(request, true);
    if (ctx.role === 'approver') {
      throw new ApiError(
        403,
        'editor_required',
        'Importar lotes requiere acceso de edición.',
      );
    }

    const rawBody = await readInput(request);
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      throw new ApiError(
        400,
        'invalid_import',
        'Envía un objeto JSON con items o format: "csv".',
      );
    }

    const payload = rawBody as Record<string, unknown>;
    let format: 'json' | 'csv' = 'json';
    let defaultOrchestrate = false;
    let items: z.infer<typeof importItemSchema>[];

    if (payload.format === 'csv') {
      const parsedCsv = csvImportSchema.safeParse(payload);
      if (!parsedCsv.success) {
        throw new ApiError(
          400,
          'invalid_import',
          'Indica format: "csv" y el texto CSV en el campo csv.',
        );
      }
      const csvText = parsedCsv.data.csv ?? parsedCsv.data.text;
      if (!csvText) {
        throw new ApiError(
          400,
          'invalid_import',
          'El contenido CSV no puede estar vacío.',
        );
      }
      format = 'csv';
      defaultOrchestrate = parsedCsv.data.orchestrateDryRun ?? false;
      items = csvToItems(csvText);
    } else {
      const parsedJson = jsonImportSchema.safeParse(payload);
      if (!parsedJson.success) {
        throw new ApiError(
          400,
          'invalid_import',
          'Formato de lote inválido. Solo se aceptan borradores y opciones Dry-Run.',
        );
      }
      defaultOrchestrate = parsedJson.data.orchestrateDryRun ?? false;
      items = parsedJson.data.items;
    }

    const results: {
      draftId: string;
      title: string;
      revision: number;
      orchestrated: boolean;
      runId: string | null;
      runStatus: string | null;
      mode: 'dry_run' | null;
      channels: string[];
      connectors: string[];
    }[] = [];

    for (const item of items) {
      if (!item.title.trim() && !item.body.trim()) {
        throw new ApiError(
          400,
          'invalid_import',
          'Cada campaña debe tener al menos título o cuerpo.',
        );
      }
      const parsedDraft = parseDraft({
        title: item.title,
        body: item.body,
        versions: item.versions ?? {},
        channelSettings: item.channelSettings,
      });

      const draftId = crypto.randomUUID();
      const now = new Date().toISOString();
      await ctx.db
        .prepare(
          'INSERT INTO drafts (id,workspace_id,title,body,versions,channel_settings,publication_set,status,revision,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,1,?,?,?,?)',
        )
        .bind(
          draftId,
          ctx.workspaceId,
          parsedDraft.title,
          parsedDraft.body,
          parsedDraft.versions,
          parsedDraft.channelSettings || '{}',
          'null',
          'draft',
          ctx.userId,
          ctx.userId,
          now,
          now,
        )
        .run();

      const shouldOrchestrate = item.orchestrateDryRun ?? defaultOrchestrate;
      const versionChannels = Object.keys(item.versions ?? {});
      const targetChannels = item.channels?.length
        ? item.channels
        : versionChannels.length
          ? undefined
          : ['X'];

      if (shouldOrchestrate) {
        const dryRun = await executeDryRun(ctx, draftId, {
          channels: targetChannels,
          scheduledAt: item.scheduledAt ?? null,
        });
        const runData = dryRun.data as {
          run: { id: string; status: string };
          items: { channelId: string; connectorId: string }[];
        };
        results.push({
          draftId,
          title: parsedDraft.title,
          revision: 1,
          orchestrated: true,
          runId: runData.run.id,
          runStatus: runData.run.status,
          mode: 'dry_run',
          channels: runData.items.map((i) => i.channelId),
          connectors: runData.items.map((i) => i.connectorId),
        });
      } else {
        results.push({
          draftId,
          title: parsedDraft.title,
          revision: 1,
          orchestrated: false,
          runId: null,
          runStatus: null,
          mode: null,
          channels: item.channels ?? [],
          connectors: [],
        });
      }
    }

    return respond(
      {
        format,
        importedCount: results.length,
        orchestratedCount: results.filter((r) => r.orchestrated).length,
        liveAllowed: false,
        items: results,
      },
      201,
    );
  });
}
