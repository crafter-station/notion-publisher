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
