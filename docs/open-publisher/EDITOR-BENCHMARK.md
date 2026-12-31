# Editor benchmark: Typefully vs Postiz vs Buffer vs Open Publisher

Checked on 2026-12-30 (America/Lima). Competitor facts come from their public pages on that date. Open Publisher facts come from this branch (`feat/open-publisher-web`, run 26) and are dry-run only.

Anything not measured is marked "not measured". We did not sign in to competitor apps, so competitor step counts and time-to-first-draft are not measured.

## Criteria

| Criterion | Typefully | Postiz | Buffer | Open Publisher |
| --- | --- | --- | --- | --- |
| Channels (platforms) | 6: X, LinkedIn, Threads, Bluesky, Mastodon, Substack Notes [T2] | 32 platforms in source (36 provider files, counting LinkedIn Page, Instagram Standalone, Mastodon Custom, TikTok Business as variants) [P1]; docs say "34 platforms" [P2] | 12: Facebook, Instagram, TikTok, LinkedIn, Threads, Bluesky, YouTube Shorts, Pinterest, Google Business, Mastodon, X, Substack [B1] | 66 destinations in `lib/channels.ts` (catalog check asserts 66, including Snapchat via Zernio) |
| Steps to publish a multi-channel post | not measured | not measured | not measured | 3 in the unified flow: write the copy, pick destinations and formats in one picker, Schedule (dry-run). Observed in the run 26 browser check on 2026-12-30. |
| Mode choice before writing | not measured | not measured | not measured | Removed in run 26: the Social/Launch/Game/Stream/Music/Event/Article picker is gone; the panel is inferred from the selected destinations and formats. |
| Keyboard shortcuts | Command bar (Cmd/Ctrl+K), new draft, publish draft, schedule in next free slot, add post below, move post up/down, add media, focus mode, writing assistant, and more; about 25 listed [T1] | not measured | not measured | Run 27: command palette on Cmd/Ctrl+K and a cheat sheet on ?, plus Cmd/Ctrl+S (save), Cmd/Ctrl+N (new post), Cmd/Ctrl+Shift+F (focus mode), Cmd/Ctrl+Shift+Enter (add thread post, inside the editor), Cmd/Ctrl+Shift+D (add destination), Cmd/Ctrl+Shift+M (next format), Cmd/Ctrl+Shift+S (schedule), Cmd/Ctrl+Shift+P (preview toggle), Cmd/Ctrl+J (AI generate), Cmd/Ctrl+Shift+J (AI iterate), Cmd/Ctrl+Shift+E (AI expand), Alt+Arrow (move post), Esc. The palette also lists these actions. About 15 bindings, still fewer than Typefully's about 25. |
| Preview fidelity | not measured | not measured | not measured | 16 preview cards carry `data-preview-channel`. Several are still approximations (see RUN25-PREVIEW-NOTES.md). |
| Time to first draft | not measured | not measured | not measured | not measured |
| Per-destination format choice | X posts, threads, X Articles [T2] | Per-platform settings [P2] | not measured | Per-destination format select for X (standard 280, long 25,000, Article), YouTube (video, Short, community, Live), Instagram (post, carousel, Reel, Story, Live), TikTok, LinkedIn, Substack. Other channels use one default format. |

## Where we stand

- Channel count: we win against all three on catalog size (66 vs 32 platforms for Postiz, 12 for Buffer, 6 for Typefully). Caveat: most of our non-Postiz channels are manual or copy-ready handoffs, not live API publishing.
- Keyboard shortcuts: gap narrowed in run 27. We now have a Cmd+K palette and a ? cheat sheet, but about 15 bindings vs Typefully's about 25, so we still trail on count. Postiz and Buffer: not measured.
- Flow: the two-step channel then mode choice is gone, which removes one decision. Competitor step counts are not measured, so no win or loss is claimed.
- Preview fidelity and time to first draft: not measured for competitors.

## Sources

- [T1] Typefully, Keyboard Shortcuts, https://typefully.com/shortcuts (linked from help article updated December 9, 2025), accessed 2026-12-30.
- [T2] Typefully Help Center, "What and where can I publish with Typefully?", https://support.typefully.com/en/articles/8728077-what-and-where-can-i-publish-with-typefully, article dated August 11, 2026, accessed 2026-12-30.
- [P1] Postiz source, `libraries/nestjs-libraries/src/integrations/social`, https://github.com/gitroomhq/postiz-app/tree/main/libraries/nestjs-libraries/src/integrations/social, last commit on that path ac644b1355 at 2026-12-30 03:03 Lima, accessed 2026-12-30.
- [P2] Postiz docs, "Posting rules by platform", https://docs.postiz.com/general/platforms/overview, accessed 2026-12-30.
- [B1] Buffer home page, "Schedule your content to the most popular platforms including...", https://buffer.com/, accessed 2026-12-30.
