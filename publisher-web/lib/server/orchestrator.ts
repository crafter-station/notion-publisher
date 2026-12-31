import { parseDestinations } from '../destination-formats';
import { defaultFormat, documentedDefault } from '../default-provider-route';
import { restreamPreview, RESTREAM_EVENT_SOURCE } from '../restream-preview';
import { mapRestreamMedia } from '../restream-media';
import { nativeRoutes, nativePreview } from './native-previews';
import { STAGGER_MODES } from '../schedule-stagger';
import {
  selectMediaVariantsForChannel,
  mediaProfile,
  type MediaItem,
} from '../media-preflight';
import { validateChannelCaption } from '../caption-validator';
import { resolveFirstComment } from '../channel-settings';
import { compilePostizDryRunPayload } from './postiz-adapter';
import { BUFFER_CHANNELS } from './buffer-adapter';
import { METRICOOL_CHANNELS } from './metricool-adapter';
import { socialAdapter } from './social-adapter-registry';
import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { channelCatalog } from '../channels';
import { dispatchWritePlan } from '../notion-write-plan';
import { channelCopy } from '../postiz-versions';
import { redditPreview } from '../reddit-preview';
import { typefullyPreview } from '../typefully-payload';
import { buildSocialProviderPayload } from '../social-provider-adapters';
import { ApiError } from './context';

const channelsFor = (provider: string) =>
  channelCatalog
    .filter((c) => c.routes.some((route) => route === provider))
    .map((c) => c.id);
const composio = ['COMPOSIO_API_KEY', 'COMPOSIO_USER_ID'];
const definitions = {
  postly: [
    'social',
    channelsFor('Postly'),
    ['POSTLY_API_KEY', 'POSTLY_WORKSPACE_ID'],
  ],
  typefully: [
    'social',
    ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon'],
    ['TYPEFULLY_API_KEY'],
  ],
  zernio: [
    'social',
    channelsFor('Zernio'),
    ['ZERNIO_API_KEY'],
  ],
  composio_reddit: [
    'social',
    ['Reddit'],
    [...composio, 'COMPOSIO_REDDIT_CONNECTED_ACCOUNT_ID'],
  ],
  composio_linkedin: [
    'social',
    ['LinkedIn'],
    [...composio, 'COMPOSIO_LINKEDIN_CONNECTED_ACCOUNT_ID'],
  ],
  composio_telegram: [
    'social',
    ['Telegram'],
    [...composio, 'COMPOSIO_TELEGRAM_CONNECTED_ACCOUNT_ID'],
  ],
  composio_discord: [
    'social',
    ['Discord'],
    [...composio, 'COMPOSIO_DISCORD_CONNECTED_ACCOUNT_ID'],
  ],
  composio_youtube: [
    'social',
    ['YouTube'],
    [...composio, 'COMPOSIO_YOUTUBE_CONNECTED_ACCOUNT_ID'],
  ],
  ...nativeRoutes,
  once: ['music_podcast', channelsFor('ONCE'), ['ONCE_API_KEY']],
  postiz: [
    'social',
    channelsFor('Postiz').filter((id) => id !== 'Skool'),
    ['POSTIZ_API_KEY', 'POSTIZ_BASE_URL'],
  ],
  gumroad: ['products', ['GumroadStorefront'], ['GUMROAD_TOKEN']],
  github: ['products', ['GitHubReleases'], ['GITHUB_TOKEN']],
  luma: ['events', ['LumaEventPage'], ['LUMA_API_KEY']],
  composio_eventbrite: [
    'events',
    ['Eventbrite'],
    ['EVENTBRITE_API_TOKEN'],
  ],
  restream: ['video', ['Restream'], ['RESTREAM_ACCESS_TOKEN']],
  skool: ['community', ['Skool'], ['SKOOL_API_KEY','SKOOL_GROUP_ID']],
  buffer: ['social', [...BUFFER_CHANNELS] as string[], ['BUFFER_API_KEY']],
  metricool: [
    'social',
    [...METRICOOL_CHANNELS] as string[],
    ['METRICOOL_API_TOKEN', 'METRICOOL_USER_ID'],
  ],
} satisfies Record<string, [string, string[], string[]]>;
export type Connector = keyof typeof definitions;
export const connectorIds = Object.keys(definitions) as Connector[];
export function connectors(
  customRules?: ReadonlyMap<string, readonly Connector[]>,
) {
  const bindings = env as unknown as Record<string, unknown>;
  return connectorIds.map((id) => {
    const [layer, channels, names] = definitions[id];
    const keys = names.map((k) =>
      k === 'POSTIZ_BASE_URL' && !bindings[k] && bindings.POSTIZ_API_BASE_URL
        ? 'POSTIZ_API_BASE_URL'
        : k,
    );
    const configured = keys.every(
      (key) => typeof bindings[key] === 'string' && bindings[key].trim(),
    );
    const capabilityMode = ['typefully','postly','zernio','postiz','composio_reddit','luma','composio_eventbrite','restream','skool',
      'native_dailydev','native_x','native_devto','native_mastodon','native_telegram','buffer','metricool'].includes(id) ? 'publish' : 'manual';
    const gateReasons = configured ? [] : ['missing_config'];
    return {
      id,
      customPrimaryChannels: channels.filter(
        (channel) =>
          Boolean(customRules?.get(channel)?.includes(id)) &&
          candidatesFor(channel, customRules)[0] === id,
      ),
      layer,
      channels,
      mediaLimits: Object.fromEntries(
        channels.map((channel) => [channel, mediaProfile(channel, id)]),
      ),
      caveats:
        id === 'composio_linkedin'
          ? ['Mentions render as plain text.']
          : id === 'buffer'
            ? [
                'Public HTTPS media URLs only (media_public_urls). No publishing webhooks; poll post(id). Free plan = 10 scheduled posts per channel.',
              ]
            : id === 'metricool'
              ? [
                  'Advanced/Custom plan required. publicationDate must be in the future. Public HTTPS media URLs only. No publishing webhooks.',
                ]
              : [],
      capabilityMode,
      configured,
      configKeys: keys,
      primaryChannels: channels.filter(
        (channel) => candidatesFor(channel, customRules)[0] === id,
      ),
      gateReasons,
    };
  });
}
export const schedule = z.iso.datetime({ offset: true }).nullable();
export const selection = {
  dedupPolicy: z.enum(['warn', 'block']).optional(),
  autoFallback: z.boolean().optional(),
  channels: z.array(z.string().min(1).max(80)).min(1).max(64).optional(),
  publicationSetId: z.uuid().optional(),
  scheduledAt: schedule.optional(),
  staggerMode: z.enum(STAGGER_MODES).optional(),
  accountLabels: z
    .record(z.string().max(80), z.string().trim().min(1).max(600))
    .optional(),
  preferredConnectors: z
    .record(z.string().max(80), z.enum(connectorIds))
    .optional(),
};
export const inputSchema = z.strictObject(selection);
type Input = z.infer<typeof inputSchema>;
type Account = { provider: string; accountId: string; sourceGroupId?: string };
export type AccountSet = { id: string; revision: number; accounts: Account[] };
export type Draft = {
  title: string;
  body: string;
  versions: Record<string, string>;
  mediaIds: string[];
  channelSettings: Record<string, string>;
};
export type Target = {
  channelId: string;
  connectorId: Connector;
  account?: Account;
  accountLabel?: string;
};
const aliases = new Map([
  ['Gumroad', 'GumroadStorefront'],
  ['GitHub', 'GitHubReleases'],
  ['Luma', 'LumaEventPage'],
  ['Twitter', 'X'],
  ['DevTo', 'Devto'],
  ['Dev.to', 'Devto'],
  ['Product Hunt', 'ProductHunt'],
  ['PH', 'ProductHunt'],
  ['Hacker News', 'HackerNews'],
  ['HN', 'HackerNews'],
]);
export const canonical = (id: string) => aliases.get(id) ?? id;
function invalid(message: string): never {
  throw new ApiError(400, 'invalid_target', message);
}
function provider(account: Account) {
  return account.provider === 'reddit' ? 'composio_reddit' : account.provider;
}
function accountChannels(account: Account) {
  const id = provider(account);
  if (!Object.hasOwn(definitions, id))
    return invalid('Unsupported publication set provider.');
  const channels = definitions[id as Connector][1];
  if (id !== 'typefully') return channels;
  const [group, network] = account.accountId.split(':');
  if (
    !/^[1-9]\d*:[a-z]+$/.test(account.accountId) ||
    !Number.isSafeInteger(Number(group)) ||
    (account.sourceGroupId && account.sourceGroupId !== group)
  )
    return invalid('Invalid Typefully account reference.');
  return channels.filter((channel) => channel.toLowerCase() === network);
}
export function candidatesFor(
  channel: string,
  customRules?: ReadonlyMap<string, readonly Connector[]>,
): Connector[] {
  const first: Record<string, Connector> = {
    X: 'typefully',
    Threads: 'typefully',
    Mastodon: 'typefully',
    Bluesky: 'typefully',
    LinkedIn: 'composio_linkedin',
    Telegram: 'composio_telegram',
    Discord: 'composio_discord',
    YouTube: 'composio_youtube',
    Snapchat: 'zernio',
  };
  const preferred = first[channel];
  const ids = connectorIds.filter((id) => definitions[id][1].includes(channel));
  const base = ids.sort(
    (a, b) => Number(b === preferred) - Number(a === preferred),
  );
  const custom = customRules?.get(channel);
  if (!custom?.length) return base;
  const validCustom = custom.filter((id) => base.includes(id));
  return [...validCustom, ...base.filter((id) => !validCustom.includes(id))];
}
export function defaultRoutingMap(): Record<string, Connector[]> {
  const allChannels = [
    ...new Set(connectorIds.flatMap((id) => definitions[id][1])),
  ].sort((a, b) => a.localeCompare(b));
  return Object.fromEntries(
    allChannels.map((channel) => [channel, candidatesFor(channel)]),
  );
}
export function accountLabel(target: Target) {
  return target.account
    ? target.account.provider + ' · ' + target.account.accountId
    : (target.accountLabel ?? null);
}
export function routeTargets(
  input: Input,
  draft: Draft,
  set?: AccountSet,
  customRules?: ReadonlyMap<string, readonly Connector[]>,
): Target[] {
  const preferred = new Map(
    Object.entries(input.preferredConnectors ?? {}).map(([key, value]) => [
      canonical(key),
      value,
    ]),
  );
  const selected = input.channels?.map(canonical);
  if (selected && new Set(selected).size !== selected.length)
    invalid('Duplicate channels.');
  const variants = Object.keys(draft.versions).map((key) =>
    canonical(key.replace(/^postiz_/, '')),
  );
  const labels = new Map(
    Object.entries(input.accountLabels ?? {}).map(([channel, label]) => [
      canonical(channel),
      label,
    ]),
  );
  if (set && labels.size) invalid('Pinned accounts cannot be relabeled.');
  const targets: Target[] = [];
  if (set) {
    for (const account of set.accounts) {
      const connectorId = provider(account) as Connector;
      const supported = accountChannels(account);
      const candidates =
        selected ?? (supported.length === 1 ? supported : variants);
      const matches = [...new Set(candidates)].filter(
        (id) =>
          supported.includes(id) &&
          (!preferred.has(id) || preferred.get(id) === connectorId),
      );
      if (!selected && !matches.length)
        invalid(
          'Specify channels for accounts without an identifiable destination.',
        );
      for (const channelId of matches)
        targets.push({ channelId, connectorId, account });
    }
    if (selected?.some((id) => !targets.some((t) => t.channelId === id)))
      invalid('Channel unavailable in this set.');
  } else {
    for (const channelId of selected ?? [...new Set(variants)]) {
      const candidates = candidatesFor(channelId, customRules);
      const custom = Boolean(customRules?.get(channelId)?.some((id) => candidates.includes(id)));
      const connectorId =
        preferred.get(channelId) ??
        documentedDefault(channelId, defaultFormat(channelId, draft.channelSettings?.destinations), candidates, custom);
      if (!connectorId || !candidates.includes(connectorId))
        invalid('Unsupported channel or connector preference.');
      targets.push({
        channelId,
        connectorId,
        accountLabel: labels.get(channelId),
      });
    }
  }
  if (
    !targets.length ||
    targets.length > 200 ||
    [...preferred.keys(), ...labels.keys()].some(
      (key) => !targets.some((t) => t.channelId === key),
    )
  )
    invalid(
      'Choose between 1 and 200 supported destinations with matching preferences.',
    );
  return targets;
}

function copyFor(draft: Draft, target: Target) {
  const { connectorId: id, channelId } = target;

  const alias = [...aliases].find(([, value]) => value === channelId)?.[0];
  return channelCopy(
    draft.versions,
    (alias && draft.versions[alias]) ?? draft.body,
    channelId,
    id === 'postiz',
  );
}
function preview(
  draft: Draft,
  target: Target,
  text: string,
  media: MediaItem[],
) {
  const { connectorId: id, channelId, account } = target;
  const { title, mediaIds, channelSettings: s } = draft;
  const firstComment = resolveFirstComment(s, channelId);
  const issues: string[] = [];
  const need = (condition: unknown, reason: string) => {
    if (!condition) issues.push(reason);
  };
  let payload: object = {};
  switch (id) {
    case 'native_x':
    case 'native_linkedin':
    case 'native_threads':
    case 'native_telegram':
    case 'native_bluesky':
    case 'native_mastodon':
    case 'native_devto':
    case 'native_hashnode':
    case 'native_medium':
    case 'native_ghost':
    case 'native_substack':
    case 'native_producthunt':
    case 'native_hackernews':
    case 'native_dailydev':
    case 'manual_quora':
    case 'resend_email':
      return nativePreview(
        id,
        title,
        text,
        s,
        mediaIds.map((key) => media.find((m) => m.id === key)!),
        target.accountLabel,
      );

    case 'once': {
      need(title.trim(), 'title_required');
      need(text.trim(), 'release_notes_required');
      need(Array.from(title).length <= 200, 'title_too_long');
      payload = {
        endpoint: '/v1/releases',
        method: 'POST',
        target_dsp: channelId,
        title,
        description: text,
        release_type: s.once_release_type || 'single',
        primary_artist: target.accountLabel || s.once_artist || null,
        audio_media_id: mediaIds[0] ?? null,
        artwork_media_id: mediaIds[1] ?? null,
      };
      break;
    }
    case 'skool': {
      need(text.trim() || mediaIds.length, 'content_required');
      need(Array.from(text).length <= 10000, 'caption_too_long');
      const envGroup = (env as unknown as Record<string, unknown>).SKOOL_GROUP_ID;
      const groupId =
        account?.accountId ??
        s.skool_group_id ??
        (typeof envGroup === 'string' && envGroup.trim() ? envGroup.trim() : null);
      const skoolTitle = (title || text.split('\n')[0] || '').trim();
      need(skoolTitle, 'title_required');
      need(groupId, 'group_required');
      payload = {
        provider: 'MySkool',
        baseUrl: 'https://api.myskool.xyz',
        endpoint: '/v1/groups/' + (groupId ?? '{SKOOL_GROUP_ID}') + '/posts',
        method: 'POST',
        scope: 'posts:write',
        headers: {
          Authorization: 'Bearer [SKOOL_API_KEY]',
          'Content-Type': 'application/json',
        },
        group_id: groupId,
        body: {
          title: skoolTitle,
          ...(text.trim() ? { content: text } : {}),
          ...(s.skool_category_id ? { label: s.skool_category_id } : {}),
          ...(mediaIds.length
            ? { attachments: mediaIds.map((id) => ({ mediaId: id })) }
            : {}),
        },
        expectedStatus: 201,
        preview: true,
      };
      break;
    }
    case 'restream': {
      const shared = title;
      const attached = mediaIds.map((id) => media.find((item) => item.id === id) ?? { id, mime: '', bytes: 0 });
      const source = attached.some((item) => item.mime.toLowerCase().startsWith('video/')) || s.restream_file_id?.trim() ? 'file' : 'encoder';
      const mapped = mapRestreamMedia(attached, source, { storageFileId: s.restream_file_id });
      const request = restreamPreview({
        title: shared,
        description: text,
        settings: s,
        source,
        fileId: mapped.fileId,
      });
      const restreamTitle = request.body.title;
      need(restreamTitle, 'title_required');
      need(Array.from(restreamTitle).length <= 100, 'title_too_long');
      need(Array.from(request.body.description ?? '').length <= 5000, 'caption_too_long');
      for (const issue of request.issues)
        if (!issues.includes(issue)) issues.push(issue);
      need(!mapped.issues.length, 'restream_media_needs_review');
      payload = {
        baseUrl: 'https://api.restream.io',
        endpoint: request.endpoint,
        method: request.method,
        body: request.body,
        source: RESTREAM_EVENT_SOURCE,
        ...(mapped.mapped.length ? { mediaSteps: mapped.mapped, mediaIssues: mapped.issues } : {}),
        notes: [
          'Creates an event preview without destinations. Destinations must be attached separately.',
          'No stream is started.',
        ],
        preview: true,
      };
      break;
    }
    case 'typefully': {
      const group = account?.accountId.split(':')[0];
      try {
        const { platforms, draft_title, share } = typefullyPreview(
          {
            ...draft,
            mediaIds: [],
            versions: { ...draft.versions, [channelId]: text },
          },
          [channelId],
          group ? Number(group) : undefined,
        );
        payload = {
          platforms,
          draft_title,
          share,
          mediaIds,
          social_set_id: group ? Number(group) : null,
          ...(firstComment ? { firstComment } : {}),
        };
      } catch {
        issues.push('invalid_thread_or_unsupported_media');
      }
      need(group, 'social_set_required');
      if (mediaIds.length) issues.push('typefully_media_transport_unverified');
      break;
    }
    case 'composio_reddit': {
      const reddit = redditPreview(title, text, s);
      need(!reddit.issues.length, 'invalid_reddit_content');
      payload = {
        title: reddit.title,
        subreddit: reddit.community,
        kind: reddit.kind,
        flair_id: s.reddit_flair,
        ...(reddit.kind === 'link' ? { url: reddit.url } : { text }),
      };
      break;
    }
    case 'composio_linkedin':
      payload = {
        text,
        mediaIds,
        mentions: 'plain_text',
        ...(firstComment ? { firstComment } : {}),
      };
      need(text.trim() || mediaIds.length, 'content_required');
      break;
    case 'composio_telegram':
    case 'composio_discord':
      payload = {
        text,
        mediaIds,
        ...(id === 'composio_telegram'
          ? { chat_id: account?.accountId ?? null }
          : { channel_id: account?.accountId ?? null }),
      };
      need(account, 'destination_account_required');
      need(text.trim() || mediaIds.length, 'content_required');
      break;
    case 'composio_youtube':
      payload = {
        title,
        description: text,
        videoId: mediaIds[0] ?? null,
        privacyStatus: 'private',
        ...(firstComment ? { firstComment } : {}),
      };
      need(title.trim(), 'title_required');
      break;
    case 'zernio': {
      need(text.trim() || mediaIds.length, 'content_required');
      if (
        ['Instagram', 'TikTok', 'YouTube', 'Pinterest', 'Snapchat'].includes(
          channelId,
        )
      )
        need(mediaIds.length, 'media_required');
      if (channelId === 'YouTube') need(title.trim(), 'title_required');
      if (firstComment) issues.push('first_comment_requires_postly');
      payload = {
        ...buildSocialProviderPayload('zernio', {
          text,
          channels: [channelId],
        }),
        mediaIds,
        accountId: account?.accountId ?? null,
      };
      break;
    }
    case 'postly':
      need(text.trim() || mediaIds.length, 'content_required');
      if (['Instagram', 'TikTok', 'YouTube', 'Pinterest'].includes(channelId))
        need(mediaIds.length, 'media_required');
      payload = {
        text,
        target_platforms: [channelId],
        mediaIds,
        ...(channelId === 'Devto'
          ? { tags: s.devto_tags?.split(',').map((tag) => tag.trim()) ?? [] }
          : {}),
        ...(firstComment ? { firstComment } : {}),
      };
      break;
    case 'postiz':
      return compilePostizDryRunPayload({
        channelId,
        title,
        text,
        settings: s,
        integrationId: account?.accountId,
        media: mediaIds.map((id) => media.find((m) => m.id === id)!),
      });
    case 'buffer':
    case 'metricool': {
      const adapter = socialAdapter(id);
      need(text.trim() || mediaIds.length || s.media_public_urls, 'content_required');
      if (['Instagram', 'TikTok', 'YouTube', 'Pinterest'].includes(channelId))
        need(mediaIds.length || s.media_public_urls, 'media_required');
      need(account?.accountId || adapter, 'destination_account_required');
      payload = adapter
        ? {
            provider: adapter.docs.label,
            source: adapter.docs.sourceUrl,
            checked: adapter.docs.checked,
            webhooks: adapter.docs.webhooks,
            planNotes: adapter.docs.planNotes,
            channelId,
            accountId: account?.accountId ?? null,
            text,
            mediaIds,
            mediaPublicUrls: s.media_public_urls ?? null,
            scheduled: true,
          }
        : { text, mediaIds };
      break;
    }
    case 'gumroad': {
      const price = s.gumroad_price_cents;
      need(title.trim() && text.trim(), 'title_and_landing_copy_required');
      need(/^\d{1,10}$/.test(price ?? ''), 'price_cents_required');
      const tags = (s.gumroad_tags ?? '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);
      need(tags.length <= 5, 'too_many_tags');
      payload = {
        name: title,
        descriptionMarkdown: text,
        priceCents: price && /^\d+$/.test(price) ? Number(price) : null,
        tags,
        coverMediaId: mediaIds[0] ?? null,
        thumbnailMediaId: mediaIds[1] ?? null,
      };
      break;
    }
    case 'github':
      need(
        /^TheVeller\/[\w.-]+$/i.test(s.github_repo ?? '') &&
          !/\/\.{1,2}$/.test(s.github_repo),
        'allowed_repository_required',
      );
      need(
        /^[\w.-]+$/.test(s.github_tag ?? '') && !s.github_tag.includes('..'),
        'valid_tag_required',
      );
      need(text.trim(), 'release_notes_required');
      payload = {
        repo: s.github_repo ?? null,
        tag_name: s.github_tag ?? null,
        name: title,
        body: text,
        draft: true,
      };
      break;
    case 'luma':
    case 'composio_eventbrite': {
      const {
        event_start: start,
        event_end: end,
        event_location: location,
      } = s;
      need(title.trim() && text.trim(), 'event_content_required');
      need(
        schedule.safeParse(start).success &&
          schedule.safeParse(end).success &&
          Date.parse(start) < Date.parse(end),
        'valid_event_interval_required',
      );
      need(location?.trim(), 'event_location_required');
      payload = {
        name: title,
        description: text,
        start_at: start ?? null,
        end_at: end ?? null,
        location: location ?? null,
      };
      break;
    }
  }
  return { payload, issues };
}

export const scopeKey = (channel: string, label: string | null) =>
  JSON.stringify([channel, label || '']);
export function orchestrate(
  draft: Draft,
  targets: Target[],
  linked: boolean,
  media: MediaItem[],
  approvals: Map<string, string>,
  duplicates: Map<string, { runId: string; connectorId: string }>,
  customRules?: ReadonlyMap<string, readonly Connector[]>,
  itemSchedules?: readonly (string | null)[],
  options: Pick<Input, 'dedupPolicy' | 'autoFallback'> = {},
  runId = crypto.randomUUID(),
) {
  const catalog = connectors(customRules);
  let bytes = 0;
  const encoder = new TextEncoder();
  const items = targets.map((primary, index) => {
    const { channelId, connectorId: originalConnectorId } = primary;
    const label = accountLabel(primary);
    const scope = scopeKey(channelId, label);
    const a3Status = approvals.get(scope) ?? 'pending';
    const existing = duplicates.get(scope);
    const duplicateWarning = existing ? 'active_dispatch_exists' : null;
    const blocked = existing && options.dedupPolicy === 'block';
    const check = (id: Connector) =>
      selectMediaVariantsForChannel(media, channelId, id);
    const initial = check(originalConnectorId);
    const recommended = initial.recommendedFallbackConnector;
    const alternatives = candidatesFor(channelId, customRules)
      .filter((id) => id !== originalConnectorId)
      .map((id) => {
        const candidate = catalog.find((c) => c.id === id)!;
        const preflight = check(id);
        const pro = preflight.warnings.includes('requires_pro');
        const score =
          (preflight.status === 'blocked' ? 100 : 0) +
          (pro ? 50 : 0) +
          (candidate.configured ? 0 : 10) +
          (id === recommended ? 0 : 1);
        const viable =
          preflight.status !== 'blocked' &&
          !pro &&
          candidate.capabilityMode === 'publish';
        return { id, preflight, score, viable };
      })
      .sort((a, b) => a.score - b.score);
    const reason = initial.warnings.includes('requires_pro')
      ? 'requires_pro'
      : initial.status === 'blocked'
        ? initial.rejected.some((r) => r.reason === 'exceeds_upload_limit')
          ? 'exceeds_upload_limit'
          : 'media_blocked'
        : null;
    const fallback =
      options.autoFallback && reason && !blocked
        ? alternatives.find((candidate) => candidate.viable)
        : undefined;
    const connectorId = fallback?.id ?? originalConnectorId;
    const connector = catalog.find((c) => c.id === connectorId)!;
    // Provider-specific account IDs cannot be reused by another adapter.
    const target = fallback
      ? { channelId, connectorId, accountLabel: primary.accountLabel }
      : primary;
    const mediaPreflight = fallback?.preflight ?? initial;
    const fallbackConnectors = alternatives
      .map((c) => c.id)
      .filter((id) => id !== connectorId);
    if (recommended && !fallbackConnectors.includes(recommended as Connector))
      delete mediaPreflight.recommendedFallbackConnector;
    if (!existing) duplicates.set(scope, { runId, connectorId });
    const diagnostics = {
      mediaPreflight,
      fallbackConnectors,
      ...(blocked
        ? {
            duplicateBlocked: true,
            existingRunId: existing.runId,
            existingConnectorId: existing.connectorId,
          }
        : {}),
      ...(fallback
        ? { fallbackApplied: true, originalConnectorId, fallbackReason: reason }
        : {}),
    };
    const text = copyFor(draft, target);
    const settings = draft.channelSettings;
    const rawTags =
      channelId === 'Hashnode'
        ? settings.hashnode_tags
        : channelId === 'Medium'
          ? settings.medium_tags
          : channelId === 'Ghost'
            ? settings.ghost_tags
            : channelId === 'ProductHunt'
              ? settings.producthunt_topics
              : settings.devto_tags;
    const firstComment = resolveFirstComment(settings, channelId);
    const captionValidation = validateChannelCaption(channelId, text, {
      connectorId,
      format: parseDestinations(settings.destinations).find((d) => d.channel === channelId)?.format,
      title:
        channelId === 'Reddit'
          ? settings.reddit_title || draft.title
          : draft.title,
      subreddit: settings.reddit_subreddit,
      tags: rawTags?.split(',').map((tag) => tag.trim()),
      tagline: settings.producthunt_tagline,
      subtitle:
        channelId === 'Substack'
          ? settings.substack_subtitle
          : settings.medium_subtitle,
      url: settings.hn_url,
      firstComment: firstComment || undefined,
    });
    const { payload, issues } = preview(
      {
        ...draft,
        mediaIds: connectorId === 'restream' ? [...new Set([
          ...draft.mediaIds.filter((mediaId) => mediaPreflight.selectedIds.includes(mediaId) || mediaPreflight.rejected.some((item) => item.id === mediaId && item.reason !== 'larger_compatible_variant_selected') || !media.some((item) => item.id === mediaId)),
          ...mediaPreflight.selectedIds,
        ])] : mediaPreflight.selectedIds,
      },
      target,
      text,
      media,
    );
    if (!captionValidation.valid) issues.push('invalid_caption');
    if (mediaPreflight.status === 'blocked') issues.push('media_blocked');
    if (mediaPreflight.warnings.includes('requires_pro'))
      issues.push('requires_pro');
    if (target.account && ['postiz', 'postly'].includes(target.connectorId))
      issues.push('account_channel_unverified');
    bytes += encoder.encode(JSON.stringify(payload)).length;
    if (bytes > 900000)
      throw new ApiError(
        413,
        'preview_too_large',
        'Reduce draft size or select fewer destinations.',
      );
    const stub = connectorId === 'once' || connectorId === 'manual_quora';
    const status = blocked
      ? 'blocked_by_gate'
      : stub
        ? 'stub_only'
        : !connector.configured
          ? 'missing_config'
          : issues.length
            ? 'error'
            : 'dry_run_ready';
    return {
      id: crypto.randomUUID(),
      channelId: target.channelId,
      connectorId: target.connectorId,
      accountLabel: label,
      fallbackConnectors,
      mediaPreflight,
      captionValidation,
      a3Status,
      duplicateWarning,
      diagnostics: {
        ...diagnostics,
        captionValidation,
        route: {
          via: connectorId,
          accountLabel: label,
          explanation:
            'Route ' +
            target.channelId +
            ' through ' +
            connectorId +
            (label ? ' · ' + label : '') +
            (fallback ? ' after ' + String(reason) + ' on ' + originalConnectorId : '') +
            '.',
        },
      },
      capabilityMode: connector.capabilityMode,
      gateReasons: [
        ...connector.gateReasons,
        ...(blocked ? ['active_dispatch_exists'] : []),
        ...issues,
        ...(a3Status === 'approved_once' ? [] : ['a3_' + a3Status]),
      ],
      status,
      scheduledAt: itemSchedules?.[index] ?? null,
      payloadPreview: payload,
      externalRef: null,
    };
  });
  const status = items.some((i) => i.status === 'stub_only')
    ? 'partial_stub'
    : items.every((i) => i.status === 'dry_run_ready')
      ? 'dry_run_verified'
      : 'blocked_by_gate';
  return {
    items,
    status,
    notionWritebackPlan: dispatchWritePlan(linked, items),
  };
}
