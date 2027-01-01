/**
 * Single source of truth for global channel popularity order.
 *
 * Ordered from most popular to least popular based on published, dated global
 * Monthly Active Users (MAU) figures (or nearest official global active metric).
 *
 * Cited sources:
 * - Priori Data, "Social Media Statistics 2026: Users, Platforms and Time Spent"
 *   (updated Oct 6, 2026, https://prioridata.com/data/social-media-usage/)
 * - DataReportal Digital 2026 (April 2026)
 *
 * Ranked platforms:
 *  1. Facebook  — 3.07B MAU (DataReportal / Meta, 2025-2026)
 *  2. WhatsApp  — 3.00B+ MAU (Meta Q1 2025 earnings call, Apr 2025)
 *  3. Instagram — 3.00B MAU (Meta / Mark Zuckerberg, Sep 2025)
 *  4. YouTube   — 2.58B MAU (DataReportal / Priori Data 2026)
 *  5. TikTok    — 1.99B MAU (DataReportal / Priori Data 2026; 189M EU audited DSA H1 2026)
 *  6. LinkedIn  — 1.30B members (Microsoft, Oct 2026)
 *  7. Telegram  — 1.00B+ MAU (Pavel Durov, Mar 2025)
 *  8. Snapchat  — 971M MAU (Snap Q2 2026 results)
 *  9. Pinterest — 640M MAU (Pinterest Q2 2026 results)
 * 10. Reddit    — 514.6M weekly active uniques (Reddit Q2 2026 results)
 * 11. X         — ~550-600M MAU (company statements; unaudited since private — placed between Pinterest/Reddit & Threads)
 * 12. Threads   — 500M MAU (Meta newsroom, Jun 2026)
 *
 * Platforms without a comparable published global MAU figure in this set
 * (Discord, Substack, Bluesky, Mastodon, etc.) sort LAST, alphabetically.
 */
export const CHANNEL_POPULARITY_ORDER = [
  'Facebook',
  'WhatsApp',
  'Instagram',
  'YouTube',
  'TikTok',
  'LinkedIn',
  'Telegram',
  'Snapchat',
  'Pinterest',
  'Reddit',
  'X',
  'Threads',
] as const;

const POPULARITY_INDEX = new Map<string, number>(
  CHANNEL_POPULARITY_ORDER.map((id, index) => [id.toLowerCase(), index]),
);

const ALIAS_TO_CANONICAL: Record<string, string> = {
  twitter: 'x',
  'x / twitter': 'x',
  x_twitter: 'x',
};

function normalizeChannelKey(id: string): string {
  const clean = id.trim().toLowerCase();
  return ALIAS_TO_CANONICAL[clean] ?? clean;
}

export function channelPopularityRank(id: string): number {
  const rank = POPULARITY_INDEX.get(normalizeChannelKey(id));
  return rank === undefined ? Number.POSITIVE_INFINITY : rank;
}

export function compareChannelsByPopularity(
  aId: string,
  bId: string,
  aLabel = aId,
  bLabel = bId,
): number {
  const rankA = channelPopularityRank(aId);
  const rankB = channelPopularityRank(bId);
  if (rankA !== rankB) return rankA - rankB;
  return aLabel.localeCompare(bLabel, 'en', { sensitivity: 'base' });
}

export function sortChannelsByPopularity<T>(
  items: readonly T[],
  getId: (item: T) => string,
  getLabel: (item: T) => string = getId,
): T[] {
  return [...items].sort((a, b) =>
    compareChannelsByPopularity(getId(a), getId(b), getLabel(a), getLabel(b)),
  );
}

export function sortChannelIdsByPopularity(
  ids: readonly string[],
  labelOf?: (id: string) => string,
): string[] {
  return sortChannelsByPopularity(
    ids,
    (id) => id,
    (id) => (labelOf ? labelOf(id) : id),
  );
}
