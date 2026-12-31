# Per-channel format matrix

Run 29, extended in runs 30 and 31. Data file: `publisher-web/lib/formats.ts`. Sources checked on 30 December 2026. A limit without an official source on that date is marked `no hallado`. Nothing here is invented.

| Channel | Format | Required | Chars | Media | Duration | Source |
| --- | --- | --- | --- | --- | --- | --- |
| X | Post | text or media | 280 | no hallado | | [X counting characters](https://docs.x.com/fundamentals/counting-characters) |
| X | Thread | 2 or more posts | 280 per post | no hallado | | [X counting characters](https://docs.x.com/fundamentals/counting-characters) |
| X | Long post | text | 25,000 | | | [X Help Center, archived copy](https://web.archive.org/web/2026/https://help.x.com/en/using-x/types-of-posts) (live page refused access) |
| X | Article | title, body | no hallado | | | no hallado |
| YouTube | Long video | video, title | title 100, description 5,000, tags 500 total | | no hallado | [YouTube Data API videos](https://developers.google.com/youtube/v3/docs/videos) |
| YouTube | Short | vertical or square video, title | | | up to 3 minutes | [YouTube Help](https://support.google.com/youtube/answer/15424877) |
| YouTube | Community post | text or media | no hallado | | | no hallado |
| YouTube | Live | title | title 100, description 5,000 | | no hallado | [YouTube LiveBroadcasts](https://developers.google.com/youtube/v3/live/docs/liveBroadcasts) |
| Instagram | Feed post | image or video | no hallado | | | no hallado |
| Instagram | Carousel | 2 or more images or videos | no hallado | up to 20 items | | [Instagram content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing) |
| Instagram | Reel | video | no hallado | | no hallado | no hallado |
| Instagram | Story | image or video | | | no hallado | no hallado |
| TikTok | Video | video | 2,200 (caption, UTF-16 runes) | | no hallado | [TikTok Direct Post](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post) |
| TikTok | Photo post | 1 or more images | title 90, description 4,000 (UTF-16 runes) | up to 35 image URLs | | [TikTok Photo Post](https://developers.tiktok.com/doc/content-posting-api-reference-photo-post) |
| LinkedIn | Post | text or media | 3,000 | no hallado | | [LinkedIn Help](https://www.linkedin.com/help/linkedin/answer/a528176) |
| LinkedIn | Document | document file, title | no hallado | | | no hallado |
| LinkedIn | Article | title, body | no hallado | | | no hallado |
| Bluesky | Post | text or embed | 300 graphemes | up to 4 images | | [post lexicon](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/feed/post.json), [images lexicon](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/embed/images.json) |
| Bluesky | Thread | 2 or more posts | 300 graphemes per post | | | [post lexicon](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/feed/post.json) |
| Threads | Post | text or media | 500 | carousel up to 20 images or videos | | [Threads posts](https://developers.facebook.com/docs/threads/posts) |
| Mastodon | Post | text or media | 500 by default (admins can change it) | up to 4 images | | [Mastodon posting](https://docs.joinmastodon.org/user/posting/) |
| Facebook | Page post | text or media | no hallado | no hallado | | no hallado |
| Reddit | Post | title, subreddit | no hallado | | | no hallado (composer shows 40,000, not confirmed) |
| dev.to | Article | title, body_markdown | no hallado | | | [Forem API](https://developers.forem.com/api/v1) (fields and up to 4 tags; no character limit found) |
| daily.dev | Squad post | text or link | no hallado | | | no hallado |
| Pinterest | Pin | image or video, board | title 100, description 800, alt text 500 | | | [Pinterest API pins create](https://developers.pinterest.com/docs/api/v5/pins-create) |

| Substack | Post | no hallado | no hallado | | | no hallado |
| Substack | Note | no hallado | no hallado | | | no hallado |
| Google Business Profile | Post | no hallado | no hallado | | | no hallado |
| Telegram | Post | no hallado | 4,096 | | | [Telegram Bot API](https://core.telegram.org/bots/api#sendmessage) |
| WhatsApp | Post | no hallado | 4,096 | | | [WhatsApp text messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/text-messages) |
| WordPress | Post | no hallado | no hallado | | | no hallado |
| Ghost | Post | no hallado | no hallado | | | no hallado |
| Hashnode | Article | no hallado | no hallado | | | no hallado |
| Blogger | Post | no hallado | no hallado | | | no hallado |
| Email | Post | no hallado | no hallado | | | no hallado |
| Medium | Story | no hallado | no hallado | | | no hallado |
| Discord | Post | no hallado | 2,000 | | | [Discord message API](https://docs.discord.com/developers/resources/message) |
| Slack | Post | no hallado | 40,000 (longer messages truncated; 4,000 recommended) | | | [Slack chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage/) |
| Twitch | Live | no hallado | no hallado | | | no hallado |
| Luma Event Page | Post | no hallado | no hallado | | | no hallado |
| Eventbrite | Post | no hallado | no hallado | | | no hallado |
| Gumroad Storefront | Product | no hallado | no hallado | | | no hallado |
| GitHub Releases | Post | no hallado | no hallado | | | no hallado |
| Skool | Post | no hallado | no hallado | | | no hallado |
| Spotify | Music release | no hallado | no hallado | | | no hallado |
| Apple Music | Music release | no hallado | no hallado | | | no hallado |
| YouTube Music | Music release | no hallado | no hallado | | | no hallado |
| Amazon Music | Music release | no hallado | no hallado | | | no hallado |
| Tidal | Music release | no hallado | no hallado | | | no hallado |
| Deezer | Music release | no hallado | no hallado | | | no hallado |
| Pandora | Music release | no hallado | no hallado | | | no hallado |
| Tumblr | Post | no hallado | no hallado | | | no hallado |
| VK | Post | no hallado | no hallado | | | no hallado |
| MeWe | Post | no hallado | no hallado | | | no hallado |
| Lemmy | Post | no hallado | no hallado | | | no hallado |
| Whop | Product | no hallado | no hallado | | | no hallado |
| Farcaster | Post | no hallado | no hallado (protocol: 1,024 UTF-8 bytes) | | | [Farcaster protocol specification](https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md) |
| Nostr | Post | no hallado | no hallado | | | no hallado |
| Kick | Live | no hallado | no hallado | | | no hallado |
| Dribbble | Post | no hallado | no hallado | | | no hallado |
| Listmonk | Post | no hallado | no hallado | | | no hallado |
| Product Hunt | Launch | no hallado | no hallado | | | no hallado |
| Quora | Post | no hallado | no hallado | | | no hallado |
| Hacker News | Submission | no hallado | no hallado | | | no hallado |
| Lemon Squeezy | Post | no hallado | no hallado | | | no hallado |
| itch.io | Post | no hallado | no hallado | | | no hallado |
| Steam | Post | no hallado | no hallado | | | no hallado |
| Indie Hackers | Post | no hallado | no hallado | | | no hallado |
| Kit | Post | no hallado | no hallado | | | no hallado |
| beehiiv | Post | no hallado | no hallado | | | no hallado |

## Composer

The composer already derives its extra write fields (title, description, tags, thumbnail) from the selected channel and format through `derivedFields` in `publisher-web/lib/destination-formats.ts`, and the destination row shows the format selector and its character limit.

## Coverage

Run 31 added the remaining channels in publisher-web/lib/channels.ts, so every catalog channel is now in the matrix. For newly added channels, required fields are marked no hallado because the sources checked for their limits did not establish which fields the platform requires. The format names follow the composer where it defines them.

## Remaining unsourced limits from run 31

Checked on 2026-12-30: Facebook post text, Reddit title and body, daily.dev post, dev.to title and body, and YouTube community post remain no hallado. The Forem implementation limits body size in bytes, but the Forem API reference does not state a character limit.

## In-app page

The read-only /formats page shows this matrix, with source links and check dates for each limit. Search and filter by channel or category. Open it from the composer Destinations panel, Connectors > Channels, /channels, or Cmd+K (Channel formats).
