# Per-channel format matrix

Run 29, extended in runs 30, 31, 33, 34, 35, 36 and the 31 December 2026 consensus pass. Data file: `publisher-web/lib/formats.ts`. Official sources first. When no official page prints a number, a value may be filled as **consensus** if at least three independent 2025–2026 sources agree. Remaining gaps stay `no hallado`. Nothing here is invented.

| Channel | Format | Required | Chars | Media | Duration | Source |
| --- | --- | --- | --- | --- | --- | --- |
| X | Post | text or media | 280 | Up to 20 photos, 1 animated GIF or 1 video | Video 0.5 seconds to 20 minutes; up to 6 hours with Premium | [X counting characters](https://docs.x.com/fundamentals/counting-characters), [additional source](https://docs.x.com/x-api/media/quickstart/best-practices) |
| X | Thread | 2 or more posts | 280 per post | Up to 20 photos, 1 animated GIF or 1 video per post | Video 0.5 seconds to 20 minutes; up to 6 hours with Premium | [X counting characters](https://docs.x.com/fundamentals/counting-characters), [additional source](https://docs.x.com/x-api/media/quickstart/best-practices) |
| X | Long post | text | 25,000 (archived official) | Up to 20 photos, 1 animated GIF or 1 video | Video 0.5 seconds to 20 minutes; up to 6 hours with Premium | [X Help Center, archived official](https://web.archive.org/web/2026/https://help.x.com/en/using-x/types-of-posts) (live page refused access), [additional source](https://docs.x.com/x-api/media/quickstart/best-practices) **Archived official:** no current X source was found on 2026-12-30; may no longer be current. |
| X | Article | title, body | no hallado | | | no hallado |
| YouTube | Long video | video, title | title 100, description 5,000, tags 500 total | Video file up to 256 GB | Up to 15 minutes by default; verified accounts up to 12 hours | [YouTube Data API videos](https://developers.google.com/youtube/v3/docs/videos), [additional source](https://support.google.com/youtube/answer/71673?hl=en) |
| YouTube | Short | vertical or square video, title | title 100, description 5,000 |  | up to 3 minutes | [YouTube Help](https://support.google.com/youtube/answer/15424877), [YouTube Data API videos](https://developers.google.com/youtube/v3/docs/videos), [YouTube Help on Shorts](https://support.google.com/youtube/answer/10059070?hl=en) |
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
| Facebook | Page post | text or media | 63,206 (consensus) | Photo file up to 10 MB (Page Photos API) |  | [Hootsuite, 15 Dec 2026](https://help.hootsuite.com/articles/en_US/Knowledge/create-fb), [Later, 26 Nov 2026](https://help.later.com/en/articles/14682817), [Sprout Social publishing guide](https://support.sproutsocial.com/hc/en-us/articles/38041398251021-Troubleshooting-Guide-for-Sprout-Social-Publishing-Workflows), [Graph API Page Photos](https://developers.facebook.com/docs/graph-api/reference/page/photos/) |
| Reddit | Post | title, subreddit | title 300, body 40,000, Premium body 80,000 |  |  | [Reddit Help](https://support.reddithelp.com/hc/en-us/articles/360043034412-What-is-a-Reddit-Premium-subscription), [Reddit API](https://www.reddit.com/dev/api#POST_api_submit) |
| dev.to | Article | title, body_markdown | title 128 (excluding whitespace), body 800 KB (bytes) |  |  | [Forem API](https://developers.forem.com/api/v1) (fields and up to 4 tags; no character limit found), [additional source](https://github.com/forem/forem/blob/main/app/models/article.rb) |
| daily.dev | Squad post | text or link | title 250, body 20,000, link commentary 250 | | | [official source](https://api.daily.dev/public/v1/docs/json) |
| Pinterest | Pin | image or video, board | title 100, description 800, alt text 500 | | | [Pinterest API pins create](https://developers.pinterest.com/docs/api/v5/pins-create) |
| Snapchat | Spotlight | image or video | 160 (description) | 1 JPEG or PNG up to 20 MB, or 1 MP4 up to 500 MB | Video 5 to 60 seconds | [Zernio Snapchat](https://docs.zernio.com/platforms/snapchat) |
| Snapchat | Story | image or video | | 1 JPEG or PNG up to 20 MB, or 1 MP4 up to 500 MB | Video 5 to 60 seconds | [Zernio Snapchat](https://docs.zernio.com/platforms/snapchat) |
| Snapchat | Saved story | image or video, title | 45 (title) | 1 JPEG or PNG up to 20 MB, or 1 MP4 up to 500 MB | Video 5 to 60 seconds | [Zernio Snapchat](https://docs.zernio.com/platforms/snapchat) |

| Substack | Post | no hallado | 1,000,000 | no hallado | no hallado | [official source](https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor) |
| Substack | Note | no hallado | no hallado | no hallado | no hallado | no hallado |
| Google Business Profile | Post | no hallado | 1,500 (consensus) | no hallado | no hallado | [Buffer API character limits](https://developers.buffer.com/guides/character-limits.md), [Metricool character limits](https://help.metricool.com/character-limit-for-each-social-network-6e93w), [PostBoost GBP limit](https://postboost.co/learn/google-business-profile-post-character-limit.md) |
| Telegram | Post | no hallado | 4,096 | Bot API multipart upload: photos up to 10 MB, other files up to 50 MB; by URL: photos up to 5 MB, other content up to 20 MB | no hallado | [Telegram Bot API](https://core.telegram.org/bots/api#sendmessage), [official source](https://core.telegram.org/bots/api) |
| WhatsApp | Post | no hallado | 4,096 | Cloud API: JPEG, PNG or static WebP images up to 5 MB; MP4 or 3GPP video up to 16 MB; audio up to 16 MB; PDF and other documents up to 100 MB | no hallado | [WhatsApp text messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/text-messages), [official source](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media) |
| WordPress | Post | no hallado | no hallado | WordPress.com: reliable uploads up to 2 GB; VideoPress block up to 6 GB; self-hosted limits no hallado | no hallado | [official source](https://wordpress.com/support/accepted-filetypes/) |
| Ghost | Post | no hallado | no hallado | Ghost(Pro) video, audio and other files, per file: free trial and Starter 5 MB; Publisher 100 MB; Business 250 MB; Custom 1 GB | no hallado | [official source](https://ghost.org/help/media-file-size-limits/) |
| Hashnode | Article | no hallado | no hallado | API image upload: up to 8 MB per image; SVG rejected | no hallado | [official source](https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md) |
| Blogger | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Email | Post | no hallado | no hallado | Personal Gmail attachments up to 25 MB; other email providers no hallado | no hallado | [official source](https://support.google.com/mail/answer/6584?hl=en) |
| Medium | Story | no hallado | no hallado | no hallado | no hallado | no hallado |
| Discord | Post | no hallado | 2,000 | Files up to 20 MiB each by default (may be higher with Nitro or server boosts); up to 10 rich embeds | no hallado | [Discord message API](https://docs.discord.com/developers/resources/message), [official source](https://docs.discord.com/developers/reference, https://docs.discord.com/developers/resources/message) |
| Slack | Post | no hallado | 40,000 (longer messages truncated; 4,000 recommended) | Files up to 1 GB each; drag and drop up to 10 files into the message field | no hallado | [Slack chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage/), [official source](https://slack.com/help/articles/201330736-Add-files-to-Slack) |
| Twitch | Live | no hallado | Title 140 characters | no hallado | no hallado | [official source](https://dev.twitch.tv/docs/api/reference/channels) |
| Luma Event Page | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Eventbrite | Post | no hallado | Summary 140 characters | no hallado | no hallado | [official source](https://www.eventbrite.com/platform/docs/create-events) |
| Gumroad Storefront | Product | no hallado | no hallado | Free products: 250 MB total; products priced above $0.99: up to 20 GB per file | no hallado | [official source](https://gumroad.com/help/article/289-file-size-limits-on-gumroad) |
| GitHub Releases | Post | no hallado | 125,000 (consensus) | Up to 1,000 release assets; each file under 2 GiB | no hallado | [official source](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases), [ncipollo/release-action#493](https://github.com/ncipollo/release-action/issues/493), [skypilot-org/skypilot#7079](https://github.com/skypilot-org/skypilot/pull/7079), [glyph bodylimit.go](https://raw.githubusercontent.com/akira-toriyama/glyph/v8.0.1/internal/cli/bodylimit.go) |
| Skool | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Spotify | Music release | no hallado | no hallado | Cover art: TIFF, PNG or JPG; 640 to 10,000 px wide and tall; 1:1 aspect ratio; sRGB | no hallado | [official source](https://support.spotify.com/us/artists/article/cover-art-requirements/) |
| Apple Music | Music release | no hallado | no hallado | Cover art: JPG, PNG or GIF; perfect square; at least 4,000 x 4,000 px | no hallado | [official source](https://artists.apple.com/support/1120-cover-art) |
| YouTube Music | Music release | no hallado | no hallado | Partner delivery: FLAC or uncompressed WAV preferred, 320 kbps MP3 accepted; square album artwork up to 4,098 x 4,098 px | no hallado | [official source](https://support.google.com/youtube/answer/3506725?hl=en) |
| Amazon Music | Music release | no hallado | no hallado | no hallado | no hallado | no hallado |
| Tidal | Music release | no hallado | no hallado | no hallado | no hallado | no hallado |
| Deezer | Music release | no hallado | no hallado | Audio: FLAC preferred, MP3 from 128 kbps; cover PNG or JPEG, 500 x 500 to 4,096 x 4,096 px, up to 32 MB | no hallado | [official source](https://creatorsupport.deezer.com/hc/en-us/articles/5928712530077-How-To-Add-Music-To-Deezer-Through-A-Label) |
| Pandora | Music release | no hallado | no hallado | no hallado | no hallado | no hallado |
| Tumblr | Post | no hallado | 524,288 | Image or GIF blocks: 30 on web, 10 in apps; 1 uploaded video plus up to 9 embedded videos; 10 audio blocks | no hallado | [official source](https://help.tumblr.com/knowledge-base/writing-posts/) |
| VK | Post | text, photos, videos, snippet links or an article | no hallado | Up to 10 photos or videos; one file; one link | no hallado | [official source](https://dev.vk.com/en/method/wall.post) |
| MeWe | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Lemmy | Post | title | Title 200 characters; body 50,000 UTF-16 units | no hallado | no hallado | [official source](https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs) |
| Whop | Product | title | Title 80 characters; headline 80 characters; description 1,500 characters | no hallado | no hallado | [official source](https://docs.whop.com/api-reference/products/create-product) |
| Farcaster | Post | no hallado | 1,024 UTF-8 bytes | Up to 2 embeds per cast | no hallado | [Farcaster protocol specification](https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md) |
| Nostr | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Kick | Live | no hallado | no hallado | no hallado | no hallado | no hallado |
| Dribbble | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Listmonk | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Moltbook | Post | title | 40,000 (title 300) | no hallado | no hallado | [Moltbook skill.md](https://www.moltbook.com/skill.md) |
| Product Hunt | Launch | no hallado | Name 40 characters; tagline 60 characters; description 500 characters | Thumbnail: JPG, PNG or GIF up to 2 MB | no hallado | [official source](https://www.producthunt.com/launch/preparing-for-launch) |
| Quora | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Hacker News | Submission | no hallado | no hallado | no hallado | no hallado | no hallado |
| Lemon Squeezy | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| itch.io | Post | no hallado | no hallado | HTML5 game default: up to 1,000 files, 500 MB total after extraction, 200 MB per file | no hallado | [official source](https://itch.io/docs/creators/html5) |
| Steam | Post | no hallado | no hallado | Store page guidance: description images smaller than 5 MB; screenshots and GIFs below 15 MB in total (performance guidance) | no hallado | [official source](https://partner.steamgames.com/doc/store/page/description) |
| Indie Hackers | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Kit | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| beehiiv | Post | no hallado | no hallado | no hallado | no hallado | no hallado |
| Meetup | Event | no hallado | no hallado | no hallado | no hallado | no hallado |
| Partiful | Event | no hallado | no hallado | no hallado | no hallado | no hallado |
| Apple Podcasts | Podcast episode | no hallado | no hallado | no hallado | no hallado | no hallado |
| CrazyGames | Game | no hallado | no hallado | no hallado | no hallado | no hallado |
| Poki | Game | no hallado | no hallado | no hallado | no hallado | no hallado |
| Newgrounds | Game | no hallado | no hallado | no hallado | no hallado | no hallado |
| Epic Games | Game | no hallado | no hallado | no hallado | no hallado | no hallado |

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
- Facebook / Page post / chars: filled as consensus 63,206 on 2026-12-31 (see Consensus fills). Official Meta pages searched remain: https://developers.facebook.com/documentation/pages-api/posts, https://www.facebook.com/business/help/1231615505304698, https://developers.facebook.com/docs/graph-api/reference/page/feed/, https://www.facebook.com/business/help/942827662903020, https://www.facebook.com/help/196388487708234, https://www.facebook.com/help/175534758557103
- Facebook / Page post / duration: searched: https://developers.facebook.com/documentation/pages-api/posts, https://www.facebook.com/business/help/1231615505304698, https://developers.facebook.com/docs/graph-api/reference/page/videos/, https://developers.facebook.com/docs/graph-api/reference/video/, https://developers.facebook.com/docs/video-api/overview/


## Updates from run 34

Checked on 2026-12-30.

- Reddit / Post / title: 300 characters ([current Reddit API](https://www.reddit.com/dev/api#POST_api_submit)). Replaces the archived repository source.
- X / Long post / chars: 25,000, **archived official**. Archived official source. No current X source confirming this limit was found on 2026-12-30; this value may no longer be current. Current pages checked: https://help.x.com/en/using-x/types-of-posts, https://help.x.com/en/using-x/x-premium, https://docs.x.com/x-api/posts/manage-tweets/integrate, https://docs.x.com/fundamentals/counting-characters
- YouTube / Short / chars: title 100 characters ([official source](https://support.google.com/youtube/answer/10059070?hl=en)). Description 5,000 filled on 2026-12-31 from the YouTube Data API videos resource.
- Facebook / Page post / media: photo file up to 10 MB ([official source](https://developers.facebook.com/docs/graph-api/reference/page/photos/)).
- LinkedIn / Article / chars: 125,000 ([official source](https://www.linkedin.com/help/linkedin/answer/a522483)).
- dev.to / Article / title: 128 characters excluding whitespace ([official source](https://github.com/forem/forem/blob/main/app/models/article.rb)).

## Updates from run 35

Checked on 2026-12-30.

- LinkedIn / Document / chars: 3,000 for the post text ([LinkedIn Help](https://www.linkedin.com/help/linkedin/answer/a528176)). A LinkedIn document is added to a post from the same share box. The document title limit remains no hallado.
- TikTok / Photo post / media: WebP or JPEG, up to 20 MB per photo, picture size up to 1080p, up to 35 photos, transferred by PULL_FROM_URL from a verified domain or URL prefix ([TikTok media requirements](https://developers.tiktok.com/docs/en/content-posting-api-media-requirements)).
- Postly capabilities: Instagram image carousels, TikTok photo posts, YouTube Shorts and LinkedIn articles are documented ([Postly integrations](https://postly.ai/integrations), [Postly Help](https://postly.ai/docs/help-docs/text-media-publishing-guide)).

## Updates from run 36

Checked on 2026-12-30. Secondary channels were checked against official documentation. Individual values and their sources are in the table above and in publisher-web/lib/formats.ts.

### Secondary channel limits still marked no hallado

- Substack / Post: media, duration. Searched: https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor
- Substack / Note: chars, media, duration. Searched: https://support.substack.com/hc/en-us/articles/14564821756308-Getting-started-on-Substack-Notes
- Google Business Profile / Post: media, duration. Searched: https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts, https://support.google.com/business/answer/7342169?hl=en
- Telegram / Post: duration. Searched: https://core.telegram.org/bots/api, https://core.telegram.org/bots/api
- WhatsApp / Post: duration. Searched: https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media, https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/image-messages
- WordPress / Post: chars, duration. Searched: https://wordpress.com/support/accepted-filetypes/, https://developer.wordpress.org/rest-api/reference/posts/
- Ghost / Post: chars, duration. Searched: https://ghost.org/help/media-file-size-limits/, https://docs.ghost.org/admin-api/posts, https://docs.ghost.org/content-api/posts
- Hashnode / Article: chars, duration. Searched: https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md
- Blogger / Post: chars, media, duration. Searched: https://support.google.com/blogger/answer/41641?hl=en, https://developers.google.com/blogger/docs/3.0/reference/posts
- Email / Post: chars, duration. Searched: https://support.google.com/mail/answer/6584?hl=en, https://developers.google.com/workspace/gmail/api/guides/sending
- Medium / Story: chars, media, duration. Searched: https://github.com/Medium/medium-api-docs, https://help.medium.com/hc/en-us/articles/215262517-Image-requirements-alt-text-and-captions-in-posts
- Discord / Post: duration. Searched: https://docs.discord.com/developers/reference, https://docs.discord.com/developers/resources/message, https://docs.discord.com/developers/resources/message
- Slack / Post: duration. Searched: https://slack.com/help/articles/201330736-Add-files-to-Slack
- Twitch / Live: media, duration. Searched: https://dev.twitch.tv/docs/api/reference/channels, https://dev.twitch.tv/docs/api/reference/#modify-channel-information
- Luma Event Page / Post: chars, media, duration. Searched: https://docs.luma.com/reference/post_v1-events-create, https://help.luma.com/p/creating-an-event
- Eventbrite / Post: media, duration. Searched: https://www.eventbrite.com/platform/docs/create-events, https://www.eventbrite.com/platform/api#/reference/event/create/create-an-event
- Gumroad Storefront / Product: chars, duration. Searched: https://gumroad.com/help/article/289-file-size-limits-on-gumroad
- GitHub Releases / Post: duration. Searched: https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases, https://docs.github.com/en/rest/releases/releases#create-a-release
- Skool / Post: chars, media, duration. Searched: https://help.skool.com/article/67-how-to-setup-categories, https://myskool.xyz/
- Spotify / Music release: chars, duration. Searched: https://support.spotify.com/us/artists/article/cover-art-requirements/, https://support.spotify.com/us/artists/article/audio-file-delivery/
- Apple Music / Music release: chars, duration. Searched: https://artists.apple.com/support/1120-cover-art
- YouTube Music / Music release: chars, duration. Searched: https://support.google.com/youtube/answer/3506725?hl=en
- Amazon Music / Music release: chars, media, duration. Searched: https://artists.amazonmusic.com/faqs, https://artists.amazonmusic.com/brand-guidelines
- Tidal / Music release: chars, media, duration. Searched: https://support.tidal.com/hc/en-us/articles/17412130162961-HiRes-FLAC-audio
- Deezer / Music release: chars, duration. Searched: https://creatorsupport.deezer.com/hc/en-us/articles/5928712530077-How-To-Add-Music-To-Deezer-Through-A-Label
- Pandora / Music release: chars, media, duration. Searched: https://delivery.pandora.com/s/
- Tumblr / Post: duration. Searched: https://help.tumblr.com/knowledge-base/writing-posts/, https://www.tumblr.com/docs/en/api/v2
- VK / Post: chars, duration. Searched: https://dev.vk.com/en/method/wall.post, https://dev.vk.com/ru/method/wall.post
- MeWe / Post: chars, media, duration. Searched: https://support.mewe.com/hc/en-us/articles/360053043193-What-content-can-I-post-on-MeWe
- Lemmy / Post: media, duration. Searched: https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs
- Whop / Product: media, duration. Searched: https://docs.whop.com/api-reference/products/create-product
- Farcaster / Post: duration. Searched: https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md
- Nostr / Post: chars, media, duration. Searched: https://github.com/nostr-protocol/nips/blob/master/01.md
- Kick / Live: chars, media, duration. Searched: https://docs.kick.com/apis/channels
- Dribbble / Post: chars, media, duration. Searched: https://developer.dribbble.com/v2/shots/, https://developer.dribbble.com/v2/attachments/
- Listmonk / Post: chars, media, duration. Searched: https://listmonk.app/docs/apis/campaigns/
- Moltbook / Post: media, duration. Searched: https://www.moltbook.com/skill.md, https://postiz.com
- Product Hunt / Launch: duration. Searched: https://www.producthunt.com/launch/preparing-for-launch
- Quora / Post: chars, media, duration. Searched: https://business.quora.com/resources/writing-on-quora-as-a-business
- Hacker News / Submission: chars, media, duration. Searched: https://news.ycombinator.com/newsfaq.html, https://news.ycombinator.com/newsguidelines.html
- Lemon Squeezy / Post: chars, media, duration. Searched: https://docs.lemonsqueezy.com/api/files
- itch.io / Post: chars, duration. Searched: https://itch.io/docs/creators/html5, https://itch.io/docs/creators/getting-started
- Steam / Post: chars, duration. Searched: https://partner.steamgames.com/doc/store/page/description, https://partner.steamgames.com/doc/store/application/description
- Indie Hackers / Post: chars, media, duration. Searched: https://www.indiehackers.com/about
- Kit / Post: chars, media, duration. Searched: https://developers.kit.com/api-reference/broadcasts/create-a-broadcast
- beehiiv / Post: chars, media, duration. Searched: https://developers.beehiiv.com/api-reference/posts/create

## Consensus fills (31 December 2026)

Checked 2026-12-31. Consensus requires three independent 2025–2026 sources that agree. Provider help centers (Buffer, Hootsuite, Sprout Social, Later, Postiz, Typefully, Metricool) count as independent. Conflicts are retained; a number is filled only when at least three sources agree on it.

- Facebook / Page post / chars: **63,206 consensus**. [Hootsuite, updated 15 Dec 2026](https://help.hootsuite.com/articles/en_US/Knowledge/create-fb), [Later, edited 26 Nov 2026](https://help.later.com/en/articles/14682817), [Sprout Social publishing troubleshooting](https://support.sproutsocial.com/hc/en-us/articles/38041398251021-Troubleshooting-Guide-for-Sprout-Social-Publishing-Workflows). Conflict retained: Buffer help/API caps Facebook at 5,000 when scheduling; Metricool lists 16,192. No Meta official page states a number.
- Google Business Profile / Post / chars: **1,500 consensus**. [Buffer API](https://developers.buffer.com/guides/character-limits.md), [Metricool](https://help.metricool.com/character-limit-for-each-social-network-6e93w), [PostBoost, 21 Nov 2026](https://postboost.co/learn/google-business-profile-post-character-limit.md).
- GitHub Releases / Post / chars: **125,000 consensus**. Three independent 2025–2026 sources quote the same GitHub API 422 (`body is too long (maximum is 125000 characters)`): [ncipollo/release-action#493](https://github.com/ncipollo/release-action/issues/493), [skypilot-org/skypilot#7079](https://github.com/skypilot-org/skypilot/pull/7079), [glyph bodylimit.go, measured 11 Aug 2026](https://raw.githubusercontent.com/akira-toriyama/glyph/v8.0.1/internal/cli/bodylimit.go). GitHub REST docs do not print the max.
- YouTube / Short / description: **5,000 official** from [YouTube Data API videos](https://developers.google.com/youtube/v3/docs/videos) (same description field as other videos). Title remains 100 official.

Scheduling via providers (consensus true; native APIs still lack a schedule field). Recorded providers:

- Threads, Bluesky: Buffer, Typefully, Postiz
- Instagram, TikTok, Pinterest: Buffer, Later, Postiz

Native scheduling confirmed on official 2025–2026 help (scheduling true, kind official):

- LinkedIn: [LinkedIn Help: Schedule posts](https://www.linkedin.com/help/linkedin/answer/a1347212) (10 minutes to 3 months). Providers Buffer, Typefully and Postiz also schedule LinkedIn.
- Google Business Profile: [Create & manage posts](https://support.google.com/business/answer/7342763?hl=en) (“Schedule this post”). Providers Buffer, Metricool and Postiz also schedule GBP.
- Reddit: [Scheduled and Recurring Posts](https://support.reddithelp.com/hc/en-us/articles/15484443169556-Scheduled-and-Recurring-Posts) (moderators; updated 6 Oct 2026). `api/submit` has no schedule field. Providers Sprout Social and Postiz also schedule Reddit.
- Substack: [Schedule an article](https://support.substack.com/hc/en-us/articles/360037870412-How-do-I-schedule-an-article-to-publish-for-a-future-date-on-Substack) (updated 13 May 2026). Buffer and Typefully schedule Notes only.

Official body fill this pass:

- Moltbook / Post / chars: **40,000 official** (title 300 required) from [moltbook.com/skill.md](https://www.moltbook.com/skill.md), checked 2026-12-31. Scheduling stays `not_found` (Postiz lists Moltbook; Posts API has no schedule field).

Telegram scheduling stays `not_found`: Publer and Postiz list Telegram, but the third 2026 write-up is a scheduler blog, not a listed-provider help center, and the official telegram.org schedule post is 2019.

Rows that still have fewer than three agreeing sources stay `no hallado` (Instagram story captions, X Articles, YouTube community, Substack Notes, CMS/music/commerce bodies, Telegram/Discord scheduling, and others listed above).

## Composer text checks

The composer shows **Draft limit checks** below the destination fields. It checks each selected destination and format using this matrix, including channel-specific copies, title and description fields. Each check is labeled Official or Consensus. Official over-limit in the composer is an error and blocks Schedule and Publish; consensus over-limit is a warning and does not block. A missing limit is shown as unknown and is not treated as a pass. The draft-limit panel itself does not block saving or dry-run.

The editor counter and **Auto-split** use the same counting rules for X, Bluesky, Threads and Mastodon, including the selected format when that channel is a destination. For standard X posts and threads, text is normalized to NFC; emoji sequences and many non-Latin characters count as 2, and detected HTTP(S) links and links without a protocol count as 23 ([twitter-text v3 configuration](https://raw.githubusercontent.com/twitter/twitter-text/master/config/v3.json), checked 2026-12-31). Links without a protocol, such as example.com, follow the extraction rules in [twitter-text](https://github.com/twitter/twitter-text/blob/30e2430d90cff3b46393ea54caf511441983c260/js/src/extractUrlsWithIndices.js) (checked 2026-12-31); email addresses and hashtags are counted as ordinary text. Splitting also keeps these detected X links together. Bluesky counts visible characters (graphemes). Splitting keeps emoji sequences and explicit links together.

Channel preview cards use these same rules for the selected format. If no official text limit is recorded, the preview shows the count without a maximum. Previews label the separate local transport limits as **Connector limit**. Dispatch validation also uses platform-specific counting for X, Bluesky, Mastodon and selected TikTok formats. The Product Hunt description limit is 500 characters (https://www.producthunt.com/launch/preparing-for-launch).

## Composer media checks

The same composer panel checks attached files for media count, file size and video duration, and checks documented file types and cover dimensions where available. Video duration and image dimensions come from stored upload metadata or are read by the browser from the private file. If a platform limit or a file measurement is unavailable, the check is unknown. Limits that depend on an account, plan or file role explain that condition. Where the recorded limit uses MB or GB, a file between the decimal and binary interpretations receives a warning. Explicit MiB and GiB limits use binary units.

## Provider capabilities

Provider capability data, official URLs and check dates are in publisher-web/lib/provider-capabilities.ts and in the Provider capabilities section of /formats. Filter that section by provider or documentation status. Podcast entries describe podcast episodes, not music releases. ONCE distribution to Deezer and GamePush distribution to Poki and Newgrounds remain unconfirmed. Adding documentation does not change default routes or enable live publishing.

## Default routes for drafts without a brand

Drafts without a brand use one default route in the destination list, visual channel cards, provider previews, simulation panel, and dry-run dispatch. The channel keeps its usual dispatch connector when that connector has documented support for the selected format. Otherwise Open Publisher chooses the first documented available connector among Postly, Typefully, and Postiz, then any other documented dispatch connector. If no connector has documented support, it keeps the usual dispatch connector and labels the preview as unverified.

For example, a standard X post uses Typefully, while a LinkedIn post, Facebook post, or YouTube video uses Postly. Brand routes, workspace routing rules, pinned publication sets, Postiz copy mode, and explicit connector choices retain their priority. When a branded draft has no resolved route and dispatch receives no explicit connector, dispatch uses this same default.

## Provider dry-run previews

When a draft has a brand, the visual channel previews in the composer show that brand's name and handle. Their route labels show the brand's provider, or manual handoff when no account is mapped. Postiz copy mode retains its Postiz route label. When the brand has a route for the channel, the visual card and the initial simulation selection use that provider. The card runs its media and caption checks against that provider and shows the result when files are attached. These media sizes are the local planning values in publisher-web/lib/media-preflight.ts. An explicit connector choice in the simulation panel still takes priority.

Open **Provider dry-run previews** below the composer limit checks to choose a provider for each selected destination. If the draft has a brand, each preview starts with that brand's provider. Destinations without a mapped account, or with a blocked route, start as manual handoffs; users can still choose another provider for comparison only. The preview lists missing required content, limit warnings and unknown checks, and can be copied or downloaded as JSON. No credentials are required. The preview does not change the saved route and never sends content. Stub and documentation-only providers are labeled as such.

When Restream is selected for a live destination, the preview includes the documented create-event request (POST /v2/user/events/new, https://developers.restream.io/events/event-create, checked 2026-12-31). Choose a third-party encoder or Restream Studio. The stream title replaces the draft title when provided. A shared description replaces the body text. Enter the start time with Z or a timezone offset, such as 2027-01-14T19:00:00-05:00; a time without an offset is flagged instead of guessing. For a pre-recorded video, choose **Pre-recorded video** and enter the UUID of the corresponding file in [Restream Video Storage](https://developers.restream.io/storage/storage-files) (checked 2026-12-31). This UUID is saved with the draft and shared by the composer and dispatch dry-runs. Local file IDs are never sent as Restream file IDs, and Open Publisher does not upload files to Restream. The first attached image becomes a separate thumbnail upload sequence ([create thumbnail](https://developers.restream.io/events/thumbnail-create), up to 20 MB; checked 2026-12-31), followed by a status check and setting the event cover. Additional or unsupported files are flagged. Dispatch dry-runs for Restream use the same request builder; an attached video selects the file source there.

The provider preview panel stays open when all destinations are removed, and copying or downloading shows confirmation only while the preview matches the copied content. The /events page keeps each generated event card consistent with its generated request. If the form changes, the page marks that preview as outdated until it is generated again.

## Batch simulation destinations

Opening **Multi-channel batch** preselects the destinations chosen in the composer. Branded destinations that require manual handoff, blocked routes, and unavailable channels are listed and left unselected. You can change the batch selection; switching between active-channel and batch modes keeps that selection until the draft destinations or brand change. **Use draft destinations** restores the original selection. Drafts without composer destinations keep their previous initial selection.

## In-app page

The read-only /formats page shows this matrix, with source links for each known limit and an **Official** or **Consensus** badge (or **no hallado**). Search and filter by channel or category, or use **Limit data** to find formats with missing values, formats with all limits classified, or archived sources. **Show verification details** reveals check dates, unknown required fields and searched pages. **Not applicable** is used only when the format itself excludes that type of content, such as uploaded video duration for TikTok photo posts and LinkedIn document posts. Other missing values remain unknown. Open it from the composer Destinations panel, Connectors > Channels, /channels, or Cmd+K (Channel formats).

Official over-limit in the composer is an error and blocks Schedule and Publish. Consensus over-limit is a warning and does not block.
