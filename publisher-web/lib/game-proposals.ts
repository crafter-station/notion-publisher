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

// Run 28: games provider stubs. Dry-run only, no external calls.
export type GameProviderStub = {
  id: string;
  name: string;
  channels: { id: string; label: string }[];
  role: string;
  envVarName: string;
  status: 'stub';
};

export const GAME_PROVIDER_STUBS: readonly GameProviderStub[] = [
  { id: 'gameshipper', name: 'Gameshipper', channels: [{ id: 'Steam', label: 'Steam' }, { id: 'itchio', label: 'itch.io' }, { id: 'GitHubReleases', label: 'GitHub Releases' }], role: 'Primary games route for store pages and releases.', envVarName: 'GAMESHIPPER_API_KEY', status: 'stub' },
  { id: 'gamepush', name: 'GamePush', channels: [{ id: 'crazygames-poki', label: 'Web portals (CrazyGames / Poki)' }, { id: 'newgrounds', label: 'Newgrounds' }], role: 'Web portal distribution.', envVarName: 'GAMEPUSH_API_KEY', status: 'stub' },
  { id: 'deskifier', name: 'Deskifier', channels: [{ id: 'epic', label: 'Epic Games Store' }, { id: 'Steam', label: 'Steam (backup)' }, { id: 'itchio', label: 'itch.io (backup)' }], role: 'Epic Games Store, with Steam and itch.io as backup.', envVarName: 'DESKIFIER_API_KEY', status: 'stub' },
];

export function gameRoutesFor(channelId: string) {
  return GAME_PROVIDER_STUBS.filter((p) => p.channels.some((c) => c.id === channelId)).map((p) => p.name);
}
