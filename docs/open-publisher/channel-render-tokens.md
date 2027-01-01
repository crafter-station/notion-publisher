# Channel render tokens (#187)

The composer editor and the preview drawer render each channel as a clone of the
real post. Both use one component, `publisher-web/components/channel-clone.tsx`,
and one token file, `publisher-web/app/channel-clone.css` (`--ccl-*` custom
properties, one block per channel). This page records where every value comes from.

## How the values were measured

- **Method.** Playwright (Chromium 1260), logged out, no interaction beyond
  closing the login prompt, `getComputedStyle` on the rendered elements. Viewport
  1280×1400 at 1x, `locale en-US`, `prefers-color-scheme` dark or light. Scripts:
  text-matching leaf dump (font, size, line height, weight, color, box) plus each
  platform's own CSS custom properties where it ships them (Meta's `--fb-*`/`--ig-*`).
- **Date.** 2026-12-31 (the browser clock read 2027-01-01 UTC).
- **Priority.** (1) measured on the live public page, (2) the earlier repo clones
  (`publisher-web/components/channel-preview-card.tsx` before #187), (3) the
  Typefully captures in `build/typefully-map-2026-12-31/` and `~/op-shots/tf/`.
  Anything not measured is marked **not measured** with the reason.
- **Theme.** Dark is the default. Light values are listed where the public page
  served them (`html[data-theme='light']` overrides).

### Sources

| Key | URL or file | Notes |
| --- | --- | --- |
| x-embed | https://platform.twitter.com/embed/Tweet.html?id=20&theme=dark (and `theme=light`) | x.com status and profile pages return 403 to automated browsers. The official embed renders the same post typography. |
| threads | https://www.threads.com/@zuck | Public profile feed, dark and light. |
| bsky | https://bsky.app/profile/bsky.app | Public profile feed, dark and light. |
| masto | https://mastodon.social/@Gargron/117705421795665436 | Mastodon 5.0.4 public post page, dark and light. |
| li | https://www.linkedin.com/posts/linkedin_some-internet-trends-come-and-go-others-activity-7541518059421974529-bzix | Public post page. Logged out it is light only. |
| fb | https://www.facebook.com/photo/?fbid=1586883093483705&set=a.736550605183629 | Public photo page (the post panel is readable behind the login prompt). Facebook ships its dark and light `--fb` tokens on every page. |
| ig | https://www.instagram.com/instagram/reel/DhnuzjmBavF/ | Public reel page (caption panel). The profile grid and feed sit behind a login wall. |
| tt | https://www.tiktok.com/embed/v2/6718335390845095173 | Official embed player. tiktok.com profile and video pages show a captcha. |
| repo | `publisher-web/components/channel-preview-card.tsx` (before #187) | The earlier hand-built clones. |

## X

| Token | Value (dark) | Value (light) | Source | Date |
| --- | --- | --- | --- | --- |
| font | -apple-system, "system-ui", "Segoe UI", Roboto, Helvetica, Arial | same | x-embed | 2026-12-31 |
| background | rgb(21, 32, 43) | rgb(255, 255, 255) | x-embed | 2026-12-31 |
| text color | rgb(247, 249, 249) | rgb(15, 20, 25) | x-embed | 2026-12-31 |
| muted (handle, time, actions) | rgb(139, 152, 165) | rgb(83, 100, 113) | x-embed | 2026-12-31 |
| link, mention, hashtag | rgb(107, 201, 251) | rgb(0, 111, 214) | x-embed | 2026-12-31 |
| border, thread line | rgb(56, 68, 77) | rgb(207, 217, 222) | x-embed | 2026-12-31 |
| text size / line height | 15px / 20px | same | x-embed | 2026-12-31 |
| name weight | 700 | same | x-embed | 2026-12-31 |
| verified badge | 18px, rgb(29, 155, 240) | same | x-embed | 2026-12-31 |
| avatar | 40px circle | same | repo. **Not measured** in the timeline (403); the embed's avatar is 48px. | 2026-12-31 |
| media radius | 16px | same | repo. **Not measured** (403). | 2026-12-31 |
| action icons | 20px | same | repo. **Not measured** (403). | 2026-12-31 |
| media grid | 1 = natural ratio (max 510px), 2 = 16:9 side by side, 3 = tall left and 2 stacked, 4 = 2×2 at 16:9 | same | repo. **Not measured** (403). | 2026-12-31 |
| fold | "Show more" after 280 characters | same | repo. **Approximation**: X folds long posts by rendered length, not a fixed count. | 2026-12-31 |
| feed width | 598px | same | repo (timeline column). **Not measured** (403). | 2026-12-31 |
| thread connector | 2px line, color of border | same | repo | 2026-12-31 |

## Threads

| Token | Value (dark) | Value (light) | Source | Date |
| --- | --- | --- | --- | --- |
| font | system-ui, -apple-system, Roboto, Helvetica, Arial | same | threads | 2026-12-31 |
| background | rgb(16, 16, 16) | rgb(255, 255, 255) | threads | 2026-12-31 |
| text color | rgb(243, 245, 247) | rgb(0, 0, 0) | threads | 2026-12-31 |
| muted (time) | rgb(119, 119, 119) | rgb(153, 153, 153) | threads | 2026-12-31 |
| link, mention, hashtag | rgb(24, 163, 254) | rgb(0, 149, 246) | threads | 2026-12-31 |
| thread line | rgb(51, 54, 56), 2px wide, 2px radius | rgb(224, 224, 224) | threads | 2026-12-31 |
| action icons | 20px, rgb(204, 204, 204) | rgb(66, 66, 66) | threads | 2026-12-31 |
| avatar | 36px circle | same | threads | 2026-12-31 |
| text / name | 15px / 21px; name 600 (the handle is the display name) | same | threads | 2026-12-31 |
| verified badge | 12px, rgb(0, 149, 246) | same | threads | 2026-12-31 |
| media | 1 = natural ratio, radius 8px; 2+ = horizontal row, 6px gap | same | threads | 2026-12-31 |
| fold | none (Threads shows the full 500 characters) | same | threads | 2026-12-31 |
| feed width | 640px | same | threads (post column measured 590px inside the 640px feed) | 2026-12-31 |

## Bluesky

| Token | Value (dark) | Value (light) | Source | Date |
| --- | --- | --- | --- | --- |
| font | InterVariable, -apple-system, "Segoe UI", Roboto, Helvetica, Arial | same | bsky | 2026-12-31 |
| background | rgb(21, 29, 40) | rgb(255, 255, 255) | bsky | 2026-12-31 |
| text color | rgb(255, 255, 255) | rgb(0, 0, 0) | bsky | 2026-12-31 |
| muted (handle, time) | rgb(171, 184, 201) | rgb(64, 81, 104) | bsky | 2026-12-31 |
| link, mention, hashtag | rgb(77, 151, 255) | rgb(0, 106, 255) | bsky | 2026-12-31 |
| border, thread line | rgb(44, 58, 78) | rgb(212, 219, 226) | bsky | 2026-12-31 |
| action icons | 18px, rgb(111, 131, 159) | rgb(64, 81, 104) | bsky | 2026-12-31 |
| avatar | 42px circle | same | bsky | 2026-12-31 |
| name | 15px / 17px, 600 | same | bsky | 2026-12-31 |
| text | 15px / 20px | same | bsky | 2026-12-31 |
| media | 2 images = two square tiles (2:1 grid), 4px gap | same | bsky (515×254 at 600px) | 2026-12-31 |
| media radius | 8px | same | repo. **Not measured** (inner tile radius not exposed). | 2026-12-31 |
| actions | reply, repost and like spread over the first 46%; bookmark, share and more at the right | same | bsky | 2026-12-31 |
| fold | none | same | bsky | 2026-12-31 |
| feed width | 600px | same | bsky | 2026-12-31 |

## Mastodon

| Token | Value (dark) | Value (light) | Source | Date |
| --- | --- | --- | --- | --- |
| font | Inter, sans-serif | same | masto | 2026-12-31 |
| background | rgb(21, 21, 30) | rgb(255, 255, 255) | masto | 2026-12-31 |
| text color | rgb(238, 237, 243) | rgb(33, 33, 44) | masto | 2026-12-31 |
| muted (handle, time) | text color at 0.8 alpha | same rule | masto | 2026-12-31 |
| link, mention, hashtag | rgb(209, 199, 255) | rgb(71, 48, 156) | masto | 2026-12-31 |
| text / name | 15px / 21.9px; name 700 | same | masto | 2026-12-31 |
| handle | 13px / 16.9px | same | masto | 2026-12-31 |
| avatar | 40px, 8px gap | same | masto | 2026-12-31 |
| action icons | 20px | same | masto | 2026-12-31 |
| thread line | 2px, link color at 0.2 alpha | same rule | repo. **Not measured** (public post page shows no thread). | 2026-12-31 |
| media radius | 8px | same | repo. **Not measured**. | 2026-12-31 |
| fold | none (no content warning) | same | masto | 2026-12-31 |

## LinkedIn

| Token | Value (dark) | Value (light) | Source | Date |
| --- | --- | --- | --- | --- |
| font | -apple-system, system-ui, "Segoe UI", Roboto, "Helvetica Neue", … | same | li | 2026-12-31 |
| background | rgb(27, 31, 35) | rgb(255, 255, 255) | dark: repo, **not measured** (logged-out pages are light only); light: li | 2026-12-31 |
| text color | rgba(255, 255, 255, 0.9) | rgba(0, 0, 0, 0.9) | dark: repo; light: li | 2026-12-31 |
| muted (sub lines, actions) | rgba(255, 255, 255, 0.6) | rgba(0, 0, 0, 0.6) | dark: repo; light: li | 2026-12-31 |
| link, mention, hashtag | rgb(112, 181, 249) | rgb(10, 102, 194) | dark: repo; light: li | 2026-12-31 |
| border | rgb(56, 62, 68) | rgba(0, 0, 0, 0.08) | dark: repo; light: li | 2026-12-31 |
| text | 14px / 21px | same | li | 2026-12-31 |
| name | 14px / 21px, 600 | same | li | 2026-12-31 |
| sub lines | 12px / 16px | same | li | 2026-12-31 |
| avatar | 48px | same | li | 2026-12-31 |
| action row | 20px icons, labels 14px 600 | same | li | 2026-12-31 |
| entity weight (read-only) | 600 | same | li | 2026-12-31 |
| fold | "…more" after 3 lines or 210 characters, at a word boundary | same | li plus repo | 2026-12-31 |
| media | full bleed, no radius, 1 = natural ratio, grid for 2–4 | same | li | 2026-12-31 |
| feed width | 555px | same | repo. **Not measured** (the feed needs login; the public post page measures 616px). | 2026-12-31 |

## Facebook

| Token | Value (dark) | Value (light) | Source | Date |
| --- | --- | --- | --- | --- |
| font | system-ui, -apple-system, ".SFNSText-Regular", sans-serif | same | fb | 2026-12-31 |
| background (`--card-background`) | #252728 | #FFFFFF | fb | 2026-12-31 |
| text (`--primary-text`) | #E2E5E9 | #080809 | fb | 2026-12-31 |
| muted (`--secondary-text`) | #B0B3B8 | #65686C | fb | 2026-12-31 |
| link (`--blue-link`) | #5AA7FF | #0064D1 | fb | 2026-12-31 |
| divider | #65686C | #D0D3D7 | fb | 2026-12-31 |
| avatar | 40px circle | same | fb | 2026-12-31 |
| text / name | 15px / 20px; name 600 | same | fb | 2026-12-31 |
| time | 13px / 16px | same | fb | 2026-12-31 |
| action row | 18px icons, labels 15px 600 | same | fb | 2026-12-31 |
| fold | "See more" after 477 characters | same | repo. **Approximation** (Facebook folds by rendered lines). | 2026-12-31 |
| feed width | 500px | same | repo. **Not measured** (the feed needs login; the photo page panel is 360px). | 2026-12-31 |

## Instagram

| Token | Value (dark) | Value (light) | Source | Date |
| --- | --- | --- | --- | --- |
| font | -apple-system, "system-ui", "Segoe UI", Roboto, Helvetica, Arial | same | ig | 2026-12-31 |
| background | rgb(12, 16, 20) | rgb(255, 255, 255) | ig | 2026-12-31 |
| text color | rgb(245, 245, 245) | rgb(0, 0, 0) | ig | 2026-12-31 |
| muted | rgb(168, 168, 168) | rgb(115, 115, 115) | ig | 2026-12-31 |
| mention, hashtag | rgb(112, 141, 255) | rgb(65, 80, 247) | ig (links are not linked in captions) | 2026-12-31 |
| separator | rgb(43, 48, 54) | rgb(219, 223, 228) | ig | 2026-12-31 |
| avatar | 32px circle | same | ig | 2026-12-31 |
| text / name | 14px / 18px; name 600 | same | ig | 2026-12-31 |
| action icons | 24px | same | ig | 2026-12-31 |
| media | square carousel, dots under the media, n/N badge | same | repo plus Typefully capture. **Not measured** (the feed needs login). | 2026-12-31 |
| fold | "… more" after 125 characters or 3 lines, at a word boundary | same | repo. **Not measured** (the reel panel shows the full caption). | 2026-12-31 |
| feed width | 470px | same | repo. **Not measured** (the feed needs login). | 2026-12-31 |

## TikTok

| Token | Value (dark) | Value (light) | Source | Date |
| --- | --- | --- | --- | --- |
| font | TikTokSans, TikTokSans16pt, system-ui, … | — | tt | 2026-12-31 |
| frame | 325×578 (9:16), radius 8px, black | — | tt | 2026-12-31 |
| display name | 17.28px / 19px, 500, #fff | — | tt | 2026-12-31 |
| handle | 12.96px, rgba(255, 255, 255, 0.9) | — | tt | 2026-12-31 |
| avatar | 36px circle | — | tt | 2026-12-31 |
| side action icons | 24px, counts 12px 700 | — | tt | 2026-12-31 |
| caption | 15px / 20px over the video, with the sound row | — | repo. **Not measured** (the embed has no caption; tiktok.com shows a captcha). | 2026-12-31 |
| light theme | — | — | TikTok renders video posts on black in both themes. | 2026-12-31 |

## Editor behavior shared by every clone

- The textarea sits in the same grid cell as a mirror layer. Both share the
  platform font, size, line height and weight. The mirror paints the text,
  links, mentions and hashtags in the platform colors; the textarea text is
  transparent, with the caret in the ink color. The mirror never changes font
  weight, so glyphs stay aligned (read-only text may use LinkedIn's 600 entity
  weight).
- Past the fold the text is dimmed, and a 2px bar in the link color marks the cut.
  The platform's label ("…more", "See more", "Show more") appears above the cut
  while the post is hovered or focused, so it never hides text you are editing.
- Studio chrome (counter, drag handle, Refine, the four per-post tools) sits in a
  row under each post, in the studio font, outside the platform render.
- Synced mirrors use the same clone, read-only.

## Per-post media (`channelSettings.post_media`)

- Images added from a post's image tool belong to that post. The map
  `{ mediaId: postIndex }` is stored as JSON in the allowlisted channel setting
  `post_media` (entries for post 0 are omitted). No migration is needed.
- Media with no entry stays on the first post, so existing drafts are unchanged.
- Inserting, splitting, auto-splitting or moving posts remaps the indexes.
  Deleting a post drops its media from the draft.
- Duplicating a post copies its text. Its media stays on the original post,
  because a media item belongs to one post. Duplicating a whole draft copies the map.
- Separately edited channel copies use the original's map. An index past the
  copy's last post is clamped to its last post. Giving each copy its own media
  would need per-copy media lists, so it is left as is.
- Delivery: Typefully receives `media_ids` per post. Other providers still get
  the draft's media on the first post, as before.

## Link cards in the editor

- The editor clone shows the same link card as the preview drawer when a post has
  a URL and no media. CloneLinkCard and extractFirstUrl live in
  publisher-web/components/channel-clone.tsx and are used by both.
- Instagram and TikTok never show link cards, as on those platforms.
- The card layout is the preview drawer's existing card (thumbnail area, host,
  title). It is not re-measured per platform; the Mastodon reference card is a
  horizontal layout with description and author, which this card does not match.
