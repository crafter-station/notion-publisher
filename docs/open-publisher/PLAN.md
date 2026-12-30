# Open Publisher: Orchestration Architecture & Overnight Build Plan

**Date:** 2026-12-27 (Overnight autonomous build, Lima UTC-5)  
**Repository:** `crafter-station/notion-publisher` (branch `feat/open-publisher-web`)  
**Product Goal:** Build **Open Publisher** as an improved, Postiz-inspired web workspace centered on **orchestrating existing publishing providers** (Postly, Typefully, Composio, native APIs, self-hosted Postiz, Luma, Gumroad, GitHub, Eventbrite, and more) with maximum channel coverage, strict dry-run safety, and non-destructive Notion CMS compatibility.

---

## 1. Vision & Strategic Moat

Most open-source schedulers (including Postiz) try to re-implement every social platform's OAuth app, review process, and fragile undocumented API from scratch. **Open Publisher's defensible abstraction is the orchestration layer above publishers:**

1. **Orchestrate publishers, not just raw APIs.** Route each destination to the best available provider (e.g., X threads via Typefully, multi-network carousels/Threads/FB/dev.to via Postly, LinkedIn/Reddit/Telegram/Discord/YouTube via Composio, long-tail channels via self-hosted Postiz, products via Gumroad/GitHub, events via Luma/Eventbrite) with automatic fallbacks when a provider hits media limits, plan limits, or disconnects.
2. **Web-first workspace, Notion-compatible by design.** Prioritize a fast, dark-mode-first web app (`publisher-web/`) for humans and agents (full HTTP/stdio MCP parity), while keeping the Notion `Publisher` DB (`collection://23bda243-5b46-81f8-9470-000b99ae1182`) fully compatible as an optional SSOT/sync layer without ever mutating its schema.
3. **Agent-first & human-safe.** Every action works identically in the Web UI and MCP tools, enforces per-channel media/caption preflight checks, tracks one-time human A3 approval per `(campaign x network)`, and defaults to strict dry-run (`resolveLiveGate` OFF) so nothing publishes accidentally.

---

## 2. Mined Context & Historical Decisions (Sources)

| Date | Source | Key Decision / Fact |
| --- | --- | --- |
| 2026-09-09 | `docs/provider-map.md` | Product name is **Open Publisher**; dark-mode default; preserve 4 categories (Events, Products, Social, Music/Podcast); Notion remains authoritative until deliberate cutover. |
| 2026-09-22 | `docs/agent-first-plan.md`, `docs/tiktok-editor-contract.md` | Preserve 3 layers (CMS -> Providers -> Destinations); add agent execution parity; TikTok requires single video or photos-only (never mixed). |
| 2026-09-27/29 | `docs/publication-sets-2026-09-27.md`, `docs/review-handoff-2026-09-29.md` | Publication sets, Typefully-inspired editor modes, original destination catalog, Postiz 34-variant reference catalog, D1 + vinext web app on branch `codex/open-publisher-review-2026-09-29`. |
| 2026-10-24/30 | Memory (`nacho.md`, Content OS) | Ignacio's core thesis: social schedulers already expose APIs and can be orchestrated by agents; `Cuentas` in Content OS tracks 56 accounts across 10 Postly workspaces + scheduler provenance. |
| 2026-11-17 | Memory (Notion Publisher DB) | `X Post` and `Twitter Post` are distinct fields and **must never be merged** (`X Post` preferred for X; `Twitter Post` fallback and used by Postly for Threads). |
| 2026-12-01 | Grok Bot & Publisher Bot transcripts | Scheduler strategy decided by Ignacio: **Typefully + Postly + native publishing** as primary combination; Postiz stays secondary / dry-run. |
| 2026-12-17 | `main` (`8a09490`, `fe84a68`, `fbdd819`, `e805f4e`) | `WEBHOOK_TOKEN` (>=32) + `resolveLiveGate` on all `/webhooks/*`; Postly multi-network carousel publishing; `Postly Plan` writeback; safe `Post ID` read-merge-write preserving historical IDs. |
| 2026-12-27 | Publisher Bot live report | Verified Postly (5 MB upload cap = 5,242,880 bytes; dev.to rejects video), Typefully social set 33552 (non-Pro ~10 MB OK on Bluesky/Mastodon; X video needs Pro), Composio LinkedIn live (plain-text mentions), Composio FB 401, Reddit only u/Nebulabs. Top 5 web frictions identified. |
| 2026-12-27 | Ignacio chat (`t753u`, `t754u`, `t756u`) | Overnight autonomous build approved: prioritize web version, orchestrate publishers for widest channel coverage, Notion compatibility as bonus, dry-run only, no live sends, taste polish later. |

---

## 3. Orchestration-Layer Architecture

The following sections describe the target design. The [status audit](#status-as-of-2026-12-28) identifies what the web app implements today.

### 3.1 Core domain model

```text
Piece (Draft / Campaign Item)
  ├── MediaAsset[] (original + compressed/aspect variants with bytes, mime, width/height, duration)
  ├── ChannelVersion[] (per-channel caption, markdown body, tags, thread blocks, reddit/tiktok settings)
  ├── A3Approval[] (one-time human approval per draft x channel x account: pending | approved_once | consumed | revoked)
  └── DispatchRun[] (persisted in D1: dry_run | live_blocked, scheduledAt, notionWritebackPlan)
        └── DispatchItem[] (dedup key: piece x account x channel -> connectorId, preflightResult, payloadPreview, gateReasons)
```

### 3.2 Provider Adapter Interface

Every publishing provider implements a uniform, side-effect-free-by-default adapter contract:

- `id`, `name`, `layer` (`social` | `products` | `events` | `music_podcast`)
- `capabilityMode`: `live_gated` | `dry_run_only` | `discover_only` | `stub_only`
- `supportedChannels`: list of destination IDs from the 50-destination catalog
- `mediaLimits`: max file size (bytes), allowed MIME types, video support, multi-image carousel rules, plan caveats (e.g., `requiresProForXVideo`)
- `checkConfig(env)`: read-only presence check (never prints/exposes secret values)
- `evaluateGate(env, approval)`: always evaluates global live gate + connector flag + config + A3 approval; returns `{ liveAllowed, reasons[] }`
- `buildPreview(piece, version, selectedMedia, account)`: deterministic, validated payload preview

### 3.3 Intelligent Routing & Fallback Engine

Given a `(channelId, piece, mediaVariants, preferredConnector?)`:
1. Filter candidate connectors supporting `channelId`.
2. Exclude `stub_only` / `discover_only` unless no higher-capability connector exists (in which case emit explicit `stub_only` status, never fake success).
3. Score candidates by:
   - Explicit user override (`preferredConnectors[channelId]`)
   - Ignacio's 2026-12-01 scheduler priority (`Typefully` -> `Postly` -> `Composio/Native` -> `Postiz`)
   - Media preflight compatibility (e.g., if X has video and Typefully lacks Pro, flag caveat and surface Postly/Postiz fallback; if media > 5 MB on Postly, auto-select a <= 5 MB variant or warn)
   - Account connection health (prefer connected accounts over disconnected/unverified)
4. Deduplicate `(piece x account x channel)` across active queue entries so no duplicate draft/schedule is created across connectors.

### 3.4 Postiz License & Integration Policy (AGPL-3.0)

- **Postiz is licensed under AGPL-3.0.**
- **Policy:** Do **NOT** copy, vendor, or inline Postiz source code into `crafter-station/notion-publisher`.
- **Safe integration path:** Run Postiz as an optional external self-hosted service (see `infra/postiz/` and `docs/postiz-local.md`) and talk to it strictly over its HTTP Public API (`/api/public/v1/integrations`, `/api/public/v1/posts`) via our own clean-room `postiz` adapter. This keeps our repo license-clean while unlocking Postiz's 34 long-tail social integrations when Ignacio chooses to run it.

---

## 4. Channel coverage matrix (50 destinations / 29 connectors)

[The channel catalog](../../publisher-web/lib/channels.ts) contains 37 social, 2 event, 4 product, and 7 music and podcast destinations. The [orchestrator](../../publisher-web/lib/server/orchestrator.ts) registers 29 connectors, including 14 [native previews](../../publisher-web/lib/server/native-previews.ts). Its routing map also has a `Restream` key outside the destination catalog. Restream is dry-run only.

The table follows `candidatesFor` before workspace rules or explicit overrides. All routes have `liveAllowed: false`. Skool supports discovery only. ONCE is a stub.

| Category | Destinations | Default connector | Alternatives in order |
| --- | --- | --- | --- |
| Social | X | Typefully | Postly, native X, Postiz |
| Social | Threads | Typefully | Postly, native Threads, Postiz |
| Social | LinkedIn | Composio LinkedIn | Postly, Typefully, native LinkedIn, Postiz |
| Social | Bluesky | Typefully | Postly, native Bluesky, Postiz |
| Social | Mastodon | Typefully | Native Mastodon, Postiz |
| Social | Instagram, Facebook, TikTok, Pinterest, Google Business Profile, WordPress | Postly | Postiz |
| Social | YouTube | Composio YouTube | Postly, Postiz |
| Social | Telegram | Composio Telegram | Postly, native Telegram, Postiz |
| Social | Discord, Reddit | Composio for each network | Postiz |
| Social | Dev.to, Hashnode | Postly | Native adapter for each site, Postiz |
| Social | Ghost | Postly | Native Ghost |
| Social | Email | Postly | Resend |
| Social | WhatsApp, Blogger | Postly | None |
| Social | Medium | Native Medium | Postiz |
| Social | Substack, Hacker News | Native adapter for each site | None |
| Social | Slack, Twitch, Tumblr, VK, MeWe, Lemmy, Whop, Farcaster, Nostr, Kick, Dribbble, Listmonk, Moltbook | Postiz | None |
| Events | Luma Event Page | Luma | None |
| Events | Eventbrite | Composio Eventbrite | None |
| Products | Gumroad Storefront | Gumroad | None |
| Products | GitHub Releases | GitHub | None |
| Products | Product Hunt | Native Product Hunt | None |
| Products | Skool | Skool | None |
| Music and podcast | Spotify, Apple Music, YouTube Music, Amazon Music, Tidal, Deezer, Pandora | ONCE | None |

---

## 5. Non-Negotiable Notion & Safety Guardrails

1. **Strict Dry-Run Default:** Every dispatch route and `/webhooks/*` passes through `resolveLiveGate` and stays dry-run until Ignacio explicitly enables live mode. Never turn on `*_PUBLISH_LIVE` or send real drafts/posts/schedules.
2. **Notion Schema Preservation:** Publisher DB (`collection://23bda243-5b46-81f8-9470-000b99ae1182`) is presentation/read/writeback-plan only. Never delete, rename, or migrate properties; never create new Notion databases; never merge `X Post` and `Twitter Post`; leave `Postly Plan` intact; honor `Por aprobar` (checkbox), `Vence` (date), `URL publicada` (url), `Post ID` (safe read-merge-write), and clearing `Postly Error`.
3. **Honest Stubs:** `skool` (`discover_only`), `restream` (`dry_run_only`), and `once` (`stub_only`) must always report their true status and never simulate a published external ID.
4. **Zero Spend & Zero Secret Exposure:** No paid Pro upgrades, no deployments, no printing or committing `.env` or token values.

---

## 6. Dry-run roadmap

### Completed in dry-run mode (Slices 1–26)
- **Slice 1 (`21ca26a`, `59ac508`):** Merged `codex/open-publisher-review-2026-09-29` with `main` (keeping all Postly fixes & live-gate hardening), fixed local D1 migrations, verified the original catalog on loopback.
- **Slice 2 (`3b23b04`, `272faf1`, `957e055`, `294f1ac`):** Built D1 `dispatch_runs` + `dispatch_items` queue schema (`0010_dispatch_queue.sql`), initial orchestration engine, authenticated `/api/v1/connectors`, `/api/v1/drafts/[id]/orchestrate`, `/api/v1/queue`, `/api/v1/queue/[id]`, and MCP tool parity.
- **Slice 3** added media preflight, caption validation, connector fallbacks and the one-time A3 approval ledger.
- **Slice 4** connected Composer, Queue, Calendar and the connector coverage matrix.
- **Slice 5** added Notion writeback previews, the Postiz adapter and responsive Chromium checks.
- **Slice 6** expanded native previews, media variant editing and queue filters.
- **Slice 7** added routing rules, channel preview cards and JSON/CSV batch import and export.
- **Slice 8** added Lima stagger scheduling, calendar views, filters and the rescheduling drawer.
- **Slice 9** added deterministic copy adaptation and reusable campaign presets.
- **Slice 10** added local analytics, a dashboard and CSV export.
- **Slice 11** expanded the channel catalog with six native adapters and a Postiz payload inspector.
- **Slice 12** added the read-only Notion Publisher bridge and Sources UI.
- **Slice 13** added snippets, deterministic UTM parameters and first comments.
- **Slice 14** added the safety audit and channel-specific Lima time suggestions.
- **Slice 15** unified dry-run verification and documented the local runbook.
- **Slice 16** added account readiness, local connector probes and Postiz request previews.
- **Slice 17** added idempotent demo data, Quickstart, Quick Jump and accessibility landmarks.
- **Slice 18** added Markdown and JSON campaign handoffs with dry-run warnings.
- **Slice 19** added demo-backed responsive checks for the original route set and fixed mobile navigation.
- **Slice 20** added per-channel Lima windows and evergreen simulations and their MCP tools.
- **Slice 21** added team roles and inline A3 decisions with reviewer notes in Reviews.
- **Slice 22** added window-aware Calendar suggestions and regression coverage for Slices 18–21.
- **Slice 23** adds the media library, demo media metadata, the read-only `list_media_assets` tool, and the campaign view in Queue.
- **Slice 24** adds optional cross-provider duplicate blocking and automatic media fallback in the composer, REST API, and MCP. Tool #38 removes unused media metadata with write access. `scripts/check-dedup-and-fallback.mjs` covers concurrent requests, fallback, and removal safeguards.
- **Slice 25** stores nullable width, height, and duration on media uploads. Image part 1 is measured from PNG, GIF, JPEG, and WebP headers when those fields are empty. Video duration is declared, not sniffed. `GET /api/v1/media` and `list_media_assets` return dimensions, aspect ratio, orientation, and separate X and Threads hints. `/media` shows Spanish size and aspect badges. Compression and aspect conversion stay unimplemented.
- **Slice 26** brings the catalog to 41 tools and the suite to 20 dry-run checks. Three administrator-only tools use `/api/v1/team`. With read access, `list_team_members` (#39) returns members and invitations. With write access, `invite_team_member` (#40) authorizes or updates an editor or approver locally and returns `emailSent: false`. The destructive write tool `remove_team_member` (#41) cancels invitations, revokes removed members' tokens, and refuses to remove administrators. A3 decisions stay human-only. `scripts/check-team-mcp.mjs` verifies permissions, role changes, and token revocation even after a member rejoins.
- **Slice 27** adds dry-run media variant planning. `buildMediaVariantPlan` plans `x`, `threads`, `instagram`, `tiktok`, `linkedin`, `devto`, `youtube`, and `bluesky` separately. `GET /api/v1/media/{id}/variant-plan` and read-only MCP tool #42 `plan_media_variants` return status, target frame, byte cap, MIME, and a local ffmpeg or ImageMagick command. `/media` shows Listo, Requiere variante, and No soportado. The server does not transcode. The Postly cap is 5,242,880 bytes. Dev.to rejects video. TikTok video targets 9:16. Instagram accepts 4:5 and 9:16. X video carries the Typefully non-Pro caveat. X and Threads stay separate, as do `X Post` and `Twitter Post`. `scripts/check-media-variant-plan.mjs` is check 21.

## Status as of 2026-12-28

**Done** covers the local dry-run workflow. **Stub** marks a limited implementation or an unimplemented part of the design. **Pending (A3)** marks an external action that still requires explicit human authorization. An A3 record alone cannot enable live delivery. Evidence paths are relative to `publisher-web/` unless marked as repository root.

| Planned capability | Status | Evidence or remaining gap |
| --- | --- | --- |
| Web workspace, navigation, accessibility, and responsive layouts | Done | `components/app-nav.tsx`, `components/quick-jump-palette.tsx`, and `scripts/check-ui-smoke.mjs` cover 9 routes at two widths. |
| Drafts, channel versions, threads, tags, and Reddit and TikTok settings | Done | `lib/server/drafts.ts`, `lib/thread-content.ts`, and `lib/channel-settings.ts` keep channel copy and settings separate. |
| Account inventories and reusable publication sets | Done | `lib/server/publication-sets.ts` and `scripts/check-publication-sets.mjs` cover account references and revisions. |
| Copy adaptation, campaign presets, snippets, UTM parameters, and first comments | Done | `scripts/check-copy-adapter-and-presets.mjs` and `scripts/check-snippets-utm-plug.mjs` exercise these editor tools. |
| Private uploads, draft attachments, and variant selection | Done | `lib/server/media-api.ts` tracks multipart uploads. `lib/media-preflight.ts` selects the largest compatible supplied variant. |
| Image and video dimensions and duration hints | Done | `lib/media-dimensions.ts` sniffs PNG, GIF, JPEG, and WebP. Migration `0018_media_dimensions.sql` stores nullable width, height, and duration. `/media` shows Spanish size and aspect badges. X and Threads stay separate. |
| Per-channel variant planning | Done | `lib/media-variant-planner.ts`, `GET /api/v1/media/{id}/variant-plan`, MCP `plan_media_variants`, and `/media`. Planning is dry-run only and returns a local command. |
| Automatic compression and aspect conversion | Stub | Variant planning is Done. Server-side binary compression and aspect conversion remain Stub. The user runs the copied local command. |
| Media library, search, usage, preflight badges, and safe removal | Done | `GET /api/v1/media`, `/media`, and `list_media_assets` expose workspace metadata. `delete_unused_media_asset` removes unused D1 entries and retains private bytes. |
| Catalog, coverage matrix, connector modes, and config checks | Done | `scripts/check-channel-catalog.mjs` checks 50 unique destinations. `scripts/check-native-adapters.mjs` checks 27 connectors and 12 native previews. |
| Postly, Typefully, Composio, native, product, and event previews | Done | `lib/server/orchestrator.ts` builds channel payloads and reports missing configuration, account, and content requirements. |
| Postiz discovery and request inspection | Done | `scripts/check-postiz-and-notion-bridge.mjs` and `scripts/check-connector-probe.mjs` cover 34 integration variants, GET discovery, and local payloads. |
| Skool, Restream, and ONCE delivery | Stub | `connectors()` reports `discover_only`, `dry_run_only`, and `stub_only` respectively. Their previews use `operation: 'none'`. |
| Per-channel media and caption validation | Done | `lib/media-preflight.ts` and `lib/caption-validator.ts` check size, MIME type, X video plans, Dev.to video, TikTok combinations, and text limits. |
| Provider preferences, fallback ranking, and readiness probes | Done | `routeTargets` applies overrides and routing rules. `orchestrate` ranks alternatives by media fit and config. `lib/server/connector-probe.ts` reports readiness. |
| Automatic fallback for media limits | Done | With `autoFallback: true`, the dry run uses the highest-ranked compatible alternative and records the original connector and reason. Disconnection recovery and live retries remain outside this simulation. |
| Persistent queue, item diagnostics, filters, rescheduling, and cancellation | Done | `lib/server/dispatch-queue.ts` stores runs, targets, schedules, and per-item previews in D1. |
| Duplicate detection across active dispatches | Done | `scopeKey` and the queue query flag the same draft, channel, and account across connectors. |
| Hard duplicate prevention across providers | Done | `dedupPolicy: "block"` blocks a matching destination and records the active run and connector. D1 rechecks the scope during the write. The default is `"warn"`. |
| JSON and CSV batches, campaign groups, and Markdown and JSON handoffs | Done | `app/queue/page.tsx` groups runs by draft. `/api/v1/queue/export` accepts `draftId` and includes Lima schedules and A3 status. |
| Calendar, staggered slots, best times, channel windows, and evergreen previews | Done | `scripts/check-calendar-and-stagger.mjs` and `scripts/check-evergreen-and-windows.mjs` cover local schedules in `America/Lima`. |
| Team roles, draft review, and one-time A3 decisions | Done | `lib/server/a3-approvals.ts` checks human role, account, channel, draft revision, and expiry. `scripts/check-reviews-and-roles.mjs` covers notes and revocation. |
| Local analytics, A3 funnel, and CSV export | Done | `scripts/check-analytics.mjs` checks dry-run metrics and Lima date buckets. |
| Notion inventory, linked import, comparison, and local pull | Done | `scripts/check-notion-import.mjs` and `scripts/check-notion-sync.mjs` cover linked drafts and conflict handling. |
| Publisher bridge and writeback previews | Done | `scripts/check-notion-bridge.mjs` checks six field policies. `X Post`, `Twitter Post`, and `Postly Plan` stay separate and protected. |
| MCP over stdio and HTTP | Done | `scripts/check-mcp.mjs` and `scripts/check-mcp-http.mjs` cover the same 42 tools. A3 decisions require a signed-in human. |
| Full UI action coverage in MCP | Done | Slice 26 completed coverage with 41 tools, including `list_team_members`, `invite_team_member`, and `remove_team_member`. Slice 27 added `plan_media_variants` as tool #42. A3 decisions stay human-only. |
| Safety audit, webhook authentication, and live gates | Done | `scripts/check-safety-and-slots.mjs` checks the web gate and secret handling. Root `src/connectors/live-gate.ts` defines backend gate conditions. |
| Demo Quickstart and local verification | Done | `lib/server/demo-seed.ts` seeds D1 fixtures. `scripts/run-verification-suite.mjs` registers 21 checks, including media variant planning, media dimensions, duplicate blocking, media fallback, and team MCP. |
| External media transfer, publishing, scheduling, and provider receipts | Pending (A3) | Web dispatch returns `liveAllowed: false` and `externalRef: null`. A local schedule never triggers a provider send. |
| Notion delivery writeback and external draft changes | Pending (A3) | The bridge returns `notionWritten: false`. External write tools are outside this dry-run workflow. Schema changes remain prohibited. |
| Deployment | Pending (A3) | The [local runbook](HOW-TO-RUN.md) ends at build and verification. Deployment requires separate owner authorization. |

### Verification targets

Run `npm run schema:verify` at the repository root. In `publisher-web/`, run typecheck, lint, the 21 dry-run checks, build, and UI smoke. Playwright captures 21 screenshots across 9 routes at 1440×900 and 390×844. See [HOW-TO-RUN.md](HOW-TO-RUN.md) for commands and screenshot names.

### Pending human review

The coordinator reviews the working tree before committing or pushing. Deployment, external writes and live publishing remain outside this dry-run scope.
