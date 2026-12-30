# Progress + backlog

**2026-09-22 — Product planning update:** [Agent-first experience and runtime plan](agent-first-plan.md) records the current requested direction, inspected implementation gaps, acceptance stages and open user decisions. The historical shipped/live labels below do not prove current hosted channel readiness. See also [hosted acceptance](hosted-acceptance-2026-09-22.md).

How to read this file: **completed work first** (Gumroad + Postly), then what’s live, then what’s left.

| Layer | Link |
|---|---|
| **Project** | [crafter-station/notion-publisher](https://github.com/crafter-station/notion-publisher) |
| **Repository** | Transferred from `Nucleo-Lab` to [`crafter-station/notion-publisher`](https://github.com/crafter-station/notion-publisher) |
| **Issues** | [crafter-station/notion-publisher/issues](https://github.com/crafter-station/notion-publisher/issues) |
| **Milestones** | Shipped · Phase A CMS · Phase B Products · Phase C Social · Phase D Events/Music |

Tracking model: **Project** (board) → **Milestones** (phases) → **Issues** (work units).

Do **not** invent publish webhooks for stub/discover connectors.  
**Do not start Skool write (#4)** until completed live work is clearly tracked (this section) and Phase A CMS hygiene is in motion. #4 stays **blocked** on MySkool upstream anyway.

---

## What this repo does

**Notion is the CMS.** This service (`notion-publisher`) turns Notion rows + automations into publishes across layers:

Events → Products → Social → Music/Podcast.

---

## Completed (closed issues) — start here

These are **shipped**. Closed on GitHub with label `status:done`.

| Issue | Layer | What shipped |
|---|---|---|
| [#12](https://github.com/crafter-station/notion-publisher/issues/12) *(closed)* | Products | **Gumroad live** — publish/unpublish webhooks, Notion contract, autopilot, visuals, markdown→HTML |
| [#13](https://github.com/crafter-station/notion-publisher/issues/13) *(closed)* | Social | **Postly live** — multi-platform webhook, per-platform captions, media, queue, `GET /capabilities/postly` |
| [#14](https://github.com/crafter-station/notion-publisher/issues/14) *(closed)* | Products | **Skool discover only** — MySkool read client + `GET /capabilities/skool` (**not** write; write = #4 blocked) |
| [#2](https://github.com/crafter-station/notion-publisher/issues/2) *(closed)* | CMS/Social | **Caption** preferred; `POV Text` legacy fallback (PR [#15](https://github.com/crafter-station/notion-publisher/pull/15)) |
| [#1](https://github.com/crafter-station/notion-publisher/issues/1) *(closed)* | CMS | **One Publisher DB** — AI POVs renamed+extended; 163 Gumroad rows migrated; env IDs unified; inventory in [`notion-schema-inventory.md`](./notion-schema-inventory.md) |
| [#5](https://github.com/crafter-station/notion-publisher/issues/5) *(closed)* | Products | **GitHub live** — catalog import + Releases under **TheVeller** only; asset from Template/File; `POST /webhooks/publish-github` |
| [#3](https://github.com/crafter-station/notion-publisher/issues/3) *(closed)* | CMS | **Notion MCP + CLI schema** — MCP `notion` → `mcp.notion.com`; `npm run notion:schema` (+ `ntn` with API `2022-06-28`) |
| [#9](https://github.com/crafter-station/notion-publisher/issues/9) *(closed)* | Events | **Luma live** — create + CDN cover + Notion writeback (`POST /webhooks/publish-luma`); update/tickets out of scope |

Open follow-ups on the live stack (not “not done”, just next polish):

- Postly naming (2026-08-13): `Instagram Status/URL` → `Postly Publish Status` / `Postly URL`; aggregate `Postly Error` → `Error` (see [`notion-property-map.md`](./notion-property-map.md))
- Postly: [#10](https://github.com/crafter-station/notion-publisher/issues/10) audience_group · [#11](https://github.com/crafter-station/notion-publisher/issues/11) expand targets  
- Skool **write**: [#4](https://github.com/crafter-station/notion-publisher/issues/4) — **blocked** on MySkool POST; do this **after** Phase A, not instead of documenting #12/#13

---

## Live today

After [#21](https://github.com/crafter-station/notion-publisher/pull/21) every `POST /webhooks/*` requires `Authorization: Bearer $WEBHOOK_TOKEN` (`WEBHOOK_TOKEN` ≥ 32; server will not boot without it). Luma / Gumroad / GitHub / Postly / Composio also go through `resolveLiveGate` → **dry-run** until Ignacio turns the gate + token on the host. Typefully / Postiz stay on their own `*_PUBLISH_LIVE` (keys pending). Restream is dry-run only (never go-live). `*_PUBLISH_LIVE` does not activate live on its own.

| Layer | Surface | Status | Issue |
|---|---|---|---|
| CMS | Notion Content OS (Canales / Cuentas / Piezas / Publicaciones / My Templates) | **wired · dry-run default** · optional Canales `Estado del canal` / `Score ⭐`, Publicaciones `Resultado`, Piezas `🎞️ Formato de video` · `processed_rows` + `ignored_columns` · parent `404da243…` under Workspaces `e28e7216-8dc3-4a77-a7ef-e81606bf39c8` | — |
| CMS | Notion `Publisher` (one DB, aliases) | **live** (SSOT) | [#1](https://github.com/crafter-station/notion-publisher/issues/1) |
| Products | Gumroad | **live · dry-run** (gate) | [#12](https://github.com/crafter-station/notion-publisher/issues/12) |
| Social | Postly | **live · dry-run** (gate) | [#13](https://github.com/crafter-station/notion-publisher/issues/13) |
| Products | Skool / MySkool | **discover** (key in `.env`; smoke 401 until valid `sk_live_…`) | [#14](https://github.com/crafter-station/notion-publisher/issues/14) · write [#4](https://github.com/crafter-station/notion-publisher/issues/4) blocked |
| Events | Luma | **live · dry-run** (gate) (`POST /webhooks/publish-luma`) | [#9](https://github.com/crafter-station/notion-publisher/issues/9) *(closed · create+cover)* |
| Products | GitHub | **live · dry-run** (gate); Releases draft by default (TheVeller only) | [#5](https://github.com/crafter-station/notion-publisher/issues/5) |
| Social / Events | Composio | **live · dry-run** (gate) · Reddit + Eventbrite (`POST /webhooks/publish-composio`) | — |
| Social | Typefully | **live · dry-run** (code on main; keys + `TYPEFULLY_PUBLISH_LIVE` pending) | [#6](https://github.com/crafter-station/notion-publisher/issues/6) open |
| Social | Postiz | **live · dry-run** (code on main; keys + `POSTIZ_PUBLISH_LIVE` pending) | [#7](https://github.com/crafter-station/notion-publisher/issues/7) open |
| Events | Restream | **live · dry-run only** (never go-live) | — |
| Music | ONCE.app | stub | [#8](https://github.com/crafter-station/notion-publisher/issues/8) |
| — | TikHub | read-only / scraper; **do not publish** | — |

Content OS 📡 Canales destinos with an API but **no connector in this repo** are catalog-only — [README · Canales en discover](../README.md#content-os--canales-en-discover). Do not invent webhooks for them.

---

## Also done (kit + docs, no separate issue)

| Done | Notes |
|---|---|
| Capability registry | `src/capabilities/registry.ts` · `npm run capabilities:check` |
| Discovery HTTP | `GET /capabilities` (+ postly / skool / github / composio / postiz / typefully / restream) |
| Notion schema inspect | MCP `notion` (OAuth) + `npm run notion:schema` + `ntn` (`NOTION_API_VERSION=2022-06-28`) — see README |
| Typefully client | `typefully.service` + `POST /webhooks/publish-typefully` · **live · dry-run**; never `publish_at`; host keys still pending ([#6](https://github.com/crafter-station/notion-publisher/issues/6) open) |
| Postiz client | `postiz.service` + `POST /webhooks/publish-postiz` · **live · dry-run**; Discord/Slack/Mastodon/Skool/Twitch/Kick/Warpcast/Nostr/Lemmy/Listmonk; host keys still pending ([#7](https://github.com/crafter-station/notion-publisher/issues/7) open) |
| Restream client | `restream.service` + `POST /webhooks/publish-restream` · **live · dry-run only** (never go-live) |
| Webhook auth + live gate | [#21](https://github.com/crafter-station/notion-publisher/pull/21) — `WEBHOOK_TOKEN` ≥ 32 on every `/webhooks/*`; `resolveLiveGate` dry-run default |
| Stub map + logos | ONCE (+ channel favicons) |
| Channel mega-grid | README SSOT: logo · channel · site · layer · delivery · status |
| Composio Reddit live | `composio.service` + `/webhooks/publish-composio` (self + link) + Notion writeback; Eventbrite deferred |
| GitHub catalog + Releases | `github.service` + import script + `/webhooks/publish-github` (TheVeller only) |
| Luma create webhook | `luma.service` + cover CDN upload + `/webhooks/publish-luma` + Notion writeback |
| Luma TNC import | `npm run luma:import-tnc` — five Aug-29 The Next Craft mirrored to Publisher |
| Repo transfer | `notion-publisher` moved from Nucleo Lab to Crafter Station |
| CMS contract docs | One DB `Publisher`, views by **Layer** + `Source Tags`, Social shared `Caption`/media + overrides |
| Publisher unify cutover | Schema + row migration + env triple-ID; archive old Templates DB |
| Postly output rename | `Postly Publish Status` / `Postly URL`; Status option `Error`; Notion API stays `2022-06-28` |

---

## Backlog by phase

### Status labels (important)

| Label | Issue state | Meaning |
|---|---|---|
| `status:done` | **CLOSED** | Ya hecho / shipped (#12 Gumroad, #13 Postly, #14 Skool discover, #2 Caption, #1 Publisher unify) |
| `status:next` | OPEN | Siguiente — se puede empezar (**no** significa “completado”) |
| `status:blocked` | OPEN | Esperando a terceros (#4 MySkool write) |
| `status:later` | OPEN | Backlog después de Phase A |

`status:ready` was retired — too easy to read as Spanish “listo” = done.

### Phase A — CMS hygiene

| Issue | Status | In plain words |
|---|---|---|
| [#1](https://github.com/crafter-station/notion-publisher/issues/1) Migrate live Notion DBs → one Publisher | **done** | Unified; recreate Gumroad buttons + views in Notion UI |
| [#3](https://github.com/crafter-station/notion-publisher/issues/3) Enable Notion MCP (+ CLI schema) | **done** | MCP + `npm run notion:schema`; no secrets in git |

### Phase B — Products (after Phase A; Skool write last among these)

| Issue | Status | In plain words |
|---|---|---|
| [#5](https://github.com/crafter-station/notion-publisher/issues/5) GitHub Releases publish | **done** (ship) | Catalog + create Release under TheVeller; no update/delete |
| [#4](https://github.com/crafter-station/notion-publisher/issues/4) Skool write via MySkool | **blocked** | Needs upstream write API — **not** the next action after #12/#13 |

### Phase C — Social (clients + Postly opts)

| Issue | Status | In plain words |
|---|---|---|
| [#6](https://github.com/crafter-station/notion-publisher/issues/6) Typefully client | later *(issue still open)* | **Code already live · dry-run on main.** Remaining: host keys + `TYPEFULLY_PUBLISH_LIVE`. Do not treat as stub. |
| [#7](https://github.com/crafter-station/notion-publisher/issues/7) Postiz client (self-hosted preferred) | later *(issue still open)* | **Code already live · dry-run on main.** Remaining: host keys + `POSTIZ_PUBLISH_LIVE`. Do not treat as stub. |
| [#10](https://github.com/crafter-station/notion-publisher/issues/10) Postly `audience_group` opt-in | later | Flag off by default |
| [#11](https://github.com/crafter-station/notion-publisher/issues/11) Expand `POSTLY_TARGET_PLATFORMS` | later | Only when accounts are ready |

### Phase D — Events / Music

| Issue | Status | In plain words |
|---|---|---|
| [#9](https://github.com/crafter-station/notion-publisher/issues/9) Luma events client | **done** (create + cover) | Create + CDN cover + writeback; update/tickets later (new issue if needed) |
| [#8](https://github.com/crafter-station/notion-publisher/issues/8) ONCE.app DSP client | later | Audio distribution to major DSPs — **stub** (mapped only) |

### M0 — Project state cleanup

| Issue | Status | In plain words |
|---|---|---|
| [#16](https://github.com/crafter-station/notion-publisher/issues/16) Reconcile docs/project issue state | **done** | Luma #9 closed; live stack + Skool discover/write wording aligned |

---

## How to update this file

1. When work **ships**, create/close a GitHub issue with `status:done` and add it under **Completed**.
2. When an open issue ships, close it and move its row into **Completed** or **Also done**.
3. Skool write (#4) only after MySkool write exists — keep it below completed Gumroad/Postly in the story.

---

## Related docs

- [README.md](../README.md) — architecture, Status matrix, Channel grid, [Canales en discover](../README.md#content-os--canales-en-discover)  
- [CAPABILITIES.md](../CAPABILITIES.md) — status + channel matrices (same truth as README)  
