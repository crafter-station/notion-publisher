# Day report, 2026-12-30 (Open Publisher, run 19)

Dry-run only. No merge, no deploy, no new PR, no live publishing. Branch feat/open-publisher-web, PR #26.

The ranked plan and product direction are in docs/open-publisher/DAY-PLAN-2026-12-30.md.

## Commits pushed in run 19

| SHA | Change |
| --- | --- |
| 27a1332 | Composer inspector shows the channel preview first. Tools sit in a closed "Tools" accordion. |
| 19f75da | Bluesky preview matches the official embed.bsky.app card (measured computed styles). |
| fc03ec1 | Simpler empty composer: "Shared copy" label and thread help text removed, title 20px/600. |
| 2debeb2 | MySkool is the primary Skool route, with a dry-run payload for POST /v1/groups/:gid/posts. Health reports dry_run or missing_config. |
| b64d190 | publisher-cli scaffold (health, channels, draft create, simulate, --json) and the day plan. |
| 028b1a8 | X and LinkedIn link cards show the real Open Graph image, title and host. |
| 59db637 | Day plan: bring-your-own MCP connector and hard-channel MCP coverage. |

## Gates on 028b1a8 (11:44 Lima)

- typecheck: exit 0
- lint (oxlint): exit 0
- build: exit 0
- test:dry-run: exit 0, 26/26 passed
- test:ui-smoke: exit 0
- test:e2e-journey: exit 0

59db637 only changes docs.

## publisher-cli

- Path: publisher-cli/publisher.mjs, README in publisher-cli/README.md.
- Uses the same local API and the local development sign-in session. Only localhost is accepted as base.
- Checked on a temporary server: health, channels, draft create and simulate returned ok. simulate ran in dry_run mode with liveAllowed false. Missing arguments and a non-local base exit with code 2.
- Not yet: fan-out and schedule commands.

## Link cards

- GET /api/v1/link-preview?url= reads og:title, og:description and og:image server-side.
- 4 s timeout, 512 KB cap, up to 3 redirects, cache (1 h for results, 5 min for fallbacks).
- Local and private hosts are refused, including after redirects.
- If no metadata is found, the previous card stays.

## Screenshots

- day/run19/links/link-card-x-light.png
- day/run19/links/link-card-linkedin-dark.png
- day/run19/links/composer-link-cards-light.png
- day/run19/links/composer-link-cards-linkedin-dark.png
- day/run19/empty/ and day/run19/bsky/ for the earlier slices
- day/side-by-side/bluesky-light.png and bluesky-dark.png (header labels overlap)

## Run 20 (11:50 to 12:10 Lima)

Commit: 98c0809 feat(onboarding): add provider onboarding, coverage meter for 52 channels, health tests, and Product Hunt MCP dry-run payload

### Changes

- Catalog: daily.dev ("native, coming next") and Quora ("copy-ready handoff") added, with simple-icons logos. The catalog now has 52 channels. Tests that counted 50 now expect 52.
- Coverage meter "Channel coverage: 37/52" on the new /onboarding page, in the Composer channel strip and on /connectors. Covered means a route through an existing provider or an existing native route. The other 15: 13 "Route ready, credentials pending" (Postiz only), daily.dev "Native, coming next", Quora "Copy-ready handoff".
- /onboarding steps: 1 Source (Notion), 2 Publishers (Typefully via Composio, Postly, Composio, MySkool, Luma, Gumroad, GitHub, Restream, ONCE), 3 Bring your own MCP (official Product Hunt MCP reference preset), 4 AI subscriptions (OpenAI, Anthropic, Google Gemini, OpenRouter, subscription sign-in placeholder; names of env vars only, selection kept in page state only), 5 Channel health for all 52 channels.
- Test buttons run POST /api/v1/connectors/probe (all, or one connector). The probe checks env var names only and never publishes. Status shows "Ready for dry-run", "Keys missing" or "Stub only".
- /connectors links to onboarding with "Set up sources and publishers". Onboarding is not in the nav because the nav labels need i18n entries.
- Product Hunt correction (11:55): Product Hunt route is now "Bring your own MCP". The dry-run payload mirrors start_launch, update_launch and schedule_launch with name, tagline, description, topics, thumbnail, gallery, makers and launch day. writeToolsCalled is false. New optional settings: producthunt_makers, producthunt_launch_day. No PH write tool is called.
- Bluesky side-by-side montages regenerated with separate labels.

### Gates on 98c0809

- typecheck, lint, build, test:ui-smoke, test:e2e-journey: exit 0
- test:dry-run: exit 0, 26/26 passed

### Screenshots

- day/run20/onboarding-dark-desktop.png
- day/run20/onboarding-dark-mobile-390.png
- day/run20/onboarding-light-desktop.png
- day/run20/composer-meter-dark.png
- day/run20/connectors-meter-dark.png
- day/run20/bluesky-side-by-side-light.png
- day/run20/bluesky-side-by-side-dark.png

## Run 21 (12:11 to 12:55 Lima)

Commits: 9f00786 fix(logos): use real brand logos on Sources and for providers, add logo coverage test; 72f08ed feat(composer): add content-type families, AI fan-out proposals, honest gap labels, and compact coverage meter. Both pushed to origin/feat/open-publisher-web.

### Changes

- Logos: real brand logos for all 52 channels and 11 providers. Sources page now uses ChannelLogo instead of monograms. Providers without a simple-icons slug (Typefully, Postly, Composio, Luma, Skool, Restream, ONCE, Moltbook) use their own brand image in public/brands/. ONCE sits on a light tile so the dark mark stays visible.
- Test scripts/check-brand-logos.mjs (in test:dry-run) fails if any catalog channel or provider has no real logo, if a brand image file is missing, or if Sources renders a monogram. Fallback logos carry data-brand-fallback="true" so a browser audit can count them.
- Content-type families: compact segmented picker above the title (Social, Launch, Game, Stream, Music, Event, Article). The chosen type sets the preview to the family's main channel (Launch to Product Hunt, Event to Luma Event Page, Article to Substack, Stream to Twitch, Music to Spotify, Social and Game to X), dims quick channels outside the family, and marks other channels "Other type" in "+ more channels".
- Family fields, collapsed behind one summary line: Launch (tagline, topics, makers, launch day, price in cents, release tag), Event (start, end, location), Article (subtitle, tags). They write the existing channel settings, so they are saved with the draft. The type is saved as content_type and restored on reload, and the preview returns to the family's main channel.
- Event preview (Luma Event Page, Eventbrite) now shows start, end and location.
- AI fan-out: "Suggest channels" under the title. AiProvider interface with a local deterministic adapter. It proposes the channels of the chosen type with a per-channel variant and a reason. Accept writes the variant as custom copy for that channel; reject leaves it alone.
- Honest gap labels in the Composer (Channel routes and availability), in /connectors channel rows and in fan-out proposals: "Route ready, credentials pending", "Native, coming next", "Copy-ready handoff".
- Coverage meter compacted into the channel strip line: shows "37/52" with a short bar, full text in aria-label and title.

### Gates on 72f08ed

- typecheck, lint, build, test:ui-smoke, test:e2e-journey: exit 0
- test:dry-run: exit 0, 27/27 passed (includes the logo test)

### Manual checks in the browser on localhost:3000 (local-test checkout at 72f08ed, 12:51 Lima)

- Logos: 0 fallback dots and 0 monograms on /, /onboarding, /connectors, /queue, /sources, /calendar, /analytics, and in the Twitch, Slack, WhatsApp and Amazon Music previews. Pass. The /queue on 3000 was empty, so queue row logos were seen on the dev server queue instead.
- Content types: each type switched the preview (Product Hunt, Luma Event Page, Substack, Twitch, Spotify, X, X). Launch fields reached the Product Hunt preview (tagline and topics). Event start and location reached the Luma preview. Pass.
- Content type persistence: after Save draft and reload, type Launch was restored and the preview was Product Hunt. Pass.
- AI fan-out: Launch proposed ProductHunt, GumroadStorefront, GitHubReleases, HackerNews, X, LinkedIn, daily.dev, Reddit. Accepted LinkedIn, rejected Product Hunt. After save and reload, LinkedIn showed "Copy for LinkedIn" with the accepted variant; Product Hunt had no custom copy. Pass.
- Gap labels: Composer Slack shows "Route ready, credentials pending". /connectors shows 15 labels: 13 credentials pending, 1 native coming next, 1 copy-ready handoff. Pass.
- Coverage meter: on the same line as the channel strip. Pass.
- Onboarding (from run 20): 5 steps shown. Pressed all 10 provider Test buttons and Test all: each showed "Tested 12:51 · dry-run, no publish". Notion, Typefully, Postly, Composio, MySkool, Luma, Gumroad, GitHub and Restream: Keys missing. ONCE: Stub only. Pass.

### Known gaps

- Product Hunt preview pill says "Route · Product Hunt API" while the catalog route is Bring your own MCP.
- Game, Stream and Music have no family fields yet.
- The "+ more channels" panel opens over the content type row (overlay with its own background).

### Local

- notion-publisher-local-test fast-forwarded to 72f08ed. localhost:3000 restarted (new PID 17718). /, /onboarding, /connectors, /queue, /sources return 200.

### Screenshots

- day/run21/*-3000.png: composer-strip-meter, composer-launch-fields, composer-event-fields, composer-fan-out-proposals, composer-fan-out-decisions, composer-fan-out-after-reload, composer-gap-label-slack, connectors-gap-labels, onboarding-top, onboarding-tests, preview-Twitch, preview-Slack, preview-WhatsApp, preview-AmazonMusic, queue-logos, sources-logos, composer-more-channels-open.
- day/run21/ earlier dev captures and png/png2 logo crops (before and after).

## Run 22 (12:54 to 13:12 Lima)

Commit: ae07049 feat: add Bring your own MCP connector, Game/Stream/Music fields, CLI fanout and schedule, and Composer quick fixes. Pushed to origin/feat/open-publisher-web.

### Changes

- Product Hunt preview route pill now reads "Route · Bring your own MCP · Product Hunt".
- "+ more channels" opens as its own row under the channel strip, so it no longer covers the content-type row. While open, the "+ more channels" label is hidden; clicking outside or pressing Escape closes it.
- Game (proposal), Stream and Music/Podcast fields, collapsed behind one summary line:
  - Game: platforms, store links, trailer, genre, release date. Shown in the X preview.
  - Stream: start time, stream title, category, platforms via Restream. Shown in the Twitch preview.
  - Music/Podcast: release title, artist, ISRC and UPC (optional), release date, episode number. Shown in the Spotify preview.
  - Saved with the draft in channel settings.
- Bring your own MCP:
  - /onboarding step 3 has a form: name, server URL, auth header NAME, and the NAME of the local env var that holds the value. The value is read on the server only and is never stored, returned or logged. A request that includes an auth value is rejected.
  - "List tools" sends only initialize and tools/list. tools/call is never sent.
  - Each server lists its tools and maps one publish tool per channel. Mappings are stored in a local table created on demand.
  - A channel mapped to an MCP tool counts as covered in the coverage meter (Composer, /connectors, /onboarding).
  - API: GET/POST /api/v1/byo-mcp, DELETE /api/v1/byo-mcp/[id], POST /api/v1/byo-mcp/[id]/tools, POST /api/v1/byo-mcp/[id]/mapping.
  - New test scripts/check-byo-mcp-and-cli.mjs runs a local mock MCP server and fails if tools/call is sent.
- publisher-cli: `fanout` (--draft or --body, --type) calls the new POST /api/v1/fan-out. `schedule` (--draft, --channels, --at ISO with offset) creates a dry-run scheduled run. Both support --json.

### Gates on ae07049

- typecheck, lint, build, test:ui-smoke, test:e2e-journey: exit 0
- test:dry-run: exit 0, 28/28 passed

### Manual checks on localhost:3000 (local-test checkout at ae07049, 13:08 Lima)

- Product Hunt label: pill reads "Route · Bring your own MCP · Product Hunt". Pass.
- More channels popover: panel bottom at 413 px, content-type row top at 468 px, no overlap. Pass.
- Game: 5 fields filled, X preview shows platforms, genre, release date, store and trailer. After save and reload, type Game and the fields were restored. Pass.
- Stream: 4 fields filled, Twitch preview shows stream title, start, category and platforms via Restream. Restored after reload. Pass.
- Music/Podcast: 6 fields filled, Spotify preview shows release, artist, release date, ISRC, UPC and episode. Restored after reload. Pass.
- Bring your own MCP: added a local mock MCP (127.0.0.1:3999) with header x-mock-auth and env name OPEN_PUBLISHER_MCP_MOCK_AUTH. "List tools" returned "Tools listed · 3 tools · read-only, no write tools called" (start_launch, schedule_launch, get_launch_context). Mapped Twitch to start_launch. Coverage went from 37/52 to 38/52, and the Composer meter also showed 38/52. After reload the server and mapping were still there. The mock recorded only initialize, notifications/initialized and tools/list. The mock server and its entry were removed afterwards, so coverage is back to 37/52. Pass.
- CLI: `fanout --draft <id> --type launch --json` returned 8 proposals starting with ProductHunt. `schedule --draft <id> --channels X,LinkedIn --at 2027-01-10T15:00:00-05:00 --json` returned mode dry_run, status queued, liveAllowed false. An invalid --at exits with code 2. Pass.

### Known gaps

- Mapped MCP tools are stored and counted, but dispatch does not route through them yet.
- Game fields also appear in the X preview when the draft has game fields and X is selected for another type.

### Local

- notion-publisher-local-test fast-forwarded to ae07049 plus the report commit. localhost:3000 restarted (new PID 22368). /, /onboarding, /connectors, /queue, /sources return 200.

### Screenshots

- day/run22/*-3000.png: composer-more-channels-open, preview-producthunt-route, composer-game-fields, composer-stream-fields, composer-music-fields, composer-game-after-reload, composer-stream-after-reload, composer-music-after-reload, onboarding-byo-mcp, onboarding-byo-mcp-after-reload.

## Run 23 (13:09 to 14:05 Lima)

Tracking issue: #27 (left open, not closed by a merge). PR #26 untouched.

Commits on feat/open-publisher-web:

- 13eda86 fix(composer): show Game/Stream/Music fields in previews only for the matching content type
- 0b13088 feat(byo-mcp): build the would-call tools/call payload for mapped channels in dry-run results and the payload inspector
- 3b2ed1e feat(channels): add Quora copy-ready handoff and daily.dev native dry-run adapter
- f9b0cea feat(queue): add channel filter and keep empty state with clear filters
- b5385b2 test: expect 31 connectors, prefer newest MCP mapping, keep daily.dev adapter free of worker env imports
- e9d73c0 fix(queue): show the filtered empty state when a status filter returns no runs

### Changes

- Family fields: the X, Twitch and Spotify previews show Game, Stream and Music/Podcast fields only while the draft content type is game, stream or music.
- BYO MCP dry-run routing: when a channel is mapped to an MCP tool, the dry-run item payload includes `byoMcp` with the exact JSON-RPC `tools/call` request (tool name and arguments: channel, title, text, settings, channel payload), the server name and URL, and the auth header name with its env var name. It is marked "would call", `sent: false`. The payload inspector shows a "would call" line per mapped channel. If several servers map the same channel, the newest mapping wins. tools/call is never sent.
- Quora: new `manual_quora` connector (dry-run only). The Composer inspector shows the Quora answer text with Copy answer, Open Quora and Log manual handoff. Logging saves the draft if needed and creates a dry-run queue item labeled "Copy-ready handoff".
- daily.dev: new `native_dailydev` connector (dry-run only), labeled "Native · dry-run". Payload targets `POST https://api.daily.dev/public/v1/profile/posts`, lists the squad endpoint `POST /squads/{{DAILY_DEV_SQUAD_ID}}/posts`, uses `Bearer {{DAILY_DEV_TOKEN}}`, and builds a link post when the text has a URL, otherwise a written post. Health on /onboarding reports "Keys missing" without DAILY_DEV_TOKEN. Coverage went from 37/52 to 38/52.
- Queue: new channel filter. When a filter returns nothing, the empty state now says "No simulations match your filters" with Clear filters.

### Gates on e9d73c0

- typecheck, lint, build, test:ui-smoke, test:e2e-journey: exit 0
- test:dry-run: exit 0, 28/28 passed

### Manual checks on localhost:3000 (local-test checkout, 13:42 to 14:00 Lima)

- Family fields: Game shows platforms, genre and release date on X. Switching to Social keeps the saved game fields but the X preview hides them. Stream shows title, start and category on Twitch. Music shows release, artist, date and episode on Spotify. Pass.
- BYO MCP routing: added local mock MCP, listed 3 tools read-only, mapped Product Hunt to start_launch. Simulate of X + Product Hunt shows "would call Product Hunt · Bring your own MCP Mock Product Hunt MCP · tools/call start_launch · not sent" in the dry-run result and in the queue inspector. The Product Hunt payload contains the tools/call request. X has none. The mock recorded only initialize, notifications/initialized and tools/list. Pass. The mock entry was deleted afterwards.
- Quora: answer text is title plus body. Copy answer put the same text on the clipboard. Open Quora links to https://www.quora.com/ in a new tab. Log manual handoff showed "Manual handoff logged in the queue", and the queue run shows Quora, Dry-Run only, Copy-ready handoff. Pass.
- daily.dev: preview route pill "Route · Native · dry-run". Simulate built the profile/posts payload with sent false. Queue item shows Dry-Run only and Native · dry-run. Onboarding health: "Keys missing". Pass.
- Queue: channel filter Quora narrowed 4 results to 1, the Quora run. Quora plus Canceled showed "No simulations match your filters" with Clear filters, and Clear filters restored 4 results. Paused showed the same filtered empty state. Pass.

### Known gaps

- The daily.dev preview card says "Waiting for content for daily.dev" because there is no daily.dev preview design yet. The payload is correct.
- The Quora row in onboarding health still says "No route yet" under the name, while its status says "Copy-ready handoff".
- A daily.dev post whose text contains a URL is built as a link post.
- Mapped MCP calls are described, not dispatched.
- Commit 3b2ed1e holds two features (Quora and daily.dev). Later commits follow the one-change rule.

### Local

- notion-publisher-local-test at e9d73c0 plus the report commit. localhost:3000 restarted, new PID 35884. /, /onboarding, /connectors, /queue return 200.

### Screenshots

- day/run23/*-3000.png: family-game-x, family-social-hides-game, family-stream-twitch, family-music-spotify, byo-mcp-mapped, simulate-mcp-would-call, queue-mcp-would-call, quora-handoff, queue-quora-manual-handoff, dailydev-dry-run-payload, onboarding-dailydev-quora-health, queue-filter-channel-quora, queue-empty-state-filtered, queue-filter-status-paused.

## Run 24 (refs #28)

Issue: #28, left open. Steering at 14:23 Lima added the grouped channel menu and the AI first draft.

### Done

- daily.dev preview: drafts render as the daily.dev grid post card, measured from the official dailydotdev/apps source (radius 16px, border 1px #A8B3CE at 20%, background #1E2229, title 20px/26px, cover 160px radius 12px).
- Onboarding health: Quora route column says "Manual copy" and the status says "Copy-ready handoff". Other rows checked: no other row says "No route yet".
- Composer: Cmd+K shortcuts list grouped into Global, Composer and Quick Jump. Mobile drafts list reuses the "No drafts yet" empty state.
- Sources: generic RSS/JSON feed source (RSS, Atom, JSON Feed), visible in /sources and onboarding step 1. Manual check used https://blog.github.com/feed/ and created a draft.
- Games: /channels lists 7 game publishing proposals marked "Proposal", linked from onboarding.
- Channel menu: "+ more channels" shows 52 channels with brand icons in 10 groups, with search. The native select stays hidden for existing tests.
- AI first draft: sparkle button per post opens a popover with topic, angle, links, tone, audience, CTA, saved configs, Generate, Iterate and Expand.
- AI providers: Vercel AI Gateway, OpenAI-compatible and Anthropic read from local env on the server. Without a key, the local deterministic adapter is labeled. Onboarding AI subscriptions shows status and Test.

### Gates on b3fd16b

- typecheck, lint, build, test:ui-smoke, test:e2e-journey: exit 0
- test:dry-run: exit 0, 30/30 passed, AI check ran on the mock provider

### Known gaps

- No real AI generation: AI_GATEWAY_API_KEY is not set on the Mac that serves localhost:3000.
- daily.dev source avatar and action sizes are approximate.
- localhost:3000 binds [::]:3000, which answers IPv4 and IPv6 on all interfaces, not only loopback.

## Run 25 (refs #29)

- Security: localhost:3000 is served by scripts/loopback-dev.mjs (npm run dev:loopback). It runs vinext on 127.0.0.1:3100 and listens only on 127.0.0.1:3000 and [::1]:3000. 127.0.0.1, localhost and [::1] return 200. 192.168.0.20 and 100.95.10.22 are unreachable.
- Per-mode composer: Music, Stream and Product launch open their fields as a mode panel (border 1px, radius 12px, padding 12px, 3 columns). Added music track, platform links and cover URL; stream thumbnail URL; launch links. Each panel shows a Cover, Thumbnail or Media gallery slot with the attached media count. Social post keeps the standard layout.
- Previews: added a YouTube community post clone and a Product Hunt feed row. X, Threads, LinkedIn, Bluesky, Instagram, Reddit and daily.dev already render platform-style posts. Approximate values are in RUN25-PREVIEW-NOTES.md.
- Gates: typecheck, lint, build, test:ui-smoke, test:e2e-journey exit 0; test:dry-run 30/30.
