# Composer reference: Typefully and Postly

Captured 2026-12-31 (America/Lima) at 1440 x 1000 from public pages. The signed-in Postly composer was not available; its interaction notes come from public documentation.

## Sources

- Typefully public composer demo: https://typefully.com/
- Typefully, Social Sets and Accounts: https://support.typefully.com/en/articles/8717684-social-sets-and-accounts
- Typefully, Publish and Cross-Post to LinkedIn: https://support.typefully.com/en/articles/8718168-publish-cross-post-to-linkedin
- Postly public site: https://postly.ai/
- Postly, Create, Schedule, and Publish Posts: https://postly.ai/docs/help-docs/create-posts
- Postly, Multi-Platform Publishing Guide: https://postly.ai/docs/help-docs/multi-platform-publishing-guide
- Postly, Text, Media, and Link Behavior by Platform: https://postly.ai/docs/help-docs/text-media-publishing-guide

## Interaction model

- Typefully: platform controls sit in one row at the upper left of the composer, before the writing area. A more button opens the platform list for the rest. Schedule and Publish are at the right of the same top bar.
- Typefully: choose a platform to edit that platform. Shared content syncs from the primary version; a platform can be unsynced and customized without changing the others. Platforms belong to a social set, which represents one brand.
- Postly: select the workspace, select destination channels, write shared text, attach media, then override text, media, or settings per platform. Each platform has its own entry in Post Preview. Required platform settings are validated only for the selected platform.
- Postly: partial failures retry only the failed destinations.

## Measured computed styles

### Typefully

| Element | Computed values |
| --- | --- |
| Body | Inter, 16px / 24px, #000000 on #ffffff |
| Platform tabs | 38 x 22px, starting at x=312, y=12, repeated every 42px (4px gap); radius 7.6px; font 13px / 19.5px |
| Active platform | #050506 |
| Inactive platform | #5c6d7a, rgb(92, 109, 122) |
| Publish | 68 x 26px, rgb(25, 154, 245), white, 13.5px / 17.55px, weight 600, padding 0 10px, radius 9.6px |
| Schedule | 81 x 26px split button plus 34px segment, rgb(255, 144, 41), radius 9.6px |
| Sidebar item | 28px high, radius 6.4px, 13.5px / 17.55px, weight 500 |
| Author avatar | 40 x 40px circle, at x=590, y=76 |

### Postly

| Element | Computed values |
| --- | --- |
| Body | Inter Variable, 16px / 25.6px, #14213d on #f4f7fc |
| Primary action | #1f62ff, white, radius 8px |
| Navigation control | 36px high, 15px / 20px, weight 600, padding 8px 12px, radius 8px |
| Border token | --border: #dce3ee |

Typefully's signed-in and Postly's signed-in composer styles were not measured directly. The values above are only those measured on the public pages.

## Implementation target

1. One account selector at the top of the composer. Show account avatars with channel badges for the current brand, selected state, and search/expand for all channels. Put bundles such as Go live everywhere inside this selector as quick selections.
2. Directly below, one tab row: All/Original, then one tab per selected channel. Mark customized channels.
3. All/Original edits the shared copy. A channel tab edits that channel's custom copy on the left and shows that channel's live visual preview on the right. Include a control to restore the original copy.
4. Remove the duplicate Destinations selector and the separate channel-switching controls. Keep channel-specific settings contextual to the active tab.
5. Publishing and payload Preview use exactly the same selected channels.

The Open Publisher implementation keeps its own dark and light theme tokens. Sizes and layout proposed for Open Publisher, distinct from the measured reference values: 36px account avatars, 40px tabs, 24px gutter between editor and preview, two equal columns on desktop, stacked columns below 900px, and a 150ms color transition.

## Typefully shell and brands

The primary visual reference is [the Typefully live map](reference/typefully-2026-12-31/MAP.md).
The same directory contains the earlier specification and screenshots.

- The sidebar is 260 px wide. Its brand switcher persists in the browser and filters the draft library, queue, calendar, and planning views.
- New drafts use the active brand. The composer brand selector also works before the first save.
- Drafts, Queue, and Posted show drafts according to confirmed publication records. Filters support search, sorting, platforms, and shared tags.
- Alt+1, Alt+2, and Alt+3 switch library views. Press / to filter drafts, Alt+Shift+B to switch brands, and Cmd/Ctrl+. to start a new draft.
