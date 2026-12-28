import {
  addLimaDays,
  computeStaggeredSchedule,
  getLimaParts,
  limaDateTimeToUtcIso,
  type StaggerMode,
} from '../schedule-stagger';
import { ApiError, context, respond } from './context';
import { ensureMediaDimensionColumns } from './ensure-media-dimensions';
import {
  orchestrate,
  routeTargets,
  scopeKey,
  type Target,
} from './orchestrator';
import { loadWorkspaceRoutingRules } from './routing-rules';

export const DEMO_TAG = '[DRY-RUN DEMO]';
export const DEMO_STAGGER_MODE: StaggerMode = 'lima_windows';
export const DEMO_CHANNELS = [
  'X',
  'Threads',
  'LinkedIn',
  'Bluesky',
  'Devto',
  'Hashnode',
] as const;

const DEMO_DRAFT_TITLE =
  '[DRY-RUN DEMO] Lanzamiento Open Publisher (Campana Multicanal)';
const DEMO_SNIPPET_NAME = '[DRY-RUN DEMO] CTA Dry-Run Local';
const DEMO_PRESET_NAME = '[DRY-RUN DEMO] Multicanal Lima (6 canales)';
const DEMO_APPROVAL_ACCOUNT = '@openpublisher_demo';

const DEMO_DRAFT_BODY = [
  'Preparamos el lanzamiento de Open Publisher en modo Dry-Run local: un solo borrador, versiones adaptadas por canal y verificacion previa de medios y horarios America/Lima.',
  '',
  'Guia de verificacion local: https://crafterstation.com/open-publisher',
].join('\n');

// X and Threads stay strictly separate to honor the Notion/Publisher separation invariant.
const DEMO_VERSIONS: Record<string, string> = {
  X: [
    'Lanzamos flujo local Dry-Run en Open Publisher: valida copy, media preflight y ventanas America/Lima antes de cualquier envio real.',
    '',
    '---',
    '',
    'Cada canal conserva su propia version (X separado de Threads) y requiere aprobacion A3 humana antes de publicar. Demo: https://crafterstation.com/open-publisher',
  ].join('\n'),
  Threads:
    'Version conversacional para Threads (separada de X): probamos horarios escalonados en America/Lima y checklist de seguridad local sin publicar nada en vivo. https://crafterstation.com/open-publisher',
  LinkedIn: [
    'Hoy probamos el flujo completo de orquestacion multicanal en modo Dry-Run local con Open Publisher.',
    '',
    '- Un borrador base adaptado a 6 canales con reglas independientes',
    '- Preflight de texto y archivos locales antes de programar',
    '- Ventanas escalonadas en America/Lima (09:00, 13:00 y 18:30)',
    '- Aprobacion humana A3 de un solo uso y puerta global en modo seguro',
    '',
    'Detalles tecnicos: https://crafterstation.com/open-publisher',
  ].join('\n'),
  Bluesky:
    'Flujo Dry-Run local en Open Publisher: 6 canales, horarios escalonados America/Lima y aprobaciones A3 por destino sin envios reales. #buildinpublic #opensource',
  Devto: [
    '## Orquestacion multicanal en modo Dry-Run con D1 local',
    '',
    'Open Publisher permite simular campanas completas en SQLite/D1 local antes de tocar una API externa.',
    '',
    '### Que valida cada simulacion',
    '- Limites de texto por canal y notas de compatibilidad',
    '- Seleccion de conectores con respaldo automatico',
    '- Escalonamiento determinista en America/Lima (UTC-5)',
    '- Plan de vista previa solo lectura para Notion',
  ].join('\n'),
  Hashnode: [
    '## Arquitectura Dry-Run para publicacion multicanal',
    '',
    'Separar la preparacion editorial de la entrega real evita errores irreversibles. En este borrador de demostracion se prueban seis canales con horarios escalonados en America/Lima.',
    '',
    '### Principios clave',
    '1. Ningun envio sale mientras la puerta global permanezca cerrada.',
    '2. X y Threads conservan versiones independientes.',
    '3. Cada aprobacion A3 cubre una sola revision y destino.',
  ].join('\n'),
};

const DEMO_CHANNEL_SETTINGS: Record<string, string> = {
  devto_tags: 'opensource, devtools, webdev, productivity',
  hashnode_tags: 'opensource, engineering, devtools, workflow',
  first_comment:
    'Checklist local Dry-Run y auditoria de seguridad: https://crafterstation.com/open-publisher',
};

const DEMO_SNIPPET_CONTENT =
  '[DRY-RUN DEMO] Prueba el flujo local sin envios reales en https://crafterstation.com/open-publisher #openpublisher #dryrun';

const DEMO_PRESET_DESCRIPTION =
  '[DRY-RUN DEMO] 6 canales independientes (X, Threads, LinkedIn, Bluesky, Dev.to, Hashnode) en ventanas America/Lima.';

const DEMO_APPROVAL_NOTE =
  '[DRY-RUN DEMO] Aprobacion A3 de un solo uso pendiente para X (solo simulacion local, sin envio real).';

type Ctx = Awaited<ReturnType<typeof context>>;

export type DemoSeedIds = {
  draftId: string;
  runId: string;
  approvalId: string;
  presetId: string;
  snippetId: string;
};

async function deterministicUuid(
  workspaceId: string,
  seedKey: string,
): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`open-publisher:${workspaceId}:${seedKey}`),
    ),
  );
  // Format as a valid RFC 4122 version 4 / variant 1 UUID so strict UUID validators pass.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes.slice(0, 16), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function demoIdsFor(workspaceId: string): Promise<DemoSeedIds> {
  const [draftId, runId, approvalId, presetId, snippetId] = await Promise.all([
    deterministicUuid(workspaceId, 'demo:draft:multichannel:v1'),
    deterministicUuid(workspaceId, 'demo:run:multichannel:v1'),
    deterministicUuid(workspaceId, 'demo:approval:x:v1'),
    deterministicUuid(workspaceId, 'demo:preset:multichannel:v1'),
    deterministicUuid(workspaceId, 'demo:snippet:cta:v1'),
  ]);
  return { draftId, runId, approvalId, presetId, snippetId };
}

function requireEditorRole(ctx: Ctx) {
  if (ctx.role === 'approver') {
    throw new ApiError(
      403,
      'editor_required',
      'Cargar o limpiar datos de demostracion requiere acceso de edicion.',
    );
  }
}

async function readExistingState(ctx: Ctx, ids: DemoSeedIds) {
  const [draft, run, items, approval, preset, snippet] = await Promise.all([
    ctx.db
      .prepare('SELECT id, title, revision FROM drafts WHERE workspace_id=? AND id=?')
      .bind(ctx.workspaceId, ids.draftId)
      .first<{ id: string; title: string; revision: number }>(),
    ctx.db
      .prepare(
        "SELECT id, status, mode, scheduled_at FROM dispatch_runs WHERE workspace_id=? AND id=? AND status!='canceled'",
      )
      .bind(ctx.workspaceId, ids.runId)
      .first<{
        id: string;
        status: string;
        mode: string;
        scheduled_at: string | null;
      }>(),
    ctx.db
      .prepare(
        'SELECT id, channel_id, connector_id, scheduled_at, status FROM dispatch_items WHERE run_id=? ORDER BY rowid',
      )
      .bind(ids.runId)
      .all<{
        id: string;
        channel_id: string;
        connector_id: string;
        scheduled_at: string | null;
        status: string;
      }>(),
    ctx.db
      .prepare(
        'SELECT id, status, channel_id, campaign_label FROM a3_approvals WHERE workspace_id=? AND id=?',
      )
      .bind(ctx.workspaceId, ids.approvalId)
      .first<{
        id: string;
        status: string;
        channel_id: string;
        campaign_label: string;
      }>(),
    ctx.db
      .prepare(
        'SELECT id, name, stagger_mode FROM campaign_presets WHERE workspace_id=? AND id=?',
      )
      .bind(ctx.workspaceId, ids.presetId)
      .first<{ id: string; name: string; stagger_mode: string }>(),
    ctx.db
      .prepare(
        'SELECT id, name, category FROM content_snippets WHERE workspace_id=? AND id=?',
      )
      .bind(ctx.workspaceId, ids.snippetId)
      .first<{ id: string; name: string; category: string }>(),
  ]);

  const complete = Boolean(
    draft &&
      run &&
      items.results.length === DEMO_CHANNELS.length &&
      approval &&
      preset &&
      snippet,
  );

  return {
    complete,
    draft,
    run,
    items: items.results,
    approval,
    preset,
    snippet,
  };
}

export async function getDemoSeedStatus(request: Request) {
  const ctx = await context(request);
  const ids = await demoIdsFor(ctx.workspaceId);
  const state = await readExistingState(ctx, ids);
  return respond({
    seeded: state.complete,
    dryRunOnly: true,
    liveAllowed: false,
    externalCallsMade: 0,
    demoTag: DEMO_TAG,
    ids,
    counts: {
      drafts: state.draft ? 1 : 0,
      dispatchRuns: state.run ? 1 : 0,
      dispatchItems: state.items.length,
      approvals: state.approval ? 1 : 0,
      presets: state.preset ? 1 : 0,
      snippets: state.snippet ? 1 : 0,
    },
  });
}

function demoMedia(ctx: Ctx, draftId: string) {
  const samples = [
    { file: 'portada-demo.webp', type: 'image/webp', size: 786432, width: 1200, height: 675, durationSec: null },
    { file: 'avance-demo.mp4', type: 'video/mp4', size: 7340032, width: 1080, height: 1920, durationSec: 18 },
    { file: 'tutorial-demo.mp4', type: 'video/mp4', size: 12582912, width: 1920, height: 1080, durationSec: 142 },
  ].map(sample => ({ ...sample, id: crypto.randomUUID() }));

  // A null upload_id distinguishes metadata-only fixtures from completed R2 uploads.
  return ctx.db.prepare(`
    INSERT INTO media_uploads
      (id, workspace_id, draft_id, idempotency_key, file_name, size, declared_type, width, height, duration_sec, state, created_by, created_at)
    SELECT j.value->>'id', ?, ?, 'demo:' || (j.value->>'id'), j.value->>'file',
      j.value->>'size', j.value->>'type', j.value->>'width', j.value->>'height', j.value->>'durationSec', 'ready', ?, ?
    FROM json_each(?) j
    WHERE NOT EXISTS (SELECT 1 FROM media_uploads WHERE workspace_id=? AND state='ready')`)
    .bind(ctx.workspaceId, draftId, ctx.userId, new Date().toISOString(), JSON.stringify(samples), ctx.workspaceId);
}

export async function seedDemoWorkspace(request: Request) {
  const ctx = await context(request, true);
  requireEditorRole(ctx);
  await ensureMediaDimensionColumns(ctx.db);
  const ids = await demoIdsFor(ctx.workspaceId);
  const existing = await readExistingState(ctx, ids);

  if (existing.complete) {
    await demoMedia(ctx, ids.draftId).run();
    return respond(
      {
        seeded: true,
        alreadySeeded: true,
        created: false,
        dryRunOnly: true,
        liveAllowed: false,
        externalCallsMade: 0,
        demoTag: DEMO_TAG,
        timezone: 'America/Lima',
        staggerMode: DEMO_STAGGER_MODE,
        xAndThreadsSeparate: true,
        ids,
        summary: {
          draftTitle: existing.draft?.title ?? DEMO_DRAFT_TITLE,
          channels: existing.items.map((item) => item.channel_id),
          scheduledSlots: existing.items.map((item) => ({
            channelId: item.channel_id,
            connectorId: item.connector_id,
            scheduledAt: item.scheduled_at,
            status: item.status,
          })),
          snippetName: existing.snippet?.name ?? DEMO_SNIPPET_NAME,
          presetName: existing.preset?.name ?? DEMO_PRESET_NAME,
          approvalStatus: existing.approval?.status ?? 'pending',
        },
      },
      200,
    );
  }

  const nowDate = new Date();
  const now = nowDate.toISOString();
  const todayLima = getLimaParts(nowDate).dateKey;
  const tomorrowLima = addLimaDays(todayLima, 1);
  const baseScheduledAt = limaDateTimeToUtcIso(tomorrowLima, '09:00');
  const slots = computeStaggeredSchedule(
    DEMO_CHANNELS,
    baseScheduledAt,
    DEMO_STAGGER_MODE,
  );
  const firstScheduledAt = slots[0]?.scheduledAt ?? baseScheduledAt;
  const expiresAt = new Date(
    nowDate.getTime() + 7 * 24 * 60 * 60_000,
  ).toISOString();

  const customRules = await loadWorkspaceRoutingRules(ctx.db, ctx.workspaceId);
  const demoDraft = {
    id: ids.draftId,
    title: DEMO_DRAFT_TITLE,
    body: DEMO_DRAFT_BODY,
    versions: { ...DEMO_VERSIONS },
    channelSettings: { ...DEMO_CHANNEL_SETTINGS },
    mediaIds: [] as string[],
    publicationSet: null,
  };

  const targets: Target[] = routeTargets(
    { channels: [...DEMO_CHANNELS], staggerMode: DEMO_STAGGER_MODE },
    demoDraft,
    undefined,
    customRules,
  );
  const itemSchedules = slots.map((slot) => slot.scheduledAt);
  const approvalsMap = new Map<string, string>([
    [scopeKey('X', null), 'pending'],
  ]);
  const plan = orchestrate(
    demoDraft,
    targets,
    false,
    [],
    approvalsMap,
    new Map(),
    customRules,
    itemSchedules,
  );

  // Give each dispatch item a deterministic RFC 4122 UUID as well.
  const deterministicItemIds = await Promise.all(
    plan.items.map((item, idx) =>
      deterministicUuid(
        ctx.workspaceId,
        `demo:item:${idx}:${item.channelId}:v1`,
      ),
    ),
  );
  const seededItems = plan.items.map((item, idx) => ({
    ...item,
    id: deterministicItemIds[idx],
  }));

  const serializedItems = JSON.stringify(seededItems);
  const writebackJson = JSON.stringify(plan.notionWritebackPlan);

  // Clean up any partial demo leftovers for these deterministic IDs before inserting.
  await ctx.db.batch([
    ctx.db
      .prepare('DELETE FROM dispatch_items WHERE run_id=?')
      .bind(ids.runId),
    ctx.db
      .prepare('DELETE FROM dispatch_runs WHERE workspace_id=? AND id=?')
      .bind(ctx.workspaceId, ids.runId),
    ctx.db
      .prepare(
        'DELETE FROM a3_approvals WHERE workspace_id=? AND (id=? OR draft_id=?)',
      )
      .bind(ctx.workspaceId, ids.approvalId, ids.draftId),
    ctx.db
      .prepare('DELETE FROM campaign_presets WHERE workspace_id=? AND id=?')
      .bind(ctx.workspaceId, ids.presetId),
    ctx.db
      .prepare('DELETE FROM content_snippets WHERE workspace_id=? AND id=?')
      .bind(ctx.workspaceId, ids.snippetId),
    ctx.db
      .prepare(
        `INSERT INTO drafts
          (id, workspace_id, title, body, versions, channel_settings, media_ids, publication_set, status, revision, created_by, updated_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, '[]', 'null', 'in_review', 1, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          title=excluded.title,
          body=excluded.body,
          versions=excluded.versions,
          channel_settings=excluded.channel_settings,
          media_ids='[]',
          publication_set='null',
          status='in_review',
          revision=1,
          updated_by=excluded.updated_by,
          updated_at=excluded.updated_at`,
      )
      .bind(
        ids.draftId,
        ctx.workspaceId,
        DEMO_DRAFT_TITLE,
        DEMO_DRAFT_BODY,
        JSON.stringify(DEMO_VERSIONS),
        JSON.stringify(DEMO_CHANNEL_SETTINGS),
        ctx.userId,
        ctx.userId,
        now,
        now,
      ),
    demoMedia(ctx, ids.draftId),
    ctx.db
      .prepare(
        `INSERT INTO dispatch_runs
          (id, workspace_id, draft_id, draft_revision, publication_set_id, targets_json, mode, status, scheduled_at, requested_by, notion_writeback_status, notion_writeback_plan_json, revision, created_at, updated_at)
         VALUES (?, ?, ?, 1, NULL, ?, 'dry_run', 'queued', ?, ?, 'preview_only', ?, 1, ?, ?)`,
      )
      .bind(
        ids.runId,
        ctx.workspaceId,
        ids.draftId,
        JSON.stringify(targets),
        firstScheduledAt,
        ctx.userId,
        writebackJson,
        now,
        now,
      ),
    ctx.db
      .prepare(
        `INSERT INTO dispatch_items
          (id, run_id, channel_id, connector_id, account_label, status, gate_reasons_json, payload_preview_json, diagnostics_json, scheduled_at, created_at)
         SELECT j.value->>'id', r.id, j.value->>'channelId', j.value->>'connectorId', j.value->>'accountLabel',
           j.value->>'status', j.value->'gateReasons', j.value->'payloadPreview',
           json_object('mediaPreflight', j.value->'mediaPreflight', 'captionValidation', j.value->'captionValidation', 'fallbackConnectors', j.value->'fallbackConnectors'),
           j.value->>'scheduledAt', ?
         FROM dispatch_runs r, json_each(?) j
         WHERE r.workspace_id=? AND r.id=?`,
      )
      .bind(now, serializedItems, ctx.workspaceId, ids.runId),
    ctx.db
      .prepare(
        `INSERT INTO a3_approvals
          (id, workspace_id, draft_id, draft_revision, campaign_label, channel_id, account_label, status, approved_by, approved_at, note, expires_at, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, 'X', ?, 'pending', NULL, NULL, ?, ?, ?, ?)`,
      )
      .bind(
        ids.approvalId,
        ctx.workspaceId,
        ids.draftId,
        DEMO_DRAFT_TITLE,
        DEMO_APPROVAL_ACCOUNT,
        DEMO_APPROVAL_NOTE,
        expiresAt,
        now,
        now,
      ),
    ctx.db
      .prepare(
        `INSERT INTO campaign_presets
          (id, workspace_id, name, description, channels_json, preferred_connectors_json, stagger_mode, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, '{}', ?, ?, ?, ?)`,
      )
      .bind(
        ids.presetId,
        ctx.workspaceId,
        DEMO_PRESET_NAME,
        DEMO_PRESET_DESCRIPTION,
        JSON.stringify(DEMO_CHANNELS),
        DEMO_STAGGER_MODE,
        ctx.userId,
        now,
        now,
      ),
    ctx.db
      .prepare(
        `INSERT INTO content_snippets
          (id, workspace_id, name, category, content, channel_scope, created_by, created_at, updated_at)
         VALUES (?, ?, ?, 'cta', ?, '', ?, ?, ?)`,
      )
      .bind(
        ids.snippetId,
        ctx.workspaceId,
        DEMO_SNIPPET_NAME,
        DEMO_SNIPPET_CONTENT,
        ctx.userId,
        now,
        now,
      ),
  ]);

  return respond(
    {
      seeded: true,
      alreadySeeded: false,
      created: true,
      dryRunOnly: true,
      liveAllowed: false,
      externalCallsMade: 0,
      demoTag: DEMO_TAG,
      timezone: 'America/Lima',
      staggerMode: DEMO_STAGGER_MODE,
      xAndThreadsSeparate: true,
      ids,
      summary: {
        draftTitle: DEMO_DRAFT_TITLE,
        channels: seededItems.map((item) => item.channelId),
        scheduledSlots: seededItems.map((item, idx) => ({
          channelId: item.channelId,
          connectorId: item.connectorId,
          scheduledAt: item.scheduledAt,
          limaIso: slots[idx]?.limaIso ?? null,
          status: item.status,
        })),
        snippetName: DEMO_SNIPPET_NAME,
        presetName: DEMO_PRESET_NAME,
        approvalStatus: 'pending',
      },
    },
    201,
  );
}

export async function clearDemoWorkspace(request: Request) {
  const ctx = await context(request, true);
  requireEditorRole(ctx);
  const ids = await demoIdsFor(ctx.workspaceId);
  const tagPattern = `${DEMO_TAG}%`;

  const results = await ctx.db.batch([
    ctx.db
      .prepare(
        `DELETE FROM dispatch_items
         WHERE run_id IN (
           SELECT r.id FROM dispatch_runs r
           LEFT JOIN drafts d ON d.id = r.draft_id AND d.workspace_id = r.workspace_id
           WHERE r.workspace_id=? AND (r.id=? OR r.draft_id=? OR d.title LIKE ?)
         )`,
      )
      .bind(ctx.workspaceId, ids.runId, ids.draftId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM dispatch_runs
         WHERE workspace_id=? AND (
           id=? OR draft_id=? OR draft_id IN (
             SELECT id FROM drafts WHERE workspace_id=? AND title LIKE ?
           )
         )`,
      )
      .bind(ctx.workspaceId, ids.runId, ids.draftId, ctx.workspaceId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM a3_approvals
         WHERE workspace_id=? AND (
           id=? OR draft_id=? OR campaign_label LIKE ? OR note LIKE ?
         )`,
      )
      .bind(
        ctx.workspaceId,
        ids.approvalId,
        ids.draftId,
        tagPattern,
        tagPattern,
      ),
    ctx.db
      .prepare(
        `DELETE FROM campaign_presets
         WHERE workspace_id=? AND (id=? OR name LIKE ?)`,
      )
      .bind(ctx.workspaceId, ids.presetId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM content_snippets
         WHERE workspace_id=? AND (id=? OR name LIKE ?)`,
      )
      .bind(ctx.workspaceId, ids.snippetId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM notion_links
         WHERE workspace_id=? AND (
           draft_id=? OR draft_id IN (SELECT id FROM drafts WHERE workspace_id=? AND title LIKE ?)
         )`,
      )
      .bind(ctx.workspaceId, ids.draftId, ctx.workspaceId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM media_upload_parts
         WHERE upload_id IN (
           SELECT id FROM media_uploads WHERE workspace_id=? AND (
             draft_id=? OR draft_id IN (SELECT id FROM drafts WHERE workspace_id=? AND title LIKE ?)
           )
         )`,
      )
      .bind(ctx.workspaceId, ids.draftId, ctx.workspaceId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM media_uploads
         WHERE workspace_id=? AND (
           draft_id=? OR draft_id IN (SELECT id FROM drafts WHERE workspace_id=? AND title LIKE ?)
         )`,
      )
      .bind(ctx.workspaceId, ids.draftId, ctx.workspaceId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM typefully_drafts
         WHERE workspace_id=? AND (
           draft_id=? OR draft_id IN (SELECT id FROM drafts WHERE workspace_id=? AND title LIKE ?)
         )`,
      )
      .bind(ctx.workspaceId, ids.draftId, ctx.workspaceId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM notion_writes
         WHERE workspace_id=? AND (
           draft_id=? OR draft_id IN (SELECT id FROM drafts WHERE workspace_id=? AND title LIKE ?)
         )`,
      )
      .bind(ctx.workspaceId, ids.draftId, ctx.workspaceId, tagPattern),
    ctx.db
      .prepare(
        `DELETE FROM drafts
         WHERE workspace_id=? AND (id=? OR title LIKE ?)`,
      )
      .bind(ctx.workspaceId, ids.draftId, tagPattern),
  ]);

  return respond({
    deleted: true,
    dryRunOnly: true,
    liveAllowed: false,
    externalCallsMade: 0,
    demoTag: DEMO_TAG,
    ids,
    removed: {
      dispatchItems: results[0]?.meta?.changes ?? 0,
      dispatchRuns: results[1]?.meta?.changes ?? 0,
      approvals: results[2]?.meta?.changes ?? 0,
      presets: results[3]?.meta?.changes ?? 0,
      snippets: results[4]?.meta?.changes ?? 0,
      drafts: results[10]?.meta?.changes ?? 0,
    },
  });
}
