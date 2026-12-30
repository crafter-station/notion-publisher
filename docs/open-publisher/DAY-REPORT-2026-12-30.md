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
