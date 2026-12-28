import { buildMediaVariantPlan } from '../../../../../../lib/media-variant-planner';
import { ApiError, context, handle, respond } from '../../../../../../lib/server/context';
import { ensureMediaDimensionColumns } from '../../../../../../lib/server/ensure-media-dimensions';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

type AssetRow = {
  id: string;
  fileName: string;
  declaredType: string;
  size: number;
  width: number | null;
  height: number | null;
  durationSec: number | null;
};

export async function GET(request: Request, { params }: Params) {
  return handle(async () => {
    const ctx = await context(request);
    const { id } = await params;
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) {
      throw new ApiError(404, 'media_not_found', 'No se encontró el archivo.');
    }
    await ensureMediaDimensionColumns(ctx.db);
    const row = await ctx.db
      .prepare(
        `SELECT id, file_name AS fileName, declared_type AS declaredType, size,
           width, height, duration_sec AS durationSec
         FROM media_uploads
         WHERE workspace_id=? AND id=? AND state='ready'`,
      )
      .bind(ctx.workspaceId, id)
      .first<AssetRow>();
    if (!row) throw new ApiError(404, 'media_not_found', 'No se encontró el archivo.');
    const channels = requestedChannels(request.url);
    return respond({
      id: row.id,
      dryRunOnly: true,
      liveAllowed: false,
      serverTranscode: false,
      channels: buildMediaVariantPlan(row, channels),
    });
  });
}

function requestedChannels(url: string) {
  const raw = new URL(url).searchParams.get('channels');
  if (!raw?.trim()) return undefined;
  const channels = raw
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (channels.length > 20) {
    throw new ApiError(400, 'invalid_channels', 'Indica como máximo 20 canales.');
  }
  return channels;
}
