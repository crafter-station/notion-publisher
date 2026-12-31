# Open Publisher landing design tokens

Captured 31 December 2026. Values marked **measured** come from live pages (Firecrawl branding plus the public Typefully composer notes in `docs/open-publisher/COMPOSER-REFERENCE.md`). Values marked **adapted** are the landing implementation, mapped onto Open Publisher (dark studio from `publisher-web/app/globals.css`) without copying Linear indigo or Typefully customer logos.

References used (not mixed with other 21st start-page styles):

- [Typefully](https://typefully.com): writing-studio product, action blue, 4px rhythm, 9.6px control radius. 21st was not used as a Typefully source.
- [Linear](https://linear.app): dark marketing composition, hairline inset borders, layered shadows, pill inverse CTA. Section: [linear.app/02-section](https://21st.dev/community/sites?site=linear.app&section=02-section).
- [Raycast](https://www.raycast.com): local Mac-app hero posture and pill nav, not the red wash. Section: [www.raycast.com/01-section](https://21st.dev/community/sites?site=www.raycast.com&section=01-section).

Personal 21st Taste for this repo was empty. Direction is Linear composition + Typefully action color on the Open Publisher dark canvas.

## Typefully (measured)

| Token | Value | Role |
| --- | --- | --- |
| Background | `#FFFFFF` | Marketing canvas (light). Product studio dark is separate. |
| Ink | `#354450` | Body |
| Primary / accent | `#199AF5` | Publish, links, focus |
| Secondary ink | `#5C6D7A` | Inactive chrome |
| Button radius | `9.6px` | Primary and secondary |
| Body | Inter, `14.5px` | Branding extractor |
| H1 | Inter, `44px` | Branding extractor (composer/marketing mix) |
| H2 | `36px` | |
| Spacing base | `4px` | |
| Primary shadow | `0 0 0 1px rgba(25,154,245,0.2), 0 1px 3px -1px rgba(0,0,0,0.04), 0 1px 4px -1px rgba(0,0,0,0.04)` | |
| Motion (composer, 2026-12-31) | `150ms cubic-bezier(0.2, 0, 0, 1)` | Pills |

Composer-reference extras (public page, 1440x1000): Publish `13.5px / 17.55px` weight 600, padding `0 10px`, active platform `#050506`.

## Linear (measured)

| Token | Value | Role |
| --- | --- | --- |
| Canvas | `#0F1011` | Page |
| Ink | `#F7F8F8` | Headings |
| Surface | `#1A1A1B` | Cards |
| Primary CTA | `#E5E5E6` on `#08090A`, radius `9999px` | Get started |
| Secondary CTA | inset `rgba(255,255,255,0.03) 0 0 0 1px, rgba(255,255,255,0.04) 0 1px 0 0`, outer `rgba(0,0,0,0.6) 0 0 0 1px` | Contact |
| Brand accent | `#5E6AD2` | **Not used.** Linear-only. No generic indigo on this landing. |
| Highlight | `#E4F222` | **Not used.** No role on Open Publisher. |
| Font | Inter / SF Pro Display | Headings and body |
| Branding H1 | `44px` | Extractor. The 1440 hero *looks* larger; we treat 44px as a mid heading, not display. |
| Spacing base | `4px` | |
| Card radius | `15px` | Product frame |
| Card edge | `inset 0 0 0 1px rgba(255,255,255,0.08)` | Hairline |
| Shadow sm | `0 0 0 1px rgba(255,255,255,0.137), 0 0.5px 1px 1px rgba(0,0,0,0.3)` | |
| Shadow md | `0 0 0 1px rgba(0,0,0,0.6), 0 4px 4px rgba(0,0,0,0.1)` | |
| Shadow lg | `0 4px 24px rgba(0,0,0,0.4)` | |
| Shadow xl | `0 4px 40px rgba(0,0,0,0.1), 0 3px 20px / 12px / 8px rgba(0,0,0,0.125)` | Product stage |
| Inner | `inset 0 0 0 1px rgba(255,255,255,0.03), inset 0 1px 0 rgba(255,255,255,0.04)` | Secondary controls |

## Open Publisher product canvas (existing, `globals.css`)

| Token | Value |
| --- | --- |
| Canvas | `#111113` |
| Chrome | `#161619` |
| Surface | `#1C1C20` |
| Line | `#27272D` |
| Ink | `#FAFAFA` |
| Quiet | `#A1A1AA` |
| Action blue | `#3898FF` (dark) / `#0E8BF1` (light) |
| Amber | `#F28B30` |
| Motion | `150ms cubic-bezier(0.2, 0, 0, 1)` |

## Landing implementation (adapted)

Grid: 12 columns, max content `1240px`, gutter `24px` (`16px` below 720px), outer inset `24px` / `48px`. Vertical rhythm `4px`. Section padding `96px` mobile / `128px` desktop (24 / 32 steps). Ink at display is `#E8E8EA` (~91% of white; body quiet `#9AA0A8` so secondary stays ~AA). Accent is **only** Typefully `#199AF5`, used for the waitlist CTA, focus ring, the active provider in the map, and the Pro card edge. Inverse Linear pill is **only** Star on GitHub. Amber is **only** the Mac-coming chip.

| Token | CSS variable | Value |
| --- | --- | --- |
| Canvas | `--canvas` | `#0F1011` |
| Chrome | `--chrome` | `#141516` |
| Surface | `--surface` | `#1A1A1B` |
| Hairline | `--hairline` | `rgba(255,255,255,0.08)` |
| Ink | `--ink` | `#E8E8EA` |
| Quiet | `--quiet` | `#9AA0A8` |
| Mute | `--mute` | `#6E737A` |
| Accent | `--accent` | `#199AF5` |
| Accent button | `--accent-btn` | `#0F74C8` (darker Typefully blue so waitlist labels meet 4.5:1 on white) |
| Inverse | `--inverse` | `#E5E5E6` |
| Inverse ink | `--inverse-ink` | `#08090A` |
| Amber | `--amber` | `#F28B30` |
| Radius control | `--radius-control` | `9.6px` |
| Radius pill | `--radius-pill` | `9999px` |
| Radius card | `--radius-card` | `16px` |
| Display | `clamp(48px, 9.2vw, 96px)` | weight 500, tracking `-0.044em` (~-4.4%), leading `0.92` |
| Title | `clamp(32px, 4.2vw, 48px)` | weight 500, tracking `-0.032em`, leading `1.06` |
| Count statement | `clamp(36px, 5.4vw, 56px)` | tabular-nums, tracking `-0.04em` |
| Body | `16px / 24px` (lede `18px / 28px`) | weight 400 |
| Small | `13px / 20px` | weight 400 |
| Micro | `11px / 16px` | weight 500, `tabular-nums`, label tracking `0.08em` |
| Ease out | `--ease` | `cubic-bezier(0.2, 0, 0, 1)` |
| Ease spring | `--spring` | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Hover | `180ms` | |
| Reveal | `640ms` stagger `80ms` | |
| Cascade | `920ms` spring, delay `90ms * n` | |
| Grain | `3.5%` overlay | |

`prefers-reduced-motion: reduce` sets all of the above durations to `1ms` and shows the cascade in its rest state.
