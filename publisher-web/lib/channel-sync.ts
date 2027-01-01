import { postizVersionKey } from './postiz-versions';
import { sortChannelIdsByPopularity } from './channel-order';

/**
 * #184: Typefully-style synced channel copies on top of the existing draft model.
 *
 * - `body` (the draft "original") is the primary channel's text.
 * - A selected channel without an entry in `versions` is "synced": it mirrors
 *   the primary and publishes `body` (see channelCopy in postiz-versions.ts,
 *   which the server also uses to build each channel's payload).
 * - A channel with an entry in `versions` has been edited separately and
 *   publishes that text. Re-syncing deletes the entry.
 *
 * No extra fields are stored, so drafts saved before #184 keep working.
 */

/** X holds the original when selected; otherwise the first selected channel in MAU order. */
export function primaryChannelOf(channels: readonly string[], labelOf?: (id: string) => string): string | null {
  if (!channels.length) return null;
  if (channels.includes('X')) return 'X';
  return sortChannelIdsByPopularity(channels, labelOf)[0] ?? null;
}

export function isCustomCopy(versions: Record<string, string>, channel: string, postiz = false): boolean {
  return versions[channel] !== undefined || (postiz && versions[postizVersionKey(channel)] !== undefined);
}

/** Turns a synced channel into its own editable copy, starting from the primary text. */
export function unsyncChannel(
  versions: Record<string, string>,
  base: string,
  channel: string,
  postiz = false,
): Record<string, string> {
  if (isCustomCopy(versions, channel, postiz)) return versions;
  return { ...versions, [postiz ? postizVersionKey(channel) : channel]: base };
}

/** Drops a channel's own copy so it mirrors the primary again. */
export function resyncChannel(versions: Record<string, string>, channel: string, postiz = false): Record<string, string> {
  if (!isCustomCopy(versions, channel, postiz)) return versions;
  const next = { ...versions };
  delete next[channel];
  if (postiz) delete next[postizVersionKey(channel)];
  return next;
}

/**
 * The primary channel never keeps its own entry: its text is `body`. When the
 * primary changes to a channel that was edited separately (or a legacy draft
 * stored a primary copy), that copy becomes `body` and every other selected
 * channel that was still synced is pinned to the previous `body`, so no
 * channel's effective text changes and nothing is lost.
 * Returns null when nothing needs to change.
 */
export function normalizePrimary(
  base: string,
  versions: Record<string, string>,
  channels: readonly string[],
  primary: string | null,
  previousPrimary: string | null = null,
): { base: string; versions: Record<string, string> } | null {
  if (!primary || versions[primary] === undefined) return null;
  const nextBase = versions[primary];
  const next = { ...versions };
  delete next[primary];
  if (nextBase !== base) {
    // A removed previous primary keeps its text too, so re-adding it restores it.
    const keep = previousPrimary && previousPrimary !== primary ? [...channels, previousPrimary] : channels;
    for (const channel of keep) {
      if (channel !== primary && next[channel] === undefined) next[channel] = base;
    }
  }
  return { base: nextBase, versions: next };
}
