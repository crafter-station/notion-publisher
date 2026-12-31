# Open Publisher — How to Run & Verify

Runbook for local development, dry-run verification, safety guarantees, Notion compatibility bridge rules, and MCP integration across the root backend (`src/`) and web workspace (`publisher-web/`).

> **Safety notice:** All workflows in this repository default to **strict dry-run**. Never enable any `*_PUBLISH_LIVE` flag, deploy, or write live external posts without explicit owner authorization. Never commit secret values to code or documentation.

---

## 1. Prerequisites

- **Node.js:** `>= 22.13.0` (verified on `v22.23.1`)
- **npm:** bundled with Node.js
- **Local D1 (SQLite):** managed automatically by `wrangler` / `vinext` using `publisher-web/wrangler.local.json` and the 19 Drizzle SQL migrations in `publisher-web/drizzle/` (`0000_dapper_cannonball` through `0018_media_dimensions`).
- **Playwright Chromium (optional, for UI smoke screenshots):** installed via `playwright` devDependency or pointed to an existing binary via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

Install dependencies once per workspace:

```bash
# Root backend
npm install

# Web workspace
cd publisher-web && npm install
```

---

## 2. Root Backend Commands (`crafter-station/openpublisher`)

Run from the repository root:

```bash
# Compile TypeScript to dist/
npm run build

# Run full unit & contract test suite (177 tests, including schema:verify)
npm test

# Verify all Notion property reads are declared in src/config/schema.ts
# and match schema/notion-snapshot.json
npm run schema:verify

# Verify capability registry self-check
npm run capabilities:check

# Start local backend dev server (requires .env with required vars below)
npm run dev

# Run compiled backend
npm start
```

---

## 3. `publisher-web` Commands (Local Dev, Build, Tests & Playwright)

Run from `publisher-web/`:

### Local D1 migrations (first run or after adding migrations)

```bash
npx wrangler d1 migrations apply site-creator-d1 --local --config wrangler.local.json
```

### Development, Typecheck, Lint & Build

```bash
# Start local vinext dev server (default: http://localhost:3000)
npm run dev

# Start on a custom loopback host/port
npx vinext dev --port 3015 --hostname 127.0.0.1

# TypeScript strict typecheck (no emit)
npm run typecheck

# Lint with oxlint
npm run lint

# Production build (vinext / Cloudflare Workers bundle)
npm run build
```

### Unified dry-run verification suite (Slices 8–27)

The runner starts an isolated `vinext dev` server on `http://127.0.0.1:3015`. To use a different port, set `VERIFICATION_PORT`. The runner strips all `*_PUBLISH_LIVE` flags from the child environment and waits for `/signin-with-chatgpt` and `/api/v1/session`. It runs 21 dry-run checks, prints the results, and stops the server. Expect `21/21`. Any failure returns a nonzero exit code.

```bash
npm run test:dry-run
```

Included checks (`scripts/run-verification-suite.mjs`):

1. `scripts/check-calendar-and-stagger.mjs` — `America/Lima` stagger scheduling (`same`, `stagger_15m/30m/60m`, `lima_windows`) & queue reschedule API
2. `scripts/check-copy-adapter-and-presets.mjs` — deterministic copy adapter, `/api/v1/presets` CRUD & MCP `list_campaign_presets`
3. `scripts/check-analytics.mjs` — dry-run analytics aggregator, `America/Lima` bucketing, A3 funnel, JSON & RFC 4180 CSV export
4. `scripts/check-native-adapters.mjs` — 27 connectors, 12 gated native previews, media preflight & Telegram/video rules
5. `scripts/check-notion-bridge.mjs` — read-only Publisher DB bridge fixtures, 6 field policies, `X Post`/`Twitter Post` separation & draft import
6. `scripts/check-postiz-and-notion-bridge.mjs` — 34 Postiz variants, GET-only discovery, 27 health records & Notion writeback diff invariants
7. `scripts/check-snippets-utm-plug.mjs` — deterministic UTM builder, D1 snippets CRUD + MCP, first-comment auto-plug validation
8. `scripts/check-safety-and-slots.mjs` — `GET /api/v1/safety-audit`, zero-secret-leak check, `America/Lima` best-time slots & 42-tool MCP parity
9. `scripts/check-connector-probe.mjs` — `POST /api/v1/connectors/probe` (dry-run readiness, env names only, fallback routes, Postiz GET-only check) & `POST /api/v1/postiz/dry-run` (clean-room draft compiler, `America/Lima` -> ISO UTC, `<POSTIZ_API_KEY>` curl preview)
10. `scripts/check-demo-seed.mjs` — `POST` & `DELETE /api/v1/demo-seed` (idempotent local D1 dry-run seeding, `[DRY-RUN DEMO]` tagging, 6-channel staggered `America/Lima` campaign with X/Threads separated, sentinel preservation, zero external calls)
11. `scripts/check-handoff-export.mjs` — `GET /api/v1/queue/export?format=markdown|json` & MCP `export_campaign_handoff` (A3 handoff checklist, `America/Lima` timestamps, dedup keys, UTM & first-comment summaries, dry-run markers, zero secrets)
12. `scripts/check-mcp.mjs` — stdio MCP bridge (`scripts/open-publisher-mcp.mjs`) tool discovery (42 tools) & authenticated draft flows
13. `scripts/check-mcp-http.mjs` — Streamable HTTP MCP (`/api/v1/mcp`) read/write scopes, 42 tools, optimistic concurrency & Origin check
14. `scripts/check-evergreen-and-windows.mjs` — per-channel `America/Lima` scheduling windows, evergreen recurring dry-run queue (X and Threads stay separate), dedup keys, and MCP tools `list_evergreen_and_windows` / `simulate_evergreen_schedule`
15. `scripts/check-reviews-and-roles.mjs` — `/api/v1/team` list, invite, role change, removal, and administrator protection, plus the A3 lifecycle (create, approve once with a reviewer note, revoke with a note, stale invalidation). No role and no approval sends live.
16. `scripts/check-slices-18-21-coverage.mjs` — handoff edge cases, demo-backed route and API contracts, evergreen and best-time logic, session roles and A3 note persistence.
17. `scripts/check-media-library-and-campaigns.mjs` checks the workspace media list, compatibility flags, the read-only `list_media_assets` tool, and campaign grouping.
18. `scripts/check-dedup-and-fallback.mjs` checks duplicate warnings and blocking, concurrent requests, automatic media fallback, and safe removal through MCP.
19. `scripts/check-media-dimensions.mjs` checks PNG, GIF, JPEG, and WebP measurement, declared width, height, and duration, library and MCP fields, and separate X and Threads hints.
20. `scripts/check-team-mcp.mjs` checks administrator read and write scopes, email validation, local invites (`emailSent: false`), role updates, listing, invitation cancellation, and removal. It verifies that old tokens stay revoked after a member rejoins, administrators cannot be removed, and non-administrators cannot manage the team. A3 decisions stay human-only.
21. `scripts/check-media-variant-plan.mjs` checks the dry-run variant planner: an image over 5,242,880 bytes, a 9:16 video that is ready for TikTok and unsupported on Dev.to, separate X and Threads results, sanitized local ffmpeg and ImageMagick filenames, a 404 for a missing asset, and read-only MCP `plan_media_variants`.

### Slice 24 orchestration options

In Composer, enable either checkbox before simulating. The same options work with `POST /api/v1/drafts/{id}/orchestrate` and MCP `orchestrate_draft` (include the draft `id` for MCP).

```json
{"channels":["X","Threads"],"dedupPolicy":"block","autoFallback":true}
```

- `dedupPolicy` defaults to `"warn"`. With `"block"`, a matching draft, channel, and account across connectors returns `blocked_by_gate` with `duplicateBlocked`, `existingRunId`, and `existingConnectorId` in item diagnostics. Canceled runs and blocked duplicates do not reserve a destination.
- `autoFallback` defaults to `false`. When media fails preflight or requires Typefully Pro, the simulator tries the highest-ranked compatible alternative, excluding discovery and stub routes. Check `fallbackApplied`, `originalConnectorId`, and `fallbackReason` in diagnostics. Configuration and account gates still apply. If no alternative qualifies, the original preview remains.

### Slice 25 media dimensions

`POST /api/v1/media` accepts optional `width`, `height`, and `durationSec`. The first image part is measured from PNG, GIF, JPEG, or WebP headers when width and height are empty. Declared dimensions are kept. Video duration is declared and is not sniffed. `GET /api/v1/media` and MCP `list_media_assets` return `width`, `height`, `durationSec`, `aspectRatio`, `orientation`, and `dimensionHints`. Hint channels name `X` and `Threads` separately. `X Post` and `Twitter Post` stay separate Notion fields and are not media channels.

### Slice 26 team administration

Slice 26 reached 41 tools and 20 dry-run checks (`20/20`). MCP tools #39–#41 call `/api/v1/team`. `list_team_members` is read-only and lists members and invitations for an administrator. `invite_team_member` accepts `email` (up to 254 characters) and `role` (`editor` or `approver`) and returns `emailSent: false`. `remove_team_member` accepts the same email format. It cancels a pending invitation or removes a non-administrator and revokes their tokens. Both writes require an administrator write token. Removing an administrator returns `administrator_protected`. A non-administrator receives `administrator_required`. Recording an A3 decision still requires a signed-in human.

### Slice 27 media variant planning

`GET /api/v1/media/{id}/variant-plan` and MCP `plan_media_variants` plan variants for `x`, `threads`, `instagram`, `tiktok`, `linkedin`, `devto`, `youtube`, and `bluesky`. Optional `channels` limits the list. Each row is `ready`, `needs_variant`, or `unsupported`, with target width, height, aspect, byte cap, MIME, reasons, and a local command. The server sets `serverTranscode: false` and does not run ffmpeg or ImageMagick. On **Medios**, **Plan de variantes (dry-run)** loads the plan and can copy the command. The Postly cap is 5,242,880 bytes. Dev.to rejects video. TikTok video targets 9:16. Instagram accepts 4:5 and 9:16. X video includes the Typefully non-Pro caveat. X and Threads are separate channels. `X Post` and `Twitter Post` are not media channels. Server-side binary compression remains unimplemented.

### Inspect the demo media and campaigns

1. Open **Medios** at [`/media`](http://127.0.0.1:3015/media) on the local server. Load the dry-run demo from Quickstart. When the workspace has no media, the demo adds sample metadata to D1 without uploading files.
2. Try `GET /api/v1/media?kind=image&q=portada` or the equivalent filters in **Medios**. The optional `kind` filter accepts `image` or `video`. The optional `q` filter matches file names, draft titles, and variant groups without regard to case.
3. Check the badges before opening a linked draft. Pixel size, aspect ratio, duration, and per-channel dimension hints appear next to the size limits. `X` and `Threads` stay separate hint channels. The local size limits are 5,242,880 bytes for Postly and 10,485,760 bytes for Typefully non-Pro. X video requires Pro on Typefully. Dev.to rejects video. TikTok accepts one video or photos only. These checks describe compatibility and do not verify delivery.
4. Editors and administrators can remove unused assets. `DELETE /api/v1/media/{id}` hides the asset in D1 and leaves private storage untouched. A draft attachment or selection in an active simulation blocks removal.
5. Open [`/queue`](http://127.0.0.1:3015/queue) and switch from **Ejecuciones** to **Campañas**. Compare channel counts, ready and blocked items, preflight issues, A3 coverage, and the schedule range in `America/Lima`. Runs share a campaign when they have the same `draftId`. Campaign totals exclude canceled runs. Open the draft in the editor or export the campaign handoff as Markdown or JSON. The handoff includes up to 100 matching runs, newest first.

### Playwright Headless UI Smoke Tests

`npm run test:ui-smoke` starts an isolated `vinext dev` server on `http://127.0.0.1:3016` (override the port with `SMOKE_PORT`), strips every `*_PUBLISH_LIVE` flag, waits for `/signin-with-chatgpt` and `/api/v1/session`, runs `scripts/check-ui-smoke.mjs`, tears the server down, and exits with that script's status.

```bash
npm run test:ui-smoke
```

The smoke signs in through `/signin-with-chatgpt?return_to=/`, loads the local dry-run demo with `POST /api/v1/demo-seed` before the route tour, then walks all 9 routes (`/`, `/queue`, `/media`, `/calendar`, `/connectors`, `/analytics`, `/reviews`, `/sources`, `/settings`) at desktop `1440x900` and mobile `390x844`. It keeps the Composer, snippet/UTM/first-comment, preview card, Queue campaign view and Markdown handoff, Media library, Calendar, Connectors probe, Postiz dry-run, Analytics, Reviews A3, Sources Notion bridge, Settings safety audit, and Quick Jump (`Ctrl+K` / `?`, load demo, clear demo) checks. On `/reviews` it also checks the Team Roles panel (active role, capability matrix, and administrator team form) and the A3 summary strip, editor link, and inline approve/cancel control. Cancelling that confirm does not record a decision. After the Quick Jump clear it seeds the demo again so the mobile pass is also demo-backed.

To run the browser script against a server you already started:

```bash
# Terminal 1
npx vinext dev --port 3016 --hostname 127.0.0.1

# Terminal 2
TEST_BASE_URL=http://127.0.0.1:3016 node scripts/check-ui-smoke.mjs
```

If using a custom Chromium binary, also set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. The run writes 21 screenshots under `~/build/open-publisher-night/screens/` and expects 0 console, page, or HTTP >= 400 errors:

1. `01-editor-desktop.png`
2. `02-queue-desktop.png`
3. `03-calendar-desktop.png`
4. `04-connectors-desktop.png`
5. `05-reviews-a3-desktop.png`
6. `06-queue-mobile.png`
7. `07-preview-cards-desktop.png`
8. `08-analytics-desktop.png`
9. `09-sources-notion-bridge-desktop.png`
10. `10-settings-safety-audit-desktop.png`
11. `11-editor-mobile.png`
12. `12-calendar-mobile.png`
13. `13-connectors-mobile.png`
14. `14-analytics-mobile.png`
15. `15-reviews-mobile.png`
16. `16-sources-mobile.png`
17. `17-settings-mobile.png`
18. `18-media-desktop.png`
19. `19-media-mobile.png`
20. `20-campaigns-desktop.png`
21. `21-campaigns-mobile.png`

---

## 4. Environment Variables (Names Only)

Never commit or print secret values. Configure local variables in `.env` (root backend) or `publisher-web/.dev.vars` (Cloudflare Workers local dev bindings), both gitignored.

### Root Backend — Core & Server

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP server port (default `3000`) |
| `HOST` | Bind host |
| `NODE_ENV` | Runtime environment |
| `WEBHOOK_TOKEN` | Required (`>= 32` chars) to boot root HTTP server; `Authorization: Bearer` on all `/webhooks/*` |
| `PUBLISHER_WEBHOOK_TOKEN` | Dedicated secret for Notion button webhook (empty disables it) |
| `PUBLISHER_REPORT_TIMEZONE` | Daily report timezone |

### Root Backend — Notion & Content OS

| Variable | Purpose |
| --- | --- |
| `NOTION_TOKEN` | Notion API integration token (required by root backend) |
| `NOTION_VERSION` | Optional Notion API version override |
| `NOTION_DATABASE_ID` | Legacy unified `Publisher` database ID |
| `NOTION_CONTENT_OS_PARENT_PAGE_ID` | Optional override for Content OS parent page ID |
| `NOTION_CANALES_DATABASE_ID` | Optional override for `Canales` database ID |
| `NOTION_CUENTAS_DATABASE_ID` | Optional override for `Cuentas` database ID |
| `NOTION_PIEZAS_DATABASE_ID` | Optional override for `Piezas` database ID |
| `NOTION_PUBLICACIONES_DATABASE_ID` | Optional override for `Publicaciones` database ID |
| `NOTION_PRODUCTOS_DATABASE_ID` | Optional override for `🥇 My Templates` read-only catalog ID |
| `NOTION_PUBLICACION_READY_STATUSES` | Optional override for ready publication statuses |
| `NOTION_PROP_<BASE>_<KEY>` | Optional per-property name override (e.g., `NOTION_PROP_PIEZAS_NOMBRE`) |

### Root Backend — Provider Credentials & Background Queues

| Variable | Purpose |
| --- | --- |
| `GUMROAD_TOKEN` | Gumroad API token (required by root backend) |
| `GUMROAD_AUTOPILOT_ENABLED` | Enable Gumroad autopilot loop (default `false`) |
| `GUMROAD_AUTOPILOT_DATABASE_ID` | Gumroad autopilot source database ID |
| `GUMROAD_AUTOPILOT_INTERVAL_MS` | Autopilot poll interval |
| `GUMROAD_AUTOPILOT_RUN_ON_START` | Run autopilot immediately on start |
| `GUMROAD_AUTOPILOT_DAILY_LIMIT` | Daily publish quota |
| `GUMROAD_AUTOPILOT_TIMEZONE` | Autopilot quota timezone (default `America/Lima`) |
| `POSTLY_API_KEY` | Postly API key (required by root backend) |
| `POSTLY_WORKSPACE_ID` | Postly workspace ID (required by root backend) |
| `POSTLY_TARGET_PLATFORMS` | Comma-separated Postly target platforms (required by root backend) |
| `POSTLY_AUDIENCE_GROUP` | Optional Postly audience group |
| `POSTLY_QUEUE_ENABLED` | Enable Postly queue poller (default `false`) |
| `POSTLY_QUEUE_DATABASE_ID` | Postly queue Notion database ID |
| `POSTLY_QUEUE_INTERVAL_MS` | Queue poll interval |
| `POSTLY_QUEUE_RUN_ON_START` | Run queue poller on startup |
| `POSTLY_QUEUE_BLOCK_ON_PENDING_POSTS` | Block queue when pending posts exist |
| `POSTLY_QUEUE_PENDING_BLOCK_WINDOW_MS` | Pending post blocking window |
| `LUMA_API_KEY` | Optional Luma calendar API key |
| `GITHUB_TOKEN` | Optional GitHub PAT for Releases |
| `SKOOL_API_KEY` | Optional MySkool API key (group discovery and dry-run post payloads via POST /v1/groups/:gid/posts) |
| `SKOOL_GROUP_ID` | Optional default Skool group ID |
| `COMPOSIO_API_KEY` | Optional Composio API key |
| `COMPOSIO_USER_ID` | Composio entity/user ID |
| `COMPOSIO_CONNECTED_ACCOUNT_ID` | Default Composio Reddit connected account ID |
| `COMPOSIO_TYPEFULLY_CONNECTED_ACCOUNT_ID` | Dedicated Composio Typefully connected account ID |
| `COMPOSIO_REDDIT_SUBREDDIT` | Optional fallback subreddit |
| `COMPOSIO_EVENTBRITE_ORGANIZATION_ID` | Eventbrite organization ID |
| `COMPOSIO_EVENTBRITE_CONNECTED_ACCOUNT_ID` | Composio Eventbrite connected account ID |
| `COMPOSIO_EVENTBRITE_CURRENCY` | Default Eventbrite currency (default `USD`) |
| `COMPOSIO_EVENTBRITE_TOOLKIT_VERSION` | Composio Eventbrite toolkit version |
| `POSTIZ_API_KEY` | Optional external Postiz Public API key |
| `POSTIZ_API_BASE` | Optional self-hosted/cloud Postiz API base URL |
| `POSTIZ_INTEGRATIONS` | `identifier:id` integration map |
| `POSTIZ_DISCORD_CHANNEL` | Optional default Postiz Discord channel |
| `POSTIZ_SLACK_CHANNEL` | Optional default Postiz Slack channel |
| `POSTIZ_SKOOL_GROUP` | Optional default Postiz Skool group |
| `POSTIZ_SKOOL_LABEL` | Optional default Postiz Skool label |
| `POSTIZ_LISTMONK_LIST` | Optional default Postiz Listmonk list |
| `TYPEFULLY_API_KEY` | Optional Typefully API key |
| `TYPEFULLY_SOCIAL_SET_ID` | Typefully social set ID |
| `TYPEFULLY_JOURNAL_DIRECTORY` | Local Typefully draft journal directory |
| `RESTREAM_ACCESS_TOKEN` | Optional Restream OAuth access token (connector stays dry-run only) |
| `RESTREAM_CLIENT_ID` | Optional Restream OAuth client ID |
| `RESTREAM_CLIENT_SECRET` | Optional Restream OAuth client secret |
| `RESTREAM_REFRESH_TOKEN` | Optional Restream OAuth refresh token |

### Root Backend — Live Gate Flags (Keep Unset / Off)

| Variable | Purpose |
| --- | --- |
| `CONTENT_OS_PUBLISH_LIVE` | Global Content OS live gate (must be `"true"` + all Content OS checks) |
| `POSTLY_PUBLISH_LIVE` | Per-connector Postly live gate (default off) |
| `GUMROAD_PUBLISH_LIVE` | Per-connector Gumroad live gate (default off) |
| `GUMROAD_AUTOPILOT_PUBLISH_LIVE` | Gumroad autopilot live toggle (default off) |
| `LUMA_PUBLISH_LIVE` | Per-connector Luma live gate (default off) |
| `GITHUB_PUBLISH_LIVE` | Per-connector GitHub Releases live gate (default off) |
| `COMPOSIO_PUBLISH_LIVE` | Per-connector Composio live gate (default off) |
| `POSTIZ_PUBLISH_LIVE` | Per-connector Postiz live gate (default off) |
| `TYPEFULLY_PUBLISH_LIVE` | Per-connector Typefully live gate (default off) |

### `publisher-web` — Runtime Bindings, Native Adapters, MCP & Test Runner

| Variable | Purpose |
| --- | --- |
| `NOTION_TOKEN` | Optional Notion read-only bridge token (falls back to local fixtures when unset) |
| `NOTION_DATABASE_ID` | Optional Notion Publisher DB ID for read-only inspection |
| `OPEN_PUBLISHER_LIVE_NOTION_WRITE` | Explicit opt-in gate for live Notion write check scripts (keep unset) |
| `POSTLY_API_KEY`, `POSTLY_WORKSPACE_ID` | Presence-checked by connector health & safety audit |
| `POSTIZ_API_KEY`, `POSTIZ_BASE_URL`, `POSTIZ_API_BASE_URL` | External Postiz API read-only integration discovery |
| `COMPOSIO_API_KEY`, `COMPOSIO_USER_ID` | Composio base config presence |
| `COMPOSIO_TYPEFULLY_CONNECTED_ACCOUNT_ID`, `COMPOSIO_REDDIT_CONNECTED_ACCOUNT_ID`, `COMPOSIO_LINKEDIN_CONNECTED_ACCOUNT_ID`, `COMPOSIO_EVENTBRITE_CONNECTED_ACCOUNT_ID`, `COMPOSIO_EVENTBRITE_ORGANIZATION_ID`, `COMPOSIO_TELEGRAM_CONNECTED_ACCOUNT_ID`, `COMPOSIO_DISCORD_CONNECTED_ACCOUNT_ID`, `COMPOSIO_YOUTUBE_CONNECTED_ACCOUNT_ID` | Per-toolkit Composio presence keys |
| `GUMROAD_TOKEN`, `GITHUB_TOKEN`, `LUMA_API_KEY`, `SKOOL_API_KEY`, `RESTREAM_ACCESS_TOKEN`, `ONCE_API_KEY` | Product, event, live & music connector presence keys |
| `BLUESKY_IDENTIFIER`, `BLUESKY_APP_PASSWORD` | Native Bluesky adapter presence keys (dry-run only) |
| `MASTODON_BASE_URL`, `MASTODON_ACCESS_TOKEN` | Native Mastodon adapter presence keys (dry-run only) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Native Telegram adapter presence keys (dry-run only) |
| `DEVTO_API_KEY` | Native Dev.to adapter presence key (dry-run only) |
| `HASHNODE_TOKEN`, `HASHNODE_PUBLICATION_ID` | Native Hashnode adapter presence keys (dry-run only) |
| `MEDIUM_INTEGRATION_TOKEN`, `MEDIUM_AUTHOR_ID` | Native Medium adapter presence keys (dry-run only) |
| `GHOST_ADMIN_URL`, `GHOST_ADMIN_API_KEY` | Native Ghost adapter presence keys (dry-run only) |
| `SUBSTACK_PUBLICATION_URL`, `SUBSTACK_SESSION_TOKEN` | Native Substack adapter presence keys (dry-run only) |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_AUDIENCE_ID` | Native Resend email adapter presence keys (dry-run only) |
| `PRODUCTHUNT_DEVELOPER_TOKEN` | Native Product Hunt adapter presence key (dry-run only) |
| `HN_USERNAME` | Native Hacker News adapter presence key (dry-run only) |
| `X_USER_ACCESS_TOKEN` | Native X API adapter presence key (dry-run only) |
| `OPEN_PUBLISHER_URL` | Base URL for CLI / stdio MCP bridge (`scripts/open-publisher-mcp.mjs`) |
| `OPEN_PUBLISHER_TOKEN` | `op_...` application bearer token for CLI / stdio MCP bridge |
| `OPEN_PUBLISHER_SITES_TOKEN` | Optional private Sites gate token for remote MCP connections |
| `TEST_BASE_URL` | Local HTTP test server URL read by `scripts/local-test-url.mjs` |
| `OPEN_PUBLISHER_TEST_URL` | Local HTTP test server URL read by `scripts/check-mcp.mjs` and `scripts/check-mcp-http.mjs` |
| `PUBLISHER_TEST_BASE_URL` | Optional alias passed by `scripts/run-verification-suite.mjs` |
| `VERIFICATION_PORT` | Isolated port used by `scripts/run-verification-suite.mjs` (default `3015`) |
| `SMOKE_PORT` | Isolated port used by `scripts/run-ui-smoke.mjs` (default `3016`) |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` | Optional local Chromium path for `scripts/check-ui-smoke.mjs` |

---

### Large local histories

The media library computes attachment and simulation usage once per request. Queue and review pages fetch queue history in pages of 250 runs; the queue API still returns 25 by default and accepts a limit of 25, 50, 100, 250, or 500. The queue page initially renders 50 matching simulations and offers **Show more simulations** for older ones. Search, filters, and exports still cover the complete matching history, and direct links to an older simulation open that simulation.

### Mobile destinations

At screen widths up to 640 px, the Composer arranges the destination header in readable rows and channel choices in two columns. Destination chips, bundle buttons, format selectors, removal buttons, and the Formats and limits link have touch targets of at least 44 by 44 px. UI smoke checks these controls at 320, 360, and 390 px.

## 5. Dry-Run Behavior & `resolveLiveGate` Safety Guarantees

### Root Backend (`src/connectors/live-gate.ts`)

1. **Webhook authentication:** Every `/webhooks/*` route requires `Authorization: Bearer <WEBHOOK_TOKEN>` (with `WEBHOOK_TOKEN` at least 32 characters). Unauthenticated or invalid requests return `401`.
2. **Four-key `resolveLiveGate`:** Live publishing is blocked (`dryRun: true`) unless **all four** conditions hold simultaneously:
   - `CONTENT_OS_PUBLISH_LIVE === "true"`
   - `Cuenta Estado === "Activa"`
   - `Publicacion Modo === "live"` (empty or any other value defaults to dry-run)
   - `Canal Estado del conector === "live"`
3. **Per-connector double lock (`resolveConnectorLiveGate`):** Alias webhooks additionally require their dedicated `*_PUBLISH_LIVE=true` flag.
4. **Protected webhook routes (all dry-run by default):**
   - `/webhooks/publish`
   - `/webhooks/publish-gumroad`
   - `/webhooks/unpublish-gumroad`
   - `/webhooks/publish-postly`
   - `/webhooks/publish-luma`
   - `/webhooks/publish-github`
   - `/webhooks/publish-composio`
   - `/webhooks/publish-postiz`
   - `/webhooks/publish-typefully`
   - `/webhooks/draft-typefully`
   - `/webhooks/publish-restream` (also forced dry-run inside the Restream connector itself)

### `publisher-web` Safety Guarantees

- **Hard dry-run enforcement:** `GET /api/v1/safety-audit` and MCP `get_safety_audit` verify `dryRunEnforced: true`, `globalLiveGate: "off"`, and `livePublishAllowed: false`.
- **Zero secret leaks:** Health and audit payloads report only boolean `configured` status and environment variable **names** (`requiredEnvKeys`, `missingEnvKeys`), never values.
- **Honest capability modes:** `skool` (`dry_run_only`, MySkool post route), `restream` (`dry_run_only`), and `once` (`stub_only`) explicitly declare their limits and never fabricate external publish IDs.
- **Dry-run connector probe & clean-room Postiz inspector:** `POST /api/v1/connectors/probe` and MCP `probe_connector_health` inspect env var names, fallback routes, and rate-limit/retry guidance without writing to external APIs (and only run read-only `GET /api/public/v1/integrations` for Postiz when configured). `POST /api/v1/postiz/dry-run` compiles Postiz `/api/public/v1/posts` draft payloads locally, converts `America/Lima` timestamps to ISO UTC, and returns a safe `curl` preview using `<POSTIZ_API_KEY>` without sending HTTP POST requests.
- **One-time A3 approvals:** Per `(draft x channel x account)` approvals are tracked in D1 (`0011_a3_approvals.sql`) and reset on draft content edits. `/reviews` shows a summary (pending, approved once, stale or expired, total), status and channel filters, an inline two-step confirm with an optional reviewer note, and a link back to the editor. Approving never sends live.
- **Team roles on `/reviews`:** The signed-in role (administrator, approver, or editor) and a short capability matrix are always visible. Administrators can list members and invitations, invite or change an editor/approver, and remove a non-administrator with an inline confirm. Other roles see a read-only notice. No role can turn on a live send.
- **Local Dry-Run Demo Seeder & Keyboard Quick-Jump:** `POST /api/v1/demo-seed` idempotently seeds one `[DRY-RUN DEMO]` 6-channel campaign (`X`, `Threads`, `LinkedIn`, `Bluesky`, `Devto`, `Hashnode` — keeping `X` and `Threads` strictly separate) with staggered `America/Lima` windows, one reusable snippet, one campaign preset, and one pending A3 approval, and sample media metadata if the library is empty. The demo uses local D1 and makes no external requests. `DELETE /api/v1/demo-seed` removes only demo-tagged records. Use `Cmd+K` / `Ctrl+K` or `?` (or the top-nav Quick Jump button) to jump across all 13 app pages, including Events, Channel formats, Onboarding and Game publishing proposals, or trigger safe local actions (`Load Dry-Run Demo`, `Open Safety Audit`, `Clear Dry-Run Demo Data`).
- **Markdown Campaign Handoff Export:** `GET /api/v1/queue/export?format=markdown|json`, the **Exportar informe (Markdown)** button on `/queue`, and MCP `export_campaign_handoff` generate a scannable dry-run A3 review checklist with `America/Lima` schedules, connector routes, dedup keys, UTM/first-comment summaries, and automatic secret redaction.

---

## 6. Notion Read-Only Compatibility Bridge Rules

The compatibility bridge targets the existing Notion `Publisher` database (`collection://23bda243-5b46-81f8-9470-000b99ae1182`) via `GET /api/v1/notion/bridge`, `GET /api/v1/notion/writeback-preview`, `/sources`, and MCP `preview_notion_publisher_bridge`.

- **Strictly read/preview-only:** Every bridge response guarantees `previewOnly: true`, `notionWritten: false`, `requiresConfirmation: true`, `liveAllowed: false`, and `schemaMutationsAllowed: false`.
- **Zero schema changes & zero new databases:** Never add, delete, rename, or migrate properties in Notion; never create new Notion databases. When `NOTION_TOKEN` is unset, the bridge serves deterministic local fixtures (`fixture-launch-thread`, `fixture-release-digest`).
- **6 field writeback preview policies (`publisherDiff`):**
  - `Status` — `preserve` (target state depends on confirmed real delivery)
  - `URL publicada` — `delivery_record` (extracted only from a confirmed provider receipt)
  - `Post ID` — `read_merge_write` (fresh read required before merging by network key; **abort on read failure**; preserves historical IDs)
  - `Postly Error` — `clear_on_success` (cleared only after confirmed success)
  - `Por aprobar` — `read_only` (checkbox, never written)
  - `Vence` — `read_only` (date, never written)
- **3 untouched protected properties:** `X Post`, `Twitter Post`, and `Postly Plan` are never mutated by writeback plans (`invariants: { "X Post": true, "Twitter Post": true, "Postly Plan": true }`).

---

## 7. `X Post` vs `Twitter Post` Strict Separation

`X Post` and `Twitter Post` are distinct Notion properties and **must never be merged**:

- **`X Post`** is the dedicated source for X (`versions.X` in the bridge and composer).
- **`Twitter Post`** stays strictly separate (mapped to Postly `Threads` in `versions.Threads` / legacy fallback) and is never concatenated into `X Post` or `versions.X`.
- Both `X Post` and `Twitter Post` are enforced in `protectedInvariants.xPostSeparateFromTwitterPost: true`, `protectedInvariants.untouchedFields`, and verified by `scripts/check-notion-bridge.mjs` and `scripts/check-safety-and-slots.mjs`.

---

## 8. 42-Tool MCP Endpoint (`/api/v1/mcp`)

Open Publisher exposes the same 42 tools over Streamable HTTP at `POST /api/v1/mcp` and over stdio for desktop and CLI clients. For dry-run inspection, use a read token. External write tools are outside this procedure. A3 approval decisions stay human-only.

### HTTP Transport

- **Endpoint:** `POST /api/v1/mcp` (`GET` and `DELETE` return `405 Method Not Allowed`)
- **Authentication:** `Authorization: Bearer op_<64-hex>` workspace API token (create via `POST /api/v1/tokens` with `access: "read"` or `"write"`) or authenticated browser session cookie.
- **Origin protection:** Requests with a cross-origin `Origin` header are rejected with `403 origin_rejected`.
- **Scope enforcement:** `read` tokens can call read-only tools and are denied mutation routes (`403`).

### Stdio Proxy (Desktop / CLI MCP Clients)

```bash
OPEN_PUBLISHER_URL=http://127.0.0.1:3015 \
OPEN_PUBLISHER_TOKEN=<your-op-token> \
node publisher-web/scripts/open-publisher-mcp.mjs
```

### Complete 42-Tool Catalog

| # | Tool Name | Access | Summary |
| --- | --- | --- | --- |
| 1 | `list_approvals` | Read | List one-time human A3 approval records (never grants approval) |
| 2 | `preflight_draft` | Read | Validate captions, media variants, alternatives, duplicates & approvals |
| 3 | `list_connectors` | Read | List all 27 connectors, channel coverage, config presence & closed live gates |
| 4 | `probe_connector_health` | Read | Dry-run health probe for all 27 connectors or one `connectorId` (env names only, fallback route, rate-limit guidance, read-only Postiz GET check) |
| 5 | `list_routing_rules` | Read | List workspace channel routing priority rules and default fallbacks |
| 6 | `list_campaign_presets` | Read | List built-in and workspace-saved campaign channel presets |
| 7 | `list_content_snippets` | Read | List reusable content snippets (CTAs, hashtags, first-comment templates, bios) |
| 8 | `get_publisher_analytics` | Read | Read local dry-run analytics, A3 funnel, preflight telemetry & `America/Lima` series |
| 9 | `get_safety_audit` | Read | Read Safety & Live-Gate audit (dry-run state, env names only, D1 migrations, Notion invariants) |
| 10 | `list_queue` | Read | List paginated local dry-run dispatch queue entries |
| 11 | `export_campaign_handoff` | Read | Export a dry-run Markdown/JSON campaign handoff checklist for human A3 review (`America/Lima` schedules, dedup keys, UTM/first-comment summary, zero secrets) |
| 12 | `orchestrate_draft` | Write | Persist a local dry-run dispatch for a draft (never publishes or writes to Notion) |
| 13 | `publisher_list_sets` | Read | List native workspace publication sets |
| 14 | `publisher_get_set` | Read | Read a publication set and its revision |
| 15 | `publisher_verify_set` | Read | Verify a publication set's account references against provider inventories |
| 16 | `publisher_create_set` | Write | Create a native publication set (idempotent via client UUID) |
| 17 | `publisher_update_set` | Write | Update a publication set using optimistic revision concurrency |
| 18 | `publisher_session` | Read | Read current authenticated workspace and member role |
| 19 | `publisher_list_connections` | Read | Read connected provider accounts and groups |
| 20 | `publisher_list_channels` | Read | List all 50 destinations, their categories, and provider routes |
| 21 | `preview_notion_publisher_bridge` | Read | Read-only preview of Notion Publisher DB bridge, invariants & `publisherDiff` |
| 22 | `publisher_list_notion` | Read | Read paginated Notion CMS inventory |
| 23 | `publisher_import_notion` | Write | Import a Notion page as a linked native draft (no Notion write) |
| 24 | `publisher_compare_notion` | Read | Compare baseline, local draft & current Notion text by field |
| 25 | `publisher_pull_notion` | Write | Pull current Notion text into local draft with conflict resolution |
| 26 | `publisher_push_notion` | Write | Push saved draft text to linked Notion record (requires compare + revision + `remoteEditedAt`) |
| 27 | `publisher_reconcile_notion` | Write | Admin-only reconciliation of uncertain Notion write attempts (`confirm` / `keep_notion`) |
| 28 | `publisher_list_drafts` | Read | List recent team drafts, optionally filtered by review status |
| 29 | `publisher_get_draft` | Read | Read a draft and its current revision |
| 30 | `publisher_create_draft` | Write | Create an unpublished local draft |
| 31 | `publisher_update_draft` | Write | Update a draft with optimistic revision concurrency (resets approval) |
| 32 | `publisher_review_draft` | Write | Submit, approve, or return a draft in the review workflow |
| 33 | `publisher_typefully_status` | Read | Read private Typefully draft receipts & attempt history |
| 34 | `publisher_create_typefully_draft` | Write | Create one private, unscheduled Typefully text draft via Composio |
| 35 | `list_evergreen_and_windows` | Read | List per-channel `America/Lima` scheduling windows and evergreen recurring rules |
| 36 | `simulate_evergreen_schedule` | Read | Simulate a dry-run recurring schedule that respects those windows (never publishes) |
| 37 | `list_media_assets` | Read | List workspace media, draft and channel usage, preflight flags, and separate X and Threads dimension hints. Optional filters are `kind` and `q`. |
| 38 | `delete_unused_media_asset` | Write | Pass the asset `id`. Draft references and active dispatch selections block removal. Private bytes remain in storage. |
| 39 | `list_team_members` | Read | List workspace members and invitations. Administrator only. |
| 40 | `invite_team_member` | Write | Locally authorize or update an editor or approver. `emailSent` is false. Administrator and write scope required. |
| 41 | `remove_team_member` | Write | Remove a non-administrator member and invitation and revoke their tokens. Refuses administrator removal. |
| 42 | `plan_media_variants` | Read | Plan dry-run media variants for an asset id. Optional `channels` (max 20). Returns a local ffmpeg or ImageMagick command and does not transcode. X and Threads stay separate. |

Slice 20 adds migration `0017_evergreen_and_windows`, `GET`/`PUT /api/v1/scheduling-windows`, evergreen CRUD at `/api/v1/evergreen`, and `POST /api/v1/evergreen/preview`. Every simulation stays `dryRunOnly: true`, `liveAllowed: false`, and `externalCallsMade: 0`. X and Threads keep separate windows, slots, and dedup keys. The calendar page shows "Ventanas horarias (Lima) & Cola Evergreen" for editing windows and previewing the queue.

In **Calendar → Añadir simulación**, choose a date and channel. **Mejores horarios (America/Lima)** shows whether each recommendation fits the saved window. It checks allowed days, the inclusive start and exclusive end, and daily capacity across the unfiltered queue. The quiet-hours note is advisory. An arrow shows the next available alternative for a time that has passed or falls outside the available window. **Aplicar horario** fills the Lima date and time, including minutes. It does not submit the form or reserve capacity.
