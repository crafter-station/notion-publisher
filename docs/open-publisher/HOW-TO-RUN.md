# Run and verify Open Publisher

**Publish and Schedule can send real posts.** Use the isolated test runners for verification. Preview actions only generate local output. See [web configuration](../../publisher-web/README.md) for supported accounts, media and event limits.

---

## 1. Prerequisites

- **Node.js:** `>= 22.13.0` (verified on `v22.23.1`)
- **npm:** bundled with Node.js
- **Local D1 (SQLite):** managed automatically by `wrangler` / `vinext` using `publisher-web/wrangler.local.json` and the 20 Drizzle SQL migrations in `publisher-web/drizzle/` (`0000_dapper_cannonball` through `0019_credential_vault`).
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

# Run full unit & contract test suite (provider network disabled)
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
# Serve the app with the local publication scheduler
LOOPBACK_PORT=3021 LOOPBACK_INTERNAL_PORT=3022 npm run dev:loopback

# TypeScript strict typecheck (no emit)
npm run typecheck

# Lint with oxlint
npm run lint

# Production build (vinext / Cloudflare Workers bundle)
npm run build
```

### Isolated verification

```sh
npm run test:dry-run
OPEN_PUBLISHER_MOCK_KEYS=0 npm run test:dry-run
npm run test:ui-smoke
npm run test:e2e-journey
```

The historical script name remains compatible with CI. Each runner copies application sources into a temporary project, migrates fresh D1 storage and starts its own Worker with a credential allowlist and `OPEN_PUBLISHER_PROVIDER_MOCK=1`. It verifies the test server before running checks. The default uses fake credentials for delivery. Set `OPEN_PUBLISHER_MOCK_KEYS=0` to check missing credentials. The provider matrix also checks multiple accounts, rejected requests and ambiguous network failures. Browser tests require Playwright Chromium and permission to launch it. Never point browser checks at a working publisher.

### Slice 24 orchestration options

In Composer, enable either checkbox before previewing. The same options work with `POST /api/v1/drafts/{id}/orchestrate` and MCP `orchestrate_draft` (include the draft `id` for MCP).

```json
{"channels":["X","Threads"],"dedupPolicy":"block","autoFallback":true}
```

- `dedupPolicy` defaults to `"warn"`. With `"block"`, a matching draft, channel, and account across connectors returns `blocked_by_gate` with `duplicateBlocked`, `existingRunId`, and `existingConnectorId` in item diagnostics. Canceled runs and blocked duplicates do not reserve a destination.
- `autoFallback` defaults to `false`. When media fails preflight or requires Typefully Pro, the preview planner tries the highest-ranked compatible alternative, excluding discovery and stub routes. Check `fallbackApplied`, `originalConnectorId`, and `fallbackReason` in diagnostics. Configuration and account gates still apply. If no alternative qualifies, the original preview remains.

### Slice 25 media dimensions

`POST /api/v1/media` accepts optional `width`, `height`, and `durationSec`. The first image part is measured from PNG, GIF, JPEG, or WebP headers when width and height are empty. Declared dimensions are kept. Video duration is declared and is not sniffed. `GET /api/v1/media` and MCP `list_media_assets` return `width`, `height`, `durationSec`, `aspectRatio`, `orientation`, and `dimensionHints`. Hint channels name `X` and `Threads` separately. `X Post` and `Twitter Post` stay separate Notion fields and are not media channels.

### Slice 26 team administration

Slice 26 reached 41 tools and 20 preview checks (`20/20`). MCP tools #39–#41 call `/api/v1/team`. `list_team_members` is read-only and lists members and invitations for an administrator. `invite_team_member` accepts `email` (up to 254 characters) and `role` (`editor` or `approver`) and returns `emailSent: false`. `remove_team_member` accepts the same email format. It cancels a pending invitation or removes a non-administrator and revokes their tokens. Both writes require an administrator write token. Removing an administrator returns `administrator_protected`. A non-administrator receives `administrator_required`. Recording an A3 decision still requires a signed-in human.

### Slice 27 media variant planning

`GET /api/v1/media/{id}/variant-plan` and MCP `plan_media_variants` plan variants for `x`, `threads`, `instagram`, `tiktok`, `linkedin`, `devto`, `youtube`, and `bluesky`. Optional `channels` limits the list. Each row is `ready`, `needs_variant`, or `unsupported`, with target width, height, aspect, byte cap, MIME, reasons, and a local command. The server sets `serverTranscode: false` and does not run ffmpeg or ImageMagick. On **Medios**, **Plan de variantes (dry-run)** loads the plan and can copy the command. The Postly cap is 5,242,880 bytes. Dev.to rejects video. TikTok video targets 9:16. Instagram accepts 4:5 and 9:16. X video includes the Typefully non-Pro caveat. X and Threads are separate channels. `X Post` and `Twitter Post` are not media channels. Server-side binary compression remains unimplemented.

### Inspect the demo media and campaigns

1. Open **Medios** at [`/media`](http://127.0.0.1:3018/media) on the local server. Load the demo from Quickstart. When the workspace has no media, the demo adds sample metadata to D1 without uploading files.
2. Try `GET /api/v1/media?kind=image&q=portada` or the equivalent filters in **Medios**. The optional `kind` filter accepts `image` or `video`. The optional `q` filter matches file names, draft titles, and variant groups without regard to case.
3. Check the badges before opening a linked draft. Pixel size, aspect ratio, duration, and per-channel dimension hints appear next to the size limits. `X` and `Threads` stay separate hint channels. The local size limits are 5,242,880 bytes for Postly and 10,485,760 bytes for Typefully non-Pro. X video requires Pro on Typefully. Dev.to rejects video. TikTok accepts one video or photos only. These checks describe compatibility and do not verify delivery.
4. Editors and administrators can remove unused assets. `DELETE /api/v1/media/{id}` hides the asset in D1 and leaves private storage untouched. A draft attachment or selection in an active simulation blocks removal.
5. Open [`/queue`](http://127.0.0.1:3018/queue) and switch from **Ejecuciones** to **Campañas**. Compare channel counts, ready and blocked items, preflight issues, A3 coverage, and the schedule range in `America/Lima`. Runs share a campaign when they have the same `draftId`. Campaign totals exclude canceled runs. Open the draft in the editor or export the campaign handoff as Markdown or JSON. The handoff includes up to 100 matching runs, newest first.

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
| `SKOOL_API_KEY` | Optional MySkool API key (group discovery and preview post payloads via POST /v1/groups/:gid/posts) |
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
| `BUFFER_API_KEY` | Optional Buffer GraphQL API key (publish.buffer.com/settings/api). Extra accounts: `BUFFER_API_KEY_2` |
| `METRICOOL_API_TOKEN` | Optional Metricool API token (Advanced/Custom). Pair with `METRICOOL_USER_ID` |
| `METRICOOL_USER_ID` | Metricool user id query parameter |
| `METRICOOL_BLOG_ID` | Optional Metricool brand (blog) id |
| `RESTREAM_ACCESS_TOKEN` | Optional Restream OAuth access token |
| `RESTREAM_CLIENT_ID` | Optional Restream OAuth client ID |
| `RESTREAM_CLIENT_SECRET` | Optional Restream OAuth client secret |
| `RESTREAM_REFRESH_TOKEN` | Optional Restream OAuth refresh token |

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
| `BLUESKY_IDENTIFIER`, `BLUESKY_APP_PASSWORD` | Native Bluesky adapter presence keys |
| `MASTODON_BASE_URL`, `MASTODON_ACCESS_TOKEN` | Native Mastodon adapter presence keys |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Native Telegram adapter presence keys |
| `DEVTO_API_KEY` | Native Dev.to adapter presence key |
| `HASHNODE_TOKEN`, `HASHNODE_PUBLICATION_ID` | Native Hashnode adapter presence keys |
| `MEDIUM_INTEGRATION_TOKEN`, `MEDIUM_AUTHOR_ID` | Native Medium adapter presence keys |
| `GHOST_ADMIN_URL`, `GHOST_ADMIN_API_KEY` | Native Ghost adapter presence keys |
| `SUBSTACK_PUBLICATION_URL`, `SUBSTACK_SESSION_TOKEN` | Native Substack adapter presence keys |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_AUDIENCE_ID` | Native Resend email adapter presence keys |
| `PRODUCTHUNT_DEVELOPER_TOKEN` | Native Product Hunt adapter presence key |
| `HN_USERNAME` | Native Hacker News adapter presence key |
| `X_USER_ACCESS_TOKEN` | Native X API adapter presence key |
| `OPEN_PUBLISHER_URL` | Base URL for CLI / stdio MCP bridge (`scripts/open-publisher-mcp.mjs`) |
| `OPEN_PUBLISHER_TOKEN` | `op_...` application bearer token for CLI / stdio MCP bridge |
| `OPEN_PUBLISHER_SITES_TOKEN` | Optional private Sites gate token for remote MCP connections |
| `TEST_BASE_URL` | Local HTTP test server URL read by `scripts/local-test-url.mjs` |
| `OPEN_PUBLISHER_TEST_URL` | Local HTTP test server URL read by `scripts/check-mcp.mjs` and `scripts/check-mcp-http.mjs` |
| `PUBLISHER_TEST_BASE_URL` | Optional alias passed by `scripts/run-verification-suite.mjs` |
| `VERIFICATION_PORT` | Isolated port used by `scripts/run-verification-suite.mjs` (default `3018`) |
| `SMOKE_PORT` | Isolated port used by `scripts/run-ui-smoke.mjs` (default `3019`) |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` | Optional local Chromium path for `scripts/check-ui-smoke.mjs` |

---

### Large local histories

The media library computes attachment and preview usage once per request. Queue and review pages fetch queue history in pages of 250 runs; the queue API still returns 25 by default and accepts a limit of 25, 50, 100, 250, or 500. The queue page initially renders 50 matching simulations and offers **Show more simulations** for older ones. Search, filters, and exports still cover the complete matching history, and direct links to an older simulation open that simulation.

### Mobile destinations

At screen widths up to 640 px, the Composer arranges the destination header in readable rows and channel choices in two columns. Destination chips, bundle buttons, format selectors, removal buttons, and the Formats and limits link have touch targets of at least 44 by 44 px. UI smoke checks these controls at 320, 360, and 390 px.

## 5. Delivery and recovery

1. Open [Composer](http://127.0.0.1:3021/) and save the latest revision. Select destinations. Use Preview for local inspection.
2. Choose Publish or a future time. Review the channel, brand, provider and account for each target before confirming. Use [Events](http://127.0.0.1:3021/events) for event listings.
3. In [Queue](http://127.0.0.1:3021/queue), cancel a scheduled publication before it is claimed. The loopback server polls every 15 seconds, including with no browser open. Missed due times are processed when it restarts.
4. A conditional D1 update claims a channel once. Successful channels retain receipts. Only failed channels can be retried explicitly. If processing stops during a write, reconcile with the provider. Unknown and interrupted writes are never automatically replayed.

The session-only `/api/v1/publications` route pairs prepare and confirm requests with a digest of the reviewed snapshots. Stored snapshots include the selected account and draft copy. The scheduler reads only the separate `publications` table. Historical `dispatch_runs`, including queued previews, remain inert. A changed mapping fails closed. The private `POST /api/v1/publications/tick` endpoint requires the server's bearer token. Hosted installations need an authenticated scheduler.

For root webhooks, authenticate with `WEBHOOK_TOKEN`. A publish action requires `?live=true`. Content OS additionally requires an active account, explicit live publication mode and live connector. The former Notion Postly queue is inactive. The Typefully private draft action requires `?action=draft` on its dedicated draft endpoint.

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

Open Publisher exposes the same 42 tools over Streamable HTTP at `POST /api/v1/mcp` and over stdio for desktop and CLI clients. For preview inspection, use a read token. External write tools are outside this procedure. A3 approval decisions stay human-only.

### HTTP Transport

- **Endpoint:** `POST /api/v1/mcp` (`GET` and `DELETE` return `405 Method Not Allowed`)
- **Authentication:** `Authorization: Bearer op_<64-hex>` workspace API token (create via `POST /api/v1/tokens` with `access: "read"` or `"write"`) or authenticated browser session cookie.
- **Origin protection:** Requests with a cross-origin `Origin` header are rejected with `403 origin_rejected`.
- **Scope enforcement:** `read` tokens can call read-only tools and are denied mutation routes (`403`).

### Stdio Proxy (Desktop / CLI MCP Clients)

```bash
OPEN_PUBLISHER_URL=http://127.0.0.1:3018 \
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
| 8 | `get_publisher_analytics` | Read | Read local preview analytics, A3 funnel, preflight telemetry & `America/Lima` series |
| 9 | `get_safety_audit` | Read | Read Safety & Live-Gate audit (preview state, env names only, D1 migrations, Notion invariants) |
| 10 | `list_queue` | Read | List paginated local preview dispatch queue entries |
| 11 | `export_campaign_handoff` | Read | Export a preview Markdown/JSON campaign handoff checklist for human A3 review (`America/Lima` schedules, dedup keys, UTM/first-comment summary, zero secrets) |
| 12 | `orchestrate_draft` | Write | Persist a local preview dispatch for a draft (never publishes or writes to Notion) |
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
| 36 | `simulate_evergreen_schedule` | Read | Simulate a preview recurring schedule that respects those windows (never publishes) |
| 37 | `list_media_assets` | Read | List workspace media, draft and channel usage, preflight flags, and separate X and Threads dimension hints. Optional filters are `kind` and `q`. |
| 38 | `delete_unused_media_asset` | Write | Pass the asset `id`. Draft references and active dispatch selections block removal. Private bytes remain in storage. |
| 39 | `list_team_members` | Read | List workspace members and invitations. Administrator only. |
| 40 | `invite_team_member` | Write | Locally authorize or update an editor or approver. `emailSent` is false. Administrator and write scope required. |
| 41 | `remove_team_member` | Write | Remove a non-administrator member and invitation and revoke their tokens. Refuses administrator removal. |
| 42 | `plan_media_variants` | Read | Plan preview media variants for an asset id. Optional `channels` (max 20). Returns a local ffmpeg or ImageMagick command and does not transcode. X and Threads stay separate. |

Slice 20 adds migration `0017_evergreen_and_windows`, `GET`/`PUT /api/v1/scheduling-windows`, evergreen CRUD at `/api/v1/evergreen`, and `POST /api/v1/evergreen/preview`. Every simulation stays `dryRunOnly: true`, `liveAllowed: false`, and `externalCallsMade: 0`. X and Threads keep separate windows, slots, and dedup keys. The calendar page shows "Ventanas horarias (Lima) & Cola Evergreen" for editing windows and previewing the queue.

In **Calendar → Añadir simulación**, choose a date and channel. **Mejores horarios (America/Lima)** shows whether each recommendation fits the saved window. It checks allowed days, the inclusive start and exclusive end, and daily capacity across the unfiltered queue. The quiet-hours note is advisory. An arrow shows the next available alternative for a time that has passed or falls outside the available window. **Aplicar horario** fills the Lima date and time, including minutes. It does not submit the form or reserve capacity.
