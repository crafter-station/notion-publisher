# Per-channel format matrix

Run 29. Data file: `publisher-web/lib/formats.ts`. Sources checked on 30 December 2026. A limit without an official source on that date is marked `no hallado`. Nothing here is invented.

| Channel | Format | Required | Chars | Media | Duration | Source |
| --- | --- | --- | --- | --- | --- | --- |
| X | Post | text or media | 280 | no hallado | | [X counting characters](https://docs.x.com/fundamentals/counting-characters) |
| X | Thread | 2 or more posts | 280 per post | no hallado | | [X counting characters](https://docs.x.com/fundamentals/counting-characters) |
| X | Long post | text | no hallado | | | no hallado (composer shows 25,000 for Premium, not confirmed) |
| X | Article | title, body | no hallado | | | no hallado |
| YouTube | Long video | video, title | no hallado | | no hallado | no hallado |
| YouTube | Short | vertical or square video, title | | | up to 3 minutes | [YouTube Help](https://support.google.com/youtube/answer/15424877) |
| YouTube | Community post | text or media | no hallado | | | no hallado |
| YouTube | Live | title | | | no hallado | no hallado |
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

## Composer

The composer already derives its extra write fields (title, description, tags, thumbnail) from the selected channel and format through `derivedFields` in `publisher-web/lib/destination-formats.ts`, and the destination row shows the format selector and its character limit.

## Not covered yet

Other channels (Threads, Mastodon, Facebook, Reddit and the rest) are not in the matrix yet. Their limits are `no hallado` until an official source is checked.
