# Open Publisher: Overnight Autonomous Build Report (2026-12-28)

- **Date:** 2026-12-28 (completed ~06:22 America/Lima, UTC-5)
- **Repository:** `crafter-station/notion-publisher`
- **Branch:** `feat/open-publisher-web` (no PR, no merge to `main`, no force-push)
- **Worktree (Mac):** `/Users/nuevousuario/orca/workspaces/notion-publisher/open-publisher-web`
- **Safety posture:** Strict dry-run (`liveAllowed: false`, all `*_PUBLISH_LIVE` flags OFF, `notionWritten: false`, zero live posts, zero deploys, zero spend, zero secrets exposed)

## Key Documentation Links (Branch `feat/open-publisher-web`)

- Architecture & Status Audit: [`docs/open-publisher/PLAN.md`](https://github.com/crafter-station/notion-publisher/blob/feat/open-publisher-web/docs/open-publisher/PLAN.md)
- Local Runbook & Verification: [`docs/open-publisher/HOW-TO-RUN.md`](https://github.com/crafter-station/notion-publisher/blob/feat/open-publisher-web/docs/open-publisher/HOW-TO-RUN.md)
- This Night Report: [`docs/open-publisher/NIGHT-REPORT-2026-12-28.md`](https://github.com/crafter-station/notion-publisher/blob/feat/open-publisher-web/docs/open-publisher/NIGHT-REPORT-2026-12-28.md)

## Final Verification Results (2026-12-28 06:15-06:20 Lima)

| Check | Scope | Result |
| --- | --- | --- |
| `npm run schema:verify` | Repo root | **PASS** (72 property names scanned, undeclared=0, missing=0, extras=0, type mismatches=0) |
| `npm run capabilities:check` | Repo root | **PASS** (12 registry entries healthy) |
| `npm test` | Repo root | **PASS** (177/177 tests passed, 0 failed) |
| `npm run build` | Repo root (`tsc`) | **PASS** (exit 0) |
| `npm run typecheck` | `publisher-web` (`tsc --noEmit`) | **PASS** (0 errors) |
| `npm run lint` | `publisher-web` (`oxlint`) | **PASS** (0 errors) |
| `npm run test:dry-run` | `publisher-web` (Slices 8-27) | **PASS** (21/21 checks, 42 MCP tools stdio + HTTP, 37.77s) |
| `npm run test:ui-smoke` | `publisher-web` (Playwright) | **PASS** (9 routes, 2 viewports 1440x900 & 390x844, 21 screenshots, 0 errors) |
| `npm run build` | `publisher-web` (`vinext build`) | **PASS** (production bundle built cleanly) |

## What Works by Page (All 9 Routes Verified)

- **`/` (Composer):** Multi-channel draft editor keeping `X Post` and `Twitter Post` strictly separate, authentic visual preview cards, deterministic copy adapter, campaign presets, reusable snippets, UTM builder, first-comment auto-plug, media upload/variant preflight, cross-provider `dedupPolicy` (`warn`/`block`), dry-run `autoFallback`, America/Lima batch stagger selector, Dry-Run Quickstart, and `Cmd+K` Quick Jump.
- **`/queue`:** D1-persisted `dispatch_runs` and `dispatch_items`, Campaign grouping view, duplicate/approval filters, JSON/CSV batch dry-run import and queue export, and Markdown/JSON campaign handoff export with explicit dry-run warnings.
- **`/calendar`:** Week, Month, and Agenda views in `America/Lima`, filters, detail and reschedule drawer, per-channel Lima scheduling windows, window-aware best-time slot suggestions, and dry-run evergreen recurring queue.
- **`/connectors`:** 27-connector x 50-destination coverage matrix, per-account readiness cards, custom routing rules editor, local dry-run connector probe, and clean-room Postiz `GET` integration discovery + curl/payload inspector (zero AGPL code copied).
- **`/reviews`:** Human-only one-time A3 approval ledger scoped by `(draft x channel x account)` with inline approve/revoke and reviewer notes, plus Team Roles administration panel (`admin`/`editor`/`approver`, MCP tools #39-#41).
- **`/analytics`:** Local dry-run Recharts dashboard, A3 approval funnel, `America/Lima` date buckets, and CSV export.
- **`/sources`:** Read-only Notion `Publisher` DB bridge (`collection://23bda243-5b46-81f8-9470-000b99ae1182`), linked draft import, local pull/diff, and writeback previews honoring all 6 protected field policies (`X Post`, `Twitter Post`, `Postly Plan`, `Post ID`, `Por aprobar`, `Vence`, `URL publicada`, `Postly Error`), with `notionWritten: false` and zero schema mutation.
- **`/media`:** Dry-run Media Library with search, usage tracking, safe removal of unused D1 entries (MCP #38), sniffed PNG/GIF/JPEG/WebP dimensions + declared video duration, Spanish size/aspect badges, and Slice 27 per-channel media variant planner (`Listo` / `Requiere variante` / `No soportado` + local `ffmpeg`/ImageMagick command copy; MCP #42).
- **`/settings`:** Safety & Live-Gate audit panel confirming `WEBHOOK_TOKEN`, `resolveLiveGate`, zero secret exposure, and all `*_PUBLISH_LIVE` flags OFF, plus local API/MCP token management.

### Refreshed Playwright Screenshots (2026-12-28 06:18 Lima)

All 21 screenshots (desktop 1440x900 and mobile 390x844) were refreshed in `/Users/nuevousuario/build/open-publisher-night/screens/`. Highlights:

- `/Users/nuevousuario/build/open-publisher-night/screens/01-editor-desktop.png` (Composer + orchestration panel)
- `/Users/nuevousuario/build/open-publisher-night/screens/03-calendar-desktop.png` (Calendar + Lima windows + evergreen)
- `/Users/nuevousuario/build/open-publisher-night/screens/04-connectors-desktop.png` (27 connectors x 50 destinations + Postiz inspector)
- `/Users/nuevousuario/build/open-publisher-night/screens/05-reviews-a3-desktop.png` (Human A3 ledger + Team Roles)
- `/Users/nuevousuario/build/open-publisher-night/screens/18-media-desktop.png` (Media Library + dimensions + Slice 27 variant planner)

## How to Run Locally

```bash
cd /Users/nuevousuario/orca/workspaces/notion-publisher/open-publisher-web/publisher-web
npx wrangler d1 migrations apply site-creator-d1 --local --config wrangler.local.json
npm run dev
# Optional verification: npm run test:dry-run && npm run test:ui-smoke
```

## Channel & Connector Coverage

- **50 destinations** in `publisher-web/lib/channels.ts`: 37 Social, 2 Events, 4 Products, 7 Music & Podcast (plus `Restream` video key in orchestrator).
- **27 connectors** in `publisher-web/lib/server/orchestrator.ts` (all default to `liveAllowed: false` in web dry-run):
  - **12 live-gated orchestrator/platform connectors:** `postly`, `typefully`, `composio_reddit`, `composio_linkedin`, `composio_telegram`, `composio_discord`, `composio_youtube`, `postiz` (clean-room HTTP Public API adapter), `gumroad`, `github`, `luma`, `composio_eventbrite`.
  - **12 live-gated native preview/adapter connectors** (`lib/server/native-previews.ts`): `native_x`, `native_telegram`, `native_bluesky`, `native_mastodon`, `native_devto`, `native_hashnode`, `native_medium`, `native_ghost`, `native_substack`, `native_producthunt`, `native_hackernews`, `resend_email`.
  - **3 honest non-live connectors:** `restream` (`dry_run_only`), `skool` (`discover_only`), `once` (`stub_only` for the 7 Music & Podcast destinations).
- **MCP Parity:** 42 tools exposed identically over stdio and HTTP (`check-mcp.mjs` and `check-mcp-http.mjs`), with human-only A3 enforcement.

## Commits Tonight (`b71214d..HEAD`, 59 feature/test commits + this report)

Built Slices 1 through 27 incrementally on `feat/open-publisher-web` (starting after `b71214d` docs plan). Key milestones:

- `cec1440`..`f82ba83`: Slices 2-3 (A3 ledger, media preflight, caption validator, 15 initial connectors, MCP preflight, D1 dispatch queue).
- `4533cb6`..`8cb3a62`: Slices 4-5 (shared navigation, `/queue`, `/calendar`, `/connectors`, `/reviews`, clean-room Postiz discovery, Notion writeback previews, Playwright checks).
- `c4d6f64`..`3e578f0`: Slices 6-7 (6 native previews, routing rules, visual preview cards, JSON/CSV batch import/export).
- `1543a9e`..`b78d8b3`: Slices 8-10 (Lima stagger scheduling, Calendar views/reschedule drawer, copy adapter, campaign presets, `/analytics` dashboard + CSV).
- `19bec08`..`0cf5603`: Slices 11-15 (6 additional native adapters -> 27 connectors / 50 destinations, read-only Notion `/sources` bridge, snippets/UTM/first-comment, Safety Audit + Lima best-time slots, unified dry-run runner + `HOW-TO-RUN.md`).
- `445b303`..`6e1cf62`: Slices 16-19 (connector probe, Postiz curl inspector, idempotent demo seeder, Quickstart/Cmd+K/a11y, Markdown/JSON handoff export, mobile nav fixes + 8-route Playwright smoke).
- `2388f47`..`a43f9c7`: Slices 20-23 (evergreen queue, per-channel Lima windows, Team Roles + inline A3 UX, window-aware best-time slots, `/media` library + Campaign grouping).
- `fb057e8`..`0d9ae94`: Slices 24-27 (strict cross-provider `dedupPolicy`, dry-run `autoFallback`, media dimension sniffing + badges, Team Admin MCP tools #39-#41, dry-run Media Variant Planner + MCP #42 + 21-check suite).

## Models Used

- **Outer-loop orchestration & verification:** SWE Bot (Grok Bot) coordinating the Mac worktree and Orca CLI.
- **Coding execution:** Orca worker sessions following Ignacio's model priority (`gpt-6.3-astra` / Codex 6.3 primary builder across Slices 1-27, with Claude 5.6/5.5 and Gemini Neon configured as fallbacks).

## Remaining Stubs & Deferred Work

- Server-side binary media compression and aspect-ratio transcoding (Slice 27 plans variants and outputs local `ffmpeg`/ImageMagick commands; server does not transcode).
- `once` (`stub_only`), `skool` (`discover_only`), and `restream` (`dry_run_only`).
- Live HTTP delivery for the 12 native web adapters (currently dry-run payload previews + config checks).
- Visual taste/craft pass (explicitly deferred for after the overnight build).

## Blockers

- **Technical blockers for local dry-run:** None. All automated tests, typecheck, lint, `schema:verify`, `vinext build`, and 9-route Playwright smoke tests pass with 0 errors.
- **Intentional external gates:** All live publishing, Notion writes, deploys, and PR/merge actions remain blocked pending A3 approval.

## Pending A3 Decisions for Ignacio

1. **Deploy:** Deploy `publisher-web` (Cloudflare Workers + remote D1) or keep local-only until after your walkthrough?
2. **PR / Merge to `main`:** Open a PR from `feat/open-publisher-web` to `main` (or fast-forward after review)?
3. **Live Publishing & Notion Writeback:** Which specific connectors (if any) should be unlocked past `resolveLiveGate`, and when should Notion writeback be enabled?
4. **Postiz Self-Hosting Decision:** Run self-hosted Postiz externally (`infra/postiz/`, AGPL-3.0 over HTTP API only) to unlock the 13 Postiz-only channels (Slack, Twitch, Tumblr, VK, MeWe, Lemmy, Whop, Farcaster, Nostr, Kick, Dribbble, Listmonk, Moltbook), or stay strictly on Typefully + Postly + Composio + native adapters?
