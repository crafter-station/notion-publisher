# Open Publisher Night Two Morning Summary (2026-12-30)

Branch: `feat/open-publisher-web` (PR #26 on `crafter-station/notion-publisher`)
Mode: Strict dry-run only (live publishing off, Notion writeback blocked, no Cloudflare deploy, no merge to `main`)

## What changed overnight (Runs 1 to 16)

1. **Typefully-grade neutral studio UI & Light/Dark theme**
   - Replaced the legacy navy dashboard layout with a crisp neutral Dark (`#111113`) and Light (`#FFFFFF`) studio palette with WCAG AA contrast across all 9 routes.
   - Set English as the default UI language with an instant `EN / ES` switcher in the top bar.
   - Fixed unauthenticated local route banners with a clean 1-click local sign-in card and localhost auto-bootstrap.
2. **Distraction-free Composer & Thread workflow (`/`)**
   - Brought the writing surface above the fold with Typefully's `Drafts | Queue` left rail (live counts), collapsible Dry-Run guide, and Focus mode (`Cmd+Shift+F`).
   - Added connected multi-post thread cards with circular character-count rings, live Thread Preflight pill (`N posts · All within limit`), `Cmd+Shift+Enter` thread splitting, auto-split for long posts, debounced autosave, drag-to-reorder handles, and keyboard reordering (`Alt+ArrowUp` / `Alt+ArrowDown` from either the textarea or focused handle).
   - Added side-by-side live native channel previews (`Write` / `Preview` / `Split preview`), inline media dropzone + Typefully-style media tray, reusable snippets, UTM builder, and `Cmd+K` Quick Jump palette (9 routes, draft search, theme toggle, Focus mode, Shortcuts tab).
   - Verified full mobile ergonomics at `390x844` with a slim mobile studio bar and sticky bottom action bar.
3. **Calendar & Queue ergonomics (`/calendar`, `/queue`)**
   - Upgraded `/calendar` with Month, Week, and Agenda views in `America/Lima (UTC-5)`, "+N more" day collapse/expand, desktop drag-and-drop chip rescheduling, keyboard `Shift+ArrowLeft/Right` rescheduling, mobile 7-day jump strip, and 1-click `+1d` / `Next free` buttons with >= 44px touch targets.
   - Upgraded `/queue` with multi-run checkbox selection, `Select all visible`, dry-run bulk `Pause`, `Resume`, `Re-verify`, and `Cancel`, quick-status triage pills, high-contrast Dark/Light Dry-Run Payload Inspector with `Copy JSON`, and 1-click `Copy handoff Markdown` on campaign cards.
4. **Connectors Wizard, Readiness Probe & Notion Bridge (`/connectors`, `/sources`)**
   - Prioritized Ignacio's primary provider stack (**Typefully**, **Postly**, **Composio**, **Native APIs**) and moved optional Postiz compatibility into a secondary collapsible section.
   - Built a 3-step Guided Dry-Run Setup Wizard with copyable `.env.local`, `Shell export`, and `Var names only` snippets (zero secret values), 1-click `Copy name` buttons, and live dry-run probe execution.
   - Added `docs/open-publisher/GO-LIVE-CHECKLIST.md` and `lib/connector-readiness.ts` (`dryRunReadiness` + `notion` readiness), surfaced directly in the `/connectors` wizard cards/steps, the readiness spotlight, and the `/sources` Notion bridge and provider cards (showing missing var names, `Ready for dry-run`, and `Live gate off`).
   - Hardened `/sources` Notion Publisher DB bridge on mobile `390x844` (44px touch targets, full-title select overlay, zero overflow) while preserving read-only safeguards (`X Post` and `Twitter Post` kept separate, zero writeback).
5. **Secondary screens & full verification (`/media`, `/reviews`, `/analytics`, `/settings`)**
   - Unified typography kickers, card footers, and Dark/Light contrast across Media, Reviews (A3 approvals), Analytics, and Settings (Safety Audit + 42-tool MCP config).
   - Verification gates green across the final build:
     - `npm run typecheck`: PASS (0 errors)
     - `npm run lint`: PASS (0 warnings, 0 errors)
     - `npm run build`: PASS (`vinext build`)
     - `npm run test:dry-run`: 23/23 PASS (including recorded native LinkedIn/Threads fixtures and mocked go-live readiness probe with 0 network calls)
     - `npm run test:ui-smoke`: PASS (9 routes, desktop 1440x900 + mobile 390x844, Dark + Light, 0 errors)
     - `npm run test:e2e-journey`: PASS (Journeys A + B + C, 0 errors)
     - Final 9-route visual pass: 0px horizontal overflow on every route in Dark/Light desktop and 390x844 mobile; 0 console/page/HTTP errors; 0 em dashes, 0 purple gradients, 0 generic pulse animations.
   - Final screenshots saved on box at `/workspace/open-publisher-night2/final/`. Run 14 refreshed /queue and /connectors (Dark + Light desktop) with the native LinkedIn and Threads payloads, plus Composer shots with the new native options (22 PNGs covering all 9 routes in Dark + Light desktop plus mobile Composer, Connectors, and Sources).
6. **Native LinkedIn & Threads dry-run adapters (Run 13 / Slice N2-24)**
   - Added `native_linkedin` (LinkedIn Posts API `/rest/posts`, member `urn:li:person:...` and organization `urn:li:organization:...` URN validation, 3,000-char commentary limit, single image/video and up to 20-image carousel rules, first-comment request preview, env vars `LINKEDIN_ACCESS_TOKEN` + `LINKEDIN_AUTHOR_URN`).
   - Added `native_threads` (Threads Graph API two-step container creation `/v1.0/{user_id}/threads` then publish `/v1.0/{user_id}/threads_publish`, multi-post thread replies via `reply_to_id`, 500-char per-post validation, single image/video and up to 20-item carousel containers, env vars `THREADS_ACCESS_TOKEN` + `THREADS_USER_ID`).
   - Exposed both adapters in the Dry-Run Payload Inspector, per-channel `ChannelPreviewCard` extraction, `/connectors` Guided Setup Wizard, `/sources` readiness bars, and `POST /api/v1/connectors/probe` (29 connectors total, 14 native previews; Threads default routing stays Typefully first with `native_threads` as an option; LinkedIn default stays `composio_linkedin` first with `native_linkedin` as an option).

7. **Native LinkedIn & Threads options in the Composer (Run 14 / Slice N2-25)**
   - When the LinkedIn connector is set to **LinkedIn Posts API** (native_linkedin), the Composer shows a **LinkedIn native options** group: optional **Author URN** (member or organization URN, with an inline error for invalid values) and **Visibility** (Public or Connections only).
   - When the Threads connector is set to **Threads Graph API** (native_threads), the Composer shows a **Threads native options** group: optional **Threads user ID** (inline error for invalid characters) and **Who can reply** (Everyone, Profiles you follow, Profiles you mention).
   - Both groups stay hidden on the default routes (Composio for LinkedIn, Typefully for Threads), are saved with the draft, survive reload, and flow into the dry-run payloads (author, visibility, Threads user id in the endpoint, reply_control). Covered by the new check-native-composer-options.mjs test.
   - /connectors Guided Dry-Run Setup Wizard now shows a **Dry-run payload shape** block when the Native APIs adapter is LinkedIn Posts API or Threads Graph API.
   - Composer fix from the fresh-eyes pass: the **Date and time (America/Lima, optional)** label and input were squeezed to 0 px width in the right rail, so the label rendered one character per line. The schedule row now stacks the date field above the **Next free slot** and **Suggest best time (Lima)** buttons, at full rail width on desktop and mobile.

8. **Queue status copy for missing keys & stable calendar E2E (Run 15)**
   - Why native LinkedIn and Threads runs showed **Blocked**: when provider keys are missing, each item is stored as missing_config, and a run is stored as blocked_by_gate unless every item is dry_run_ready. This is shared by all dry-run providers (Typefully, Postly, native X), not specific to the native adapters. The stored statuses are unchanged.
   - Display fix in /queue (Runs and Campaigns views): a run whose only gate is missing keys now shows **Simulated · keys missing** instead of **Blocked**, and each such item shows **Simulated · keys missing** instead of **Setup required**. A hint under the item says the payload preview was built, nothing was sent, and names the env vars to set later (for example LINKEDIN_ACCESS_TOKEN + LINKEDIN_AUTHOR_URN, THREADS_ACCESS_TOKEN + THREADS_USER_ID).
   - Native items without an account label now say **Account from env** instead of **No account assigned**.
   - Real blocks keep **Blocked**, for example a duplicate blocked by the "Block duplicates" policy.
   - New test check-queue-dry-run-status-copy.mjs (dry-run suite is now 25/25).
   - Calendar drag E2E (Journey C, step 9) is deterministic: the HTML5 drag lifecycle is dispatched with one shared DataTransfer instead of synthetic mouse moves, the test waits for the moved run to render on the target day (expanding "+N more" when the day is collapsed), and asserts it left the source day. A second cause was found: a busy target day hides extra chips behind "+N more". test:e2e-journey passed 3 times in a row.

9. **Morning Polish Brief (Run 16, 06:32-07:05 Lima: Typefully-level cleanup, real brand logos, platform previews, all 50+ channels dry-run)**
   - **Real official logos everywhere (`52bf087`)**: Installed `simple-icons@16.42.0` (CC0-1.0) and built `components/brand-logo.tsx` (`ChannelLogo` + `ProviderLogo`) covering all 50 catalog channels (44 `simple-icons` SVGs + official custom SVGs for LinkedIn, Slack, Eventbrite, Amazon Music, Luma, Skool, Whop, Nostr, Listmonk, Moltbook) and all providers (Typefully, Postly, Composio, Postiz, Notion, Resend, Gumroad, GitHub, Luma, Restream, Skool, ONCE). Automatic monochrome dark/light contrast adaptation; zero letter-avatars.
   - **Less cluttered menus & calmer Composer (`1286f13`)**: Reduced top bar `<nav>` from 9 links to 4 primary routes (`Composer`, `Queue`, `Calendar`, `Analytics`) plus a `More` dropdown (`Media`, `Connectors`, `Sources`, `Reviews`, `Settings`, `EN / ES`). Removed redundant Composer heading/subtitle and left-rail footer links; stripped outer Composer card borders and nested inspector boxes for Typefully-style whitespace.
   - **Platform-accurate per-channel previews (`d406b15`)**: Upgraded `components/channel-preview-card.tsx` with official `ChannelLogo` badges, native URL link preview cards (X, LinkedIn, Threads, Bluesky), exact 1/2/3/4-image grid aspect-ratio geometry, authentic X 5-column action bar + `#1D9BF0` verified badge + thread spine, interactive LinkedIn `...see more` fold at ~210 chars + reaction summary row, and an authentic Instagram `1:1` square feed card with story-ring header, carousel dots, IG action bar, and interactive 125-char `... more` caption fold.
   - **All 50+ UI channels functional end-to-end in dry-run (`a1d7945`)**: Replaced the `{ operation: 'none' }` stub in `lib/server/orchestrator.ts` for `once` (Spotify, Apple Music, YouTube Music, Amazon Music, Tidal, Deezer, Pandora), `skool`, and `restream` with real validated dry-run API payloads (`/v1/releases`, `/v1/groups/{groupId}/posts`, `/v2/user/events`). Added `scripts/check-all-50-channels-dry-run.mjs` verifying all 51 unique channels across 29 connectors return non-empty dry-run payloads with `liveAllowed: false`, `externalRef: null`, and explicit `configKeys` (dry-run suite now **26/26 PASS**).
   - **Deterministic thread drag-reorder (`aa5dd7f`)**: Added `DataTransfer` fallback in `app/page.tsx` and deterministic 5-event HTML5 drag lifecycle in `scripts/check-e2e-journey.mjs` (`test:e2e-journey` PASS with 0 errors).
   - **Required env vars by connector (live gate remains OFF)**:
     - Typefully (X, LinkedIn, Threads, Bluesky, Mastodon): `COMPOSIO_API_KEY`, `COMPOSIO_USER_ID`, `COMPOSIO_TYPEFULLY_CONNECTED_ACCOUNT_ID`
     - Postly (multi-channel social): `POSTLY_API_KEY`, `POSTLY_WORKSPACE_ID`
     - Postiz (optional multi-channel): `POSTIZ_API_KEY`, `POSTIZ_BASE_URL`
     - Composio per-platform: `COMPOSIO_API_KEY`, `COMPOSIO_USER_ID` + `COMPOSIO_REDDIT_CONNECTED_ACCOUNT_ID` / `COMPOSIO_LINKEDIN_CONNECTED_ACCOUNT_ID` / `COMPOSIO_TELEGRAM_CONNECTED_ACCOUNT_ID` / `COMPOSIO_DISCORD_CONNECTED_ACCOUNT_ID` / `COMPOSIO_YOUTUBE_CONNECTED_ACCOUNT_ID` / `COMPOSIO_EVENTBRITE_CONNECTED_ACCOUNT_ID` + `COMPOSIO_EVENTBRITE_ORGANIZATION_ID`
     - Native APIs: X (`X_USER_ACCESS_TOKEN`), LinkedIn (`LINKEDIN_ACCESS_TOKEN`, `LINKEDIN_AUTHOR_URN`), Threads (`THREADS_ACCESS_TOKEN`, `THREADS_USER_ID`), Bluesky (`BLUESKY_IDENTIFIER`, `BLUESKY_APP_PASSWORD`), Mastodon (`MASTODON_BASE_URL`, `MASTODON_ACCESS_TOKEN`), Telegram (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`), Dev.to (`DEVTO_API_KEY`), Hashnode (`HASHNODE_TOKEN`, `HASHNODE_PUBLICATION_ID`), Medium (`MEDIUM_INTEGRATION_TOKEN`, `MEDIUM_AUTHOR_ID`), Ghost (`GHOST_ADMIN_URL`, `GHOST_ADMIN_API_KEY`), Substack (`SUBSTACK_PUBLICATION_URL`, `SUBSTACK_SESSION_TOKEN`), Product Hunt (`PRODUCTHUNT_DEVELOPER_TOKEN`), Hacker News (`HN_USERNAME`), Email (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_AUDIENCE_ID`)
     - Products / Events / Video / Community / Music: Gumroad (`GUMROAD_TOKEN`), GitHub (`GITHUB_TOKEN`), Luma (`LUMA_API_KEY`), Restream (`RESTREAM_ACCESS_TOKEN`), Skool (`SKOOL_API_KEY`), ONCE (`ONCE_API_KEY`).
   - **Morning screenshots**: saved on box at `/workspace/open-publisher-night2/morning/` (Dark + Light, Desktop `1440x900` & Mobile `390x844`, plus per-channel previews and `/connectors`).


10. **Preview fidelity pass and Composer fresh-eyes pass (Run 17, 07:04-07:25 Lima)**
   - **References measured with Playwright computed styles (2026-12-30)**: X official embed `platform.twitter.com/embed/Tweet.html?id=20` (dark and light), LinkedIn official embed iframe `linkedin.com/embed/feed/update/urn:li:activity:7041158641097330688`, Threads official embed `threads.com/@zuck/post/DhD-7YKEjlC/embed`, Instagram official embed `instagram.com/p/Df147tCiAyB/embed/captioned/`. The public x.com post page rendered blank in headless Chromium, so the X embed is the reference. Raw measurements: `/workspace/open-publisher-night2/morning/refs/*-styles.json`.
   - **X (`6c7c3c8`)**: name 13.5/650 -> 15px/700/20px; handle, dot and time 12.5 -> 15px/400/20px in rgb(139,152,165) dark and rgb(83,100,113) light; body 14.5/1.52 -> 15px/400/20px; text color rgb(247,249,249) on card bg rgb(21,32,43) in dark, rgb(15,20,25) on white in light; avatar 38 -> 40px; action icons 18px in the secondary color; link card footer reads `From domain` at 15/20; card radius 16px. Studio chrome (channel badge, route pill, character ring) moved below the platform card.
   - **LinkedIn (`6c7c3c8`)**: card radius 16 -> 8px with hairline border; avatar 44 -> 48px; name 14px/600/21px; headline and time 13 -> 12px/400/16px; body 14.5/1.52 -> 14px/400/21px; `...see more` 14px/600; action labels 12 -> 14px/600/21px with 20px icons; removed the dashed `Fold at ~210 chars` marker and the text below the fold (hidden until `...see more`, with `show less`); removed invented reaction counts (12, 2 comments, 1 repost); `Send` relabeled `Share` as on the embed; globe no longer wraps to its own line.
   - **Threads (`6c7c3c8`)**: avatar 36 -> 38px; username 13.5/650 -> 15px/600/21px; body 14.5 -> 15px/400/21px; timestamp moved from beside the username to under the post at 15px/400/21px rgb(153,153,153), as in the embed; media and link card radius 8px.
   - **Instagram (`6c7c3c8`)**: username 13/700 -> 14px/600/18px; caption 13.5 -> 14px/400/18px; `... more` 14px/400 muted; action icons 18 -> 24px; media frame full-bleed square with no inner border; avatar 30px with story ring; connector-limit helper hidden inside the media frame.
   - **Composer (`ae0246c` + follow-up)**: Dry-Run guide now starts collapsed to one slim row (steps stay in the DOM for tests; expanding still works and the choice is remembered); removed the `Refresh sets` button next to `Publish for`.
   - **Side-by-side montages**: `/workspace/open-publisher-night2/morning/side-by-side/` (`x-light.png`, `x-dark.png`, `linkedin-light.png`, `threads-light.png`, `instagram-light.png`).
   - **Known deltas left**: X preview keeps the feed layout (avatar left, name/handle/time on one line, thread connector) while the official embed uses the permalink layout (handle under the name, 20px/24px body, timestamp under the text). Threads embed places the body full width under the header row; ours keeps the feed layout with the body beside the avatar column. LinkedIn link card is a generic placeholder (no fetched Open Graph image). Bluesky was not measured.
## How to try it right now

1. Open [http://localhost:3000](http://localhost:3000) on your Mac. It auto-signs in to the local test session.
2. Press `Cmd+K` (or click **Quick Jump**) and run **Load Dry-Run Demo** (or click **Load demo campaign** in the Composer bar) to seed a multi-channel campaign in strict dry-run mode.
3. Try the Composer:
   - Write a multi-post thread (`Cmd+Shift+Enter` to split), drag posts by their grip handle or press `Alt+ArrowUp` / `Alt+ArrowDown`, and switch between `Write`, `Preview`, and `Split preview`.
   - Toggle Dark/Light mode and `EN / ES` in the top bar, or enter Focus mode with `Cmd+Shift+F`.
   - Pick **LinkedIn** or **Threads**, then in the right rail change **Connector** to **LinkedIn Posts API** or **Threads Graph API** to see the new native options.
4. Check `/calendar` (drag a scheduled chip to another day in the same week row, or switch to Week / Agenda) and `/queue` (try quick-status pills, bulk dry-run actions, Dry-Run Payload Inspector, and `Copy handoff Markdown` in Campaigns view).
5. Check `/connectors` (3-step Guided Dry-Run Setup Wizard + per-provider readiness + Notion readiness strip; pick **Native APIs** and then **LinkedIn Posts API** or **Threads Graph API** to see the dry-run payload shape) and `/sources` (Notion Publisher DB read-only bridge + per-provider readiness).

## What is still not done

- **No real provider or Notion keys are configured locally**: all primary providers currently report `Missing variables` and Notion runs on local dry-run fixtures (`fixture-fallback`).
- **Live publishing and Notion writeback**: intentionally blocked by the global dry-run gate (`liveAllowed: false`, `writeback: blocked`).
- **Production deployment & merge**: not deployed to Cloudflare and PR #26 is still open and unmerged.

## What needs Ignacio's approval (A3)

1. **Credentials setup**: Add your chosen local env vars following `docs/open-publisher/GO-LIVE-CHECKLIST.md` (Typefully via Composio, Postly, Composio connectors, native X/Bluesky/LinkedIn/Threads, and `NOTION_TOKEN` + `NOTION_DATABASE_ID` for live read-only Notion). Never paste secrets in chat.
2. **Cloudflare deploy decision**: Confirm whether you want `publisher-web` deployed to Cloudflare (and whether to keep it in dry-run mode first).
3. **PR #26 merge decision**: Confirm when you want `feat/open-publisher-web` merged into `main`.
4. **Live publishing gate**: Explicit approval is required before enabling any live publish flag or Notion writeback.

