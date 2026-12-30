# Typefully Visual Reference (Open Publisher Night 2)

Source: https://typefully.com (captured 2026-12-29, 1440x900 desktop)

## 1. Core Aesthetic
**Crisp Editorial Writing Studio** — A distraction-free, keyboard-first social writing environment that feels like a calm native macOS/Linear-grade writing app rather than a developer dashboard. Generous breathing room around the central writing column, razor-sharp 1px neutral borders, zero visual noise, and high-contrast primary actions only where decisions happen (Schedule & Publish).

## 2. Color Palette

### Light Mode (Default Editorial Reference)
| Color Name | Hex Code | Usage Context |
|---|---|---|
| Canvas White | `#FFFFFF` | Main writing canvas and card surfaces |
| Sidebar Stone | `#F7F7F8` | Left navigation + drafts sidebar |
| Subtle Hover | `#EFEFF1` | Hover states, segmented control tracks, pill backgrounds |
| Hairline Border | `#E6E6E9` | 1px dividers, card borders, input borders |
| Ink Primary | `#111113` | Headlines, composer body copy, active nav items |
| Ink Secondary | `#52525B` | Subtitles, metadata, inactive nav items |
| Ink Muted | `#8E8E98` | Placeholders, timestamps, character counters |
| Action Blue | `#0E8BF1` | Primary CTA ("Publish" / "Guardar" / active ring) |
| Schedule Amber | `#E57A1F` | Secondary primary CTA ("Schedule ->" / "Simular lote") |
| Status Green | `#16A34A` | Saved indicator, dry-run safe badge, ready states |
| Status Rose | `#DC2626` | Character limit exceeded, destructive actions |

### Dark Mode (Typefully Studio Dark)
| Color Name | Hex Code | Usage Context |
|---|---|---|
| Canvas Obsidian | `#111113` | Main writing canvas (neutral zinc, NOT washed-out navy) |
| Sidebar Charcoal | `#161619` | Left sidebar, top bar, elevated rails |
| Surface Card | `#1C1C20` | Thread cards, modals, preview cards, popovers |
| Subtle Hover | `#26262B` | Interactive hovers, segmented track |
| Hairline Border | `#27272D` | 1px crisp neutral borders |
| Ink Primary | `#FAFAFA` | Headlines, composer body copy |
| Ink Secondary | `#A1A1AA` | Labels, secondary descriptions |
| Ink Muted | `#71717A` | Placeholders, character count hints |
| Action Blue | `#3898FF` | Primary CTA, focus rings, active channel pill |
| Schedule Amber | `#F28B30` | Schedule / Queue action button |
| Status Green | `#22C55E` | Dry-run active badge, saved checkmark |
| Status Rose | `#F87171` | Over-limit warning, errors |

## 3. Typography System
- **Display & UI**: Geist Sans / Inter / -apple-system, BlinkMacSystemFont, sans-serif
- **Monospace**: Geist Mono / ui-monospace (timestamps, character counters, shortcut kbd badges, payloads)
- **Scale**:
  - Page H1: `22px–24px`, weight `600`, tracking `-0.025em`, line-height `1.2` (compact, never oversized hero banners on app screens)
  - Composer Body: `16px`, weight `400`, line-height `1.6`, max-width `620px` centered column
  - Section H2: `15px`, weight `600`, tracking `-0.015em`
  - UI Body / Controls: `13px–14px`, weight `500`
  - Micro / Badges / Counters: `11px–12px`, tabular-nums (`font-variant-numeric: tabular-nums`)

## 4. Key Design Elements
- `three-pane-studio`: Left sidebar (256px drafts/nav) + Center writing canvas (flex-1, centered 620px thread cards) + Collapsible Right live preview / orchestration rail (380px–420px).
- `compact-top-chrome`: Single sleek 48px top bar with platform toggle pills, autosave pill, Schedule/Publish actions, and theme switcher. Zero double headers or oversized onboarding banners pushing the editor below the fold.
- `connected-thread-cards`: Vertical thread spine linking tweet/post cards with circular character-count progress rings, inline media dropzones, and one-click "+ Add post" or triple-Enter splitting.
- `segmented-pill-tabs`: Soft rounded pill switchers (`Drafts | Queue`, `Write | Preview`) with subtle 150ms cubic-bezier(0.2, 0, 0, 1) transitions.
- `hairline-neutral-surfaces`: 1px crisp neutral borders, zero generic purple gradients, zero em dashes, zero pulsing animations.
- `keyboard-first-badges`: Subtle `Cmd+K`, `Cmd+Enter`, `Cmd+S` kbd hints.

## 5. Visual Concept
Open Publisher transforms from a heavy multi-panel engineering console into a calm, fast, Typefully-grade editorial studio built on Notion CMS and multi-provider orchestration (Typefully, Postly, Composio, Native APIs) in strict dry-run mode.

