# Open Publisher Night Two Plan (2026-12-29 -> 2026-12-30)

Objective: Make Open Publisher work end-to-end in dry-run mode with UI and UX at Typefully's level (clean distraction-free composer, thread splitting, live per-channel preview, keyboard-first flow, smooth autosave, visual queue/calendar slots, light/dark neutral theme, zero AI slop).

## Baseline Audit (2026-12-29 22:48 Lima)
- Repo: `crafter-station/notion-publisher`, branch `feat/open-publisher-web` (PR #26).
- Verification baseline: `typecheck` PASS, `lint` PASS, `test:dry-run` 21/21 PASS.
- Visual & UX defects captured across all 9 routes (desktop 1440x900 + mobile 390x844):
  1. **Composer buried below the fold**: 450px+ of stacked headers, H1, 4-card Quickstart banner, and Publication Set box push the writing textarea off-screen at 1440x900.
  2. **Washed-out navy dashboard aesthetic + no Light/Dark toggle**: Hardcoded `#0B111B` navy theme with heavy blue borders instead of Typefully's crisp neutral dark (`#111113`) and light (`#FFFFFF`) studio palette.
  3. **Sidebar clipping & duplicate navigation**: Left sidebar clips the "Load Dry-Run Demo Campaign" CTA and duplicates the 9-item top bar.
  4. **Calendar buried under 8 window-config cards**: `/calendar` renders all 8 America/Lima channel window editors above the actual calendar grid.
  5. **Connectors page leads with Postiz**: Ignacio does not use Postiz self-host; Typefully, Postly, Composio, and Native APIs should be first-class, with Postiz compatibility tucked into a secondary tab.
  6. **Unauthenticated local routes show raw error**: Direct visits to `/queue` or `/connectors` without a local session cookie render orange `Inicia sesión para continuar.` instead of a clean 1-click local sign-in card.
  7. **Composer UX gaps vs Typefully**: Needs smooth debounced autosave with live status indicator, connected thread cards with circular character-count rings and keyboard thread splitting (`Cmd+Enter` / `+ Add post`), side-by-side live channel preview toggle, and clean keyboard shortcuts (`Cmd+K`, `Cmd+S`, `Cmd+N`).

## Execution Slices (Strict Dry-Run, Green CI After Every Slice)

### Slice N2-1: Typefully Neutral Design System, Light/Dark Theme & Compact Chrome
- Refactor `app/dispatch.css` and `app/globals.css` to Typefully's neutral dark (`#111113`) and light (`#FFFFFF`) token system (`taste/typefully/design-tokens.json`).
- Add a Light/Dark theme toggle in `AppNav` persisted to `localStorage` (defaulting to dark, instant switch via `data-theme` / `dark` class).
- Slim `AppNav` to a crisp 48px bar, preserve `.op-nav`, `navOverflow === 0`, `main#main-content`, and all accessibility landmarks.
- Compact `DryRunQuickstart` into a sleek 1-row collapsible strip (preserving `[data-quickstart-banner="true"]` and all 4 `[data-quickstart-step]` items) so the Composer is immediately visible above the fold on 1440x900!
- Fix left sidebar clipping and remove redundant visual clutter.

### Slice N2-2: Typefully-Grade Composer UX (Autosave, Thread Spine, Character Rings, Side-by-Side Live Preview)
- Upgrade `app/page.tsx` composer into a true 3-pane Typefully studio:
  - Left rail: clean drafts list with search/filter, `+ Nuevo borrador`, and compact demo seed CTA (no clipping).
  - Center canvas: distraction-free writing surface with connected thread spine, circular SVG character-count ring per post (with `tabular-nums`), one-click "+ Add post" and `Cmd+Shift+Enter` split, smooth debounced autosave (`Guardando...` -> `Guardado`) without losing manual `Guardar borrador` button, and clean collapsible drawer/toolbar for Snippets, UTM builder, and First-comment auto-plug (keeping all labels/selectors for `test:ui-smoke`).
  - Right rail: toggleable **Live Realistic Preview** (X, Threads, LinkedIn, Bluesky, Dev.to, Reddit) side-by-side with the editor + clean Orchestration & Schedule actions (warm amber Schedule button + sky blue Save/Simulate).

### Slice N2-3: Calendar, Queue & Time Slots UX Overhaul
- On `/calendar`: Put the interactive Week/Month/Agenda Calendar FIRST above the fold! Move the 8 America/Lima channel window editors into a collapsible drawer / "Ventanas horarias" tab so users see their schedule immediately.
- On `/queue`: Typefully-style scannable queue cards with channel badges, Lima slot pills, inline preview toggle, clean status filters, and friendly 1-click local sign-in card if session cookie is missing.

### Slice N2-4: Connectors, Sources (Notion CMS), Media & Settings Polish
- On `/connectors`: Elevate **Typefully, Postly, Composio, and Native APIs** as the primary provider grid with clear setup guides & dry-run probe status; move the Clean-Room Postiz Payload Inspector into a secondary collapsible/tabbed "Compatibilidad Postiz (avanzado)" section.
- On `/sources`, `/media`, `/reviews`, `/analytics`, `/settings`: Apply the unified neutral studio styling, fix unauthenticated local fallback cards, ensure zero horizontal overflow on 390px mobile, and verify end-to-end dry-run Notion fixture import -> edit -> preview -> schedule -> queue flow.

### Slice N2-5: Final Visual Comparison & Verification Gate
- Run `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:dry-run` (21/21), and `npm run test:ui-smoke`.
- Capture desktop (1440x900) and mobile (390x844) screenshots of every route in both Dark and Light modes, compare against `taste/typefully/reference-desktop.png`, and fix any remaining visual rough edges.
- Update `docs/open-publisher/NIGHT-REPORT-2026-12-30.md` and refresh `localhost:3000`.

