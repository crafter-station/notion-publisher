# Notion ↔ code property map (Publisher)

Live DB: **Publisher** (`…a56761b2`).  
Archive (do not point env here): GPT Chain Prompt Chain Templates (`…4f18feb6`).

## Notion API version

| Choice | Why |
|--------|-----|
| **`2022-06-28`** (code default via `NOTION_VERSION`) | Database retrieve/query/property PATCH works end-to-end |
| `2025-09-03` | Returns `data_sources[]`; property schema moves to `GET/PATCH /v1/data_sources/{id}`. Query path not wired in this repo yet — do not bump globally until helpers exist |

Constant: `src/services/notion.service.ts` → `export const NOTION_VERSION`.

## Env (must all match Publisher)

| Var | Must be |
|-----|---------|
| `NOTION_DATABASE_ID` | Publisher |
| `POSTLY_QUEUE_DATABASE_ID` | Publisher |
| `GUMROAD_AUTOPILOT_DATABASE_ID` | Publisher |

**Gotcha:** if the shell already exported the old archive ID, `dotenv` will **not** override it. Restart the terminal / `unset NOTION_DATABASE_ID` before `npm run dev`.

## Per-source writeback pattern

| Source | Status prop | URL prop | Notes |
|--------|-------------|----------|-------|
| **Gumroad** (live) | `Gumroad Publish Status` | `Gumroad URL` (+ Edit URL, Product ID) | |
| **Postly** (live) | `Postly Publish Status` | `Postly URL` | + aggregate `Status`; `Post ID` multi-line |
| **Luma** (live) | `Luma Publish Status` | `Luma Event URL` | `POST /webhooks/publish-luma`; cover CDN upload |
| **GitHub** (live) | `GitHub Publish Status` | `GitHub Release URL` (+ ID) | TheVeller Releases only; catalog import |
| **Skool** (discover) | `Skool Publish Status` | `Skool Post URL` | props exist; **no** publish webhook until MySkool `POST /v1/posts` (#4) |
| ONCE | `ONCE Publish Status` | `ONCE URL` | stub — no code write yet |
| **Typefully** (live · dry-run) | `Typefully Publish Status` | `Typefully URL` | `POST /webhooks/publish-typefully`; never `publish_at` |
| **Restream** (dry-run only) | `Restream Publish Status` | `Restream URL` | create/schedule payload only; no go-live |
| **Postiz** (live · dry-run) | `Postiz Publish Status` | `Postiz URLs` | `POST /webhooks/publish-postiz`; create only if `POSTIZ_PUBLISH_LIVE` |
| **Composio** (live · Reddit + Eventbrite) | `Composio Publish Status` | `Composio URL` | Dry-run default; Eventbrite = `EVENTBRITE_CREATE_EVENT` |

Aggregate row `Status` uses evergreen **`Error`** (was `Postly Error`; 41 rows migrated).

**Source Tags** include `Composio`. **Channels** include `Eventbrite` and `Reddit` (Composio delivery — not Postly publish).

## Product (Gumroad) — `parseNotionPage` / writebacks

| Notion property | Code | Notes |
|-----------------|------|-------|
| `Gumroad Title` | title (preferred) | |
| `Name` | title fallback | was `Prompt Chain Template Name` on archive |
| `Landing Page Copy` | description HTML | |
| `Template` | `chain_json` | |
| `Gumroad Cover` | `cover_url` | |
| `Gumroad Thumbnail` | `thumbnail_url` | |
| `Cover` / `Icon` | optional | **not on Publisher**; code falls back to Gumroad Cover/Thumbnail |
| `Gumroad Product ID` | read + writeback | |
| `Gumroad URL` / `Gumroad Edit URL` | read + writeback | |
| `Gumroad Publish Status` | writeback | Not started / Unpublished / Failed / Published |

Autopilot query filters: `Source Tags`∋Gumroad **or** `Layer`=Products + completeness gates. Sort: `Created`.

## Social (Postly) — `extractPostlyContent` / writebacks

| Notion property | Code | Notes |
|-----------------|------|-------|
| `Caption` → `POV Text` → platform captions | `global_text` | prefer Caption |
| Platform caption fields | overrides | Instagram Caption / TikTok / YouTube / `Twitter Post` (not `X Post`) |
| `Image` files (all) | `media[]` | carousel order = Notion array, then `01-` filename prefix |
| `Video` → `GIF` → `Image` → `Screenshot` | `media_url` | first slide; Video wins only when Image has &lt; 2 files |
| `File` PDF | `document` | LinkedIn `content_type: document` |
| `Brand`, `Select`, `url` | queue gates | lowercase `url` = source link, not publish URL |
| `Postly Publish Status` | pipeline phase | was `Instagram Status` |
| `Postly URL` | first published URL | was `Instagram URL` (IG preferred, else any) |
| `Post ID` | multi-line platform log | |
| `Status` | aggregate | `Published (EN)` / `Error` / … |

Queue filters: `Source Tags`∋Postly **or** `Layer`=Social + `Status`/`Postly Publish Status` = Not started.

## Events (Luma) — `extractLumaContent` / writebacks

| Notion property | Code | Notes |
|-----------------|------|-------|
| `Luma Title` → `Luma Name` → `Name` | `name` | required |
| `Luma Start` | `start_at` | required (date) |
| `Luma End` | `end_at` | optional |
| `Luma Location` | manual `geo_address_json` or `meeting_url` if http(s) | |
| `Luma Description` | `description_md` | |
| `Luma Cover` | uploaded to Luma CDN on publish | jpeg/png via create-upload-url |
| `Luma Publish Status` | writeback | Not started / In progress / Published / Failed |
| `Luma Event URL` | writeback | from `GET /v1/events/get` after create; also set on import mirror |
| timezone | `GUMROAD_AUTOPILOT_TIMEZONE` (default `America/Lima`) | no Notion prop yet |

Import: `npm run luma:import-tnc` (five Aug-29 The Next Craft → Publisher, idempotent).

Ngrok: `npm run dev` → `ngrok http <port>` → Notion button → `POST /webhooks/publish-luma`.

## Products (GitHub) — `extractGithubPublishContent` / writebacks

| Notion property | Code | Notes |
|-----------------|------|-------|
| `GitHub Repo` | `owner`/`repo` | `owner/repo` or URL; publish requires `TheVeller/…` |
| `GitHub Org` | catalog select | `TheVeller` \| `Nucleo-Lab` \| `crafter-station` \| `GPT-Chain` |
| `Release Tag` | `tag` | else auto `vYYYY.MM.DD-<slug>` |
| `Release Notes` | `release_notes` | real notes only; smoke stubs ignored |
| `Landing Page Copy` | `landing_page_md` | README body + default release body |
| `Template` / `File` / `GitHub Asset` | asset | seeds `template.json` + release asset |
| `Gumroad Cover` / `Thumbnail` | `cover_url` / `thumbnail_url` | cover → `docs/cover.*` |
| `Gumroad URL` | homepage + Buy | repo `homepage` + README / release link |
| `GitHub Publish Status` | writeback | Not started / Mapped / In progress / Failed / Published |
| `GitHub Release URL` / `GitHub Release ID` | writeback | |

Publish also seeds repo meta (description, topics `gpt-chain`/`gumroad`/`prompt-chain`) before creating the Release.

Catalog import: `npm run github:import-repos -- --owner=TheVeller` (idempotent; status → `Mapped`).

Ngrok: button → `POST /webhooks/publish-github` (optional `?draft=true`).

## Composio (live · Reddit) — Source Tag + channel fields

Row recipe: `Source Tags`∋`Composio` + `Channels`∋`Reddit` (Social) and/or `Eventbrite` (Events). Dry-run default.

| Notion property | Role |
|-----------------|------|
| `Composio Publish Status` | writeback (Not started / In progress / Failed / Published) |
| `Composio URL` | aggregate writeback URL (usually Reddit permalink) |
| `Reddit Title` / `Reddit Body` | Reddit inputs (pre-existing) |
| `Reddit Subreddit` | required (no `r/` prefix; strip if present). Fallback: `COMPOSIO_REDDIT_SUBREDDIT` |
| `Reddit Link URL` | optional url — drives `kind=link` (else Image/Screenshot file URL) |
| `Reddit URL` | Reddit writeback permalink |
| `Composio User ID` | optional override; else `COMPOSIO_USER_ID` |
| `Composio Connected Account ID` | optional override; else `COMPOSIO_CONNECTED_ACCOUNT_ID` |
| `Eventbrite Title` / `Start` / `End` / `Organization ID` / `Currency` / `Online` / `Venue ID` | Eventbrite create (`EVENTBRITE_CREATE_EVENT`) |

Webhook: button → `POST /webhooks/publish-composio` (optional `?kind=self|link`). Discover: `GET /capabilities/composio`.

## Skool (MySkool, dry-run)

| Notion property | Notes |
|-----------------|-------|
| `Skool Title` / `Body` / `Group ID` | props ready; no invent publish |
| `Skool Publish Status` / `Post URL` | MySkool POST /v1/groups/:gid/posts is implemented upstream; Open Publisher builds the dry-run payload |
| Button `Publish in Skool` | **do not** wire webhook that pretends success |

Discover: `GET /capabilities/skool` · needs valid `SKOOL_API_KEY=sk_live_…`. Leave `SKOOL_GROUP_ID` empty until groups list succeeds.

## Buttons (Notion UI → webhooks)

| Button | Path |
|--------|------|
| `Publish in Gumroad` | `/webhooks/publish-gumroad` |
| `Publish in Social` / `Publish Instagram` / brand Publish * | `/webhooks/publish-postly` |
| `Publish in Luma` (when added) | `/webhooks/publish-luma` |
| `Publish in GitHub` (when added) | `/webhooks/publish-github` |
| `Publish in Composio` (when added) | `/webhooks/publish-composio` |
| `Publish in Postiz` (when added) | `/webhooks/publish-postiz` |
| `Publish in Typefully` (when added) | `/webhooks/publish-typefully` |
| `Publish in Restream` (when added) | `/webhooks/publish-restream` |
| `Publish in Skool` | MySkool write route available upstream; live posting stays behind the global dry-run gate. Issue #4 can likely be closed (not closed here) |

Automations are **not** readable via API. After ngrok restart, open each button → Edit automation → confirm host.

## Present in Notion, **not** used by code yet

| Property | Action |
|----------|--------|
| `Channels` | Multi-select routing | **Eventbrite** / **Reddit** under Source `Composio`; Postly social set; storefront labels |
| `X Post` | unused; code reads `Twitter Post` |
| `Postly Error` (rich_text) | unused leftover; aggregate errors use `Status`=`Error` |
| Stub `* Publish Status` / URLs (Typefully / Postiz / ONCE) | props-only until clients ship |
| Skool write props / button | MySkool POST /v1/groups/:gid/posts dry-run payload; live gate off |
| `(ES)` / `(PT)` captions | EN path only |
| `Migration Source Page ID` | audit |

## Verify after restart

```bash
unset NOTION_DATABASE_ID GUMROAD_AUTOPILOT_DATABASE_ID POSTLY_QUEUE_DATABASE_ID
set -a && source .env && set +a
npm run build && npm run dev
# ngrok http 3000
```

Then one Gumroad button + one Postly button on Publisher rows. Confirm writebacks land on `Gumroad *` / `Postly Publish Status` / `Postly URL` / `Status`.
