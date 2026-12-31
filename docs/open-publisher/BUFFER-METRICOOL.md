# Buffer and Metricool providers

Open Publisher adapters for Buffer (GraphQL) and Metricool (REST). Checked **2026-12-31**. Tests mock HTTP only and never call real accounts.

Registration (client-safe, same `id` replaces the built-in preview): `registerProviderAdapter` from `publisher-web/lib/orchestration`, called in `publisher-web/lib/buffer-metricool-orchestration.ts`. Live HTTP stays in `lib/server/buffer-adapter.ts` and `metricool-adapter.ts` (publish, schedule, status). See `docs/open-publisher/PROVIDERS.md`.

## Multi-account

Each workspace can attach several API tokens of the same provider.

| Provider | First account | Further accounts | Optional pin |
| --- | --- | --- | --- |
| Buffer | `BUFFER_API_KEY` | `BUFFER_API_KEY_2`, `_3`, or `_LABEL` | `BUFFER_X_ID`, `BUFFER_INSTAGRAM_ID`, … |
| Metricool | `METRICOOL_API_TOKEN` + `METRICOOL_USER_ID` | `METRICOOL_API_TOKEN_2` + `METRICOOL_USER_ID_2` | `METRICOOL_BLOG_ID`, `METRICOOL_X_ID=1:twitter` |

Discovery lists every connected social profile on that token. Those profiles become channels automatically. When more than one profile matches a channel, set the pin env var (or pick the account on the brand).

Media for both APIs must be **public HTTPS URLs** (`channelSettings.media_public_urls`). Private R2 library files cannot be uploaded.

Scheduling: Open Publisher sends immediately and passes `scheduledAt` so Buffer/Metricool hold the post. There is no local due-queue for these two.

## Buffer

- **API:** GraphQL `POST https://api.buffer.com` with `Authorization: Bearer`. Not the legacy `api.bufferapp.com` REST API.
- **Key:** [publish.buffer.com/settings/api](https://publish.buffer.com/settings/api) (per organization).
- **Sources (2026-12-31):**
  - https://developers.buffer.com/guides/getting-started.html
  - https://developers.buffer.com/guides/introduction.html
  - https://developers.buffer.com/guides/data-model.html
  - https://developers.buffer.com/guides/posts-and-scheduling.html
  - https://developers.buffer.com/examples/create-text-post.html
  - https://developers.buffer.com/examples/create-scheduled-post.html
  - https://developers.buffer.com/examples/create-image-post.html
  - https://developers.buffer.com/guides/character-limits.html
- **Discovery:** `account.organizations` then `channels(organizationId)`.
- **Publish now:** `createPost` `mode: shareNow`.
- **Schedule:** `mode: customScheduled` + `dueAt`.
- **Status:** query `post(input: { id })`. **No publishing webhooks** in the public schema.
- **Plan:** `OrganizationLimits.scheduledPosts` is per connected channel. Free = 10 scheduled posts / channel.
- **Notification-only:** Instagram personal (`type: profile`) and Facebook Groups (`type: group`) use `schedulingType: notification`.

### Buffer channels

Facebook, Instagram, TikTok, LinkedIn, Threads, Bluesky, YouTube, Pinterest, Google Business Profile, Mastodon, X, Substack (Substack format unverified: notes vs articles).

## Metricool

- **API:** REST `https://app.metricool.com/api` with `X-Mc-Auth` + `userId` (+ `blogId`).
- **Sources (2026-12-31):**
  - https://help.metricool.com/en/article/how-to-use-the-api-1dsj5wh (help updated 2026-11-20)
  - https://help.metricool.com/api-limitations-per-social-network-n7zlr
  - https://app.metricool.com/api/swagger.json
- **Discovery:** `GET /v2/settings/brands` → `networksData.*Data`. Account id is `{blogId}:{network}`.
- **Publish / schedule:** `POST /v2/scheduler/posts`. `publicationDate` must be a **future** local datetime + timezone. Immediate posts are sent ~90s ahead in UTC.
- **Instagram / TikTok:** `autoPublish: true` for unattended posting; otherwise Metricool notifies the phone. TikTok may stay `AWAITING_CONFIRMATION`.
- **Status:** `GET /v2/scheduler/posts/{id}` (`PENDING`, `PUBLISHING`, `PUBLISHED`, `ERROR`, `AWAITING_CONFIRMATION`). **No outbound publishing webhooks** (inbound TikTok/Stripe/Apple only).
- **Plan:** API is **Advanced and Custom only**. Free/Starter return `FREE_PLAN`. Per-network posting limits: https://help.metricool.com/api-limitations-per-social-network-n7zlr

### Metricool channels

Facebook, Instagram, X (`twitter`), LinkedIn, TikTok, Pinterest, YouTube, Google Business Profile (`gmb`), Threads, Bluesky.

## Tests

- `publisher-web/scripts/check-buffer-metricool-adapters.mjs`: mocked GraphQL/REST client, zero network.
- `publisher-web/scripts/check-delivery.mjs`: Buffer/Metricool publish through the delivery stack with `OPEN_PUBLISHER_PROVIDER_MOCK=1`.
- `publisher-web/scripts/check-buffer-metricool-e2e.mjs`: publications API + Playwright screenshots, mocked HTTP only.
