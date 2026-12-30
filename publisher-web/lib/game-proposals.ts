// Games publishing proposal. Not a source of truth: a read-only search on
// 30 Dec 2026 found no earlier mapping from Ignacio (see DAY-PLAN-2026-12-30).
// These entries are proposals only. They have no route, no connector and no
// dry-run adapter, and they are not counted in channel coverage.

export type GameProposal = {
  id: string;
  name: string;
  kind: 'Store page' | 'Web portal' | 'Community' | 'Clips';
  note: string;
};

export const GAME_PROPOSALS: readonly GameProposal[] = [
  { id: 'itchio', name: 'itch.io', kind: 'Store page', note: 'Game page, devlogs and release posts.' },
  { id: 'steam', name: 'Steam', kind: 'Store page', note: 'Store page and news posts via Steamworks.' },
  { id: 'gamejolt', name: 'Game Jolt', kind: 'Store page', note: 'Game page and devlog posts.' },
  { id: 'newgrounds', name: 'Newgrounds', kind: 'Web portal', note: 'Game submission page and updates.' },
  { id: 'crazygames-poki', name: 'CrazyGames / Poki', kind: 'Web portal', note: 'Browser game submission through each portal.' },
  { id: 'indieGaming', name: 'r/IndieGaming', kind: 'Community', note: 'Community post with a clip or GIF, following subreddit rules.' },
  { id: 'clips', name: 'X / TikTok clips', kind: 'Clips', note: 'Short gameplay clips through the existing X and TikTok routes.' },
];
