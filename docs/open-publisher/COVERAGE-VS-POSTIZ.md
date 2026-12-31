# Channel coverage vs Postiz

Checked on 2026-12-30 (America/Lima).

## Postiz count

- Source: `gitroomhq/postiz-app`, directory `libraries/nestjs-libraries/src/integrations/social`, https://github.com/gitroomhq/postiz-app/tree/main/libraries/nestjs-libraries/src/integrations/social
- Last commit touching that directory: ac644b1355, 2026-12-30 03:03 Lima (08:03 UTC).
- 36 `*.provider.ts` files.
- 32 distinct platforms. The extra files are variants: `instagram.standalone`, `linkedin.page`, `mastodon.custom`, `tiktok.business`.
- Postiz docs ("Posting rules by platform", https://docs.postiz.com/general/platforms/overview, accessed 2026-12-30) say "34 platforms" and list 35 rows: the 32 platforms plus LinkedIn Page, Instagram Standalone and TikTok Business.

## Open Publisher count

- 66 destinations in `publisher-web/lib/channels.ts`. `scripts/check-channel-catalog.mjs` asserts 66 (Snapchat via Zernio; catalog curation 2026-12-31).

## Run 27 checklist (destinations Ignacio listed, checked 2026-12-30)

Layers: sources are only Notion and RSS/JSON feeds. Providers are publishing routes. Channels are destinations. See LAYERS.md.

| Listed | In catalog as channel | Note |
| --- | --- | --- |
| Whop | yes | Official Whop app icon from https://whop.com/apple-icon.png (checked 2026-12-30) |
| Skool | yes | Skool is the channel. MySkool is a provider that routes to Skool, not a channel and not a source |
| Gumroad | yes (Gumroad Storefront) | |
| Lemon Squeezy | yes, added in run 27 | simple-icons logo, copy-ready handoff |
| Product Hunt | yes | |
| itch.io | yes, added in run 27 | simple-icons logo, copy-ready handoff |
| Steam | yes, added in run 27 | simple-icons logo, copy-ready handoff |
| Kick, Twitch | yes | |
| YouTube (long, Shorts, community, Live) | yes | Formats of the YouTube destination |
| TikTok (+Live), Instagram (+Reels, Stories, Live), Facebook (+Live), X (+long, Article, Live), LinkedIn (+Live, newsletter) | yes | Formats of each destination, not separate channels |
| Threads, Bluesky, Mastodon, Reddit, daily.dev, Quora, dev.to, Hashnode, Medium, Substack, Ghost | yes | |
| Luma, Eventbrite, Hacker News, Discord, Telegram, WhatsApp | yes | |
| Restream | no, by design | Restream is a provider (multistream route to live channels), so it is not a channel. It was briefly added as a Live channel in run 27 and removed after the 16:22 layer correction |
| Spotify and music platforms | yes | Spotify, Apple Music, YouTube Music, Amazon Music, Tidal, Deezer, Pandora |
| Pinterest, Lemmy, Farcaster, Nostr | yes | |
| Kit (ConvertKit) | yes, added in run 27 | Official favicon from https://app.kit.com/favicon.ico (checked 2026-12-30). simple-icons `siKit` is kit.co, a different brand |
| beehiiv | yes, added in run 27 | Official favicon from beehiiv.com (checked 2026-12-30) |
| Indie Hackers | yes, added in run 27 | simple-icons logo, copy-ready handoff |

- Missing before run 27: Lemon Squeezy, itch.io, Steam, Indie Hackers, Kit, beehiiv.
- Added in run 27: those 6. Total went from 52 to 58.
- Miro is not a source or a channel and is not added.

## Channel by channel

| Channel | Open Publisher | Postiz | Status |
| --- | --- | --- | --- |
| X | yes | yes | both |
| LinkedIn (profile and Page) | yes | yes | both |
| Instagram (incl. Standalone) | yes | yes | both |
| Facebook | yes | yes | both |
| Threads | yes | yes | both |
| Bluesky | yes | yes | both |
| Mastodon | yes | yes | both |
| TikTok (incl. Business) | yes | yes | both |
| YouTube | yes | yes | both |
| Google Business Profile | yes | yes | both |
| Pinterest | yes | yes | both |
| Dribbble | yes | yes | both |
| Discord | yes | yes | both |
| Slack | yes | yes | both |
| Kick | yes | yes | both |
| Twitch | yes | yes | both |
| Lemmy | yes | yes | both |
| Farcaster | yes | yes | both |
| Telegram | yes | yes | both |
| Nostr | yes | yes | both |
| VK | yes | yes | both |
| Medium | yes | yes | both |
| Dev.to | yes | yes | both |
| Hashnode | yes | yes | both |
| WordPress | yes | yes | both |
| Listmonk | yes | yes | both |
| Moltbook | yes | yes | both |
| Whop | yes | yes | both |
| Skool | yes | yes | both |
| MeWe | yes | yes | both |
| Tumblr | yes | yes | both |
| Reddit | yes | yes | both |
| Substack | yes | no | we have |
| Ghost | yes | no | we have |
| Blogger | yes | no | we have |
| Email | yes | no | we have |
| WhatsApp | yes | no | we have |
| Luma Event Page | yes | no | we have |
| Eventbrite | yes | no | we have |
| Gumroad Storefront | yes | no | we have |
| GitHub Releases | yes | no | we have |
| Spotify | yes | no | we have |
| Apple Music | yes | no | we have |
| YouTube Music | yes | no | we have |
| Amazon Music | yes | no | we have |
| Tidal | yes | no | we have |
| Deezer | yes | no | we have |
| Pandora | yes | no | we have |
| Product Hunt | yes | no | we have |
| daily.dev | yes | no | we have |
| Quora | yes | no | we have |
| Hacker News | yes | no | we have |

## Gaps

- Channels Postiz has and we do not: none. All 32 Postiz platforms are in our catalog.
- Channels only we have: 26 (20 before run 27 plus 6 added in run 27).
- Run 27 added 6 channels that Postiz does not list (see the checklist above).
- Caveat: catalog presence is not the same as live publishing. Several of our channels are manual or copy-ready handoffs, and publishing stays dry-run.
