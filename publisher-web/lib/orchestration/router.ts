import { getProviderAdapter, listProviderAdapters } from './registry';
import { routeText } from './route-text';
import type { MediaKind, RouteAccount, RouteFallback, RouteNeed, RoutePick, RouteReceipt } from './types';

export function remainingPosts(account: RouteAccount): number | null {
  if (account.quota.postLimit == null) return null;
  return Math.max(0, account.quota.postLimit - account.quota.postsUsed);
}

export function remainingChannels(account: RouteAccount): number | null {
  if (account.quota.channelLimit == null) return null;
  return Math.max(0, account.quota.channelLimit - account.quota.channelsUsed);
}

export function accountHasChannel(account: RouteAccount, channel: string): boolean {
  if (account.discoveredChannels.some((c) => c.id === channel)) return true;
  if (account.channels.includes(channel)) return true;
  if (account.discoveredChannels.length || account.channels.length) return false;
  const adapter = getProviderAdapter(account.provider);
  return Boolean(adapter?.supportedChannels.includes(channel));
}

function statusRank(status: RouteAccount['status']): number {
  switch (status) {
    case 'connected':
      return 0;
    case 'disconnected':
      return 40;
    case 'missing_env':
      return 80;
    case 'invalid_key':
      return 90;
    case 'error':
      return 100;
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function supportsCapability(account: RouteAccount, media?: MediaKind, scheduled?: boolean): boolean {
  const adapter = getProviderAdapter(account.provider);
  if (!adapter) return true;
  if (media && !adapter.media.includes(media)) return false;
  if (scheduled && !adapter.scheduling) return false;
  return true;
}

function adapterRank(account: RouteAccount, preferredProviders: string[]): number {
  const pref = preferredProviders.indexOf(account.provider);
  if (pref >= 0) return pref;
  return (getProviderAdapter(account.provider)?.fallbackRank ?? 500) + 50;
}

type Scored = { account: RouteAccount; score: number; reasons: string[] };

function scoreAccount(need: RouteNeed, account: RouteAccount): Scored | null {
  const preferred = need.preferredAccountId === account.id;
  if (!preferred) {
    if (need.brandId && account.brandId && account.brandId !== need.brandId) return null;
    if (need.brandId && !account.brandId) return null;
    if (!accountHasChannel(account, need.channel)) return null;
  } else if (!accountHasChannel(account, need.channel) && !getProviderAdapter(account.provider)?.supportedChannels.includes(need.channel)) {
    return null;
  }
  if (!supportsCapability(account, need.media, need.scheduled)) return null;

  const reasons: string[] = [];
  let score = 0;
  if (preferred) {
    score += 0;
    reasons.push('mapped for this brand');
  } else {
    score += 15;
  }

  const status = statusRank(account.status);
  score += status;
  if (account.status !== 'connected') reasons.push('status ' + account.status);

  const posts = remainingPosts(account);
  if (posts === 0) {
    score += 500;
    reasons.push('no remaining free posts');
  } else if (posts != null) {
    score += Math.max(0, 40 - Math.min(posts, 40));
    reasons.push(posts + ' free posts left');
  }

  const already = account.discoveredChannels.some((c) => c.id === need.channel) || account.channels.includes(need.channel);
  const channelsLeft = remainingChannels(account);
  if (!already && channelsLeft === 0) {
    score += 200;
    reasons.push('channel quota full');
  } else if (already) {
    reasons.push(need.channel + ' already connected');
  } else if (channelsLeft != null) {
    reasons.push(channelsLeft + ' free channel slots');
  }

  score += adapterRank(account, need.preferredProviders ?? []);
  score += account.position;
  return { account, score, reasons };
}

function accountName(account: RouteAccount) {
  return account.providerLabel + ' · ' + account.label;
}

function explain(need: RouteNeed, winner: Scored, rest: Scored[]): string {
  const via = accountName(winner.account);
  const why = winner.reasons.length ? winner.reasons.join(', ') : 'deterministic adapter order';
  const next = rest[0];
  if (!next) {
    return 'Route ' + need.channel + ' through ' + via + ' (' + why + ').';
  }
  const posts = remainingPosts(winner.account);
  const otherPosts = remainingPosts(next.account);
  if (posts === 0 && otherPosts === 0) {
    return 'Route ' + need.channel + ' through ' + via + '. Every matching account is at its free-plan post limit; this is the first in fallback order.';
  }
  if (remainingPosts(next.account) === 0 || next.reasons.includes('no remaining free posts')) {
    return 'Route ' + need.channel + ' through ' + via + ' because ' + accountName(next.account) + ' has no remaining free posts. ' + via + ': ' + why + '.';
  }
  return 'Route ' + need.channel + ' through ' + via + ' (' + why + '). Next: ' + accountName(next.account) + ' (' + next.reasons.join(', ') + ').';
}

/** Pick one provider account for a channel. Deterministic. Never publishes. */
export function pickRoute(need: RouteNeed, accounts: readonly RouteAccount[]): RoutePick | null {
  const scored = accounts
    .map((account) => scoreAccount(need, account))
    .filter((row): row is Scored => row !== null)
    .sort((a, b) => a.score - b.score || a.account.position - b.account.position || a.account.id.localeCompare(b.account.id, 'en'));
  const winner = scored[0];
  if (!winner) return null;
  const rest = scored.slice(1);
  const fallbacks: RouteFallback[] = rest.map((row) => ({
    accountId: row.account.id,
    provider: row.account.provider,
    label: row.account.label,
    reason: row.reasons.join(', ') || 'lower fallback rank',
  }));
  return {
    account: winner.account,
    chip: routeText(winner.account.providerLabel, winner.account.label),
    explanation: explain(need, winner, rest),
    fallbacks,
  };
}

export function routeReceipt(need: RouteNeed, pick: RoutePick): RouteReceipt {
  const native = pick.account.discoveredChannels.find((c) => c.id === need.channel);
  return {
    via: pick.chip,
    accountId: pick.account.id,
    provider: pick.account.provider,
    providerLabel: pick.account.providerLabel,
    accountLabel: pick.account.label,
    envVarName: pick.account.envVarName,
    channel: need.channel,
    nativeChannelId: native?.nativeId,
    explanation: pick.explanation,
    fallbacks: pick.fallbacks,
    quota: {
      postsRemaining: remainingPosts(pick.account),
      channelsRemaining: remainingChannels(pick.account),
    },
  };
}

export function fallbackOrder(): { id: string; label: string; rank: number }[] {
  return listProviderAdapters().map((a) => ({ id: a.id, label: a.label, rank: a.fallbackRank }));
}
