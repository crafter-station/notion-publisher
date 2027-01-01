// #187: which post of a thread each attached media item belongs to.
//
// Stored in the draft's channel settings under `post_media` as a JSON object
// `{ "<mediaId>": <postIndex> }`, so no database migration is needed. Media
// without an entry (every draft saved before #187) stays on the first post,
// which is also what the publishing adapters did before.
//
// Indexes refer to the posts of the original copy. A channel edited
// separately keeps the same indexes, clamped to its last post.

export const POST_MEDIA_KEY = 'post_media';
export const POST_MEDIA_MAX = 4000;

export type PostMediaMap = Record<string, number>;

const ID = /^[\w-]{1,100}$/;

export function parsePostMedia(raw: string | undefined | null): PostMediaMap {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: PostMediaMap = {};
  for (const [id, index] of Object.entries(value)) {
    if (ID.test(id) && Number.isSafeInteger(index) && (index as number) > 0) out[id] = index as number;
  }
  return out;
}

/** Throws when a stored value is not a valid post media map (server validation). */
export function assertPostMedia(raw: string) {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('post_media must be an object.');
  for (const [id, index] of Object.entries(value)) {
    if (!ID.test(id) || !Number.isSafeInteger(index) || (index as number) < 0 || (index as number) > 500)
      throw new Error('post_media maps media ids to post indexes.');
  }
}

/** Serializes only assignments past the first post; an empty map removes the key. */
export function serializePostMedia(map: PostMediaMap, mediaIds?: string[]): string {
  const entries = Object.entries(map).filter(([id, index]) => index > 0 && (!mediaIds || mediaIds.includes(id)));
  return entries.length ? JSON.stringify(Object.fromEntries(entries)) : '';
}

export function postIndexOf(map: PostMediaMap, id: string, postCount: number): number {
  const index = map[id] ?? 0;
  return Math.max(0, Math.min(index, Math.max(0, postCount - 1)));
}

/** Media ids shown under post `index`, in attachment order. */
export function mediaForPost(mediaIds: string[], map: PostMediaMap, index: number, postCount: number): string[] {
  return mediaIds.filter((id) => postIndexOf(map, id, postCount) === index);
}

/** Media ids grouped per post (length = postCount). */
export function groupMediaByPost(mediaIds: string[], map: PostMediaMap, postCount: number): string[][] {
  const groups: string[][] = Array.from({ length: Math.max(1, postCount) }, () => []);
  for (const id of mediaIds) groups[postIndexOf(map, id, postCount)].push(id);
  return groups;
}

/** A post was inserted at `at`: later posts shift down by one. */
export function shiftForInsert(map: PostMediaMap, at: number, count = 1): PostMediaMap {
  return Object.fromEntries(Object.entries(map).map(([id, index]) => [id, index >= at ? index + count : index]));
}

/**
 * Post `at` was deleted. Its media is returned in `dropped` (the caller detaches
 * it from the draft); later posts shift up by one.
 */
export function removePost(map: PostMediaMap, mediaIds: string[], at: number): { map: PostMediaMap; dropped: string[] } {
  const dropped = mediaIds.filter((id) => (map[id] ?? 0) === at);
  const next: PostMediaMap = {};
  for (const [id, index] of Object.entries(map)) {
    if (index === at) continue;
    next[id] = index > at ? index - 1 : index;
  }
  return { map: next, dropped };
}

/** Post `from` moved to `to`; media follows its post. */
export function movePost(map: PostMediaMap, from: number, to: number): PostMediaMap {
  const remap = (index: number) => {
    if (index === from) return to;
    if (from < to && index > from && index <= to) return index - 1;
    if (from > to && index >= to && index < from) return index + 1;
    return index;
  };
  return Object.fromEntries(Object.entries(map).map(([id, index]) => [id, remap(index)]));
}

/** Remaps every assignment through `next(oldIndex)` (used by auto-split). */
export function remapPostMedia(map: PostMediaMap, next: (index: number) => number): PostMediaMap {
  return Object.fromEntries(Object.entries(map).map(([id, index]) => [id, next(index)]));
}
