import { z } from 'zod';
import { ApiError, context, respond } from './context';
import { readInput } from './drafts';
import {
  canonical,
  candidatesFor,
  connectorIds,
  defaultRoutingMap,
  type Connector,
} from './orchestrator';

type RoutingRuleRow = {
  id: string;
  channel_id: string;
  connector_order_json: string;
  updated_by: string;
  updated_at: string;
};

const putRoutingRuleSchema = z.strictObject({
  channelId: z.string().trim().min(1).max(80),
  connectorOrder: z.array(z.enum(connectorIds)).max(32).optional(),
  reset: z.boolean().optional(),
});

function parseStoredOrder(raw: string, channelId: string): Connector[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const allowed = new Set(candidatesFor(channelId));
    const result: Connector[] = [];
    for (const item of parsed) {
      if (
        typeof item === 'string' &&
        allowed.has(item as Connector) &&
        !result.includes(item as Connector)
      ) {
        result.push(item as Connector);
      }
    }
    return result;
  } catch {
    return [];
  }
}

export async function loadWorkspaceRoutingRules(
  db: D1Database,
  workspaceId: string,
): Promise<Map<string, Connector[]>> {
  const rows = await db
    .prepare(
      'SELECT channel_id, connector_order_json FROM routing_rules WHERE workspace_id=?',
    )
    .bind(workspaceId)
    .all<{ channel_id: string; connector_order_json: string }>();
  const map = new Map<string, Connector[]>();
  for (const row of rows.results) {
    const channelId = canonical(row.channel_id);
    const order = parseStoredOrder(row.connector_order_json, channelId);
    if (order.length) map.set(channelId, order);
  }
  return map;
}

export async function listRoutingRules(request: Request) {
  const ctx = await context(request);
  const rows = await ctx.db
    .prepare(
      'SELECT id, channel_id, connector_order_json, updated_by, updated_at FROM routing_rules WHERE workspace_id=? ORDER BY channel_id ASC',
    )
    .bind(ctx.workspaceId)
    .all<RoutingRuleRow>();
  const items = rows.results.map((row) => {
    const channelId = canonical(row.channel_id);
    const customOrder = parseStoredOrder(row.connector_order_json, channelId);
    return {
      id: row.id,
      channelId,
      connectorOrder: customOrder,
      effectiveOrder: candidatesFor(
        channelId,
        new Map([[channelId, customOrder]]),
      ),
      updatedBy: row.updated_by,
      updatedAt: row.updated_at,
    };
  });
  return respond({
    items,
    defaults: defaultRoutingMap(),
    liveAllowed: false,
  });
}

export async function saveRoutingRule(request: Request) {
  const ctx = await context(request, true);
  if (ctx.role === 'approver')
    throw new ApiError(
      403,
      'editor_required',
      'Modificar el enrutamiento requiere acceso de edición.',
    );
  const parsed = putRoutingRuleSchema.safeParse(await readInput(request));
  if (!parsed.success)
    throw new ApiError(
      400,
      'invalid_routing_rule',
      'Indica un canal válido y una lista ordenada de conectores compatibles.',
    );
  const channelId = canonical(parsed.data.channelId);
  const supported = candidatesFor(channelId);
  if (!supported.length)
    throw new ApiError(
      400,
      'unsupported_channel',
      'Este canal no tiene conectores configurables.',
    );

  const shouldReset =
    parsed.data.reset === true ||
    (parsed.data.connectorOrder !== undefined &&
      parsed.data.connectorOrder.length === 0);

  if (shouldReset) {
    await ctx.db
      .prepare('DELETE FROM routing_rules WHERE workspace_id=? AND channel_id=?')
      .bind(ctx.workspaceId, channelId)
      .run();
    return respond({
      reset: true,
      channelId,
      connectorOrder: supported,
      effectiveOrder: supported,
      liveAllowed: false,
    });
  }

  const order = parsed.data.connectorOrder;
  if (!order || !order.length)
    throw new ApiError(
      400,
      'invalid_routing_rule',
      'Selecciona al menos un conector compatible para este canal.',
    );
  if (new Set(order).size !== order.length)
    throw new ApiError(
      400,
      'duplicate_connector',
      'No repitas conectores en el orden de prioridad.',
    );
  for (const connectorId of order) {
    if (!supported.includes(connectorId))
      throw new ApiError(
        400,
        'incompatible_connector',
        `El conector ${connectorId} no soporta el canal ${channelId}.`,
      );
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const orderJson = JSON.stringify(order);
  await ctx.db
    .prepare(
      `INSERT INTO routing_rules (id, workspace_id, channel_id, connector_order_json, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(workspace_id, channel_id) DO UPDATE SET
         connector_order_json=excluded.connector_order_json,
         updated_by=excluded.updated_by,
         updated_at=excluded.updated_at`,
    )
    .bind(id, ctx.workspaceId, channelId, orderJson, ctx.userId, now)
    .run();

  const saved = await ctx.db
    .prepare(
      'SELECT id, channel_id, connector_order_json, updated_by, updated_at FROM routing_rules WHERE workspace_id=? AND channel_id=?',
    )
    .bind(ctx.workspaceId, channelId)
    .first<RoutingRuleRow>();

  const effectiveOrder = candidatesFor(
    channelId,
    new Map([[channelId, order]]),
  );

  return respond({
    id: saved?.id ?? id,
    channelId,
    connectorOrder: order,
    effectiveOrder,
    updatedBy: saved?.updated_by ?? ctx.userId,
    updatedAt: saved?.updated_at ?? now,
    liveAllowed: false,
  });
}
