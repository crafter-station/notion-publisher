# Open Publisher Night Two Report (2026-12-30)

## Run 1 (2026-12-29 22:45 - 23:20 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model used**: Codex 6.3 (`gpt-6.3-astra`) via `codex exec` on Mac (worktree `/Users/nuevousuario/orca/workspaces/notion-publisher/open-publisher-web`)
- **Commits pushed**:
  - `5cd47de` — `chore(open-publisher): commit pending night-one docs and verification check fixes` (7 useful files committed; `AGENTS.md` left untouched)
  - `942a8f1` — `docs(open-publisher): add Typefully visual reference tokens and Night 2 plan` (`taste/typefully/visual-reference.md`, `design-tokens.json`, `reference-desktop.png`, `docs/open-publisher/NIGHT2-PLAN.md`)
  - `f5180d4` — `feat(slice-n2-1): Typefully neutral dark/light design system, 48px chrome, above-the-fold composer, and local sign-in fallback`
  - `f452045` — `feat(slice-n2-2): Typefully composer UX with thread spine, SVG char rings, quick platform pills, autosave, split preview, and draft search`
  - `b159b13` — `feat(slice-n2-3): move calendar above the fold, prioritize Typefully/Postly/Composio/native connectors, and auto-grow composer textarea`

### Verification
- `npm run typecheck`: PASS
- `npm run lint`: PASS
- `npm run build`: PASS
- `npm run test:dry-run`: **21/21 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 21 screenshots, 0 console/page/HTTP errors)

### What now works
- Typefully neutral zinc dark (`#111113`) and crisp light (`#FFFFFF`) design system with persistent Sun/Moon theme switcher in `AppNav`.
- Compact 48px top bar and single-row collapsible Quickstart strip so the Composer (`#post-0`) is immediately visible above the fold at 1440x900 with zero sidebar clipping.
- Friendly 1-click local sign-in banner (`LocalSignIn`) across routes when opened without a local session cookie.
- Typefully-grade Composer UX: connected thread spine with `CS` avatar, circular SVG character-count rings (`tabular-nums`), auto-growing textarea (`min-height: 124px`), keyboard shortcuts (`Cmd+Shift+Enter` to add thread post, `Cmd+S` to save), quick 7-channel toggle pills + full 50-channel selector, 1.4s debounced autosave with live status pill, desktop Split Live-Preview mode (`Dividida`), and instant left-rail draft search.
- `/calendar` now shows the interactive Week/Month/Agenda calendar and detail preview drawer immediately above the fold, with the 8 America/Lima channel window editors tucked into a clean collapsible accordion below.
- `/connectors` now leads with **Typefully, Postly, Composio, and Native APIs** plus channel routing rules, with the Clean-Room Postiz Payload Inspector tucked into a collapsible advanced compatibility section.

### Remaining for Run 2 (Exact Next Slice)
- **Slice N2-4**: Polish `/sources` (Notion CMS bridge + one-click fixture import -> composer flow), `/media` (upload/drag-drop/variant badges visual polish), `/queue` (Typefully-style scannable queue cards with inline preview & slot pills), `/reviews`, `/analytics`, and `/settings` to match the exact visual density and light/dark contrast of the redesigned Composer & Calendar, plus unify any remaining mixed Spanish/English UI copy that is not locked by test assertions.



## Run 2 (2026-12-29 23:16 - 23:44 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model used**: Codex 6.3 (`gpt-6.3-astra`) via `codex exec` on Mac (worktree `/Users/nuevousuario/orca/workspaces/notion-publisher/open-publisher-web`)
- **Commits pushed**:
  - `1ef0fc0` - `feat(slice-n2-4a): polish queue, media, and reviews to Typefully studio density`
  - `b54d1bc` - `feat(slice-n2-4b): polish sources, analytics, settings, media pills, and unify Spanish UI copy`
  - `2f6f96f` - `fix(slice-n2-5): fix mobile queue tabs stacking and desktop Notion diff table column wrap`

### Verification
- `npm run typecheck`: PASS
- `npm run lint`: PASS
- `npm run build`: PASS
- `npm run test:dry-run`: **21/21 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 21 screenshots, 0 console/page/HTTP errors)
- **Light-mode & End-to-End Dry-Run Flow Audit**: Verified all 9 routes in Light mode (zero horizontal overflow, zero dark-surface bleed) plus Notion fixture import -> open in Composer -> Split Live Preview (`Dividida`).

### What now works
- `/queue`: compact header with grouped import/export actions, single-row horizontal KPI strip (`tabular-nums`), single-line America/Lima timestamp pills, and fixed 390px mobile horizontal segmented switcher (`Ejecuciones | Campañas`).
- `/media`: replaced 12-badge debug tag walls with calm studio cards, compact `1080x1920 · 9:16 · 18s` metadata, crisp single-line provider readiness chips (`Postly`, `Typefully sin Pro`, `Dev.to`), and collapsible per-channel compatibility details.
- `/reviews`: fixed wrapped-title channel icon alignment on A3 decision rows, compacted KPI strip and filter bar, and aligned Team Roles panel contrast for Dark/Light modes.
- `/sources`: calm neutral Notion Publisher DB Bridge with muted secondary copy, crisp non-wrapping first column on the 6-row diff table, and one-click fixture import with direct link to open the created draft in the Composer.
- `/analytics` and `/settings`: removed non-link bright blue subtext on KPI cards, compacted headers so charts and MCP JSON configuration sit above the fold, and verified crisp Dark/Light contrast.
- Unified remaining non-locked mixed English/Spanish UI copy across navigation, Quickstart, empty states, and Connectors (`Atajos ⌘K`, `Simulación`, `Estado de cuentas y credenciales`, `Comprobar conexiones`).

### Remaining / Next Slice (Run 3)
- **Slice N2-6 (Interactive Micro-Polish & Keyboard-First Flows)**: Deepen Typefully-level interactive polish inside the Composer (drag-and-drop / reorder thread posts feedback, inline media dropzone feel, smooth empty-to-first-post onboarding, keyboard shortcut cheat sheet inside Quick-Jump, and connector setup step-by-step dry-run wizard on `/connectors`).



## Run 3 (2026-12-29 23:43 - 2026-12-30 00:25 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model used**: Codex 6.3 (`gpt-6.3-astra`) via Orca CLI (`orca agent launch --agent codex --model gpt-6.3-astra`) for Slice N2-6A; coordinator fixed two lint issues in `components/app-nav.tsx` and an unconsumed fetch response stream in `components/local-sign-in.tsx` that blocked Playwright `networkidle`.
- **Model quota note**: Codex 6.3 hit its usage limit right after Slice N2-6A (resets at 03:53 America/Lima). `antigravity` (`claude-opus-5-5`, `gemini-4-neon`) is available in Orca for Run 4 until Codex 6.3 resets.
- **Commits pushed**:
  - `8389bcb` - `feat(slice-n2-6a): default UI to English with EN/ES switch and seamless localhost dev entry`

### Verification
- `npm run typecheck`: PASS
- `npm run lint`: PASS
- `npm run build`: PASS
- `npm run test:dry-run`: **21/21 PASS** (unauthenticated `/api/v1/*` 401 security checks intact)
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 21 screenshots, 0 console/page/HTTP errors)
- **Fresh-browser localhost audit**: Verified `GET /` returns `HTTP/1.1 200 OK` (no 302 redirect to `/signin-with-chatgpt`) and a zero-cookie browser context visiting `http://localhost:3000/` auto-bootstraps the local dev cookie and lands directly in the English Composer (`H1: Composer`, no sign-in wall, zero external requests).
- **Screenshots saved on box**: `/workspace/open-publisher-night2/run3/` (all 21 desktop + mobile PNGs from `8389bcb`).

### What now works
- **English-first default UI across all 9 routes** (`Composer`, `Queue`, `Calendar`, `Media`, `Connectors`, `Analytics`, `Sources`, `Reviews`, `Settings`), with `<html lang="en">` and a compact `EN / ES` locale toggle in the 48px top bar (`lib/i18n.ts`, persisted to `localStorage`, zero nav overflow).
- **Seamless localhost dev entry**: `LocalSession` (`components/local-sign-in.tsx`) silently bootstraps `__sites_local_auth` on `localhost` / `127.0.0.1` when `/api/v1/session` returns 401 (consuming response bodies so `networkidle` settles in <1s), while preserving API 401 enforcement and keeping the manual `Enter local studio` fallback card.

### Remaining / Next Slice (Run 4)
- **Slice N2-6B (Interactive Micro-Polish, Shortcuts Sheet & Guided Dry-Run Connector Wizard)**:
  - Composer thread reordering via drag-and-drop handle + `Alt+ArrowUp` / `Alt+ArrowDown` keyboard reordering and `Cmd+Shift+Enter` split focus.
  - Inline media drag-and-drop dropzone inside the Composer wired to dry-run `/api/v1/media`.
  - Keyboard shortcuts sheet inside `Cmd+K` Quick Jump palette (plus `?` trigger).
  - 3-step guided dry-run setup wizard on `/connectors` for Typefully, Postly, Composio, and Native APIs (env checklist + copyable `.env.local` template + dry-run probe + Open in Composer handoff).
  - Note for Run 4: use `antigravity` (`claude-opus-5-5` or `gemini-4-neon`) until Codex 6.3 resets at 03:53 America/Lima.


## Run 4 (2026-12-30 00:22 - 00:56 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Models used**: `antigravity` via Orca CLI (`orca agent launch --agent antigravity`). `claude-opus-5-5` exited after 8s with no assistant output, so both slices ran on `gemini-4-neon` (Codex 6.3 resets at 03:53 America/Lima).
- **Commits pushed**:
  - `65d5dfa` - `feat(slice-n2-6b): thread reordering, composer media dropzone, Cmd+K shortcuts sheet, and guided dry-run connector wizard`
  - `94d00c5` - `feat(slice-n2-7): add Composer Focus mode, Copy thread, Duplicate draft, Queue edit jump, and light-mode token polish`

### Verification
- `npm run typecheck`: PASS (`tsc --noEmit`, 0 errors)
- `npm run lint`: PASS (`oxlint`, 0 warnings, 0 errors)
- `npm run build`: PASS (`vinext build`)
- `npm run test:dry-run`: **21/21 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 21 screenshots, 0 console/page/HTTP errors, `navOverflow === 0`, 0 horizontal overflow)
- **Visual audit & slop check**: Verified zero em dashes, zero generic purple gradients, and zero generic pulse animations in both diffs; visually inspected Run 4 desktop + mobile screenshots (`01-editor-desktop.png`, `02-queue-desktop.png`, `04-connectors-desktop.png`, `11-editor-mobile.png`).
- **Screenshots saved on box**: `/workspace/open-publisher-night2/run4/` (all 21 desktop + mobile PNGs from `94d00c5`).

### What now works
- **Composer thread reordering**: HTML5 drag-and-drop handle (`GripVertical`) with neutral drop highlight + keyboard reordering (`Alt+ArrowUp` / `Alt+ArrowDown` preserving focus) + `Cmd+Shift+Enter` split with focus following the new post + calm 1-line onboarding hint on empty first post.
- **Inline Composer media dropzone**: Drag-and-drop files or click compact attach wired to dry-run `/api/v1/media`, showing attached media chips (filename, MIME, `tabular-nums` size, remove action).
- **Keyboard shortcuts sheet**: `Commands | Shortcuts` tabs inside `Cmd+K` Quick Jump plus direct `?` trigger outside text inputs, listing all working shortcuts (including `Cmd+Shift+F` Focus mode and `Esc` closing both palette and calendar detail drawer).
- **Guided 3-step Dry-Run Setup Wizard on `/connectors`**: Choose primary provider (Typefully, Postly, Composio, Native APIs) with explicit X/Threads separation note, view env variable checklist (no secret inputs) with 1-click `.env.local` template copy, run dry-run `POST /api/v1/connectors/probe`, and jump straight to `Open in Composer`.
- **Composer Focus Mode, Copy Thread & Duplicate Draft**: `Cmd+Shift+F` / `Focus` button collapses sidebars and centers a 680px distraction-free writing column; 1-click `Copy thread` with `Copied` state; `Duplicate` draft action; fixed right-rail `Copy variant` select padding.
- **Queue polish & Light Mode token audit**: `Edit in Composer` (`/?draft=<id>`) button on queue cards, `tabular-nums` counts on queue filter pills, and semantic CSS tokens verified for both Dark (`#111113`) and Light (`#FFFFFF`) modes.

### Minor gaps / Next Slice (Run 5)
- **Slice N2-8 (Calendar & Mobile Polish + Real Interactive Verification)**:
  - Fix minor mobile channel-pill aspect ratio on `/ ` (active `X` pill renders slightly tall/circular on 390px).
  - Add direct `Edit in Composer` and quick-reschedule slot picker inside `/calendar` detail drawer so users can adjust Lima slots without leaving the calendar.
  - Capture Light-mode desktop + mobile screenshots alongside Dark-mode screenshots for side-by-side comparison against `taste/typefully/reference-desktop.png`.
  - Add Playwright assertions covering Focus mode toggle, `?` shortcuts sheet, thread `Alt+ArrowDown` reorder, and the `/connectors` 3-step wizard progression.


## Run 5 (2026-12-30 00:54 - 01:22 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Models used**: `antigravity` via Orca CLI (`orca agent launch --agent antigravity`). Tested `claude-opus-5-5` once as requested (exited in ~6s with no assistant output), then ran both Slice N2-8 and Slice N2-9 on `gemini-4-neon` (Codex 6.3 resets at 03:53 America/Lima).
- **Commits pushed**:
  - `29f29f8` - `feat(slice-n2-8): fix mobile X pill aspect ratio, add Calendar drawer Edit in Composer and Lima reschedule, and expand Playwright interactive and light-mode checks`
  - `32ca411` - `feat(slice-n2-9): add Playwright E2E dry-run journey suite and fix reload persistence, Lima scheduling, A3 reviews, and Notion fixture import`

### Verification
- `npm run typecheck`: PASS (`tsc --noEmit`, 0 errors)
- `npm run lint`: PASS (`oxlint`, 0 warnings, 0 errors)
- `npm run build`: PASS (`vinext build`)
- `npm run test:dry-run`: **21/21 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 25 dark + light screenshots, 0 console/page/HTTP errors, interactive assertions for Focus mode, `?` shortcuts sheet, `Alt+ArrowDown` thread reorder, 3-step `/connectors` wizard, mobile `X` pill geometry, and `/calendar` drawer Edit + Lima reschedule)
- `npm run test:e2e-journey`: **PASS** (new isolated Playwright E2E suite on port 3017; verifies `GET /` returns HTTP 200 OK without redirect, full 10-step Creator Workflow with reload persistence + 5-step Notion fixture import into Composer with reload persistence, 0 console/page/HTTP errors)
- **Visual & slop audit**: Verified zero em dashes, zero generic purple gradients, and zero generic pulse animations in all diffs; visually compared Light-mode Composer (`22-editor-light-desktop.png`) side-by-side against `taste/typefully/reference-desktop.png`, plus mobile Light-mode (`23-editor-light-mobile.png`), Calendar Light-mode (`24-calendar-light-desktop.png`), and the 3 E2E journey screenshots.
- **Screenshots saved on box**: `/workspace/open-publisher-night2/run5/` (dark + light Composer/Calendar desktop & mobile, `typefully-reference-desktop.png`, plus `e2e-01-composer-thread-media-preview.png`, `e2e-02-calendar-queue-scheduled.png`, `e2e-03-notion-imported-draft.png`).

### What now works (including real functional bugs fixed in Slice N2-9)
- **Mobile `X` pill & Calendar drawer (Slice N2-8)**: Fixed 390px mobile `X` channel pill aspect ratio (`min-width: 48px`, `height: 32px`, single-line); added prominent `Edit in Composer` (`/?draft=<id>`) button and stable 1-click America/Lima quick-reschedule feedback inside `/calendar` detail drawer.
- **Composer reload persistence & draft URL sync**: Saving or loading a draft updates the URL to `/?draft=<id>`, autosave now persists `mediaIds` and `channelSettings` alongside copy, and stable `draftSessionKey` prevents losing multi-channel selection, schedule state, or active media uploads when switching preview tabs or saving.
- **Media attachment on unsaved drafts**: `MediaManager` auto-creates the draft via `onEnsureDraft` before uploading to dry-run `/api/v1/media`, and immediately hydrates preview media metadata for Preview / Split preview.
- **Timezone-safe America/Lima scheduling**: Replaced browser-local `new Date(schedule)` parsing in `orchestration-panel.tsx` and `dispatch-ui.tsx` with `limaLocalInputToUtcIso`, `limaInputFromIso`, and `formatLimaStamp` (verified with Playwright running in `UTC`).
- **A3 approvals in `/reviews`**: Simulated runs awaiting A3 now surface directly in `/reviews` under `Simulated runs awaiting A3` with persistent 1-click dry-run approval (`POST /api/v1/approvals`).
- **Notion dry-run fixture import**: `POST /api/v1/notion/import` now supports `fixtureId` / `fixture-...` records in strict dry-run (`notionWritten: false`), and `/sources` imports directly into `/?draft=<id>` with full reload persistence.

### Still open / Next Slice (Run 6)
- **Slice N2-10 (Deep Functional Audit of Remaining Flows & Edge Cases)**:
  - E2E Playwright coverage for Queue actions (pause/resume/cancel/duplicate/export handoff), Media library (`/media`) upload/delete/reuse across drafts, Publication Sets creation and filtering, Campaigns/Presets save & apply, and Settings safety-audit + token management.
  - Visual polish pass on `/calendar` Month view density when many slots stack on one day (e.g. "+N more" collapse or compact chip toggle) so busy days stay scannable like Typefully's calendar.
  - Keep Codex 6.3 (`gpt-6.3-astra`) ready to resume after 03:53 America/Lima; until then continue with `antigravity` (`gemini-4-neon`).


## Run 6 (2026-12-30 01:21 - 01:55 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model used**: `antigravity` (`gemini-4-neon`) via Orca CLI (`orca agent launch --agent antigravity --model gemini-4-neon`) for both Slice N2-10 and Slice N2-11 (Codex 6.3 resets at 03:53 America/Lima).
- **Commits pushed**:
  - `cc6bad9` - `feat(slice-n2-10): add Calendar month +N more collapse, Queue pause/resume and set filter, Media library upload/reuse, and secondary E2E suite`
  - `fc9c33b` - `feat(slice-n2-11): add Composer auto-split thread, stats footer, inline draft delete, Calendar drawer preview fix, and Analytics light-mode polish`

### Verification
- `npm run typecheck`: PASS (`tsc --noEmit`, 0 errors)
- `npm run lint`: PASS (`oxlint`, 0 warnings, 0 errors across 273 files)
- `npm run build`: PASS (`vinext build`)
- `npm run test:dry-run`: **21/21 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 26 dark + light screenshots including `26-analytics-light-desktop.png`, 0 console/page/HTTP errors)
- `npm run test:e2e-journey`: **PASS** (Journeys A + B + C covering Creator Workflow, Notion fixture import, Queue pause/resume/cancel/export, Media library upload/reuse/delete, Publication Sets, Campaign Presets, Settings safety audit & token lifecycle, Calendar Month `+N more` collapse/expand & Channel preview, Composer auto-split thread + stats footer + safe inline draft delete, and Analytics range switching; 0 console/page/HTTP errors, 9 screenshots)
- **Visual & slop audit**: Verified zero em dashes, zero generic purple gradients, and zero generic pulse animations in both diffs; visually inspected Run 6 screenshots (`01-editor-desktop.png`, `26-analytics-light-desktop.png`, `e2e-04-queue-secondary-flows.png`, `e2e-05-media-library-upload.png`, `e2e-06-settings-safety-audit.png`, `e2e-07-calendar-month-more-collapsed.png`, `e2e-08-calendar-month-more-expanded.png`).
- **Screenshots saved on box**: `/workspace/open-publisher-night2/run6/`

### What now works
- **Calendar Month `+N more` collapse & reliable Drawer Preview**: Busy days with 4+ slots render 3 compact chips + a `+N more` button (`tabular-nums`) opening an anchored scrollable popover (`<= 2px` grid height delta, `Escape` / `Show less`), and `CalendarDetailDrawer` decouples `/api/v1/queue/:id` from `notion/writeback-preview` so Channel preview renders reliably with a `Retry preview` fallback.
- **Queue Pause/Resume, Publication Set filter & JSON Handoff export**: `PATCH /api/v1/queue/:id` persists Pause/Resume in D1 `targets_json`, `/queue` supports `Paused` and Publication Set filtering, and header JSON/Markdown exports route through `/api/v1/queue/export`.
- **Media Library direct upload & cross-draft reuse**: `/media` includes a dry-run `Upload media` button and `Attach in Composer` handoff (`/?draft=<id>&attachMedia=<mediaId>`), and media readiness validation is scoped to `workspace_id` + `state = 'ready'` so cross-draft reuse no longer fails with HTTP 409.
- **Publication Sets dry-run flow & English server copy**: Publication Sets can be created, selected, and filtered in dry-run without external API keys; remaining Spanish server strings (including `evergreen-windows.ts`) were updated to English.
- **Composer Typefully Craft (Slice N2-11)**: Auto-split long post into thread (`Split into thread` when exceeding channel limit, with immediate autosave), compact `tabular-nums` thread stats footer (`N posts · W words · C chars · ~Xs read`), clean full-width `+ New draft` primary sidebar CTA, and safe inline draft delete via `DELETE /api/v1/drafts/:id`.
- **Analytics Light-Mode & Range Switching**: Recharts axes, gridlines, and tooltips use neutral theme tokens legible in both `#111113` dark and `#FFFFFF` light modes, with `AbortController`-safe `7d / 30d / All` switching.

### Remaining / Next Slice (Run 7)
- **Slice N2-12 (Mobile Studio Ergonomics, Multi-Channel Preview Polish & Remaining Edge Cases)**:
  - Audit mobile 390x844 ergonomics across Composer (drawer/sidebar toggle, sticky bottom Save/Simulate bar), Calendar Month `+N more` popover on narrow viewports, and Queue/Media cards.
  - Visual polish pass on realistic preview cards for Threads, LinkedIn, Bluesky, Dev.to, and Reddit (dark + light) and Composer Split Preview density.
  - Switch back to Codex 6.3 (`gpt-6.3-astra`) once quota resets at 03:53 America/Lima (continue with `antigravity` / `gemini-4-neon` before then).


## Run 7 (2026-12-30 01:52 - 02:26 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model used**: `antigravity` (`gemini-4-neon`) via Orca CLI (`orca agent launch` + `orca agent send`, structured session) for Slices N2-12, N2-13, and N2-14 (Codex 6.3 resets at 03:53 America/Lima).
- **Commits pushed**:
  - `ab80c1a` - `feat(slice-n2-12): improve mobile studio ergonomics and native multi-channel feed previews`
  - `7fc10bb` - `feat(slice-n2-13): fix light CTA contrast, mobile calendar dots, preview channel bar, and reviews copy preview`
  - `6c57a8a` - `feat(slice-n2-14): add 1-click Next free slot (Lima) scheduler and light-mode secondary routes contrast polish`

### Verification
- `npm run typecheck`: PASS (`tsc --noEmit`, 0 errors)
- `npm run lint`: PASS (`oxlint`, 0 warnings, 0 errors across 273 files)
- `npm run build`: PASS (`vinext build`)
- `npm run test:dry-run`: **21/21 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, Dark + Light including `27-preview-cards-light-desktop.png`, `28-queue-light-desktop.png`, `29-connectors-light-desktop.png`, 0 console/page/HTTP errors)
- `npm run test:e2e-journey`: **PASS** (Journeys A + B + C including mobile 390x844 Composer fold & sticky bar, mobile Calendar dot indicators & `+N more` bottom-sheet, `/reviews` inline `Preview copy`, and Composer 1-click `Next free slot` America/Lima scheduler; 0 console/page/HTTP errors)
- **Visual & slop audit**: Verified zero em dashes, zero generic purple gradients, and zero generic pulse animations across all 3 commits; visually inspected Run 7 screenshots in both Dark and Light modes (`11-editor-mobile.png`, `23-editor-light-mobile.png`, `07-preview-cards-desktop.png`, `27-preview-cards-light-desktop.png`, `25-calendar-light-mobile.png`, `05-reviews-a3-desktop.png`, `28-queue-light-desktop.png`, `29-connectors-light-desktop.png`, `22-editor-light-desktop.png`).
- **Screenshots saved on box**: `/workspace/open-publisher-night2/run7/`

### What now works
- **Mobile Studio Ergonomics (390x844, Dark + Light)**: Composer textarea is immediately visible above the fold on 390x844 with a compact single-row mobile header (`Drafts` sheet toggle + `+ New` + autosave pill), collapsed 1-row `Dry-Run guide`, and a 44px sticky bottom action bar (`Preview`, `Simulate`, `Save draft`). Calendar Month cells render non-clipping colored dot indicators + `+N` badges on `<=640px` and open a viewport-clamped bottom-sheet on tap. Queue and Media verified with zero horizontal overflow.
- **Native Multi-Channel Feed Previews (Dark + Light)**: X/Twitter, LinkedIn, Threads, Bluesky, Dev.to/Hashnode/Medium/Ghost, and Reddit render with authentic native feed chrome, avatars, verified/handle rows, thread connector spines, circular `tabular-nums` character counters, and muted native icon bars. Preview mode now uses a single unified channel selector instead of duplicated pill rows.
- **1-Click "Next free slot" (America/Lima) Scheduler**: Composer Orchestration panel includes a `Next free slot` button (`data-next-free-slot="true"`) that computes the next unoccupied America/Lima evergreen window slot (checking `/api/v1/evergreen-windows` and `/api/v1/queue` with graceful default Lima fallbacks), populates the datetime picker, and displays a confirmation chip.
- **Reviews Inline Copy Preview**: Pending A3 rows on `/reviews` include an expandable `Preview copy` toggle to inspect exact per-channel copy before approving once.
- **Light-Mode WCAG AA Contrast**: Fixed washed-out primary CTA buttons in Light mode and tightened Light-mode contrast for badges, status pills, tables, and JSON/code blocks across `/queue`, `/connectors`, `/reviews`, `/sources`, `/media`, and `/settings`.

### Remaining / Next Slice (Run 8)
- **Slice N2-15 (Composer Power-User Polish, Keyboard & Draft Workflows, Final Typefully Parity Audit)**:
  - Audit `Cmd+K` Quick Jump palette actions (instant draft search/switch, theme toggle, focus mode, route jumps, demo seed, new draft) and ensure keyboard-only workflows feel snappy end-to-end.
  - Audit remaining secondary routes in Light mode on mobile 390x844 (`/connectors`, `/sources`, `/reviews`, `/analytics`, `/settings`) and polish any rough spacing or long-token wrapping.
  - Check Calendar Week & Agenda views for drag/reschedule ergonomics and dry-run empty/error states.
  - Keep using `antigravity` (`gemini-4-neon`) until 03:53 America/Lima, then switch back to Codex 6.3 (`gpt-6.3-astra`).


## Run 8 (2026-12-30 02:23 - 02:56 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model used**: `antigravity` (`gemini-4-neon`) via Orca CLI (`orca agent launch`, structured chat sessions) for Slices N2-15 and N2-16 (Codex 6.3 resets at 03:53 America/Lima).
- **Commits pushed**:
  - `375d475` - `feat(slice-n2-15): polish Cmd+K quick jump, calendar week/agenda ergonomics, and 390px light-mode routes`
  - `b8424f9` - `feat(slice-n2-16): add Typefully top-bar Schedule/Simulate CTAs, rich draft cards, and tighter composer density`

### Verification
- `npm run typecheck`: PASS (`tsc --noEmit`, 0 errors)
- `npm run lint`: PASS (`oxlint`, 0 warnings, 0 errors)
- `npm run build`: PASS (`vinext build`)
- `npm run test:dry-run`: **21/21 PASS** (19.14s)
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 30 screenshots Dark + Light including new mobile Light captures `30-connectors-light-mobile.png` through `34-settings-light-mobile.png`, 0 console/page/HTTP errors)
- `npm run test:e2e-journey`: **PASS** (Journeys A + B + C including new Journey C #7 Cmd+K draft search/theme/focus/shortcuts and #8 Calendar Week & Agenda ergonomics, 1-click `+1 day` reschedule, and filtered empty state + `Clear filters`, 0 console/page/HTTP errors, 9 screenshots)
- **Visual & slop audit**: Verified zero em dashes, zero generic purple gradients, and zero generic pulse animations across both commits; visually compared Dark and Light screenshots against `taste/typefully/reference-desktop.png` and `taste/typefully/design-tokens.json`.
- **Screenshots saved on box**: `/workspace/open-publisher-night2/run8/`

### What now works
- **Cmd+K Quick Jump & Keyboard Workflows**: Instant draft search via `/api/v1/drafts` (top 5 recent drafts + instant filter & switch via `open-publisher:select-draft` or `/?draft=<id>`), synced Light/Dark theme toggle (`lib/theme.ts`), Focus mode toggle (`/?focus=1`), New draft (`/?new=1`), updated Shortcuts tab (`?` / `Tab`), and full keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`).
- **390x844 Light-Mode Mobile Parity**: All 5 secondary routes (`/connectors`, `/sources`, `/reviews`, `/analytics`, `/settings`) audited and verified at 390x844 in Light mode with zero horizontal overflow, clean wrapping for long tokens/URLs, and WCAG AA contrast.
- **Calendar Week & Agenda Ergonomics + Empty States**: Responsive 7-day Week view (stacks cleanly at 390x844), chronological Lima-grouped Agenda view, 1-click `+1 day` and `Next free slot (Lima)` reschedule buttons in Agenda and Calendar detail drawer, and clean `EmptyStateCard` with 1-click `Clear filters` when filters return zero runs.
- **Fresh-Eyes Typefully Critic Pass (Slice N2-16)**: Added Typefully-style top-right warm amber `Schedule` and sky-blue `Simulate` CTAs in the Composer studio header, upgraded the left `DRAFTS` rail to rich mini-cards (title, 1-line excerpt, status pill, channel count/dots), and tightened above-the-fold vertical rhythm so the writing canvas and media dropzone sit higher on 1440x900.

### Remaining / Next Slice (Run 9)
- **Slice N2-17 (Drag-and-Drop Calendar Reschedule, Media Dropzone & Preview Polish, and Postiz Fallback Audit)**:
  - Add direct drag-and-drop rescheduling between days in Calendar Month/Week views (desktop) while keeping 1-click `+1 day` / `Next free slot` on mobile.
  - Polish Composer inline media dropzone styling (remove native `Choose File No file chosen` visual clutter on desktop so it feels like a clean Typefully media tray).
  - Audit Threads default route priority vs `check-postiz-and-notion-bridge.mjs` so non-Postiz dry-run simulations prefer Typefully/Postly/Native without breaking Postiz compatibility tests.
  - Switch to Codex 6.3 (`gpt-6.3-astra`) for new slices after 03:53 America/Lima (continue with `antigravity` / `gemini-4-neon` before then).



## Run 9 (2026-12-30 02:55 - 03:33 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model / Execution**: Attempted Orca `antigravity` (`gemini-4-neon`) first as instructed, but Antigravity returned HTTP 429 (`RESOURCE_EXHAUSTED: Individual quota reached`, resets ~05:34 America/Lima) and Codex 6.3 (`gpt-6.3-astra`) resets at 03:53 America/Lima. Executed Slice N2-17 directly in the Orca worktree and verified all 6 gates locally.
- **Commits pushed**:
  - `a7983e1` - `feat(slice-n2-17): add calendar drag-and-drop reschedule, Typefully media tray, and Threads routing priority`

### Verification
- `npm run typecheck`: PASS (`tsc --noEmit`, 0 errors)
- `npm run lint`: PASS (`oxlint`, 0 warnings, 0 errors)
- `npm run build`: PASS (`vinext build`)
- `npm run test:dry-run`: **21/21 PASS** (17.93s, including updated `check-postiz-and-notion-bridge.mjs` verifying Threads defaults to `typefully` rather than `postiz`)
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 30 screenshots Dark + Light, 0 console/page/HTTP errors)
- `npm run test:e2e-journey`: **PASS** (Journeys A + B + C #1-#9 including new #9 desktop Calendar drag-and-drop reschedule, keyboard `Shift+ArrowRight` reschedule, and hidden native file input check behind the Typefully media tray; 0 console/page/HTTP errors, 9 screenshots)
- **Visual & slop audit**: Verified zero em dashes, zero generic purple gradients, and zero generic pulse animations; visually verified Dark and Light screenshots (`01-editor-desktop.png`, `22-editor-light-desktop.png`, `03-calendar-desktop.png`).
- **Screenshots saved on box**: `/workspace/open-publisher-night2/run9/`

### What now works
- **Calendar Desktop Drag-and-Drop & Keyboard Reschedule**: Month and Week run chips are draggable (`draggable`, `data-draggable-run`) onto any future America/Lima day cell (`data-calendar-drop-day`, `data-drop-active`), preserving the Lima clock time via `PATCH /api/v1/queue/:id` and announcing the new slot. Focused chips also support keyboard-only rescheduling via `Shift+ArrowLeft` (-1 day) and `Shift+ArrowRight` (+1 day), while mobile/Agenda keep 1-click `+1 day` and `Next free slot (Lima)`.
- **Typefully-Style Composer Media Tray**: Visually hid the native `<input type="file">` behind an accessible `sr-only` rule (overriding `.op input` `min-height: 44px`) with `:focus-within` focus ring on both the Composer `Attach media` button and `/media` upload CTA, removing native browser "Choose File / No file chosen" clutter in Dark and Light modes while preserving Playwright and screen-reader accessibility.
- **Threads Default Routing Priority**: Updated `candidatesFor` in `lib/server/orchestrator.ts` and `lib/channels.ts` so `Threads` defaults to `typefully` -> `postly` -> `postiz` (compatibility fallback), matching Ignacio's active provider stack. Updated `scripts/check-postiz-and-notion-bridge.mjs` to assert Threads routes to `typefully` by default while keeping Postiz compatibility tests (`Farcaster` / `warpcast` and 34-variant dry-run compiler) green.

### Remaining / Next Slice (Run 10, after 03:53 America/Lima with Codex 6.3)
- **Slice N2-18 (Fresh-Eyes Polish & Secondary Flow Hardening)**:
  - Switch to Codex 6.3 (`gpt-6.3-astra`, resets 03:53 America/Lima) via Orca CLI.
  - Audit `/connectors` guided setup wizard ergonomics (copyable env-var snippets, clear primary vs Postiz compatibility separation) and `/queue` batch actions + dry-run payload inspector readability in Dark & Light modes.
  - Audit `/calendar` Week view drag-and-drop & mobile touch ergonomics and add any missing visual polish against Typefully's reference.


## Run 10 (2026-12-30 03:31 - 04:08 America/Lima)
- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model / Execution**:
  - Direct surgical edits (03:31 - 03:49 America/Lima, before Codex 6.3 quota reset at 03:53) for **Slice N2-18** and **Slice N2-19**.
  - **Codex 6.3 (`gpt-6.3-astra`) via Orca CLI** (`orca agent launch --agent codex --model gpt-6.3-astra --surface chat`, session `7397d0fb-1aba-4a80-9c63-ccff33531bf2`) after 03:53 reset for **Slice N2-20**.
- **Commits pushed**:
  - `fab0cb4` - `feat(slice-n2-18): polish connectors wizard & primary/Postiz separation, queue bulk actions & payload inspector, and mobile week touch ergonomics`
  - `0003135` - `feat(slice-n2-19): fresh-eyes Typefully critic pass across Composer rail, Media, Reviews, Analytics, Sources, and Settings`
  - `0d85591` - `feat(slice-n2-20): add live Queue badge in Composer rail, thread preflight pill, and Queue quick-status triage pills`

### Verification
- `npm run typecheck`: PASS (`tsc --noEmit`, 0 errors)
- `npm run lint`: PASS (`oxlint`, 0 warnings, 0 errors)
- `npm run build`: PASS (`vinext build`)
- `npm run test:dry-run`: **21/21 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop 1440x900 + mobile 390x844, 30 screenshots Dark + Light, 0 console/page/HTTP errors)
- `npm run test:e2e-journey`: **PASS** (Journeys A + B + C including new Journey C #10 covering `/connectors` wizard formats & primary/Postiz bands, `/queue` bulk actions & Dark/Light payload inspector, `/calendar` Week 390x844 touch targets >= 44px, and Composer rail Queue count + thread preflight pill + Queue quick-status pills; 12 screenshots, 0 errors)
- **Visual & slop audit**: Verified zero em dashes, zero generic purple gradients, and zero generic pulse animations across all three commits.
- **Screenshots saved on box**: `/workspace/open-publisher-night2/run10/`

### What now works
- **`/connectors` Setup Wizard & Provider Separation (Slice N2-18)**: Added `.env.local` / `Shell export` / `Var names only` snippet formats with explicit `No secret values` badge, 1-click per-variable `Copy name` buttons, fixed wizard header icon alignment, and visually separated **Primary providers** (Typefully, Postly, Composio, Native APIs) from **Postiz compatibility** (optional, AGPL isolation, drafts only).
- **`/queue` Bulk Actions & Dry-Run Payload Inspector (Slice N2-18 & N2-20)**: Added multi-run checkbox selection, `Select all visible`, dry-run bulk `Pause`, `Resume`, `Re-verify`, and `Cancel` actions, quick-status triage pills (`All`, `Queued`, `Paused`, `Blocked`, `Canceled`) synced with the status select, and a high-contrast Dark/Light Dry-Run Payload Inspector with channel filter pills and `Copy JSON`.
- **`/calendar` Week Touch Ergonomics at 390x844 (Slice N2-18)**: Added a mobile 7-day jump strip (`Mon`..`Sun` with active slot dots) and upgraded all Week view day headers, entry cards, and `+1d` / `Next free` buttons to >= 44px touch targets with `touch-action: manipulation` and zero horizontal overflow.
- **Fresh-Eyes Typefully Critic Pass Across All 9 Screens (Slice N2-19 & N2-20)**: Added Typefully's `Drafts | Queue` segmented pill with live counts in the Composer left rail, added a live Thread Preflight pill (`N posts · All within limit` / `N over limit`) in the Composer toolbar, unified uppercase kickers on `/analytics` (`INSIGHTS`) and `/settings` (`WORKSPACE`), moved Media `Remove` cleanly into the card footer, accented `Approve once` on `/reviews`, and removed raw snake_case policy noise on `/sources`.

### Remaining / Next Slice (Run 11)
- **Slice N2-21 (Codex 6.3 via Orca — Thread Composer Micro-Interactions & Final Pre-Morning Polish)**:
  - Add drag-to-reorder handles + visual drop indicator for multi-post threads in Composer (alongside existing `Alt+Up/Down` keyboard reorder) and verify in E2E.
  - Polish `/queue` Campaigns view cards with 1-click `Copy handoff Markdown` and expand/collapse polish in Dark & Light.
  - Audit `/sources` Notion Bridge on 390x844 mobile in Dark mode and verify zero regressions across all 9 routes.

## Run 11 (2026-12-30, about 04:07 to 04:50 America/Lima)

Models: Codex 6.3 (`gpt-6.3-astra`) via Orca for the first part of Slice N2-21, in isolated worktree `/Users/nuevousuario/build/op-night2-run11`. Codex stopped at its 5h usage limit (resets 08:53 Lima) before committing. The coordinator finished N2-21 and N2-22 directly in the same isolated worktree. The Orca worktree and its uncommitted `AGENTS.md` were not touched.

### Commits
- `07af41c` - `feat(slice-n2-21): verify thread drag reorder with E2E, add campaign copy handoff markdown, audit sources dark mobile`
- `297e920` - `feat(slice-n2-22): add go-live checklist and dry-run readiness probe for primary providers and Notion`

### Slice N2-21
- **Thread drag handles**: verified the drag reorder from run 4 (`65d5dfa`) in the browser. Drag from the first post to the third reorders the thread and the order survives autosave and reload. Bug fixed: the `GripVertical` handle was `aria-hidden` and not focusable, so `Alt+Arrow` only worked from the textarea. The handle is now a button with an accessible label, and `Alt+ArrowUp` / `Alt+ArrowDown` on the focused handle move the post and keep focus on the handle. New E2E step in Journey A asserts drag reorder, reload persistence, and both handle shortcuts. Screenshot `e2e-13-thread-drag-reorder.png`.
- **Copy handoff Markdown**: each campaign card in the `/queue` Campaigns view has a 1-click `Copy handoff Markdown` button. It copies the same per-draft Markdown as the existing download (`/api/v1/queue/export?format=markdown&draftId=...`), shows `Copied` for 2 seconds, and falls back to `ClipboardItem` when `writeText` is unavailable. Download buttons stay. Full width on mobile, 40px tall, zero horizontal overflow at 390px. E2E checks the clipboard text equals the export response and contains the campaign title.
- **Sources Notion bridge, 390x844 dark**: tap targets raised to 44px (bridge select, primary button, source links). The native select clipped the selected record and its status, so on mobile a visible overlay shows the full title and status while the native select stays on top and transparent for interaction. Audit result: dark theme, document width 390, bridge overflow 0, no clipped text, all targets at least 44px. The release digest fixture shows ids such as `th_984210` and `li_44109` in its post rows; these are fixture identifiers, not policy keys.
- **Calendar E2E flake fixed**: Journey C step 9 failed repeatedly. The persisted local DB moves the dragged chip one day later on every run, and it had reached the end of a week row, so the drop target was on the next row. Headless Chromium then pressed on the wrong cell and no PATCH was sent. The test now picks a drop day in the same week row, and performs the native drag with stepped mouse moves. Passed on repeated runs.

### Slice N2-22
- Added `docs/open-publisher/GO-LIVE-CHECKLIST.md` with the env var NAMES and accounts for Typefully (via Composio), Postly, Composio connectors, native X, native Bluesky, other native adapters, and Notion. Native LinkedIn and native Threads do not exist as connectors; the checklist names the providers that route them.
- Added `lib/connector-readiness.ts`. Probe items now include `dryRunReadiness` (`ready`, `missing-config`, `not-applicable`), and the report includes `dryRunSummary` and `notion` readiness (`writeback: blocked`). Existing `status` values are unchanged.
- Connectors with keys present and the live gate off now show **Ready for dry-run** instead of **Publishing blocked**. `liveAllowed` stays `false`.
- New `scripts/check-go-live-readiness.mjs`, added to the dry-run suite: mocked placeholder keys, zero network calls. Typefully, Postly, Composio LinkedIn, native X, native Bluesky, and Notion report ready when keys are present, and missing-config when keys are absent or partial.

### Verification
- `npm run typecheck`: PASS
- `npm run lint`: PASS
- `npm run build`: PASS
- `npm run test:dry-run`: **22/22 PASS** (includes the new readiness check)
- `npm run test:ui-smoke`: PASS (9 routes, desktop + mobile, dark + light, 0 errors)
- `npm run test:e2e-journey`: PASS (Journeys A + B + C, including thread drag reorder and copy handoff Markdown)
- Local probe without keys: primary connectors report `env-missing` / `missing-config`, Notion `fixture-fallback`, `liveAllowed: false`.

### Remaining / Next Slice (Run 12)
- Slice N2-23: show `dryRunReadiness` and Notion readiness in the `/connectors` wizard and on `/sources`, then do a final morning pass over all 9 routes in dark and light, desktop and 390px, and write the morning summary.

## Run 12 (2026-12-30, about 04:49 to 05:06 America/Lima)

- **Branch / PR**: `feat/open-publisher-web` (PR #26, open, strict dry-run, zero live publishing, zero Notion writeback, zero Cloudflare deploy)
- **Model / Execution**: Codex 6.3 (`gpt-6.3-astra`) remained at its 5h usage limit (resets 08:53 Lima) and Antigravity (`gemini-4-neon`) resets ~05:34 Lima; per standing rules, Orca `claude` / `claude-opus-5-5` was skipped. Executed Slice N2-23, the final 9-route visual/responsive pass, and the morning summary directly in isolated worktree `/Users/nuevousuario/build/op-night2-run12`. The Orca worktree and its uncommitted `AGENTS.md` were left untouched.

### Commits
- `d18144f` - `feat(slice-n2-23): surface per-provider and Notion dry-run readiness in connectors wizard and sources`
- Follow-up polish & docs commits (see git log): `/sources` env-var pill CSS polish + `MORNING-SUMMARY-2026-12-30.md` + Run 12 report.

### Slice N2-23 & Final Pass
- **`/connectors` Guided Dry-Run Setup Wizard**: Surfaced per-provider `dryRunReadiness` (`Ready for dry-run` vs `N missing vars`) and `Live gate off` directly on Step 1 provider cards, Step 2 env checklist header, and Step 3 probe summary, plus a Notion Publisher DB readiness strip in the Accounts & credentials spotlight.
- **`/sources` Notion Bridge & Providers**: Connected `/sources` to `POST /api/v1/connectors/probe` (read-only) to render a Notion readiness bar (`Missing 2 vars` / `Ready for dry-run`, `NOTION_TOKEN`, `NOTION_DATABASE_ID`, `Live gate off · writeback blocked`), a provider readiness summary bar, and per-provider readiness + missing var pills inside `#providers`.
- **Visual defect caught & fixed during final pass**: `code.op-env-pill.missing` inside `/sources` lacked pill chrome because `/sources` uses `.op-studio` rather than `.op`. Added scoped Dark + Light styles in `app/dispatch.css` and verified visually.
- **Final 9-route audit**: All 9 routes checked in Dark and Light at `1440x900` and `390x844` with 0px horizontal overflow, 0 console/page/HTTP errors, 0 em dashes, 0 generic purple gradients, and 0 generic pulse animations.
- **Final screenshots saved on box**: `/workspace/open-publisher-night2/final/` (22 PNGs: all 9 routes Dark + Light desktop, plus Composer Dark/Light mobile and Connectors/Sources Dark mobile).
- **Morning summary written**: `docs/open-publisher/MORNING-SUMMARY-2026-12-30.md`.

### Verification
- `npm run typecheck`: PASS
- `npm run lint`: PASS
- `npm run build`: PASS
- `npm run test:dry-run`: **22/22 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop + mobile, dark + light, 0 errors)
- `npm run test:e2e-journey`: **PASS** (Journeys A + B + C, 0 errors)



## Run 13 (05:02 to 05:17 Lima, 2026-12-30)

- **Mode**: Direct isolated worktree (`/Users/nuevousuario/build/op-night2-run13`, SWE Bot executor; no Cloud Agents, no Orca `claude` agent).
- **Slice N2-24 commit**: `2f2197a` (`feat(slice-n2-24): add dry-run native adapters for LinkedIn Posts API and Threads Graph API`).

### What was delivered (Slice N2-24)
- **`native_linkedin` (LinkedIn Posts API)**:
  - Builds exact `POST /rest/posts` dry-run payloads with `LinkedIn-Version: 202501` and `X-Restli-Protocol-Version: 2.0.0`, supporting member (`urn:li:person:...`) and organization (`urn:li:organization:...`) author URNs, `PUBLIC`/`CONNECTIONS` visibility, single image/video, up to 20-image multiImage carousels, and `firstComment` + `firstCommentRequest` (`/rest/socialActions/{{POST_URN}}/comments`).
  - Validates 3,000-char commentary cap, author URN format, visibility, and media rules (no mixed video + image, max 20 images).
  - Env-var-only readiness via `LINKEDIN_ACCESS_TOKEN` + `LINKEDIN_AUTHOR_URN` (0 network calls).
- **`native_threads` (Threads Graph API)**:
  - Builds exact two-step `POST /v1.0/{user_id}/threads` (create container) followed by `POST /v1.0/{user_id}/threads_publish` (publish container) request sequences, chaining multi-post thread replies and optional `firstComment` via `reply_to_id`, plus `is_carousel_item: true` child containers for 2 to 20-item carousels.
  - Validates 500-char limit per post across multi-post threads (`caption-validator.ts` updated to split `native_threads` on `\n\n\n\n`), empty thread posts, `reply_control`, and max 20 media items.
  - Env-var-only readiness via `THREADS_ACCESS_TOKEN` + `THREADS_USER_ID` (0 network calls).
- **UI, Preview, Probe & Routing**:
  - Updated `extractPreviewFromQueueItem` in `components/channel-preview-card.tsx` to render LinkedIn `commentary` and Threads `steps` thread copy (and scoped `mastodon_visibility` to Mastodon).
  - Added rate-limit guidance in `connector-probe.ts`, media profiles in `media-preflight.ts`, channel labels in `channel-labels.ts`, wizard notes/summary in `app/connectors/page.tsx`, and `Native` route tags in `lib/channels.ts`.
  - Routing defaults preserved: **Threads** stays `typefully` first with `native_threads` as an option; **LinkedIn** stays `composio_linkedin` first with `native_linkedin` as an option.
- **Tests & Docs**:
  - Added `scripts/check-native-linkedin-threads.mjs` with recorded fixture payloads, limit/media rejection checks, env-var-only readiness checks, preview extraction checks, and local API routing/orchestration dry-run checks (registered in `run-verification-suite.mjs`).
  - Updated `scripts/check-go-live-readiness.mjs` and connector count assertions (27 -> 29 across 11 scripts).
  - Updated `docs/open-publisher/GO-LIVE-CHECKLIST.md`, `docs/open-publisher/PLAN.md`, and `docs/open-publisher/MORNING-SUMMARY-2026-12-30.md`.

### Verification
- `npm run typecheck`: PASS
- `npm run lint`: PASS
- `npm run build`: PASS
- `npm run test:dry-run`: **23/23 PASS**
- `npm run test:ui-smoke`: **PASS** (9 routes, desktop + mobile, 30 screenshots dark + light, 0 errors)
- `npm run test:e2e-journey`: **PASS** (Journeys A + B + C, 0 console/page/HTTP errors)

## Run 14 (05:15 to 05:40 Lima, 2026-12-30)

- **Mode**: Direct isolated worktree (/Users/nuevousuario/build/op-night2-run14, SWE Bot executor). Codex 6.3 still at its usage limit and Antigravity (gemini-4-neon) not yet reset during this run, so no Orca agent was used. No Cloud Agents, no Orca claude agent. The Orca worktree and its uncommitted AGENTS.md were not touched.

### Commits
- dd36f34 - feat(slice-n2-25): add optional native LinkedIn and Threads controls to the Composer
- 40f27d1 - feat(slice-n2-25): show native LinkedIn and Threads dry-run payload shapes in connectors wizard and fix Composer schedule field layout

### Slice N2-25
- **Composer native options**: components/orchestration-panel.tsx shows a LinkedIn native options fieldset only when the channel connector is native_linkedin (linkedin_author_urn input, linkedin_visibility select with PUBLIC / CONNECTIONS) and a Threads native options fieldset only when the connector is native_threads (threads_user_id input, threads_reply_control select with everyone / accounts_you_follow / mentioned_only). Defaults are not stored (choosing the default clears the key), values persist through the existing channelSettings save, and inline validation mirrors the adapter rules. Styled with the existing .op-form controls plus a hairline neutral fieldset in app/dispatch.css.
- **Test**: new scripts/check-native-composer-options.mjs, registered in run-verification-suite.mjs. It checks hidden on default routes, visible on native routes, inline errors, batch mode with both groups, save + reload persistence through GET /api/v1/drafts/:id, and a dry-run batch simulation whose native_linkedin payload has author urn:li:organization:555 and visibility CONNECTIONS, and whose native_threads payload targets /v1.0/17841400000000009/ with reply_control mentioned_only. liveAllowed stays false.
- **Connectors**: the Guided Dry-Run Setup Wizard step 1 shows a Dry-run payload shape block for native_linkedin and native_threads (representative request shapes, placeholders only, no credentials).
- **Composer fresh-eyes fix**: .op-schedule-row used minmax(0, 1fr) auto; in the 310 px right rail the quick-action buttons took the full width and the date label collapsed to 0 px, rendering Date and time (America/Lima, optional) one character per line. The row now stacks into one column inside .op-panel. Measured after the fix: label width 278 px desktop, 318 px at 390 px, 0 px horizontal overflow.

### Verification
- npm run typecheck: PASS
- npm run lint: PASS
- npm run build: PASS
- npm run test:dry-run: 24/24 PASS
- npm run test:ui-smoke: PASS (9 routes, desktop + mobile, dark + light, 0 errors)
- npm run test:e2e-journey: PASS on rerun. First attempt hit the known Journey C step 9 calendar drag waitForResponse timeout (drag reschedule PATCH not observed); the immediate rerun passed all journeys with 0 errors.

### Screenshots
- Refreshed on box in /workspace/open-publisher-night2/final/: 02-queue-dark.png, 02-queue-light.png (LinkedIn native payload with author URN and CONNECTIONS), 02-queue-threads-dark.png, 02-queue-threads-light.png (Threads native payload with user id and mentioned_only), 05-connectors-dark.png, 05-connectors-light.png (LinkedIn payload shape), 05-connectors-threads-dark.png, 05-connectors-threads-light.png (Threads payload shape), plus 01-composer-native-options-dark.png and 01-composer-native-options-light.png.

## Run 15 (05:33 to 06:00 Lima, 2026-12-30)

- **Mode**: Direct isolated worktree (/Users/nuevousuario/build/op-night2-run15, SWE Bot executor). No Orca agent, no Cloud Agents. The Orca worktree and its uncommitted AGENTS.md were not touched.

### Commits
- e4a4da5 - fix(run-15): show missing-key dry-run simulations as simulated in queue and make calendar drag E2E deterministic

### 1. Native LinkedIn / Threads runs showing Blocked
- **Cause**: items whose connector has no keys are stored as missing_config (gate reasons global_live_gate_off, missing_config, a3_pending). orchestrate() sets the run to blocked_by_gate unless every item is dry_run_ready. Run 14 DB check: typefully, postly, native_x and composio_linkedin items are also missing_config, so the Blocked run label is the shared missing-keys state, not a native-only defect. "No account assigned" appeared because native runs carry no account label.
- **Fix (display only, stored statuses unchanged)**: components/dispatch-ui.tsx adds isKeysMissingDryRun(run) (run blocked_by_gate, at least one missing_config item, all items missing_config or dry_run_ready) and missingKeyNames(). Run cards and Campaigns view show "Simulated · keys missing"; missing_config items show "Simulated · keys missing" and a hint "Dry-run only: the payload preview was built and nothing was sent. To go live later, set <ENV NAMES> in the local environment." Native items without a label show "Account from env". Duplicate-blocked runs and items keep "Blocked".
- **Test**: scripts/check-queue-dry-run-status-copy.mjs checks native LinkedIn + Threads and Typefully runs show the new copy with env names, and a duplicate-blocked run keeps Blocked.

### 2. Calendar drag E2E (Journey C, step 9)
- Replaced synthetic mouse-move HTML5 drag with dispatched dragstart / dragenter / dragover / drop / dragend events sharing one DataTransfer.
- Found a second nondeterministic cause: when the target day already has 3 or more entries, the moved chip is collapsed behind "+N more" and not rendered. The test now expands that day before asserting.
- The assertion waits for the moved run chip with the target data-run-date and checks it left the source day. No blind sleeps.
- test:e2e-journey: 3 consecutive passes after the change, and 3 more consecutive passes on the final commit.

### Verification (final commit)
- npm run typecheck: PASS
- npm run lint: PASS
- npm run build: PASS
- npm run test:dry-run: 25/25 PASS
- npm run test:ui-smoke: PASS
- npm run test:e2e-journey: PASS x3

### Screenshots
- /workspace/open-publisher-night2/final/02-queue-dark.png and 02-queue-light.png refreshed with the native LinkedIn + Threads run showing "Simulated · keys missing", "Account from env" and the env-var hints.
