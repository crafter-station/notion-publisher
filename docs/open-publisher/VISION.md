# Open Publisher vision

**Approved:** 31 December 2026.
**Product:** local, agent-first social publishing orchestrator.
**App:** Next.js workspace in `publisher-web/` (package `open-publisher-web` 0.1.0).
**Grounded in:** `main` at `b2f2514` (unified composer, PR #111).

The user writes **one main piece** for a **primary channel**. Open Publisher cascades and repurposes that piece to channels that fit. Synced channels follow the primary until the user unsyncs them (generalized Typefully “Sync with X”).

This file is the product north star. Versioned specs under [`specs/`](specs/) are the implementation contracts. Development is spec-driven: a slice ships against a numbered section, not against chat.

`docs/open-publisher/reference/` is **not present**. Measured and historical notes live beside this file:

| File | Use |
| --- | --- |
| [COMPOSER-REFERENCE.md](COMPOSER-REFERENCE.md) | Typefully and Postly composer interaction model |
| [EDITOR-BENCHMARK.md](EDITOR-BENCHMARK.md) | Channel count, shortcuts, format choice vs Typefully / Postiz / Buffer |
| [BRANDS.md](BRANDS.md) | Brand = name + handle + per-network mapping to a provider instance |
| [LAYERS.md](LAYERS.md) | Sources → providers → channels |
| [FORMATS.md](FORMATS.md) | Per-channel format matrix |
| [GO-LIVE-CHECKLIST.md](GO-LIVE-CHECKLIST.md) | Env var names for connectors (values never in git) |
| [PLAN.md](PLAN.md) | Overnight dry-run architecture; superseded for live work by v0.2+ |

---

## 1. Product thesis

Most schedulers re-implement every network’s OAuth app. Open Publisher **orchestrates providers** that already hold those connections, and adds native adapters only where a provider is the wrong tool.

1. **One piece, many channels.** Write for the primary. Cascade to destinations that fit the content family. Synced tabs stay in lockstep; unsynced tabs keep custom copy, media, and settings.
2. **Orchestrator, not a 40th social client.** Route by brand, channel, free quota, and capability across many accounts per provider (for example three free Zernio accounts × two channels = six free channels). Connecting a provider auto-adds its working channels.
3. **AI-native on the user’s agent CLI subscription.** Refine, whole-cascade adaptation, and composer chat run through the logged-in local CLI (`claude` / `codex` / `gemini` in `publisher-web/lib/server/agent-cli.ts`). Not BYOK. Keys in `AI_GATEWAY_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` are a legacy fallback, not the product.
4. **Agent-first surfaces.** Every human action has CLI, HTTP API, and MCP parity. The Mac app and hosted tier wrap the same local core.

### Cascade examples (approved)

| Primary | Cascades to |
| --- | --- |
| X | LinkedIn, Threads, Bluesky, Mastodon, Substack |
| daily.dev | dev.to, Lemmy, chosen subreddits, Hashnode, Hacker News, other OSS channels |
| Instagram vertical video | YouTube Shorts, Facebook Reels, TikTok, Snapchat Spotlight, Pinterest |
| Launch | Product Hunt, Gumroad, Whop, Skool, GitHub Releases |
| Event | Luma, Eventbrite, Meetup, Partiful |
| Stream | Restream (and Restream’s destinations) |

### Provider set (orchestrated)

Typefully, Postly, Zernio, Metricool, Buffer, Upload-Post, Postiz. Many accounts per provider.

### Native integrations (direct)

daily.dev, Luma, Eventbrite, Meetup, Restream, Gumroad, Whop. GitHub Releases stays a native product channel. Product Hunt stays BYO MCP until a first-party adapter exists.

### UI north star

Typefully is the shell:

- Account / brand switcher top-left
- Drafts / Queue / Posted in the sidebar
- Per-channel tabs with `!` error badges that **block** Schedule and Publish
- Native per-channel editor and per-channel toolbar
- Floating toolbar
- Plan calendar, Analyze
- Cmd+K commands

Postly ideas to keep: named channel groups; per-channel fields in a right panel.

---

## 2. Canonical contracts

These types are the shared vocabulary. Today the code uses close cousins (`ProviderInstance`, `ProviderCapability`, `RouteDecision`, `Brand.routes`, `drafts.versions`). Later specs replace the cousins; they must not invent a second parallel model.

```ts
/** What a channel can show, validate, and publish. One map for UI, routing, and preflight. */
export type ChannelCapability = {
  channelId: string;
  formats: string[];
  maxCharacters: number | null;
  characterUnit: 'grapheme' | 'x-weighted' | 'bytes' | null;
  media: {
    images: boolean;
    video: boolean;
    carouselMax: number | null;
    maxBytes: number | null;
    aspectHints: string[];
  };
  editor: {
    threads: boolean;
    autoSplit: boolean;
    polls: boolean;
    firstComment: boolean;
    altText: boolean;
    audience: boolean;
    scheduling: boolean;
  };
  syncable: boolean;
  previewKind: 'native' | 'approximation' | 'handoff';
  sources: { url: string; kind: 'official' | 'consensus'; checked: string }[];
};

/** One connected account of one provider. Env var NAMES only; never values. */
export type ProviderAccount = {
  id: string;
  provider:
    | 'typefully'
    | 'postly'
    | 'zernio'
    | 'metricool'
    | 'buffer'
    | 'upload_post'
    | 'postiz'
    | 'composio'
    | 'native'
    | 'luma'
    | 'eventbrite'
    | 'meetup'
    | 'restream'
    | 'gumroad'
    | 'github'
    | 'myskool'
    | 'whop'
    | 'byo_mcp';
  label: string;
  envVarName: string;
  brandId: string | null;
  discoveredChannels: string[];
  quota: {
    plan: 'free' | 'paid' | 'unknown';
    remaining: number | null;
    resetsAt: string | null;
  };
  health: 'configured' | 'missing_env' | 'disconnected' | 'error' | 'not_checked';
  webhook: { publicPath: string; secretEnvVarName: string | null } | null;
};

/** Draft → brand → channel+format → account. */
export type Route = {
  brandId: string;
  channelId: string;
  formatId: string;
  accountId: string;
  provider: ProviderAccount['provider'];
  capability: ChannelCapability;
  score: {
    brandMatch: boolean;
    quota: number;
    capabilityFit: number;
    preference: number;
  };
  fallbacks: string[];
};

export type SyncState = 'synced' | 'custom' | 'error';

/** One primary plus followers. Generalized Typefully sync. */
export type CascadeGroup = {
  id: string;
  draftId: string;
  primaryChannelId: string;
  members: {
    channelId: string;
    formatId: string;
    sync: SyncState;
    accountId: string | null;
  }[];
  presetId: string | null;
};

/** Agent CLI is the only supported generation backend for v0.3+. */
export type AiAction =
  | {
      kind: 'refine';
      channelId: string;
      current: string;
      instruction: string;
    }
  | {
      kind: 'cascade';
      primaryChannelId: string;
      body: string;
      targets: string[];
    }
  | {
      kind: 'chat';
      messages: { role: 'user' | 'assistant'; content: string }[];
      applyTo: 'original' | { channelId: string };
    }
  | {
      kind: 'suggest_channels';
      body: string;
      family: 'social' | 'launch' | 'event' | 'stream' | 'article' | 'video';
    };

export type AiActionRequest = {
  agent: 'claude' | 'codex' | 'gemini' | 'auto';
  action: AiAction;
};

export type AiActionResponse = {
  agent: 'claude' | 'codex' | 'gemini';
  text?: string;
  variants?: { channelId: string; text: string; reason: string }[];
  suggestions?: { channelId: string; reason: string }[];
  mock: boolean;
};
```

### Mapping from code today

| Contract | Exists today | Path |
| --- | --- | --- |
| `ChannelCapability` | Split across format matrix, caption validator, media preflight, and `ProviderCapability` | `lib/formats.ts`, `lib/caption-validator.ts`, `lib/media-preflight.ts`, `lib/provider-capabilities.ts` |
| `ProviderAccount` | `ProviderInstance` (label, env var name, channels, health `configured \| missing_env \| not_checked`). No quota, no discovery webhook | `lib/provider-instances.ts`, D1 `provider_instances` |
| `Route` | `RouteDecision` + `Brand.routes` + `pickInstanceRoute` + orchestrator `routeTargets` | `lib/provider-capabilities.ts`, `lib/server/brands.ts`, `lib/server/orchestrator.ts` |
| `CascadeGroup` / `SyncState` | Missing. `drafts.versions` is a JSON map of per-channel copy; `ComposerTabs` shows a custom-copy dot, not sync | `db/schema.ts` `drafts.versions`, `components/composer-channels.tsx` |
| `AiAction` | `POST /api/v1/ai/draft` (generate/iterate), `POST /api/v1/ai/expand` (fan-out proposals), `GET/POST /api/v1/ai/agents` (CLI detect/test). Draft/expand prefer BYOK then local deterministic adapter | `lib/server/ai-providers.ts`, `lib/server/agent-cli.ts`, `lib/fan-out.ts` |

---

## 3. Current code (what is already real)

Evidence is `publisher-web/` unless noted.

### Live publishing (v0.2 baseline)

A second path, added around run 63, actually sends:

- `POST /api/v1/publications` with `prepare` then `confirm` (two-step human confirmation)
- Tick `POST /api/v1/publications/tick` with `OPEN_PUBLISHER_SCHEDULER_TOKEN`
- Transport in `lib/server/delivery.ts`: Typefully, Postly, Luma / Eventbrite / Meetup, Restream, Postiz, Composio Reddit, native daily.dev / dev.to / Mastodon / X / Telegram, MySkool
- Receipts stored on D1 table `publications` (created at runtime in `lib/server/publications.ts`, **not** in `db/schema.ts`)
- Mock transport when `OPEN_PUBLISHER_PROVIDER_MOCK=1`

The older orchestrator path is still dry-run:

- `dispatch_runs.mode` is only `'dry_run' \| 'live_blocked'`
- `POST /api/v1/drafts/:id/orchestrate` builds previews and queue rows; it does not call `deliver`
- Root `src/connectors/live-gate.ts` still gates Notion webhooks

v0.2 means the **publications** path is the product publish path. Dry-run remains for preflight, MCP simulate, and tests. It is not the user-facing default for Schedule / Publish.

### Workspace model

- Drafts: title, body, `versions` JSON, `channel_settings` JSON, `media_ids`, optional publication set, status `draft \| in_review \| approved`
- Brands and `brand_routes` (per channel → one `provider_instances` row). Guard: an instance cannot belong to two brands
- Provider instances: N accounts per provider, env var **names** only
- Media library on R2 (`private-media/{workspace}/{id}`), variant **planning** only (no server transcode)
- A3 one-time human approval ledger still exists for the dry-run queue
- Team roles: administrator, editor, approver

### UI today

| Surface | Path | State vs north star |
| --- | --- | --- |
| Composer | `/` | Unified composer with destination chips, All/Original + per-channel tabs, custom-copy dot, brand bar, AI popover, limit checks, orchestration panel |
| Queue | `/queue` | Dispatch runs (dry-run statuses) plus publications UI |
| Calendar | `/calendar` | Lima windows, stagger, reschedule drawer — not Typefully Plan |
| Analytics | `/analytics` | Local dry-run funnel and CSV — not provider Analyze |
| Connectors | `/connectors` | Coverage matrix, probes, provider instances |
| Onboarding | `/onboarding` | Manual page; not auto-routed on first run |
| Cmd+K | `components/quick-jump-palette.tsx` | Present; fewer bindings than Typefully (~15 vs ~25) |
| Sidebar | `components/app-nav.tsx` | Composer, Queue, Calendar, Analytics, then Media / Connectors / Sources / Reviews / Settings. **No Drafts / Posted lists, no top-left brand switcher in the shell** |

### AI today

- Agent CLI detection and a test prompt: `lib/server/agent-cli.ts`, `/api/v1/ai/agents`, `AgentSubscriptionPanel`
- Draft generate/iterate and expand: BYOK first (`ai-providers.ts`), else deterministic `localDeterministicProvider`
- Fan-out proposals are copy adaptation, not cascade sync
- No composer chat panel
- No Refine menu bound to the local agent

### Providers today

| Provider | Catalog (`providerDefinitions`) | Live `deliver()` | Notes |
| --- | --- | --- | --- |
| Typefully | existing | yes | Social set drafts, `publish_at: now` |
| Postly | existing | yes | Workspace + networks |
| Postiz | existing | yes | Clean-room HTTP; AGPL — never vendor source |
| Composio | existing | Reddit yes; others mostly dry-run/orchestrator | LinkedIn/Telegram/Discord/YouTube/Eventbrite connectors exist |
| Upload-Post | preview adapter | no | |
| Zernio | preview adapter | no | Docs-backed `ProviderCapability` rows only |
| Buffer | preview adapter | no | Docs-backed capabilities only |
| Metricool | **absent** | no | Not in `providerDefinitions` |
| daily.dev | existing native | yes | |
| Luma / Eventbrite / Meetup | existing / preview | yes (events) | Partiful is manual handoff |
| Restream | existing | yes | |
| Gumroad / GitHub | existing | orchestrator + root webhooks; GitHub in capabilities | Gumroad not in `deliver()` switch |
| Whop | catalog channel via Postiz | no native | |
| Snapchat | **absent** as a channel | no | v0.4 adds it via Zernio |

### Tests today

Dozens of `publisher-web/scripts/check-*.mjs` plus `test:dry-run`, `test:ui-smoke`, `test:e2e-journey`. Specs add an e2e checklist per slice; automated checks use `OPEN_PUBLISHER_PROVIDER_MOCK=1` and `OPEN_PUBLISHER_AGENT_CLI_MOCK=1`.

---

## 4. Roadmap (approved order)

| Version | Theme | Spec | Implementation issues |
| --- | --- | --- | --- |
| **v0.2** | Functional real publishing (current). Typefully shell polish, onboarding, previews, limits, declutter | [specs/v0.2.md](specs/v0.2.md) | #112 #132 #133 #134 #135 |
| **v0.3** | Native AI on the local agent CLI | [specs/v0.3.md](specs/v0.3.md) | #113 #114 #115 |
| **v0.4** | Provider orchestrator: discovery, multi-account, Zernio/Metricool/Buffer real, quota routing, webhook receipts | [specs/v0.4.md](specs/v0.4.md) | #116 #117 #118 #119 #120 #121 |
| **v0.5** | Typefully-style native per-channel editors + capability map | [specs/v0.5.md](specs/v0.5.md) | #122 #123 #124 #125 #126 |
| **v0.6** | Cascade presets, named groups, Plan, Analyze | [specs/v0.6.md](specs/v0.6.md) | #127 #128 #129 |
| **v1.0** | Daily driver: CLI + MCP, Mac app, hosted tier, open-core | [specs/v1.0.md](specs/v1.0.md) | #130 #131 |

Docs tracking: [#136](https://github.com/crafter-station/openpublisher/issues/136).

Do not skip versions. v0.5 editors assume v0.4 discovered channels. v0.6 cascades assume v0.5 sync tabs.

---

## 5. Non-goals (all versions)

- BYOK as the product AI path (legacy keys may remain for tests)
- Vendoring Postiz or any AGPL source (`PLAN.md` §3.4)
- Printing, logging, or committing secret values
- Enabling `*_PUBLISH_LIVE` or sending real posts without the owner’s own words in the moment
- Inventing undocumented channel limits (see v0.2.4)
- Merging Notion `X Post` and `Twitter Post`
- Music DSP live distribution (ONCE remains stub until a later decision)
