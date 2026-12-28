import { z } from 'zod';
import { STAGGER_MODES, type StaggerMode } from '../schedule-stagger';
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import {
  canonical,
  candidatesFor,
  connectorIds,
  type Connector,
} from './orchestrator';

export type CampaignPresetRecord = {
  id: string;
  name: string;
  description: string;
  channels: string[];
  preferredConnectors: Record<string, Connector>;
  staggerMode: StaggerMode;
  builtIn: boolean;
  createdBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

type PresetRow = {
  id: string;
  name: string;
  description: string;
  channels_json: string;
  preferred_connectors_json: string;
  stagger_mode: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export const BUILT_IN_CAMPAIGN_PRESETS: readonly CampaignPresetRecord[] = [
  {
    id: 'builtin-product-launch',
    name: 'Lanzamiento producto',
    description:
      'Cobertura principal para lanzamientos en X, LinkedIn, Threads, Bluesky, Mastodon y Dev.to con escalonamiento cada 15 min.',
    channels: ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon', 'Devto'],
    preferredConnectors: {},
    staggerMode: 'stagger_15m',
    builtIn: true,
    createdBy: null,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'builtin-distilled-brew',
    name: 'Distilled Brew',
    description:
      'Envio directo y simultaneo a X (native_x) y Telegram (native_telegram) a la misma hora.',
    channels: ['X', 'Telegram'],
    preferredConnectors: {
      X: 'native_x',
      Telegram: 'native_telegram',
    },
    staggerMode: 'same',
    builtIn: true,
    createdBy: null,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'builtin-community-events',
    name: 'Comunidad y eventos',
    description:
      'Difusion de eventos en Luma, Discord, Telegram y LinkedIn en ventanas horarias de Lima (09:00, 13:00, 18:30).',
    channels: ['LumaEventPage', 'Discord', 'Telegram', 'LinkedIn'],
    preferredConnectors: {},
    staggerMode: 'lima_windows',
    builtIn: true,
    createdBy: null,
    createdAt: null,
    updatedAt: null,
  },
];

const BUILT_IN_PRESET_IDS = new Set(BUILT_IN_CAMPAIGN_PRESETS.map((p) => p.id));

const createPresetSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).optional(),
  channels: z.array(z.string().trim().min(1).max(80)).min(1).max(48),
  preferredConnectors: z
    .record(z.string().trim().min(1).max(80), z.enum(connectorIds))
    .optional(),
  staggerMode: z.enum(STAGGER_MODES).optional(),
});

function parseChannels(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const ch = canonical(item);
      if (!seen.has(ch) && candidatesFor(ch).length > 0) {
        seen.add(ch);
        out.push(ch);
      }
    }
    return out;
  } catch {
    return [];
  }
}

function parsePreferredConnectors(
  raw: string,
  allowedChannels: readonly string[],
): Record<string, Connector> {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const allowed = new Set(allowedChannels);
    const out: Record<string, Connector> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== 'string') continue;
      const ch = canonical(key);
      if (!allowed.has(ch)) continue;
      const candidates = candidatesFor(ch);
      if (candidates.includes(value as Connector)) {
        out[ch] = value as Connector;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function parseStaggerMode(raw: string): StaggerMode {
  return (STAGGER_MODES as readonly string[]).includes(raw)
    ? (raw as StaggerMode)
    : 'same';
}

function mapRow(row: PresetRow): CampaignPresetRecord {
  const channels = parseChannels(row.channels_json);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    channels,
    preferredConnectors: parsePreferredConnectors(
      row.preferred_connectors_json,
      channels,
    ),
    staggerMode: parseStaggerMode(row.stagger_mode),
    builtIn: false,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listCampaignPresets(request: Request) {
  const ctx = await context(request);
  const rows = await ctx.db
    .prepare(
      `SELECT id, name, description, channels_json, preferred_connectors_json, stagger_mode, created_by, created_at, updated_at
       FROM campaign_presets
       WHERE workspace_id=?
       ORDER BY updated_at DESC, name ASC`,
    )
    .bind(ctx.workspaceId)
    .all<PresetRow>();
  const custom = rows.results.map(mapRow);
  return respond({
    items: [...BUILT_IN_CAMPAIGN_PRESETS, ...custom],
    liveAllowed: false,
  });
}

export async function createCampaignPreset(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') {
    throw new ApiError(
      403,
      'editor_required',
      'Crear presets de campana requiere acceso de edicion.',
    );
  }
  const parsed = createPresetSchema.safeParse(await readInput(request));
  if (!parsed.success) {
    throw new ApiError(
      400,
      'invalid_preset',
      'Indica un nombre, canales validos, conectores compatibles y modo de escalonamiento.',
    );
  }

  const normalizedChannels: string[] = [];
  const channelSet = new Set<string>();
  for (const rawChannel of parsed.data.channels) {
    const ch = canonical(rawChannel);
    if (!candidatesFor(ch).length) {
      throw new ApiError(
        400,
        'unsupported_channel',
        `El canal ${rawChannel} no tiene conectores compatibles.`,
      );
    }
    if (channelSet.has(ch)) {
      throw new ApiError(
        400,
        'duplicate_channel',
        `No repitas el canal ${ch} en el preset.`,
      );
    }
    channelSet.add(ch);
    normalizedChannels.push(ch);
  }

  const preferredConnectors: Record<string, Connector> = {};
  for (const [rawChannel, connectorId] of Object.entries(
    parsed.data.preferredConnectors ?? {},
  )) {
    const ch = canonical(rawChannel);
    if (!channelSet.has(ch)) {
      throw new ApiError(
        400,
        'preferred_connector_channel_missing',
        `El conector preferido para ${ch} requiere incluir ese canal en el preset.`,
      );
    }
    if (!candidatesFor(ch).includes(connectorId)) {
      throw new ApiError(
        400,
        'incompatible_connector',
        `El conector ${connectorId} no soporta el canal ${ch}.`,
      );
    }
    preferredConnectors[ch] = connectorId;
  }

  const staggerMode: StaggerMode = parsed.data.staggerMode ?? 'same';
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const description = parsed.data.description ?? '';

  await ctx.db
    .prepare(
      `INSERT INTO campaign_presets
        (id, workspace_id, name, description, channels_json, preferred_connectors_json, stagger_mode, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      ctx.workspaceId,
      parsed.data.name,
      description,
      JSON.stringify(normalizedChannels),
      JSON.stringify(preferredConnectors),
      staggerMode,
      ctx.userId,
      now,
      now,
    )
    .run();

  const preset: CampaignPresetRecord = {
    id,
    name: parsed.data.name,
    description,
    channels: normalizedChannels,
    preferredConnectors,
    staggerMode,
    builtIn: false,
    createdBy: ctx.userId,
    createdAt: now,
    updatedAt: now,
  };

  return respond({ ...preset, liveAllowed: false }, 201);
}

export async function deleteCampaignPreset(request: Request, id: string) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver') {
    throw new ApiError(
      403,
      'editor_required',
      'Eliminar presets de campana requiere acceso de edicion.',
    );
  }
  const trimmedId = id.trim();
  if (!trimmedId) {
    throw new ApiError(400, 'invalid_preset_id', 'ID de preset no valido.');
  }
  if (BUILT_IN_PRESET_IDS.has(trimmedId)) {
    throw new ApiError(
      400,
      'builtin_preset_readonly',
      'Los presets integrados son de solo lectura y no se pueden eliminar.',
    );
  }
  const deleted = await ctx.db
    .prepare('DELETE FROM campaign_presets WHERE workspace_id=? AND id=?')
    .bind(ctx.workspaceId, trimmedId)
    .run();
  if (!deleted.meta?.changes) {
    throw new ApiError(
      404,
      'preset_not_found',
      'No se encontro el preset de campana.',
    );
  }
  return respond({ deleted: true, id: trimmedId, liveAllowed: false });
}
