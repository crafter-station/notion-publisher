# Composer spec from Ignacio, 31 Dec 2026 10:12 Lima
Base for ALL UI/UX and layouts = Typefully, almost identical, adapted to: provider orchestration, AI-native, all channels. Unique personality later.

Screens (files 01-11 here):
- 01 Typefully "Draft Platforms" modal: per-account toggles (avatar + network badge + name + handle), Preview per account, "Change platforms defaults".
- 02 Typefully layout: left sidebar = account switcher (top, avatar+name+chevron), 3 modes tabs Drafts / Queue / Posted + filter button, "+ New draft", draft list items (title, 2-line excerpt, channel icons, error badge). Top bar of editor = channel tabs (X, LinkedIn, Threads, Bluesky, Mastodon, Substack) + "..." for more; Schedule (split button with arrow) + Publish top-right.
- 03 Schedule modal: natural-language time input ("tomorrow at 9am"), Next slot / Browse queue / Best time, per-account toggles with Preview, timezone shown (America/Lima).
- 04 Draft item actions: "..." menu = Delete, Duplicate, Pin, Tag, Copy internal link, Share & copy public link; second icon opens Share & Collaborate modal (public link toggle, internal link copy). Everything has keyboard commands.
- New Draft intermediate step: choose a channel-set preset (Short post -> X/LinkedIn/Threads/Bluesky/Mastodon config, Short-form video, Long-form, Launch, Event, Stream, Music, etc.), "..." opens more channels; each channel has its own native editor.
- 05 Postly editor: account list with named channel GROUPS (e.g. "Nebulabs EN 7 channels"), center editor, right Post Preview panel. Keep: named channel groups.
- 06/07 Postly per-channel settings from the preview (Facebook: Linked Carousel, Feed Post, Story, Reel, text background, custom replies with delays). Keep: right preview panel lets you edit each post individually and shows the channel-specific fields to fill to maximize it.
- 08 Typefully X editor: editor IS the native preview (looks exactly like the channel), channel tabs show red warning on channels with errors (chars over, missing fields).
- 09 LinkedIn editor in the same native style ("Sync with X" toggle, ...more fold, link card, Add LinkedIn comment).
- 10 Per-post toolbar inside the editor: custom counter for that channel (X / 25,000), Add post below (thread), Audience & disclosure, Add media, Refine (AI, put our AI integration here), "..." more: Add poll, Who can reply, Delete post. Per-channel native.
- 11 Global floating toolbar above all (applies to the whole channel set): Quote, split, list, emoji, change display mode desktop/mobile, focus mode; "Split automatically". Put AI here to adapt the whole channel set.

New provider: Metricool (multi-channel social provider), add alongside Postly/Typefully/Postiz with multi-account.
