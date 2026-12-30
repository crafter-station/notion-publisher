import { parseChannelSettings } from '../channel-settings';
import { ApiError, type context } from './context';
export function parseDraft(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new ApiError(400, 'invalid_draft', 'Draft payload must be a JSON object.');
  const input = value as Record<string, unknown>;
  if (
    typeof input.title !== 'string' ||
    input.title.length > 200 ||
    typeof input.body !== 'string' ||
    input.body.length > 100000
  )
    throw new ApiError(
      400,
      'invalid_content',
      'Title allows up to 200 characters and body up to 100,000.',
    );
  if (
    !input.versions ||
    typeof input.versions !== 'object' ||
    Array.isArray(input.versions)
  )
    throw new ApiError(
      400,
      'invalid_versions',
      'Channel versions must be an object.',
    );
  const entries = Object.entries(input.versions);
  if (
    entries.length > 100 ||
    entries.some(
      ([key, text]) =>
        !/^[a-zA-Z0-9_-]{1,80}$/.test(key) ||
        typeof text !== 'string' ||
        text.length > 100000,
    )
  )
    throw new ApiError(
      400,
      'invalid_versions',
      'One or more channel versions have an invalid format.',
    );
  let channelSettings: string | undefined;
  if (input.channelSettings !== undefined) {
    try {
      channelSettings = JSON.stringify(
        parseChannelSettings(input.channelSettings),
      );
    } catch (error) {
      throw new ApiError(
        400,
        'invalid_channel_settings',
        error instanceof Error ? error.message : 'Invalid channel settings.',
      );
    }
  }
  let mediaIds: string | undefined;
  if (input.mediaIds !== undefined) {
    if (!Array.isArray(input.mediaIds) || input.mediaIds.length > 100 || input.mediaIds.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) || new Set(input.mediaIds).size !== input.mediaIds.length)
      throw new ApiError(400, 'invalid_media_ids', 'Provide a list of unique media IDs.');
    mediaIds = JSON.stringify(input.mediaIds);
  }
  let publicationSet: { id: string; revision: number } | null | undefined;
  if (input.publicationSet !== undefined) {
    const selection = input.publicationSet as Record<string, unknown> | null;
    if (selection === null) publicationSet = null;
    else if (!selection || typeof selection !== 'object' || Array.isArray(selection) || typeof selection.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(selection.id) || !Number.isSafeInteger(selection.revision) || Number(selection.revision) < 1)
      throw new ApiError(400, 'invalid_publication_set', 'Select a publication set and revision.');
    else publicationSet = { id: selection.id, revision: Number(selection.revision) };
  }
  return {
    publicationSet,
    mediaIds,
    channelSettings,
    title: input.title,
    body: input.body,
    versions: JSON.stringify(Object.fromEntries(entries)),
  };
}
export async function readInput(request: Request) {
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 1000000) {
          await reader.cancel();
          throw new ApiError(
            413,
            'input_too_large',
            'Request payload exceeds the maximum allowed size.',
          );
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const raw = new TextDecoder().decode(bytes);
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(
      400,
      'invalid_json',
      'Request body must be valid JSON.',
    );
  }
}
export function serializeDraft(row: Record<string, unknown>) {
  const { channel_settings, media_ids, publication_set, ...rest } = row;
  return {
    ...rest,
    title: String(row.title),
    body: String(row.body),
    versions: JSON.parse(String(row.versions)),
    publicationSet: JSON.parse(typeof publication_set === 'string' ? publication_set : 'null'),
    mediaIds: JSON.parse(typeof media_ids === 'string' ? media_ids : '[]'),
    channelSettings: JSON.parse(typeof channel_settings === 'string' ? channel_settings : '{}'),
  };
}

export async function resolveDraftPublicationSet(
  ctx: Awaited<ReturnType<typeof context>>,
  selection: ReturnType<typeof parseDraft>['publicationSet'],
  existing?: string,
) {
  if (selection === undefined) return undefined;
  if (ctx.role === 'approver') throw new ApiError(403, 'editor_required', 'Changing the publication set requires an editor or administrator.');
  if (selection === null) return 'null';
  const previous = existing ? JSON.parse(existing) : null;
  // Preserve the reviewed account snapshot when a normal content save sends the same reference.
  if (previous?.id === selection.id && previous?.revision === selection.revision) return existing;
  const set = await ctx.db.prepare('SELECT id,name,revision,accounts FROM publication_sets WHERE workspace_id=? AND id=?').bind(ctx.workspaceId, selection.id).first<{id:string;name:string;revision:number;accounts:string}>();
  if (!set) throw new ApiError(404, 'set_not_found', 'Publication set not found in this workspace.');
  if (set.revision !== selection.revision) throw new ApiError(409, 'set_revision_conflict', 'This publication set changed. Refresh accounts before selecting it.');
  return JSON.stringify({id:set.id,name:set.name,revision:set.revision,accounts:JSON.parse(set.accounts)});
}
