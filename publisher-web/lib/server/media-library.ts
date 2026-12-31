import { evaluateDimensionHints, formatAspectRatio } from '../media-dimensions';
import { assetPreflight } from '../media-preflight';
import { ApiError, respond } from './context';
import { ensureMediaDimensionColumns } from './ensure-media-dimensions';
import { mediaContext } from './media-api';

type AssetRow = {
  id: string;
  draftId: string;
  draftTitle: string;
  fileName: string;
  declaredType: string;
  size: number;
  variantGroup: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  createdAt: string;
  attached: number;
  metadataOnly: number;
  channels: string;
};

function measured(value: unknown) {
  if (value == null || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

// A detached file can still be selected in an earlier, active simulation.
const attached = `EXISTS (
  SELECT 1 FROM drafts d, json_each(d.media_ids) m
  WHERE d.workspace_id=u.workspace_id AND m.value=u.id
)`;
const selectedChannels = `
  SELECT DISTINCT i.channel_id
  FROM dispatch_runs r JOIN dispatch_items i ON i.run_id=r.id,
       json_each(i.diagnostics_json, '$.mediaPreflight.selectedIds') m
  WHERE r.workspace_id=u.workspace_id
    AND r.status!='canceled' AND m.value=u.id`;

function presentAsset(row: AssetRow, canEdit: boolean) {
  const channels: string[] = JSON.parse(row.channels);
  const kind = row.declaredType.split('/')[0];
  const width = measured(row.width);
  const height = measured(row.height);
  const durationSec = measured(row.durationSec);
  const aspect = width && height ? formatAspectRatio(width, height) : null;
  return {
    ...row,
    kind,
    width,
    height,
    durationSec,
    aspectRatio: aspect?.label ?? null,
    orientation: aspect?.orientation ?? null,
    dimensionHints: evaluateDimensionHints({ kind, width, height, durationSec }),
    attached: Boolean(row.attached),
    metadataOnly: Boolean(row.metadataOnly),
    channels,
    canDelete: canEdit && !row.attached && channels.length === 0,
    preflight: assetPreflight(row.size, row.declaredType),
  };
}
export type MediaAsset = ReturnType<typeof presentAsset>;

export async function listMedia(request: Request) {
  const ctx = await mediaContext(request);
  const params = new URL(request.url).searchParams;
  const kind = params.get('kind');
  const q = (params.get('q') ?? '').trim().toLowerCase();
  if (kind !== null && kind !== 'image' && kind !== 'video')
    throw new ApiError(400, 'invalid_media_kind', 'Choose image or video.');
  await ensureMediaDimensionColumns(ctx.db);
  const rows = await ctx.db
    .prepare(`
    SELECT u.id, u.draft_id AS draftId, owner.title AS draftTitle,
      u.file_name AS fileName, u.declared_type AS declaredType, u.size,
      u.variant_group AS variantGroup, u.width, u.height,
      u.duration_sec AS durationSec, u.created_at AS createdAt,
      u.upload_id IS NULL AS metadataOnly, 0 AS attached,
      '[]' AS channels
    FROM media_uploads u JOIN drafts owner ON owner.id=u.draft_id AND owner.workspace_id=u.workspace_id
    WHERE u.workspace_id=? AND u.state='ready' AND u.declared_type LIKE ?
    ORDER BY u.created_at DESC, u.file_name, u.id`)
    .bind(ctx.workspaceId, kind ? kind + '/%' : '%')
    .all<AssetRow>();
  // Compute usage once per request instead of scanning the workspace for every file.
  const [attachedRows, channelRows] = await Promise.all([
    ctx.db
      .prepare("SELECT DISTINCT m.value AS id FROM drafts d, json_each(d.media_ids) m WHERE d.workspace_id=? AND d.media_ids!='[]'")
      .bind(ctx.workspaceId)
      .all<{ id: string }>(),
    ctx.db
      .prepare(
        "SELECT m.value AS id, i.channel_id AS channelId FROM dispatch_runs r JOIN dispatch_items i ON i.run_id=r.id, json_each(i.diagnostics_json, '$.mediaPreflight.selectedIds') m WHERE r.workspace_id=? AND r.status!='canceled' GROUP BY m.value, i.channel_id ORDER BY i.channel_id",
      )
      .bind(ctx.workspaceId)
      .all<{ id: string; channelId: string }>(),
  ]);
  const attachedIds = new Set(attachedRows.results.map((row) => row.id));
  const channelsByMedia = new Map<string, string[]>();
  for (const row of channelRows.results) {
    const channels = channelsByMedia.get(row.id);
    if (channels) channels.push(row.channelId);
    else channelsByMedia.set(row.id, [row.channelId]);
  }
  for (const row of rows.results) {
    row.attached = attachedIds.has(row.id) ? 1 : 0;
    row.channels = JSON.stringify(channelsByMedia.get(row.id) ?? []);
  }
  const canEdit =
    ctx.role !== 'approver' && (!('access' in ctx) || ctx.access === 'write');
  const items = rows.results
    .filter(
      (row) =>
        !q ||
        [row.fileName, row.draftTitle, row.variantGroup].some((value) =>
          value?.toLowerCase().includes(q),
        ),
    )
    .map((row) => presentAsset(row, canEdit));
  return respond({ items, dryRunOnly: true, liveAllowed: false });
}

export async function deleteMedia(request: Request, id: string) {
  const ctx = await mediaContext(request, true);
  // Retain private bytes and the idempotency claim. Check usage in the same write.
  const result = await ctx.db
    .prepare(`
    UPDATE media_uploads AS u SET state='aborted'
    WHERE u.workspace_id=? AND u.id=? AND u.state='ready'
      AND NOT ${attached} AND NOT EXISTS (${selectedChannels})`)
    .bind(ctx.workspaceId, id)
    .run();
  if (!result.meta.changes) {
    const asset = await ctx.db
      .prepare(
        "SELECT id FROM media_uploads WHERE workspace_id=? AND id=? AND state='ready'",
      )
      .bind(ctx.workspaceId, id)
      .first();
    if (!asset)
      throw new ApiError(404, 'media_not_found', 'Media file not found.');
    throw new ApiError(
      409,
      'media_in_use',
      'A draft or simulation is currently using this file.',
    );
  }
  return respond({
    id,
    deleted: true,
    dryRunOnly: true,
    storageDeleted: false,
  });
}
