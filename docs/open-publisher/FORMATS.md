# Per-channel format matrix

Run 29, extended in runs 30, 31, 33, 34 and 35. Data file: `publisher-web/lib/formats.ts`. Sources checked on 30 December 2026. A limit without an official source on that date is marked `no hallado`. Nothing here is invented.

| Channel | Format | Required | Chars | Media | Duration | Source |
| --- | --- | --- | --- | --- | --- | --- |
| X | Post | text or media | 280 | Up to 20 photos, 1 animated GIF or 1 video | Video 0.5 seconds to 20 minutes; up to 6 hours with Premium | [X counting characters](https://docs.x.com/fundamentals/counting-characters), [additional source](https://docs.x.com/x-api/media/quickstart/best-practices) |
| X | Thread | 2 or more posts | 280 per post | Up to 20 photos, 1 animated GIF or 1 video per post | Video 0.5 seconds to 20 minutes; up to 6 hours with Premium | [X counting characters](https://docs.x.com/fundamentals/counting-characters), [additional source](https://docs.x.com/x-api/media/quickstart/best-practices) |
| X | Long post | text | 25,000 (archived official) | Up to 20 photos, 1 animated GIF or 1 video | Video 0.5 seconds to 20 minutes; up to 6 hours with Premium | [X Help Center, archived official](https://web.archive.org/web/2026/https://help.x.com/en/using-x/types-of-posts) (live page refused access), [additional source](https://docs.x.com/x-api/media/quickstart/best-practices) **Archived official:** no current X source was found on 2026-12-30; may no longer be current. |
| X | Article | title, body | no hallado | | | no hallado |
| YouTube | Long video | video, title | title 100, description 5,000, tags 500 total | Video file up to 256 GB | Up to 15 minutes by default; verified accounts up to 12 hours | [YouTube Data API videos](https://developers.google.com/youtube/v3/docs/videos), [additional source](https://support.google.com/youtube/answer/71673?hl=en) |
| YouTube | Short | vertical or square video, title | title 100 |  | up to 3 minutes | [YouTube Help](https://support.google.com/youtube/answer/15424877), [YouTube Help on Shorts](https://support.google.com/youtube/answer/10059070?hl=en) |
| YouTube | Community post | text or media | no hallado | Up to 10 images, 16 MB each | | [official source](https://support.google.com/youtube/answer/7124474?hl=en) |
| YouTube | Live | title | title 100, description 5,000 | | no hallado | [YouTube LiveBroadcasts](https://developers.google.com/youtube/v3/live/docs/liveBroadcasts) |
| Instagram | Feed post | image or video | 2,200 (caption) | Image file size up to 8 MB | | [official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| Instagram | Carousel | 2 or more images or videos | 2,200 (caption) | up to 20 items | | [Instagram content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing), [additional source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| Instagram | Reel | video | 2,200 (caption) | Video up to 300 MB | 3 seconds to 15 minutes | [official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| Instagram | Story | image or video | | Image up to 8 MB; video up to 100 MB | Video 3 to 60 seconds | [official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| TikTok | Video | video | 2,200 (caption, UTF-16 runes) | Video file up to 4 GB | Up to 10 minutes; all creators can post 3 minutes, some 5 or 10 | [TikTok Direct Post](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post), [additional source](https://developers.tiktok.com/docs/en/content-posting-api-media-requirements) |
| TikTok | Photo post | 1 or more images | title 90, description 4,000 (UTF-16 runes) | Up to 35 photos; WebP or JPEG; up to 20 MB per photo; picture size up to 1080p; transfer by PULL_FROM_URL from a verified domain or URL prefix | | [TikTok Photo Post](https://developers.tiktok.com/doc/content-posting-api-reference-photo-post), [TikTok media requirements](https://developers.tiktok.com/docs/en/content-posting-api-media-requirements) |
| LinkedIn | Post | text or media | 3,000 | Up to 20 photos | Video 3 seconds to 30 minutes | [LinkedIn Help](https://www.linkedin.com/help/linkedin/answer/a528176), [additional source](https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en), [additional source](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api) |
| LinkedIn | Document | document file, title | 3,000 (post text) | Document file, up to 100 MB and 300 pages | | [official source](https://www.linkedin.com/help/linkedin/answer/a518909), [LinkedIn Help](https://www.linkedin.com/help/linkedin/answer/a528176) |
| LinkedIn | Article | title, body | 125,000 |  |  | [LinkedIn Help](https://www.linkedin.com/help/linkedin/answer/a522483) |
| Bluesky | Post | text or embed | 300 graphemes | up to 4 images | Video up to 10 minutes | [post lexicon](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/feed/post.json), [images lexicon](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/embed/images.json), [additional source](https://github.com/bluesky-social/social-app/blob/main/src/lib/constants.ts) |
| Bluesky | Thread | 2 or more posts | 300 graphemes per post | Up to 4 images per post | Video up to 10 minutes | [post lexicon](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/feed/post.json), [additional source](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/embed/images.json), [additional source](https://github.com/bluesky-social/social-app/blob/main/src/lib/constants.ts) |
| Threads | Post | text or media | 500 | Carousel up to 20 images, videos or a mix; video up to 1 GB | Video up to 300 seconds (5 minutes) | [Threads posts](https://developers.facebook.com/docs/threads/posts), [additional source](https://developers.facebook.com/documentation/threads/posts) |
| Mastodon | Post | text or media | 500 by default (admins can change it) | up to 4 images | | [Mastodon posting](https://docs.joinmastodon.org/user/posting/) |
| Facebook | Page post | text or media | no hallado | Photo file up to 10 MB (Page Photos API) |  | [Graph API Page Photos](https://developers.facebook.com/docs/graph-api/reference/page/photos/) |
| Reddit | Post | title, subreddit | title 300, body 40,000, Premium body 80,000 |  |  | [Reddit Help](https://support.reddithelp.com/hc/en-us/articles/360043034412-What-is-a-Reddit-Premium-subscription), [Reddit API](https://www.reddit.com/dev/api#POST_api_submit) |
| dev.to | Article | title, body_markdown | title 128 (excluding whitespace), body 800 KB (bytes) |  |  | [Forem API](https://developers.forem.com/api/v1) (fields and up to 4 tags; no character limit found), [additional source](https://github.com/forem/forem/blob/main/app/models/article.rb) |
| daily.dev | Squad post | text or link | title 250, body 20,000, link commentary 250 | | | [official source](https://api.daily.dev/public/v1/docs/json) |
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

## Individual limit sources from run 33

Checked on 2026-12-30.

- X / Post / media: Up to 20 photos, 1 animated GIF or 1 video ([official source](https://docs.x.com/x-api/media/quickstart/best-practices))
- X / Post / duration: Video 0.5 seconds to 20 minutes; up to 6 hours with Premium ([official source](https://docs.x.com/x-api/media/quickstart/best-practices))
- X / Thread / media: Up to 20 photos, 1 animated GIF or 1 video per post ([official source](https://docs.x.com/x-api/media/quickstart/best-practices))
- X / Thread / duration: Video 0.5 seconds to 20 minutes; up to 6 hours with Premium ([official source](https://docs.x.com/x-api/media/quickstart/best-practices))
- X / Long post / media: Up to 20 photos, 1 animated GIF or 1 video ([official source](https://docs.x.com/x-api/media/quickstart/best-practices))
- X / Long post / duration: Video 0.5 seconds to 20 minutes; up to 6 hours with Premium ([official source](https://docs.x.com/x-api/media/quickstart/best-practices))
- YouTube / Long video / media: Video file up to 256 GB ([official source](https://support.google.com/youtube/answer/71673?hl=en))
- YouTube / Long video / duration: Up to 15 minutes by default; verified accounts up to 12 hours ([official source](https://support.google.com/youtube/answer/71673?hl=en))
- YouTube / Community post / media: Up to 10 images, 16 MB each ([official source](https://support.google.com/youtube/answer/7124474?hl=en))
- Instagram / Feed post / chars: 2,200 (caption) ([official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media))
- Instagram / Feed post / media: Image file size up to 8 MB ([official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media))
- Instagram / Carousel / chars: 2,200 (caption) ([official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media))
- Instagram / Reel / chars: 2,200 (caption) ([official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media))
- Instagram / Reel / media: Video up to 300 MB ([official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media))
- Instagram / Reel / duration: 3 seconds to 15 minutes ([official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media))
- Instagram / Story / media: Image up to 8 MB; video up to 100 MB ([official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media))
- Instagram / Story / duration: Video 3 to 60 seconds ([official source](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media))
- TikTok / Video / media: Video file up to 4 GB ([official source](https://developers.tiktok.com/docs/en/content-posting-api-media-requirements))
- TikTok / Video / duration: Up to 10 minutes; all creators can post 3 minutes, some 5 or 10 ([official source](https://developers.tiktok.com/docs/en/content-posting-api-media-requirements))
- LinkedIn / Post / media: Up to 20 photos ([official source](https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en))
- LinkedIn / Post / duration: Video 3 seconds to 30 minutes ([official source](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api))
- LinkedIn / Document / media: Document file, up to 100 MB and 300 pages ([official source](https://www.linkedin.com/help/linkedin/answer/a518909))
- Bluesky / Post / duration: Video up to 10 minutes ([official source](https://github.com/bluesky-social/social-app/blob/main/src/lib/constants.ts))
- Bluesky / Thread / media: Up to 4 images per post ([official source](https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/embed/images.json))
- Bluesky / Thread / duration: Video up to 10 minutes ([official source](https://github.com/bluesky-social/social-app/blob/main/src/lib/constants.ts))
- Threads / Post / media: Carousel up to 20 images, videos or a mix; video up to 1 GB ([official source](https://developers.facebook.com/documentation/threads/posts))
- Threads / Post / duration: Video up to 300 seconds (5 minutes) ([official source](https://developers.facebook.com/documentation/threads/posts))
- Reddit / Post / chars: 40,000 (body) ([official source](https://support.reddithelp.com/hc/en-us/articles/360043034412-What-is-a-Reddit-Premium-subscription))
- Reddit / Post / note: Body: 40,000 characters for non-Premium users, 80,000 for Reddit Premium. Title: up to 300 characters according to the current Reddit API. ([official source](https://www.reddit.com/dev/api#POST_api_submit))
- dev.to / Article / chars: 800 KB (body bytes) ([official source](https://github.com/forem/forem/blob/main/app/models/article.rb))
- daily.dev / Squad post / chars: 20,000 (body) ([official source](https://api.daily.dev/public/v1/docs/json))

## Remaining unsourced limits from run 33, rechecked in run 34

Checked on 2026-12-30. These values remain no hallado.

- X / Article / chars: searched: https://help.x.com/en/using-x/articles, https://docs.x.com/x-api/articles/create-draft-article, https://docs.x.com/x-api/articles/introduction
- X / Article / media: searched: https://docs.x.com/x-api/media/quickstart/best-practices, https://docs.x.com/x-api/articles/create-draft-article, https://docs.x.com/x-api/articles/introduction
- X / Article / duration: searched: https://docs.x.com/x-api/media/quickstart/best-practices, https://docs.x.com/x-api/articles/create-draft-article, https://docs.x.com/x-api/articles/introduction
- YouTube / Short / media: searched: https://support.google.com/youtube/answer/71673?hl=en, https://support.google.com/youtube/answer/7124474?hl=en, https://support.google.com/youtube/answer/2907883?hl=en, https://support.google.com/youtube/answer/10059070?hl=en, https://support.google.com/youtube/answer/12779649?hl=en, https://support.google.com/youtube/answer/1722171?hl=en
- YouTube / Community post / chars: searched: https://support.google.com/youtube/answer/7124474?hl=en
- YouTube / Community post / duration: searched: https://support.google.com/youtube/answer/71673?hl=en, https://support.google.com/youtube/answer/7124474?hl=en, https://support.google.com/youtube/answer/2907883?hl=en
- YouTube / Live / duration: searched: https://support.google.com/youtube/answer/2907883?hl=en, https://developers.google.com/youtube/v3/live/docs/liveBroadcasts
- YouTube / Live / media: searched: https://support.google.com/youtube/answer/71673?hl=en, https://support.google.com/youtube/answer/7124474?hl=en, https://support.google.com/youtube/answer/2907883?hl=en
- Instagram / Feed post / duration: searched: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media, https://developers.facebook.com/docs/instagram-platform/content-publishing, https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-container/
- Instagram / Carousel / duration: searched: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media, https://developers.facebook.com/docs/instagram-platform/content-publishing, https://help.instagram.com/269314186824048
- Instagram / Story / chars: searched: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media, https://developers.facebook.com/docs/instagram-platform/content-publishing
- TikTok / Photo post / duration: searched: https://developers.tiktok.com/docs/en/content-posting-api-media-requirements, https://developers.tiktok.com/doc/content-posting-api-reference-photo-post
- LinkedIn / Document / duration: searched: https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en, https://www.linkedin.com/help/linkedin/answer/a518909, https://www.linkedin.com/help/linkedin/answer/a528176
- LinkedIn / Article / media: searched: https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en, https://www.linkedin.com/help/linkedin/answer/a518909, https://www.linkedin.com/help/linkedin/answer/a528176
- LinkedIn / Article / duration: searched: https://www.linkedin.com/help/linkedin/answer/a527229/share-photos-or-videos?lang=en, https://www.linkedin.com/help/linkedin/answer/a518909, https://www.linkedin.com/help/linkedin/answer/a528176
- Facebook / Page post / chars: searched: https://developers.facebook.com/documentation/pages-api/posts, https://www.facebook.com/business/help/1231615505304698, https://developers.facebook.com/docs/graph-api/reference/page/feed/, https://www.facebook.com/business/help/942827662903020, https://www.facebook.com/help/196388487708234, https://www.facebook.com/help/175534758557103
- Facebook / Page post / duration: searched: https://developers.facebook.com/documentation/pages-api/posts, https://www.facebook.com/business/help/1231615505304698, https://developers.facebook.com/docs/graph-api/reference/page/videos/, https://developers.facebook.com/docs/graph-api/reference/video/, https://developers.facebook.com/docs/video-api/overview/


## Updates from run 34

Checked on 2026-12-30.

- Reddit / Post / title: 300 characters ([current Reddit API](https://www.reddit.com/dev/api#POST_api_submit)). Replaces the archived repository source.
- X / Long post / chars: 25,000, **archived official**. Archived official source. No current X source confirming this limit was found on 2026-12-30; this value may no longer be current. Current pages checked: https://help.x.com/en/using-x/types-of-posts, https://help.x.com/en/using-x/x-premium, https://docs.x.com/x-api/posts/manage-tweets/integrate, https://docs.x.com/fundamentals/counting-characters
- YouTube / Short / chars: title 100 characters ([official source](https://support.google.com/youtube/answer/10059070?hl=en)).
- Facebook / Page post / media: photo file up to 10 MB ([official source](https://developers.facebook.com/docs/graph-api/reference/page/photos/)).
- LinkedIn / Article / chars: 125,000 ([official source](https://www.linkedin.com/help/linkedin/answer/a522483)).
- dev.to / Article / title: 128 characters excluding whitespace ([official source](https://github.com/forem/forem/blob/main/app/models/article.rb)).

## Updates from run 35

Checked on 2026-12-30.

- LinkedIn / Document / chars: 3,000 for the post text ([LinkedIn Help](https://www.linkedin.com/help/linkedin/answer/a528176)). A LinkedIn document is added to a post from the same share box. The document title limit remains no hallado.
- TikTok / Photo post / media: WebP or JPEG, up to 20 MB per photo, picture size up to 1080p, up to 35 photos, transferred by PULL_FROM_URL from a verified domain or URL prefix ([TikTok media requirements](https://developers.tiktok.com/docs/en/content-posting-api-media-requirements)).
- Postly capabilities: Instagram image carousels, TikTok photo posts, YouTube Shorts and LinkedIn articles are documented ([Postly integrations](https://postly.ai/integrations), [Postly Help](https://postly.ai/docs/help-docs/text-media-publishing-guide)).

## Provider capabilities

Provider capability data, official URLs and check dates are in publisher-web/lib/provider-capabilities.ts and in the Provider capabilities section of /formats.

## In-app page

The read-only /formats page shows this matrix, with source links and check dates for each limit. Search and filter by channel or category. Open it from the composer Destinations panel, Connectors > Channels, /channels, or Cmd+K (Channel formats).
