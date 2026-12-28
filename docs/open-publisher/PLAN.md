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
| 2026-09-27/29 | `docs/publication-sets-2026-09-27.md`, `docs/review-handoff-2026-09-29.md` | Publication sets, Typefully-inspired editor modes, 48-destination catalog, Postiz 34-variant reference catalog, D1 + vinext web app on branch `codex/open-publisher-review-2026-09-29`. |
| 2026-10-24/30 | Memory (`nacho.md`, Content OS) | Ignacio's core thesis: social schedulers already expose APIs and can be orchestrated by agents; `Cuentas` in Content OS tracks 56 accounts across 10 Postly workspaces + scheduler provenance. |
| 2026-11-17 | Memory (Notion Publisher DB) | `X Post` and `Twitter Post` are distinct fields and **must never be merged** (`X Post` preferred for X; `Twitter Post` fallback and used by Postly for Threads). |
| 2026-12-01 | Grok Bot & Publisher Bot transcripts | Scheduler strategy decided by Ignacio: **Typefully + Postly + native publishing** as primary combination; Postiz stays secondary / dry-run. |
| 2026-12-17 | `main` (`8a09490`, `fe84a68`, `fbdd819`, `e805f4e`) | `WEBHOOK_TOKEN` (>=32) + `resolveLiveGate` on all `/webhooks/*`; Postly multi-network carousel publishing; `Postly Plan` writeback; safe `Post ID` read-merge-write preserving historical IDs. |
| 2026-12-27 | Publisher Bot live report | Verified Postly (5 MB upload cap = 5,242,880 bytes; dev.to rejects video), Typefully social set 33552 (non-Pro ~10 MB OK on Bluesky/Mastodon; X video needs Pro), Composio LinkedIn live (plain-text mentions), Composio FB 401, Reddit only u/Nebulabs. Top 5 web frictions identified. |
| 2026-12-27 | Ignacio chat (`t753u`, `t754u`, `t756u`) | Overnight autonomous build approved: prioritize web version, orchestrate publishers for widest channel coverage, Notion compatibility as bonus, dry-run only, no live sends, taste polish later. |

---

## 3. Orchestration-Layer Architecture

### 3.1 Core Domain Model (4 Entities)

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
- `supportedChannels`: list of destination IDs from the 48-channel catalog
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

## 4. Channel Coverage Matrix (48 Destinations x Providers)

| Category | Channels | Primary Provider | Fallback / Secondary | Current Mode |
| --- | --- | --- | --- | --- |
| **Social (Core)** | X / Twitter | Typefully (set 33552) | Postly, Postiz | `live_gated` (dry-run) |
| **Social (Core)** | Threads | Postly (theveller.io) | Typefully, Postiz | `live_gated` (dry-run) |
| **Social (Core)** | LinkedIn | Composio LinkedIn / Typefully | Postly, Postiz | `live_gated` (dry-run) |
| **Social (Core)** | Facebook | Postly (The Veller) | Postiz (Composio FB 401) | `live_gated` (dry-run) |
| **Social (Core)** | Bluesky, Mastodon | Typefully (non-Pro <=10 MB) | Postly, Postiz | `live_gated` (dry-run) |
| **Social (Core)** | Substack | Typefully (set 33552) | None | `live_gated` (dry-run) |
| **Social (Visual/Video)** | Instagram, TikTok, Pinterest | Postly (<=5 MB) | Postiz | `live_gated` (dry-run) |
| **Social (Video/Live)** | YouTube | Composio YouTube / Postly | Postiz | `live_gated` (dry-run) |
| **Social (Live)** | Restream, Twitch, Kick | Restream (dry-run only) / Postiz | None | `dry_run_only` / `postiz_api` |
| **Social (Dev/Blogs)** | Dev.to | Postly (@theveller, no video) | Postiz | `live_gated` (dry-run) |
| **Social (Dev/Blogs)** | Hashnode, WordPress, Ghost, Blogger, Medium, Email, Listmonk | Postly / Postiz | Cross-fallback | `live_gated` (dry-run) |
| **Social (Community/Chat)** | Reddit | Composio Reddit | Postiz | `live_gated` (dry-run) |
| **Social (Community/Chat)** | Telegram, Discord | Composio / Postly | Postiz | `live_gated` (dry-run) |
| **Social (Community/Chat)** | WhatsApp, Slack, Google Business | Postly / Postiz | None | `live_gated` (dry-run) |
| **Social (Long-tail)** | Tumblr, VK, MeWe, Lemmy, Whop, Farcaster, Nostr, Dribbble, Moltbook | Postiz (external API) | None | `postiz_api` (dry-run) |
| **Events** | Luma Event Page | Luma | None | `live_gated` (dry-run) |
| **Events** | Eventbrite | Composio Eventbrite | None | `live_gated` (dry-run) |
| **Products** | Gumroad Storefront | Gumroad | None | `live_gated` (dry-run) |
| **Products** | GitHub Releases | GitHub (TheVeller) | None | `live_gated` (dry-run) |
| **Products / Community** | Skool / MySkool | Skool (discover-only) | Postiz (if enabled) | `discover_only` (no fake write) |
| **Music / Podcast** | Spotify, Apple Music, YouTube Music, Amazon Music, Tidal, Deezer, Pandora | ONCE.app | None | `stub_only` (explicit stub) |

---

## 5. Non-Negotiable Notion & Safety Guardrails

1. **Strict Dry-Run Default:** Every dispatch route and `/webhooks/*` passes through `resolveLiveGate` and stays dry-run until Ignacio explicitly enables live mode. Never turn on `*_PUBLISH_LIVE` or send real drafts/posts/schedules.
2. **Notion Schema Preservation:** Publisher DB (`collection://23bda243-5b46-81f8-9470-000b99ae1182`) is presentation/read/writeback-plan only. Never delete, rename, or migrate properties; never create new Notion databases; never merge `X Post` and `Twitter Post`; leave `Postly Plan` intact; honor `Por aprobar` (checkbox), `Vence` (date), `URL publicada` (url), `Post ID` (safe read-merge-write), and clearing `Postly Error`.
3. **Honest Stubs:** `skool` (`discover_only`), `restream` (`dry_run_only`), and `once` (`stub_only`) must always report their true status and never simulate a published external ID.
4. **Zero Spend & Zero Secret Exposure:** No paid Pro upgrades, no deployments, no printing or committing `.env` or token values.

---

## 6. Phased Roadmap & Tonight's Autonomous Scope

### Completed Tonight (Slices 1–2)
- **Slice 1 (`21ca26a`, `59ac508`):** Merged `codex/open-publisher-review-2026-09-29` with `main` (keeping all Postly fixes & live-gate hardening), fixed local D1 migrations, verified 48 destinations on loopback.
- **Slice 2 (`3b23b04`, `272faf1`, `957e055`, `294f1ac`):** Built D1 `dispatch_runs` + `dispatch_items` queue schema (`0010_dispatch_queue.sql`), 10-connector orchestration engine, authenticated `/api/v1/connectors`, `/api/v1/drafts/[id]/orchestrate`, `/api/v1/queue`, `/api/v1/queue/[id]`, and MCP tool parity.

### Remaining Overnight Slices (Slices 3–6)
- **Slice 3 — Preflight, Caption Validation, A3 Ledger & Expanded Connectors:**
  - Per-channel media preflight & automatic variant selector (Postly 5 MB, Typefully non-Pro 10 MB, dev.to no-video, TikTok video-or-photos).
  - Per-channel caption validator & linter (char limits, empty dev.to tags, literal `[embed video]`, `X Post` vs `Twitter Post` separation).
  - One-time A3 approval ledger in D1 (`0011_a3_approvals.sql`) + `/api/v1/approvals` API + MCP parity.
  - Expanded connector registry (+Composio LinkedIn, Composio Telegram, Composio Discord, Composio YouTube, ONCE.app explicit stub) with fallback routing.
- **Slice 4 — Postiz-Improved Web UI (Orchestrator, Unified Dedup Queue, Calendar & Channel Matrix):**
  - `/queue` unified deduplicated queue per `(piece x account x channel)` with reschedule, re-verify, cancel, payload inspector, and Notion writeback diff preview.
  - `/calendar` interactive schedule grid of queued/scheduled runs with channel/connector/A3 badges.
  - `/connectors` full 14+ connector & 48-destination coverage matrix with live config status, media limits, and fallback routes.
  - Composer (`/`) upgrades: media preflight auto-variant UI, caption lint warnings & char counters, connector routing overrides, A3 status banner, and one-click Dry-Run Orchestrate.
- **Slice 5 — Notion Compatibility Bridge, Clean-Room Postiz API Adapter & Headless Playwright Verification:**
  - Non-destructive Notion writeback preview & merge planner (`Status`, `URL publicada`, `Post ID`, clear `Postly Error`, preserve `X Post`/`Twitter Post`/`Postly Plan`).
  - Clean-room external Postiz HTTP API adapter (read-only integration check + dry-run payload compiler).
  - Full Playwright headless E2E smoke test across all routes + desktop/mobile screenshots in `/Users/nuevousuario/build/open-publisher-night/screens/`.
- **Slice 6 — Hardening, Full Test Suite & Morning Handoff:**
  - Fix any visual/functional defects from Playwright screenshots, re-verify root backend + `publisher-web` typecheck/build/tests, push `feat/open-publisher-web`, and prepare morning summary.

### Post-Overnight (Requires Ignacio's A3 / Review)
- Visual taste polish (taste-hacking skill pass).
- PR review & merge to `main`.
- Cloudflare / host deployment & wiring real secrets (`WEBHOOK_TOKEN`, `NOTION_TOKEN`, `POSTLY_WORKSPACE_ID`, `POSTLY_TARGET_PLATFORMS`).
- Decision on self-hosting Postiz vs keeping Postly + Typefully + Composio + native only.
- Enabling live publish gates per connector.
