import { z } from 'zod';
import {
  ApiError,
  context,
  handle,
  respond,
} from '../../../../../lib/server/context';
import {
  connectorIds,
  probeConnectors,
} from '../../../../../lib/server/connector-probe';
import { loadWorkspaceRoutingRules } from '../../../../../lib/server/routing-rules';

export const dynamic = 'force-dynamic';

const probeRequestSchema = z.strictObject({
  connectorId: z.enum(connectorIds).optional(),
});

async function readOptionalJsonBody(request: Request): Promise<unknown> {
  const raw = await request.text();
  if (!raw.trim()) return {};
  if (raw.length > 65_536) {
    throw new ApiError(413, 'payload_too_large', 'Request body is too large.');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'invalid_json', 'Request body must be valid JSON.');
  }
}

export const POST = (request: Request) =>
  handle(async () => {
    const ctx = await context(request);
    const body = await readOptionalJsonBody(request);
    const parsed = probeRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'invalid_connector',
        'Provide an optional valid connectorId.',
      );
    }

    const customRules = await loadWorkspaceRoutingRules(
      ctx.db,
      ctx.workspaceId,
    );
    const report = await probeConnectors({
      workspaceId: ctx.workspaceId,
      connectorId: parsed.data.connectorId,
      customRules,
    });
    return respond(report);
  });
