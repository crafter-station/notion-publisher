# Run 28: provider accounts, brands, social routes, native events and games stubs

Updated 2026-12-30 (America/Lima). Everything here is dry-run only (`liveAllowed: false`). Only environment variable names are stored or shown, never values.

## Layers

Sources (Notion, RSS/JSON feeds) -> Brands -> Providers and provider accounts (instances) -> Channels.

## Provider accounts (multi-instance)

- A workspace can connect N accounts of the same provider. Each account has a label, an env var name (for example `ZERNIO_API_KEY_2`) and its own channels.
- API: `GET/POST /api/v1/provider-instances`, `PATCH/DELETE /api/v1/provider-instances/:id`. The list returns the aggregated channel map.
- Health per account: `configured` or `missing_env`, based on whether the named env var is set.
- UI: Connectors and Onboarding show Provider accounts with Add another account, Rename, Channels and Remove.
- CLI: `publisher accounts list|add|rename|remove|map`.

## Brands

- A brand has a name, handle, logo, timezone and a per-network mapping to one provider account.
- Drafts require a brand before resolution. `PUT /api/v1/drafts/:id/brand` sets it.
- Resolution: draft -> brand -> network -> provider account -> provider. `POST /api/v1/brands/resolve` records each resolved provider, account and env var name in `publication_resolutions`.
- Guard: an account owned by or mapped to another brand cannot be mapped, and resolution never returns another brand's account.
- Seeded brands:
  - DistilledBrew: Typefully account "DistilledBrew" (`TYPEFULLY_API_KEY_DISTILLEDBREW`) for X, Threads, Bluesky and Mastodon; Postly for LinkedIn, TikTok, YouTube and Instagram; Postiz only for Lemmy; daily.dev with the note "daily.dev squad: Crafter Station".
  - TheVeller: Typefully for X, Threads, Bluesky and Mastodon; Postly for LinkedIn, TikTok, YouTube, Instagram and Facebook.
- Destination rows and previews show routes such as "via Typefully · DistilledBrew".
- CLI: `publisher brands list|create|set-draft|resolve`.

## Social provider routes

Postly and Typefully stay the base providers. Added as dry-run routes:

| Provider | Request shape | Source (checked 2026-12-30) |
| --- | --- | --- |
| Upload-Post | `POST https://api.upload-post.com/api/upload_text`, `Authorization: Apikey`, body `user`, `platform[]`, `title` | https://docs.upload-post.com/api/upload-text |
| Zernio (ex Late) | `POST /v2/posts`, body `content`, `isDraft`, `platforms[{platform, accountId}]` | https://docs.zernio.com/quickstart.mdx |
| Buffer | GraphQL `createPost` (`shareNow` / `customScheduled`) at https://api.buffer.com | https://developers.buffer.com/examples/create-text-post.html (checked 2026-12-31). Live adapter in `lib/server/buffer-adapter.ts`. |
| Metricool | REST `POST /v2/scheduler/posts` with `X-Mc-Auth` | https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh (checked 2026-12-31). Live adapter in `lib/server/metricool-adapter.ts`. Advanced/Custom only. |

Dry-run payloads: `POST /api/v1/provider-payloads` with `{ provider, text, channels }`. Onboarding shows Buffer and Metricool as publishing connectors. Upload-Post and Zernio remain preview adapters. See `docs/open-publisher/BUFFER-METRICOOL.md`.

## Native events provider

Open Publisher is the events provider. `/events` takes title, description, start, end, timezone, venue, online URL, cover and tickets, and fans out to Luma, Eventbrite (API v3) and Meetup (GraphQL `createEvent`) as native dry-run requests, plus Partiful as copy-ready manual handoff. API: `POST /api/v1/events/fanout`. Event times are interpreted in the selected event timezone. The API rejects missing times, invalid timezones and events that end before they start. Luma requests use POST /v1/events/create (https://docs.luma.com/reference/post_v1-events-create, checked 2026-12-31). If a repeated local time occurs when daylight saving time ends, the earlier occurrence is used.

## Games provider stubs

`/channels` lists Gameshipper (Steam, itch.io, GitHub Releases), GamePush (web portals) and Deskifier (Epic Games Store, Steam and itch.io backup). Steam and itch.io route through Gameshipper / Deskifier.
