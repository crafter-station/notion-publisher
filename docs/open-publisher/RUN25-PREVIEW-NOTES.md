# Run 25 preview notes (refs #29)

Measured or approximate values for the clone previews.

## Already clone-like before this run

- X, Threads, LinkedIn, Bluesky, Instagram and Reddit already render platform-style posts: avatar, handle, timestamp, body, link card and action row.
- daily.dev card was measured in run 24 from dailydotdev/apps.

## Added in run 25

- YouTube community post: avatar 40px circle, name 14px/20px weight 500, time 12px #AAAAAA, body 14px/20px, like, dislike and comment icons. Values are approximate, taken from the public YouTube dark theme (#0F0F0F background, #F1F1F1 text), not from a captured computed style.
- Product Hunt feed row: thumbnail 48px radius 4px, name 16px/20px, tagline 14px/18px, vote button 40px wide. Approximate, not captured from the live site.

## Known differences

- LinkedIn link card shows the GitHub Open Graph image, which itself contains a repository card, so the preview looks like two stacked cards. This matches the Open Graph image.
- Bluesky preview uses the light theme while the app is dark.
- Preview chrome (route pill, character meters, validation alerts) stays below each clone.
