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
