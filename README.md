<div align="center">

# Open Publisher

**Open Publisher: the umbrella that publishes to the most channels through providers.** Write once from **Notion** or **RSS/JSON feeds**, route through **providers**, and reach **channels** across **events**, **products**, **social**, **games**, and **music/podcast**. Local, agent-first app and CLI. Dry-run by default.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?logo=typescript&logoColor=white)](./package.json)
[![Node](https://img.shields.io/badge/Node-%3E%3D18-339933?logo=nodedotjs&logoColor=white)](./package.json)
[![Notion](https://img.shields.io/badge/CMS-Notion-000000?logo=notion&logoColor=white)](https://www.notion.so/)
[![Gumroad](https://img.shields.io/badge/Products-Gumroad-FF90E8)](https://gumroad.com/)
[![Postly](https://img.shields.io/badge/Social-Postly-5B5BD6)](https://postly.ai/)
[![License](https://img.shields.io/badge/License-Private-lightgrey)](#license)

<p>
  <img src="docs/assets/logos/notion.png" width="28" height="28" alt="Notion"/>
  <img src="docs/assets/logos/luma.png" width="28" height="28" alt="Luma"/>
  <img src="docs/assets/logos/gumroad.png" width="28" height="28" alt="Gumroad"/>
  <img src="docs/assets/logos/github.png" width="28" height="28" alt="GitHub"/>
  <img src="docs/assets/logos/skool.png" width="28" height="28" alt="Skool"/>
  <img src="docs/assets/logos/postly.png" width="28" height="28" alt="Postly"/>
  <img src="docs/assets/logos/composio.png" width="28" height="28" alt="Composio"/>
  <img src="docs/assets/logos/typefully.png" width="28" height="28" alt="Typefully"/>
  <img src="docs/assets/logos/postiz.png" width="28" height="28" alt="Postiz"/>
  <img src="docs/assets/logos/once.png" width="28" height="28" alt="ONCE"/>
</p>

Hosted at [`crafter-station/openpublisher`](https://github.com/crafter-station/openpublisher) *(public)*.  
Renamed from `crafter-station/notion-publisher` on 30 December 2026; the old URL redirects.  
Matrices · channels · discovery → **[CAPABILITIES.md](./CAPABILITIES.md)** · progress → **[docs/PROGRESS.md](./docs/PROGRESS.md)**

</div>

---

## What Open Publisher is

Open Publisher is a local, agent-first publishing workspace with a web app (`publisher-web/`) and a CLI (`publisher-cli/`). It aims to reach more destinations than any single scheduling tool by orchestrating providers instead of integrating every network by hand.

### Three layers

| Layer | Meaning | Members |
| --- | --- | --- |
| **Sources** | Where content comes from | Notion (the database), RSS/JSON feeds |
| **Providers** | Publishing routes that publish on our behalf | Postly, Typefully, Postiz, Composio, MySkool (route to Skool), Restream (multistream route to live channels), Gumroad, Luma, GitHub, ONCE, native adapters, manual handoff |
| **Channels** | Destinations where content appears | X, LinkedIn, YouTube, Skool, Product Hunt, and the rest of the catalog (58 destinations, see `publisher-web/lib/channels.ts`) |

- A provider is not a channel. MySkool is a provider that routes to the Skool channel. GitHub Releases is a channel.
- Capability-based routing maps a channel plus a format to a provider (`publisher-web/lib/provider-capabilities.ts`). When no provider is verified for a format, the destination shows a manual handoff.
- Multi-account per provider: one workspace can connect several accounts of the same provider, each with its own label, environment variable name and connected channels, aggregated into one channel map. Brands map networks to these accounts. See [Brands, providers and formats](#-brands-providers-and-formats) below.
- Details: [`docs/open-publisher/LAYERS.md`](./docs/open-publisher/LAYERS.md).

### Principles

- **Local agent-first.** The app detects local agent CLIs (Claude Code, Codex CLI, Gemini CLI) and uses the subscription you already pay for. Login state is read from each CLI status command; credentials are never read. Bring your own API key stays under Advanced.
- **Dry-run gate.** Publishing stays dry-run unless the live gate and tokens are enabled on the host. Dry-run never fabricates external publish IDs.
- **Open-core.** The core workspace, catalog, routing and dry-run engine are the open base; hosted and team features can build on top.

> Note: older sections below use "Sources / Distributors" for what this model calls providers. The layer definitions above are the current ones.

---

## 🧭 Brands, providers and formats

Updated 31 December 2026 (America/Lima). The layers are defined in [LAYERS.md](./docs/open-publisher/LAYERS.md): **sources** provide content, **providers** publish on our behalf, and **channels** are the destinations.

### Brands and multiple accounts

Every provider can have several accounts (instances). Each account has a label, the **name** of its environment variable and its own channels. Only variable names are stored, never secret values. Manage accounts in Connectors or Onboarding, through `/api/v1/provider-instances`, or with `publisher accounts list|add|rename|remove|map`.

A brand maps each network to one provider account. A draft resolves as **draft -> brand -> network -> provider account -> provider**. A brand cannot use another brand's account, and each resolution is recorded in `publication_resolutions`. Destination chips, details and previews show the same route, for example `via Typefully · DistilledBrew`.

| Network | TheVeller | DistilledBrew |
| --- | --- | --- |
| X, Threads, Bluesky, Mastodon | Typefully | Typefully |
| LinkedIn, Instagram, TikTok, YouTube | Postly | Postly |
| Facebook | Postly | Not mapped |
| Lemmy | Not mapped | Postiz |
| daily.dev | Not mapped | Postly, squad Crafter Station |

See [BRANDS.md](./docs/open-publisher/BRANDS.md) for account details and local setup.

### Providers

| Category | Provider | Coverage |
| --- | --- | --- |
| Social | Postly, Typefully, Postiz | Base social publishing routes, with separate accounts per brand |
| Social | Composio | Social route to Reddit |
| Social | Upload-Post, Zernio, Buffer | Dry-run request payloads through `POST /api/v1/provider-payloads` |
| Events | Open Publisher (native) | `/events` prepares native dry-run requests for Luma, Eventbrite and Meetup, and a copy-ready manual handoff for Partiful |
| Live streaming | Restream | Documented live destinations; dry-run create-event requests only |
| Live streaming | Livepush | Documented live destinations; no delivery adapter |
| Podcasts | Transistor, Buzzsprout | Documented podcast episode capabilities; no delivery adapter |
| Games | Gameshipper (stub) | Steam, itch.io and GitHub Releases |
| Games | GamePush (stub) | Web portals |
| Games | Deskifier (stub) | Epic Games Store, with Steam and itch.io as backup |

See [PROVIDERS-BRANDS-RUN28.md](./docs/open-publisher/PROVIDERS-BRANDS-RUN28.md) for the APIs and CLI commands.

### Formats and provider capabilities

Start the local web app and open `http://localhost:3000/formats`. This read-only page lists the formats of all 57 catalog channels: required fields, character limits, media and duration. Filter by channel or category, or search. Open it from the composer Destinations panel, Connectors > Channels, `/channels`, or Cmd+K (**Channel formats**).

- Each documented limit links to its official source. **Show verification details** reveals the date checked and the pages searched for unknown values. A value without an official source is marked `no hallado`. **Not applicable** is used only when the format itself excludes that type of content.
- **Limit data** filters formats by missing values, classified limits or archived sources.
- Archived official sources are labeled **archived official**.
- **Provider capabilities** shows which formats each provider officially documents and which remain unverified. Filter these entries by provider or documentation status. Documentation does not confirm a live delivery.

See [FORMATS.md](./docs/open-publisher/FORMATS.md).

### Check a draft before handing it off

1. Select destinations and formats in the composer. **Draft limit checks** compares the draft's text, titles, descriptions and attached media with documented limits. Warnings link to official sources; unknown limits are labeled unknown.
2. For X, Bluesky, Threads and Mastodon, the editor counter and channel previews use the same counting rules as the draft checks. Use **Split into thread** when a post is too long; splitting preserves emoji sequences and detected links. For standard X posts, links with or without http:// or https:// count as 23 weighted characters.
3. Open **Provider dry-run previews**, which starts with the selected brand's routes, to choose a provider for a destination, then copy or download the local preview. No credentials are required, saved routes do not change, and nothing is sent. Restream previews include the documented create-event request and separate steps for attached videos and cover images.
4. For events, open `http://localhost:3000/events`. Times are interpreted in the event's timezone. Invalid or reversed times are rejected, and changing the form marks the generated preview as outdated. Eventbrite and Meetup previews list missing identifiers with setup hints. Use **Eventbrite and Meetup identifiers** to fill them in. Select **Save identifiers** to remember only these IDs in this browser, or **Clear saved identifiers** to remove them. Meetup requests use [the current GraphQL endpoint](https://www.meetup.com/graphql/guide/), `https://api.meetup.com/gql-ext` (checked 2026-12-31).

These checks do not prevent saving a draft.

### Dry-run gate

Publishing is dry-run by default, and dry-run never fabricates external publish IDs. The Content OS gate, `resolveLiveGate()` in `src/connectors/live-gate.ts`, allows live delivery only when all of these are true:

1. `CONTENT_OS_PUBLISH_LIVE=true`.
2. The account is active (`Cuenta Estado = Activa`).
3. The publication mode is `live`.
4. The channel connector state is `live`.

Alias webhooks also require the connector's `*_PUBLISH_LIVE` flag, which is off by default. The new social provider adapters and the native events provider only prepare dry-run payloads. Run the verification suite from `publisher-web` with `npm run test:dry-run`.

---

## Architecture

![Publisher capability flow](./docs/assets/publisher-capability-flow.png)

Source: [`docs/assets/publisher-capability-flow.excalidraw`](./docs/assets/publisher-capability-flow.excalidraw)

```text
Notion CMS  →  Open Publisher backend
                    ├─ Events         → Luma (live · dry-run gate) · Eventbrite via Composio (live · dry-run) · Restream (live · dry-run only)
                    ├─ Products       → Gumroad (live · dry-run gate) · GitHub (live · dry-run gate · TheVeller) · Skool/MySkool (discover)
                    ├─ Social         → Postly (live · dry-run gate) · Composio Reddit (live · dry-run gate) · Typefully (live · dry-run · keys pending) · Postiz (live · dry-run · keys pending)
                    └─ Music/Podcast  → ONCE.app (stub)
```

Three layers — do not collapse them:

| Layer | What it is | Where |
|---|---|---|
| **1. Sources / Distributors** | Who publishes (`Source Tags`) | [Status matrix](#status-matrix) |
| **2. Channels** | Destinations; **Delivery** = Source | [Channel grid](#channel-grid-all-destinations) |
| **3. Content OS 📡 Canales** | Notion catalog: API-mapped destinos, **no connector in this repo** | [Canales en discover](#content-os--canales-en-discover) |

Same **product** can ship to **Gumroad + GitHub + Skool** (Skool also adds community). Social: Postly = broad cloud; **Composio** = Reddit (+ Eventbrite on Events); Typefully = text drafts (X / LinkedIn / Threads / Mastodon / Bluesky); Postiz = widest surface, prefer **self-hosted**. TikHub is **read-only / scraper** — not a publisher.

**Content OS (new):** five Notion databases (📡 Canales, 🪪 Cuentas, 🧩 Piezas, 🚀 Publicaciones, 🥇 My Templates).  
They sit under the Content OS page (`404da2435b4681eebbe6c73f68060bdd`). That page lives in the Workspaces data source `e28e7216-8dc3-4a77-a7ef-e81606bf39c8` (ancestor collection, not a database id). Schema snapshot: [`schema/notion-snapshot.json`](./schema/notion-snapshot.json) (v2).  
`POST /webhooks/publish` takes a Pieza and routes each ready Publicacion by Cuenta Connector. **Dry-run default.** Live needs `CONTENT_OS_PUBLISH_LIVE=true` + Cuenta Estado=`Activa` + Publicacion Modo=`live` (empty Modo = dry-run) + Canal Estado del conector=`live`. `Publicado el` is written only on a real publish (feeds the Piezas `Publicaciones (publicadas)` rollup). Optional Piezas design fields (`Módulo`, `Formato`, `Ratio`, `Tamaño px`, `Slides`, `Código de plantilla`, `Template origen Futuraria`, `Status de diseño`) pass through on to-cms / migrate when present. Publicaciones `Image (versión)` overrides the Pieza `Image` when set.

**Sources with a publish client today (all dry-run until the gate + token are on):** Gumroad + Postly + Luma + GitHub (TheVeller) + Composio Reddit / Eventbrite + Typefully + Postiz + Restream (Restream **never** go-live).  
**Discover (code):** Skool via MySkool read API (needs valid `sk_live_…`; write = [#4](https://github.com/crafter-station/openpublisher/issues/4) blocked).  
**Discover (Content OS catalog only):** [📡 Canales](#content-os--canales-en-discover) — ~40 destinos with an API, **no** webhook in this repo.  
**Mapped (stub):** ONCE.  
Typefully never sends `publish_at`. Typefully / Postiz: **code on main**; host still needs keys + `*_PUBLISH_LIVE`.
Favicons: [`docs/assets/logos/`](./docs/assets/logos/).

**The product value is the destination layer:** one workspace orchestrates multiple
providers to reach 58 mapped channels. A provider is not a channel, and mapped
coverage does not prove a connected account or permission to publish.

**Web UI:** [`publisher-web/`](./publisher-web) has a dark channel catalog with all
58 destinations, category/provider filters, provider account reads and a separate
Notion connection/record diagnostics view. The same catalog is exposed through
`GET /api/v1/channels` and the HTTP MCP tool `publisher_list_channels`.

**Discovery update (2026-09-11):** Typefully social-set details, read through Composio, returned connected accounts for X, LinkedIn, Threads, Bluesky, Mastodon and Substack. Substack is now included in the web catalog and text editor. This proves account discovery, not publishing support for every format.

**Current verification:** hosted Notion reads work; hosted provider identity/account
reads work for Postly, Gumroad, Luma, GitHub and MySkool. Private Typefully draft
creation via Composio has been verified in the local backend. The hosted editor
still stores drafts separately; bidirectional Notion sync, full per-channel editors
and publishing from the web are not complete. Historical Postly failures require
reconciliation; they do not indicate that Notion authentication is failing.


Every `POST /webhooks/*` requires `Authorization: Bearer $WEBHOOK_TOKEN` (`WEBHOOK_TOKEN` ≥ 32; server will not boot without it). After [#21](https://github.com/crafter-station/openpublisher/pull/21) Luma / Gumroad / GitHub / Postly / Composio also go through `resolveLiveGate` → **dry-run** until Ignacio turns the gate + token on the host. Typefully / Postiz stay on their own `*_PUBLISH_LIVE` flags (keys still pending). Restream is dry-run only (never go-live).

**`*_PUBLISH_LIVE` does not activate live on its own.** Alias webhooks call `resolveConnectorLiveGate` without `cuentaEstado`, `publicacionModo`, or `canalEstadoDelConector`, so [`src/connectors/live-gate.ts`](./src/connectors/live-gate.ts) (the checks around lines 68–76) always returns dry-run. That is intentionally safe. Passing those Content OS values from Notion is future work — not implemented.

---

## Status matrix

Sources / Distributors (`Source Tags`). After [#21](https://github.com/crafter-station/openpublisher/pull/21) every `/webhooks/*` needs `WEBHOOK_TOKEN` (≥32). Gated sources (Luma, Gumroad, GitHub, Postly, Composio) also pass `resolveLiveGate` → **dry-run** until Ignacio turns the gate + token on the host. Typefully / Postiz: code on main, own `*_PUBLISH_LIVE`, keys pending. Restream: dry-run only. **Do not** read a Content OS 📡 Canales `discover` row as a live connector.

| | Name | Site | Layer | Status |
|---|---|---|---|---|
| <img src="docs/assets/logos/notion.png" width="20" alt=""> | **Notion** | [notion.so](https://www.notion.so/) | CMS | **live** (SSOT) |
| <img src="docs/assets/logos/luma.png" width="20" alt=""> | **Luma** | [luma.com](https://luma.com/) | Events | **live · dry-run** (gate) |
| <img src="docs/assets/logos/eventbrite.png" width="20" alt=""> | **Eventbrite** via Composio | [eventbrite.com](https://eventbrite.com/) | Events | **live · dry-run** |
| | **Restream** | [restream.io](https://restream.io/) | Events | **live · dry-run only** (never go-live) |
| <img src="docs/assets/logos/gumroad.png" width="20" alt=""> | **Gumroad** | [gumroad.com](https://gumroad.com/) | Products | **live · dry-run** (gate) |
| <img src="docs/assets/logos/github.png" width="20" alt=""> | **GitHub** | [github.com](https://github.com/) | Products | **live · dry-run** (gate); Releases draft by default |
| <img src="docs/assets/logos/skool.png" width="20" alt=""> <img src="docs/assets/logos/myskool.png" width="20" alt=""> | **Skool (MySkool)** | [skool.com](https://www.skool.com/) · [myskool.xyz](https://myskool.xyz/) | Products + community | **discover** (write [#4](https://github.com/crafter-station/openpublisher/issues/4) blocked) |
| <img src="docs/assets/logos/postly.png" width="20" alt=""> | **Postly** | [postly.ai](https://postly.ai/) | Social | **live · dry-run** (gate) |
| <img src="docs/assets/logos/composio.png" width="20" alt=""> | **Composio Reddit** | [composio.dev](https://composio.dev/) | Social | **live · dry-run** (gate) |
| <img src="docs/assets/logos/typefully.png" width="20" alt=""> | **Typefully** | [typefully.com](https://typefully.com/) | Social | **live · dry-run** (code on main; keys pending) |
| <img src="docs/assets/logos/postiz.png" width="20" alt=""> | **Postiz** | [postiz.com](https://postiz.com/) | Social | **live · dry-run** (code on main; keys pending) |
| <img src="docs/assets/logos/once.png" width="20" alt=""> | **ONCE.app** | [beta.once.app](https://beta.once.app/) | Music / Podcast | stub |
| | **TikHub** | — | — | read-only / scraper; **do not publish** |

---

## Channel grid (all destinations)

One SSOT map of wired Notion `Channels` (+ distributor storefronts). **Delivery** = who actually ships (layer 2). Reddit is **not** published via Postly (API `docs_only`); use **Composio**. Eventbrite is a **channel** under Source `Composio`, not its own Source Tag. Destinos mapped only in Content OS 📡 Canales (no connector here) live in [Canales en discover](#content-os--canales-en-discover).

| | Channel | Site | Layer | Delivery | Status |
|---|---|---|---|---|---|
| <img src="docs/assets/logos/instagram.png" width="18" alt=""> | Instagram | [instagram.com](https://instagram.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/facebook.png" width="18" alt=""> | Facebook | [facebook.com](https://facebook.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/linkedin.png" width="18" alt=""> | LinkedIn | [linkedin.com](https://linkedin.com/) | Social | Postly / Typefully | live · dry-run / live · dry-run |
| <img src="docs/assets/logos/x.png" width="18" alt=""> | X / Twitter | [x.com](https://x.com/) | Social | Postly / Typefully | live · dry-run / live · dry-run |
| <img src="docs/assets/logos/threads.png" width="18" alt=""> | Threads | [threads.net](https://threads.net/) | Social | Postly / Typefully | live · dry-run / live · dry-run |
| <img src="docs/assets/logos/tiktok.png" width="18" alt=""> | TikTok | [tiktok.com](https://tiktok.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/youtube.png" width="18" alt=""> | YouTube | [youtube.com](https://youtube.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/pinterest.png" width="18" alt=""> | Pinterest | [pinterest.com](https://pinterest.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/bluesky.png" width="18" alt=""> | Bluesky | [bsky.app](https://bsky.app/) | Social | Postly / Typefully | live · dry-run / live · dry-run |
| <img src="docs/assets/logos/google-business.png" width="18" alt=""> | Google Business Profile | [business.google.com](https://business.google.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/telegram.png" width="18" alt=""> | Telegram | [telegram.org](https://telegram.org/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/whatsapp.png" width="18" alt=""> | WhatsApp | [whatsapp.com](https://whatsapp.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/wordpress.png" width="18" alt=""> | WordPress | [wordpress.com](https://wordpress.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/ghost.png" width="18" alt=""> | Ghost | [ghost.org](https://ghost.org/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/hashnode.png" width="18" alt=""> | Hashnode | [hashnode.com](https://hashnode.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/devto.png" width="18" alt=""> | Dev.to | [dev.to](https://dev.to/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/blogger.png" width="18" alt=""> | Blogger | [blogger.com](https://blogger.com/) | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/email.png" width="18" alt=""> | Email | — | Social | Postly | live · dry-run |
| <img src="docs/assets/logos/reddit.png" width="18" alt=""> | Reddit | [reddit.com](https://reddit.com/) | Social | **Composio** | live · dry-run |
| <img src="docs/assets/logos/mastodon.png" width="18" alt=""> | Mastodon | [mastodon.social](https://mastodon.social/) | Social | Typefully / Postiz | live · dry-run / live · dry-run |
| <img src="docs/assets/logos/medium.png" width="18" alt=""> | Medium | [medium.com](https://medium.com/) | Social | Postiz | mapped (not in v1 write set) |
| <img src="docs/assets/logos/discord.png" width="18" alt=""> | Discord | [discord.com](https://discord.com/) | Social | Postiz | live · dry-run |
| <img src="docs/assets/logos/slack.png" width="18" alt=""> | Slack | [slack.com](https://slack.com/) | Social | Postiz | live · dry-run |
| <img src="docs/assets/logos/twitch.png" width="18" alt=""> | Twitch | [twitch.tv](https://twitch.tv/) | Social | Postiz | live · dry-run |
| | Kick | [kick.com](https://kick.com/) | Social | Postiz | live · dry-run |
| | Warpcast | [warpcast.com](https://warpcast.com/) | Social | Postiz | live · dry-run |
| | Nostr | [nostr.com](https://nostr.com/) | Social | Postiz | live · dry-run |
| | Lemmy | [join-lemmy.org](https://join-lemmy.org/) | Social | Postiz | live · dry-run |
| <img src="docs/assets/logos/email.png" width="18" alt=""> | Listmonk | [listmonk.app](https://listmonk.app/) | Email | Postiz | live · dry-run |
| <img src="docs/assets/logos/luma.png" width="18" alt=""> | Luma Event Page | [luma.com](https://luma.com/) | Events | native (Luma) | live · dry-run |
| <img src="docs/assets/logos/eventbrite.png" width="18" alt=""> | Eventbrite | [eventbrite.com](https://eventbrite.com/) | Events | **Composio** | live · dry-run |
| <img src="docs/assets/logos/gumroad.png" width="18" alt=""> | Gumroad Storefront | [gumroad.com](https://gumroad.com/) | Products | native (Gumroad) | live · dry-run |
| <img src="docs/assets/logos/github.png" width="18" alt=""> | GitHub Releases | [github.com](https://github.com/) | Products | native (GitHub · TheVeller) | live · dry-run |
| <img src="docs/assets/logos/skool.png" width="18" alt=""> | Skool | [skool.com](https://skool.com/) | Products | MySkool | discover |
| <img src="docs/assets/logos/spotify.png" width="18" alt=""> | Spotify | [spotify.com](https://spotify.com/) | Music | ONCE | stub |
| <img src="docs/assets/logos/apple-music.png" width="18" alt=""> | Apple Music | [music.apple.com](https://music.apple.com/) | Music | ONCE | stub |
| <img src="docs/assets/logos/youtube.png" width="18" alt=""> | YouTube Music | [music.youtube.com](https://music.youtube.com/) | Music | ONCE | stub |
| <img src="docs/assets/logos/once.png" width="18" alt=""> | Amazon Music / Tidal / Deezer / Pandora | ONCE network | Music | ONCE | stub |

Postiz v1 write set (dry-run default): **Discord, Slack, Mastodon, Skool, Twitch, Kick, Warpcast, Nostr, Lemmy, Listmonk**. Other Postiz-mapped Notion options (Tumblr, VK, MeWe, Whop, Dribbble, Medium, …) stay catalog-only. MySkool write stays out of scope.

Listmonk is wired via Postiz **and** listed under Content OS Canales (Email). Delivery in this repo = Postiz. The Canales catalog row stays `discover` until a dedicated connector exists.

---

## Content OS · Canales en discover

Snapshot of **📡 Canales** in Content OS (export 30 Oct + triages 4–5 Nov 2026). These destinos have a public API mapped in Notion. **Estado del conector in Canales ≠ status in this repo.** There is **no** publish webhook here. Delivery = `— / TBD` except Listmonk (also Postiz, dry-run).

Do **not** treat a Canales `discover` row as live. Affines (TryPost, CogSend, Threaduler, Shoutrrr, Content Amplify Hub, Open-Dispatch, Hookpost, PostSider, Social0) are **Directorios**, not Canales.

**Familia `podcast` is not a Notion option yet** — Buzzsprout, Podbean, Spreaker, Transistor.fm are annotated below.

Nov 2–5 priority: Etsy, Flickr, Stack Exchange, Podbean, listmonk, Loops, Resend, Notion (Public API).

### Email

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| ✉️ | Buttondown | [docs](https://docs.buttondown.com/api-emails-create) | — / TBD | discover |
| ✉️ | Kit (ConvertKit) | [docs](https://developers.kit.com/api-reference/broadcasts/create-a-broadcast) | — / TBD | discover |
| ✉️ | MailerLite | [docs](https://developers.mailerlite.com/docs/campaigns.html) | — / TBD | discover |
| ✉️ | beehiiv | [docs](https://developers.beehiiv.com/api-reference/posts/create) | — / TBD | discover |
| ✉️ | listmonk | — | Postiz (wired · dry-run) | discover (Canales) / live · dry-run (Postiz) |
| ✉️ | Loops | — | — / TBD | discover |
| ✉️ | Resend | — | — / TBD | discover |

### Blog

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| 📝 | Micro.blog | [docs](https://help.micro.blog/t/posting-api/96) | — / TBD | discover |
| 📝 | Telegraph (telegra.ph) | [docs](https://telegra.ph/api) | — / TBD | discover |
| 📝 | Webflow CMS | [docs](https://developers.webflow.com/data/reference/cms) | — / TBD | discover |
| 📝 | Write.as / WriteFreely | [docs](https://developers.write.as/docs/api/) | — / TBD | discover |
| 📝 | Notion (Public API) | — | — / TBD | discover |

### Social

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| 📣 | Are.na | [docs](https://dev.are.na/) | — / TBD | discover |
| 📣 | Dailymotion | [docs](https://developers.dailymotion.com/) | — / TBD | discover |
| 📣 | GIPHY | [docs](https://developers.giphy.com/docs/api/endpoint#upload) | — / TBD | discover |
| 📣 | Imgur | [docs](https://apidocs.imgur.com/) | — / TBD | discover |
| 📣 | Misskey | [docs](https://misskey-hub.net/en/docs/for-developers/api/) | — / TBD | discover |
| 📣 | PeerTube | [docs](https://docs.joinpeertube.org/api-rest-reference.html) | — / TBD | discover |
| 📣 | Pixelfed | [docs](https://docs.pixelfed.org/) | — / TBD | discover |
| 📣 | SoundCloud | [docs](https://developers.soundcloud.com/docs/api/guide) | — / TBD | discover |
| 📣 | Vimeo | [docs](https://developer.vimeo.com/api/upload/videos) | — / TBD | discover |
| 📣 | Flickr (Upload API) | — | — / TBD | discover |

### Comunidad

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| 👥 | Circle | [docs](https://api.circle.so/) | — / TBD | discover |
| 👥 | Discourse (foros) | [docs](https://docs.discourse.org/) | — / TBD | discover |
| 👥 | daily.dev (Squads) | [docs](https://docs.daily.dev/public-api/) | — / TBD | discover (public API read-only; write not confirmed) |
| 👥 | Stack Exchange API | — | — / TBD | discover |

### Mensajería

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| 💬 | Google Chat | [docs](https://developers.google.com/workspace/chat/quickstart/webhooks) | — / TBD | discover |
| 💬 | Matrix | [docs](https://spec.matrix.org/latest/client-server-api/) | — / TBD | discover |
| 💬 | Mattermost | [docs](https://developers.mattermost.com/integrate/webhooks/incoming/) | — / TBD | discover |
| 💬 | Microsoft Teams | [docs](https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connector) | — / TBD | discover (Office 365 Incoming Webhooks retired May 2026) |
| 💬 | Viber Channels | [docs](https://developers.viber.com/docs/tools/channels-post-api/) | — / TBD | discover |
| 💬 | Zulip | [docs](https://zulip.com/api/send-message) | — / TBD | discover |

### Eventos

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| 📅 | Meetup | [docs](https://www.meetup.com/graphql/guide/) | — / TBD | discover |

### Productos

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| 🛒 | Creem | [docs](https://docs.creem.io/api-reference/endpoint/create-product) | — / TBD | discover |
| 🛒 | Dodo Payments | [docs](https://docs.dodopayments.com/api-reference/products/post-products) | — / TBD | discover |
| 🛒 | Polar | [docs](https://polar.sh/docs/api-reference/products/create) | — / TBD | discover |
| 🛒 | Etsy (Open API v3) | — | — / TBD | discover |

### Código

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| 💻 | GitHub Discussions | [docs](https://docs.github.com/en/graphql/guides/using-the-graphql-api-for-discussions) | — / TBD | discover (not GitHub Releases) |

### Podcast *(Familia option missing in Notion)*

| | Channel | Docs | Delivery | Status |
|---|---|---|---|---|
| 🎙️ | Buzzsprout | [docs](https://github.com/buzzsprout/buzzsprout-api) | — / TBD | discover |
| 🎙️ | Podbean API | — | — / TBD | discover |
| 🎙️ | Spreaker | [docs](https://developers.spreaker.com/api/) | — / TBD | discover |
| 🎙️ | Transistor.fm | [docs](https://developers.transistor.fm/) | — / TBD | discover |

---

## <img src="docs/assets/logos/notion.png" width="22" alt=""> Notion DB setup — one database, views by category + source

**Live CMS:** one Notion database named `Publisher` (renamed from AI POVs). `NOTION_DATABASE_ID`, `GUMROAD_AUTOPILOT_DATABASE_ID`, and `POSTLY_QUEUE_DATABASE_ID` all point at that same ID. Inventory + cutover notes: [`docs/notion-schema-inventory.md`](./docs/notion-schema-inventory.md). Old Prompt Chain Templates DB is **archive** (not deleted).

### Agent schema inspection (MCP + CLI)

Agents should **inspect** Publisher schema, not invent props. Two read paths (no secrets in git):

| Path | When | How |
|---|---|---|
| **Notion MCP** | Cursor / Claude with MCP enabled | Server `notion` → `https://mcp.notion.com/mcp` (OAuth). Confirm connected in MCP settings; workspace must include Publisher. |
| **CLI (this repo)** | Any shell / agent without MCP | `npm run notion:schema` (optional `--json`, `--filter=Gumroad`). Uses `.env` `NOTION_TOKEN` + `NOTION_DATABASE_ID`. |
| **CLI (`ntn`)** | Machine with Notion CLI | `NOTION_API_VERSION=2022-06-28 ntn api v1/databases/$NOTION_DATABASE_ID` — or newer API via `ntn api v1/data_sources/<data_source_id>`. |

Do **not** commit tokens. Integration token stays in `.env` only. MCP uses Notion OAuth (separate from `NOTION_TOKEN`).

### One database

| | |
|---|---|
| Name | `Publisher` |
| Control | `Source Tags` (multi-select) + optional `Layer` (Social / Products / Events / Music) |
| Tags | `Luma`, `Gumroad`, `GitHub`, `Skool`, `Postly`, `Composio`, `Typefully`, `Postiz`, `ONCE` |
| Channels (examples) | Postly social set · **Reddit** · **Eventbrite** · Gumroad Storefront · GitHub Releases · Luma Event Page · DSP names |

### Recommended views (create in Notion UI)

**By category / layer** (`Layer` or tag OR-filters):

| View | Filter | Purpose |
|---|---|---|
| Social — All | `Layer` = Social **or** tags Postly/Composio/Typefully/Postiz | Shared social workbench |
| Products — All | `Layer` = Products **or** tags Gumroad/GitHub/Skool | Product board |
| **Events — All** | `Layer`=`Events` **OR** `Luma` **OR** (`Composio` **AND** `Channels`∋`Eventbrite`) | Luma + Eventbrite |
| Events — Luma | `Source Tags`∋`Luma` | Luma-only subview |
| Music — ONCE | `Layer` = Music **or** `ONCE` | DSP |

**By source** (`Source Tags` contains):

| View | Filter | Purpose |
|---|---|---|
| All | — | Master board |
| Social — Postly | `Postly` | Live social publish |
| **Social — Composio / Typefully** | `Composio` **OR** `Typefully` | Reddit (Composio) + Typefully drafts |
| Social — Postiz | `Postiz` | Self-hosted scheduler |
| Products — Gumroad | `Gumroad` | Live storefront |
| Products — GitHub | `GitHub` | Releases (TheVeller) |
| Products — Skool | `Skool` | Community / product (discover → write) |

**Composio row recipe:** `Source Tags`∋`Composio` + `Channels`∋`Reddit` (Social) or `Eventbrite` (Events) + matching `Layer`.

### Shared properties (all views)

| Property | Type | Role |
|---|---|---|
| `Name` | Title | Row identity (renamed from `Rank`) |
| `Source Tags` | Multi-select | Which distributors receive the row |
| `Layer` | Select | Social / Products / Events / Music (view axis) |
| `Caption` | Rich text | Shared caption / description (social + fallback) |
| `Video` | Files & media | Shared video |
| `Image` / `Screenshot` | Files & media | Shared still |
| `GIF` | Files & media | Shared animated |
| `Audio` | Files & media | Podcast / music (ONCE) |
| `File` / `Template` | Files & media **or** rich text | Product payload (Gumroad / GitHub) |
| `Topics` | Multi-select | Content taxonomy (not a distributor) |
| `Status` | Status | Aggregate publish state |

**Alias:** parser prefers `Caption`, then `POV Text`, then per-platform captions. Existing Postly rows were dual-filled (`Caption` ← `POV Text`) on unify.

### Buttons / automations (Notion UI)

| Button | Webhook |
|---|---|
| Publish Instagram / Publish *brand* (existing) | `/webhooks/publish-postly` |
| Publish in Gumroad *(recreate on Publisher if missing — API cannot create buttons)* | existing Gumroad publish webhook |
| Publish in Social *(optional)* | `/webhooks/publish-postly` |
| Publish in Luma *(add in Notion UI)* | `/webhooks/publish-luma` |
| Publish in Skool | **not wired** — MySkool write Planned (#4) |

Product writebacks on the same DB: `Gumroad Publish Status`, `Gumroad Product ID`, `Gumroad URL`, `Gumroad Edit URL`.

### Social — shared media + optional channel overrides

One `Caption` / `Video` / `Image` / `GIF` set for Social — All / Postly / Postiz / Typefully. Attach several files on `Image` to send one carousel to every Postly network. Fill a channel override only when copy must differ; empty override → fall back to `Caption`.

| Property | Type | Role |
|---|---|---|
| `Instagram Caption` | Rich text | Instagram override |
| `Facebook Post` | Rich text | Facebook override |
| `LinkedIn Post` | Rich text | LinkedIn override |
| `TikTok Caption` | Rich text | TikTok override |
| `Twitter Post` / `X Post` | Rich text | X / Threads-related override |
| `YouTube Title` / `YouTube Caption` | Rich text | YouTube |
| `Pinterest Title` / `Pinterest Description` | Rich text | Pinterest |
| `Universal First Comment` | Rich text | First comment when supported |
| `Typefully Thread` / `Typefully Account` | Rich text / select | Typefully-only |
| `Postiz Targets` | Multi-select | Postiz destinations |
| `Postiz {Channel}` | Rich text | Postiz-only extras (Discord, Slack, …) |

Live Postly property names stay case-sensitive as listed under Postly below. Stubs reuse the same shared + override model.

### Multimedia support

| Kind | Typical property | Used by |
|---|---|---|
| Video | `Video` | Postly, Postiz, Skool, Luma cover/reel |
| Image | `Image` / `Screenshot` / covers | All layers. Several `Image` files = Postly carousel |
| GIF | `GIF` | Postly / Postiz |
| Audio | `Audio` | ONCE (music / podcast) |
| Document / JSON | `Template` / `File` | Gumroad, GitHub Releases, LinkedIn document via Postly |

Per-source product/event/music fields stay under each distributor section below.

---

## <img src="docs/assets/logos/luma.png" width="22" alt=""> Luma (live · dry-run default, events)

Workshops, launches, calendar. Env: `LUMA_API_KEY` · webhook `POST /webhooks/publish-luma`.

Dry-run is the default (`resolveLiveGate` + `LUMA_PUBLISH_LIVE`, off unless set). The webhook does not call Luma until both are live.

**Channels:** Luma event page (single surface).

**What we implement:** create event (`name`, `start_at`, `timezone`, optional `end_at` / `description_md` / location / **cover**) + Notion writeback. **Out of v1:** update-existing, invitations, tickets.

#### Notion property contract (case-sensitive, live)

| Property | Type | Role |
|---|---|---|
| `Luma Title` | Rich text | Event title (fallback `Luma Name` / `Name`) |
| `Luma Start` | Date | Start datetime (required) |
| `Luma End` | Date | End datetime |
| `Luma Location` | Rich text | Place → manual geo; `http(s)` → `meeting_url` |
| `Luma Description` | Rich text | Markdown → Luma `description_md` |
| `Luma Cover` | Files & media | Uploaded to Luma CDN on publish (`/v1/images/create-upload-url`) |
| `Luma Event URL` | URL | Writeback after create / import mirror |
| `Luma Publish Status` | Status | Not started / In progress / Published / Failed |

Timezone: `GUMROAD_AUTOPILOT_TIMEZONE` (default `America/Lima`). Tag row with `Source Tags` → `Luma`.

#### Import existing calendar events

```bash
npm run luma:import-tnc   # mirrors five Aug-29 The Next Craft events → Publisher (idempotent)
```

#### Ngrok + Notion button checklist (same pattern as Gumroad/Postly)

1. `unset NOTION_DATABASE_ID …` if shell has stale IDs; `set -a && source .env && set +a`
2. `npm run build && npm run dev` (note listening port)
3. `ngrok http <port>`
4. Notion → Publisher button **Publish in Luma** → automation → `POST https://<ngrok>/webhooks/publish-luma` with `Authorization: Bearer $WEBHOOK_TOKEN` (body must include `data.id` = page id)
5. Fill `Luma Title` + `Luma Start` (+ optional cover) → click button → confirm `Luma Publish Status=Published` + `Luma Event URL`

---

## Products layer

One digital product → optionally **Gumroad + GitHub + Skool**. Set `Source Tags` accordingly.

### <img src="docs/assets/logos/gumroad.png" width="22" alt=""> Gumroad (live)

Digital storefront for GPT-Chain JSON (and similar) files.

**Channels:** Gumroad product listing / storefront.

**What we implement:** create draft · multipart file/cover upload · publish / unpublish · daily autopilot.

#### Notion property contract (case-sensitive, live)

**Inputs (you fill):**

| Property | Type | Role |
|---|---|---|
| `Gumroad Title` | Rich text | Product title (fallback: `Prompt Chain Template Name`) |
| `Landing Page Copy` | Rich text | Store description (markdown → HTML in pipeline) |
| `Template` | Rich text | **Required for live publish.** Valid JSON; Notion may fragment long values — service reassembles |
| `Gumroad Cover` | Files & media | Promotional cover |
| `Gumroad Thumbnail` | Files & media | Square feed thumbnail |

**Outputs (bot fills):**

| Property | Type | Role |
|---|---|---|
| `Gumroad Publish Status` | Status | `Not started` / `Unpublished` / `Published` / `Failed` |
| `Gumroad Product ID` | Rich text | Internal id (needed to unpublish) |
| `Gumroad URL` | URL | Public short link |
| `Gumroad Edit URL` | URL | Gumroad admin edit link |

**Daily flow:** fill title / landing / cover / thumbnail + paste JSON into `Template` → Notion automation → `POST /webhooks/publish-gumroad` → status + URLs sync back.

Dry-run is the default (`resolveLiveGate` + `GUMROAD_PUBLISH_LIVE`, off unless set). The webhook does not call Gumroad until both are live.

**Draft safety:** missing/invalid `Template` → Gumroad **draft** only; Notion `Unpublished`.

**Unpublish:** `POST /webhooks/unpublish-gumroad` uses the same gate as publish (`resolveLiveGate` + `GUMROAD_PUBLISH_LIVE`, off unless set). Dry-run never calls `gumroad.unpublish()`. **Autopilot:** `GUMROAD_AUTOPILOT_ENABLED=true`.

---

### <img src="docs/assets/logos/github.png" width="22" alt=""> GitHub (live · dry-run default, products)

Ship the same product as a **GitHub Release** (assets + notes) under **`TheVeller/` only**. Env: `GITHUB_TOKEN`.

Dry-run is the default (`resolveLiveGate` + `GITHUB_PUBLISH_LIVE`, off unless set). The webhook does not create a Release until both are live. If a live call reaches the use-case without `draft:false`, the Release stays a GitHub draft (`options.draft ?? true`).

**Channels:** GitHub Releases (downloadable assets). Catalog metadata import for TheVeller + orgs.

**What we implement:** list/import repo metadata · seed `README.md` + `template.json` (+ cover) from Gumroad fields · `POST /webhooks/publish-github` create Release + asset · Notion writeback. **Refuse** Releases under Nucleo-Lab / crafter-station / GPT-Chain.

**Repo seed (from same Gumroad row):** `Landing Page Copy` → README body; `Template` → `template.json`; `Gumroad Cover` → `docs/cover.*`; `Gumroad URL` → homepage + Buy link. Release body prefers real `Release Notes`, else Landing Page + Gumroad.

#### Notion property contract (case-sensitive, live)

| Property | Type | Role |
|---|---|---|
| `GitHub Repo` | Rich text | `owner/repo` (must be `TheVeller/…` for publish) |
| `GitHub Org` | Select | Catalog: `TheVeller` \| `Nucleo-Lab` \| `crafter-station` \| `GPT-Chain` |
| `Release Tag` | Rich text | e.g. `v1.2.0` — else auto `vYYYY.MM.DD-<slug>` |
| `Release Notes` | Rich text | Optional override; empty/stub → Landing Page Copy |
| `Landing Page Copy` | Rich text | README + default release body (shared with Gumroad) |
| `Template` / `File` / `GitHub Asset` | rich_text / files | Repo `template.json` + release asset |
| `Gumroad Cover` | Files | Optional `docs/cover.*` + release asset |
| `Gumroad URL` | URL | Repo homepage + Buy link |
| `GitHub Publish Status` | Status | Not started / Mapped / In progress / Failed / Published |
| `GitHub Release URL` | URL | Writeback |
| `GitHub Release ID` | Rich text | Writeback |

#### Catalog import

```bash
npm run github:import-repos -- --owner=TheVeller
npm run github:import-repos -- --owner=Nucleo-Lab --limit=20
```

Idempotent on `GitHub Repo` == `owner/repo`. Status → `Mapped`.

#### Ngrok + Notion button checklist

1. `npm run build && npm run dev`
2. `ngrok http <port>`
3. Notion button → `POST https://<ngrok>/webhooks/publish-github` with `Authorization: Bearer $WEBHOOK_TOKEN` (optional `?draft=true`)
4. Confirm `GitHub Publish Status=Published` + `GitHub Release URL`

Discover: `GET /capabilities/github?owner=TheVeller`
### <img src="docs/assets/logos/skool.png" width="22" alt=""> <img src="docs/assets/logos/myskool.png" width="22" alt=""> Skool / MySkool (discover)

**Channels:** Skool **groups/communities** attached to the MySkool API key (product drop + community post).

Docs: https://myskool.xyz/docs · API: `https://api.myskool.xyz/v1` · Auth: `Bearer sk_live_…`  
Env: `SKOOL_API_KEY` (must be MySkool `sk_live_…`) · optional `SKOOL_GROUP_ID` for sample posts.

**Implemented (read):** groups / posts / comments → `GET /capabilities/skool`.  
**Planned upstream:** `POST /v1/posts` (Phase 2) — write stays GitHub [#4](https://github.com/crafter-station/openpublisher/issues/4); no invent success webhook.

#### Notion property contract (**planned** for write)

| Property | Type | Role |
|---|---|---|
| `Skool Group ID` | Rich text | Target group (`gid`) — or env `SKOOL_GROUP_ID` |
| `Skool Title` | Rich text | Post title |
| `Skool Body` | Rich text | Post body / markdown |
| `Skool Media` | Files & media | Optional (or shared `Video` / `Image`) |
| `Skool Publish Status` | Status | Output when write ships |
| `Skool Post URL` | URL | Output when write ships |

```bash
curl -s localhost:3000/capabilities/skool | jq .
```

---

## Social layer

### <img src="docs/assets/logos/postly.png" width="22" alt=""> Postly (live)

Broad multi-platform cloud. OpenAPI: https://docs.postly.ai/openapi.yaml

#### Channels (catalog)

| Family | Channels |
|---|---|
| Social | Instagram, Facebook, LinkedIn, X, Threads, TikTok, YouTube, Pinterest, Bluesky, Google Business Profile |
| Messaging | Telegram, WhatsApp |
| Blog | WordPress, Ghost, Hashnode, Dev.to, Blogger |
| Email | Email (+ providers) |
| Docs-only | Reddit |

Live targets: `POSTLY_TARGET_PLATFORMS` (`identifier:id`). `POSTLY_AUDIENCE_GROUP` unused by default publish.

#### Notion property contract (case-sensitive, live)

Uses the **shared Social model** above. Live parser keys today:

| Property | Type | Role |
|---|---|---|
| `POV Text` | Rich text | Shared caption alias (canonical docs name: `Caption`) |
| `Instagram Caption` | Rich text | Instagram override |
| `Facebook Post` | Rich text | Facebook override |
| `LinkedIn Post` | Rich text | LinkedIn override |
| `TikTok Caption` | Rich text | TikTok override |
| `Twitter Post` | Rich text | Threads (and related) override |
| `Pinterest Title` | Rich text | Pinterest title |
| `Pinterest Description` | Rich text | Pinterest description |
| `YouTube Title` | Rich text | YouTube title |
| `YouTube Caption` | Rich text | YouTube description |
| `Universal First Comment` | Rich text | First-comment when supported |
| `Image` | Files & media | Carousel slides (all files). Order = Notion array, then `01-` filename prefix |
| `Video` / `GIF` / `Screenshot` | Files & media | Used when `Image` has fewer than 2 files (priority: Video → GIF → Image → Screenshot) |
| `File` | Files & media | LinkedIn PDF (`content_type: document`) |

The same ordered slide set is planned for every network. Dry-run returns `accepted` / `trimmed` / `rejected` with a reason (X and Bluesky max 4, Pinterest 2–5, Instagram up to 20 JPEG only, Facebook up to 10). Nothing is dropped silently.

**Optional future overrides (catalog-ready, not required today):** `X Post`, `Bluesky Post`, `Telegram Post`, `WhatsApp Post`.

**Outputs:** `Status` (aggregate; errors → `Error`), `Postly Publish Status` (pipeline), `Postly URL` (first published URL), `Post ID` (multi-platform log). Legacy names `Instagram Status` / `Instagram URL` / option `Postly Error` were renamed in Publisher.

**Targeting:** `?target=0` / `?target=0,2`. **Polling:** backoff `[30s, 10s, 20s, 30s, 40s, 50s, 60s]`.

Dry-run is the default (`resolveLiveGate` + `POSTLY_PUBLISH_LIVE`, off unless set). The webhook and the Postly queue do not call Postly until both are live.

**Queue:** `POSTLY_QUEUE_ENABLED` is off by default. Set `POSTLY_QUEUE_ENABLED=true` only as an extra switch. The scheduler still stays idle unless the live gate and `POSTLY_PUBLISH_LIVE` are open.

---

### <img src="docs/assets/logos/typefully.png" width="22" alt=""> Typefully (live · dry-run default)

Text-first drafts via Typefully Public API v2 (`POST /v2/social-sets/{social_set_id}/drafts`). Auth: `Authorization: Bearer $TYPEFULLY_API_KEY`.

Dry-run is the default (exact payload, **no** HTTP create). The connector **never sends `publish_at`** — drafts, or `plan_at` when `Typefully Schedule` is set (dated but inert). Live create needs `TYPEFULLY_PUBLISH_LIVE=true` and `?live=true`.

Webhook: `POST /webhooks/publish-typefully` · discover: `GET /capabilities/typefully`.

#### Channels

| Channel | Suggested override (empty → `Caption`) |
|---|---|
| X (Twitter) | `X Post` / `Twitter Post` |
| LinkedIn | `LinkedIn Post` |
| Threads | `Threads Post` / `Twitter Post` |
| Mastodon | `Typefully Mastodon` |
| Bluesky | `Typefully Bluesky` |

| Property | Type | Role |
|---|---|---|
| `Caption` | Rich text | Shared draft (same as Social) |
| `Typefully Thread` | Rich text | Appended with 4 newlines (API thread split) |
| `Typefully Account` | Rich text | Social set id (else `TYPEFULLY_SOCIAL_SET_ID`) |
| `Typefully Schedule` | Date | Optional → `plan_at` (never auto-publishes) |
| `Typefully Publish Status` | Status | Output (live only) |
| `Typefully URL` | URL | Output (live only) |

Env: `TYPEFULLY_API_KEY`, `TYPEFULLY_SOCIAL_SET_ID`. Tag `Source Tags` → `Typefully`.

#### Private Notion drafts via Composio

Tag `Source Tags` → `Typefully` and select the intended `Channels`. This implementation rejects media until upload support is implemented, preventing silently incomplete drafts.

Preview without mutation:
```bash
node scripts/preview-typefully-notion.cjs ENV_FILE NOTION_PAGE_ID
```
Create a private, unscheduled draft and return its link to Notion:
```bash
node scripts/create-typefully-notion.cjs ENV_FILE NOTION_PAGE_ID --create-draft-via-api
```
The API transport requires `COMPOSIO_API_KEY`, `COMPOSIO_USER_ID` and
`COMPOSIO_TYPEFULLY_CONNECTED_ACCOUNT_ID`. It verifies that the configured
connection is active and belongs to the expected owner and toolkit before
reserving a job. Use `--create-draft-via-cli` only for the local CLI session.

`Typefully URL` receives the private editor URL; `Typefully Publish Status` becomes
`In progress`, never `Published`. Persistent local receipts in `data/typefully-jobs`
prevent duplicate creation for a page. Keep this directory when restarting or
moving the worker. If the upstream outcome is uncertain, the command stops;
inspect Typefully before resolving the reservation. A Notion writeback failure
can be retried using the stored receipt without recreating the draft. This is a
single-host workflow; replicas require shared transactional job storage.

Verified 2026-09-09: one real X text draft created through Composio, Notion
writeback read back, and repeat invocation reused the same draft. Scheduling,
media, other platform writes and Notion button execution remain unverified.

---

### <img src="docs/assets/logos/postiz.png" width="22" alt=""> Postiz (live · dry-run default)

Public API client (`POST /public/v1/posts`). Prefer **self-hosted** (`POSTIZ_API_BASE`) — no paid cloud plan assumed. Dry-run is the default: the exact create payload is built and validated, **`POST /posts` is not called**. Live create also needs `POSTIZ_PUBLISH_LIVE=true` and `?live=true`. Immediate `type=now` is never emitted.

The hosted web app includes a live inventory adapter in Sources/API/MCP. Local Docker setup and operation are documented in [Postiz local](docs/postiz-local.md). Account authorization, hosted-to-server connectivity and publishing remain pending.

Webhook: `POST /webhooks/publish-postiz` · discover: `GET /capabilities/postiz`.

#### Wired channels (v1)

| Family | Channels | Required settings |
|---|---|---|
| Messaging | Discord, Slack | `channel` |
| Social | Mastodon, Warpcast (Farcaster), Nostr | Warpcast channels optional |
| Communities | Lemmy, Skool (via Postiz — **not** MySkool write) | Lemmy community + title; Skool `group` / `label` / `title` |
| Live / creator | Twitch, Kick | Twitch `messageType` optional |
| Newsletter | Listmonk | `subject`, `preview`, `list` |

Env: `POSTIZ_API_KEY`, optional `POSTIZ_API_BASE`, `POSTIZ_INTEGRATIONS=discord:id,slack:id,…`, channel fallbacks (`POSTIZ_DISCORD_CHANNEL`, `POSTIZ_SLACK_CHANNEL`, `POSTIZ_SKOOL_GROUP`, `POSTIZ_SKOOL_LABEL`, `POSTIZ_LISTMONK_LIST`).

| Property | Type | Role |
|---|---|---|
| `Caption` | Rich text | Shared default (empty override → this) |
| `Postiz Targets` | Multi-select | Subset of wired channels |
| `Postiz {Channel}` | Rich text | Per-channel copy |
| `Postiz Discord Channel` / `Postiz Slack Channel` | Rich text | Provider `channel` |
| `Postiz Skool Group` / `Label` / `Title` | Rich text | Skool settings |
| `Postiz Lemmy Community` / `Community ID` / `Title` / `URL` | Rich text / URL | Lemmy settings |
| `Postiz Listmonk Subject` / `Preview` / `List` / `Template` | Rich text | Listmonk settings |
| `Postiz Schedule` | Date | If set → payload `type=schedule`, else `draft` |
| `Postiz Publish Status` | Status | Output (live only) |
| `Postiz URLs` | Rich text | Output (live only) |

Tag `Source Tags` → `Postiz`. Tests: `npm test` (mocked HTTP).

---

## <img src="docs/assets/logos/once.png" width="22" alt=""> ONCE.app (stub, music / podcast)

Music DSP distribution via [ONCE.app](https://once.app/) / [beta.once.app](https://beta.once.app/). Env: `ONCE_API_KEY`.

#### DSP destinations (documented)

| DSP | Notes |
|---|---|
| Spotify | Major streaming |
| Apple Music | Major streaming |
| YouTube Music | Major streaming |
| Amazon Music | Major streaming |
| Tidal | Hi-fi / streaming |
| Deezer | Streaming |
| Pandora | Streaming (US-focused) |
| Other DSPs | Via ONCE network (do not assume a fixed extra list in Notion) |

#### Suggested Notion fields

| Property | Type | Role |
|---|---|---|
| `ONCE Title` | Rich text | Track / episode title (or `Name`) |
| `ONCE Audio` | Files & media | Master audio (or shared `Audio`) |
| `ONCE Artwork` | Files & media | Cover art (or shared `Image`) |
| `ONCE Metadata` | Rich text | JSON or credits / ISRC notes |
| `ONCE Targets` | Multi-select | Spotify, Apple Music, YouTube Music, Amazon Music, Tidal, Deezer, Pandora |
| `ONCE Publish Status` | Status | Output |
| `ONCE URL` | URL | Output |

Tag `Source Tags` → `ONCE`.

---

### Restream (live · dry-run only)

Create or schedule a Restream event (`POST /v2/user/events/new`). **Always dry-run** — the exact payload is built and validated, the create endpoint is never called, and go-live is out of scope. StreamYard is excluded.

Webhook: `POST /webhooks/publish-restream` · discover: `GET /capabilities/restream`.

`streamType`: `studio` | `encoder` | `file`. File events need `Restream File ID`. Looping (`loopsCount`) is a paid feature and is rejected.

Env: `RESTREAM_ACCESS_TOKEN` (optional for dry-run), plus OAuth extras `RESTREAM_CLIENT_ID` / `RESTREAM_CLIENT_SECRET` / `RESTREAM_REFRESH_TOKEN` if you later mint a token locally. Never commit secrets.

| Property | Type | Role |
|---|---|---|
| `Restream Title` | Rich text | Event title (or `Name`) |
| `Restream Description` | Rich text | Optional (or `Caption`) |
| `Restream Start` / `Restream Schedule` | Date | Optional `scheduledFor` |
| `Restream Stream Type` | Select / text | `studio` / `encoder` / `file` |
| `Restream File ID` | Rich text | Required when `file` |
| `Restream Publish Status` | Status | Output (unused on dry-run) |

---

## HTTP surface

Every `POST /webhooks/*` requires `Authorization: Bearer $WEBHOOK_TOKEN` (`WEBHOOK_TOKEN` ≥ 32 characters; the server refuses to start without it). A missing or bad token returns `401`.

| Method | Path | Role |
|---|---|---|
| `POST` | `/webhooks/publish` | Content OS: Pieza → ready Publicaciones (dry-run default) |
| `POST` | `/webhooks/publish-gumroad` | Gumroad dry-run (default); live needs `GUMROAD_PUBLISH_LIVE` + `resolveLiveGate` |
| `POST` | `/webhooks/unpublish-gumroad` | Gumroad unpublish dry-run (default); live needs `GUMROAD_PUBLISH_LIVE` + `resolveLiveGate` |
| `POST` | `/webhooks/publish-postly` | Postly dry-run (default); live needs `POSTLY_PUBLISH_LIVE` + `resolveLiveGate` |
| `POST` | `/webhooks/publish-luma` | Luma dry-run (default); live needs `LUMA_PUBLISH_LIVE` + `resolveLiveGate` |
| `POST` | `/webhooks/publish-github` | GitHub dry-run (default); live needs `GITHUB_PUBLISH_LIVE` + `resolveLiveGate` |
| `POST` | `/webhooks/publish-postiz` | Postiz dry-run (default) or create (`?live=true` + `POSTIZ_PUBLISH_LIVE`) |
| `POST` | `/webhooks/publish-typefully` | Typefully dry-run draft (default); never `publish_at` |
| `POST` | `/webhooks/publish-restream` | Restream create/schedule dry-run only |
| `GET` | `/capabilities` | Registry + layers + Postly catalog |
| `GET` | `/capabilities/postly` | Live socials + audience groups |
| `GET` | `/capabilities/skool` | MySkool discover (or stub message if no key) |
| `GET` | `/capabilities/github` | GitHub catalog sample (`?owner=`) |
| `GET` | `/capabilities/postiz` | Postiz wired channels + dry-run flag |
| `GET` | `/capabilities/typefully` | Typefully platforms + dry-run flag |
| `GET` | `/capabilities/restream` | Restream create/schedule dry-run only |

---

## Quick start

```bash
npm install
cp .env.example .env   # NOTION_TOKEN, GUMROAD_TOKEN, POSTLY_*
npm run build
npm run dev            # http://localhost:3000
npm run capabilities:check
```

Web app and CLI (local, dry-run only):

```bash
cd publisher-web
npm ci
npm run dev                                   # web app
node ../publisher-cli/publisher.mjs --help    # CLI: health, channels, draft create, simulate, fanout, schedule
```

```bash
ngrok http 3000
#   Authorization: Bearer $WEBHOOK_TOKEN on every /webhooks/* path
#   https://<ngrok>/webhooks/publish          # Content OS Pieza
#   https://<ngrok>/webhooks/publish-gumroad
#   https://<ngrok>/webhooks/unpublish-gumroad
#   https://<ngrok>/webhooks/publish-postly
#   https://<ngrok>/webhooks/publish-luma
#   https://<ngrok>/webhooks/publish-github   # optional ?draft=true
#   https://<ngrok>/webhooks/publish-postiz   # dry-run default
```

### Environment (minimal)

```env
# Required to boot
NOTION_TOKEN=
NOTION_DATABASE_ID=
GUMROAD_TOKEN=
POSTLY_API_KEY=
POSTLY_WORKSPACE_ID=
POSTLY_TARGET_PLATFORMS=instagram:id,facebook:id
WEBHOOK_TOKEN=

# Optional · live (all off by default)
# LUMA_API_KEY=
# LUMA_PUBLISH_LIVE=false
# GITHUB_TOKEN=          # TheVeller Releases + catalog
# GITHUB_PUBLISH_LIVE=false
# GUMROAD_PUBLISH_LIVE=false
# POSTLY_PUBLISH_LIVE=false
# POSTLY_QUEUE_ENABLED=false

# Optional · discover
# SKOOL_API_KEY=sk_live_xxxxxxxxxxxx
# SKOOL_GROUP_ID=

# Optional · stubs (not wired)
# COMPOSIO_API_KEY=                 # Reddit live via Composio
# COMPOSIO_USER_ID=
# COMPOSIO_CONNECTED_ACCOUNT_ID=
# COMPOSIO_REDDIT_SUBREDDIT=test
# COMPOSIO_EVENTBRITE_ORGANIZATION_ID=
# COMPOSIO_PUBLISH_LIVE=false
# TYPEFULLY_API_KEY=
# TYPEFULLY_SOCIAL_SET_ID=
# TYPEFULLY_PUBLISH_LIVE=false
# POSTIZ_API_KEY=
# POSTIZ_API_BASE=https://your-postiz.example/api/public/v1
# POSTIZ_INTEGRATIONS=discord:id,slack:id
# POSTIZ_PUBLISH_LIVE=false
# RESTREAM_ACCESS_TOKEN=
# ONCE_API_KEY=
```

Full knobs (queues, autopilot, comments): [`.env.example`](./.env.example). Matrices: [CAPABILITIES.md](./CAPABILITIES.md).

### Scripts

```bash
npm run build && npm run dev
npm run capabilities:check
npm test                       # mocked HTTP; includes Postiz dry-run
npm run schema:verify          # code ⊆ schema + Content OS dump snapshot
npm run schema:snapshot        # refresh schema/notion-snapshot.json (needs NOTION_TOKEN)
# Optional Content OS fields (not required to publish): Canales Estado del canal / Score ⭐,
# Publicaciones Resultado, Piezas 🎞️ Formato de video (plus Formato options video/reel).
npm run migrate-content-os -- --snapshot=./exports/publisher-snapshot.json
npm run notion:schema          # Publisher property dump (read-only)
npm run publisher:report
```

`migrate-content-os` is **dry-run by default** and needs **no env** (no `NOTION_TOKEN`, `GUMROAD_TOKEN`, or `POSTLY_*`). With `--dry-run` and no token — or with `--offline` — it uses the static Canales/Cuentas catalog, never reads or writes Notion, and prints a JSON report (per-layer counts, `source_rows` vs `processed_rows`, expected Publicaciones, `would_create`, `skipped_existing`, `excluded`, unmatched channels, `unknown_columns`, `ignored_columns`, and warnings). A real write needs `--live` and `NOTION_TOKEN` only.

```bash
npm run migrate-content-os -- --snapshot=./exports/publisher-snapshot.json
npm run migrate-content-os -- --snapshot=./exports/publisher-snapshot.json --offline
npm run migrate-content-os -- --snapshot=./exports/publisher-snapshot.json --live
npm run migrate-content-os -- --snapshot=./exports/publisher-snapshot.json --offline --exclude-ids=./archived-ids.txt
npm run migrate-content-os -- --snapshot=./exports/publisher-snapshot.json --offline --exclude-urls=https://www.notion.so/Workspace-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
```

| Flag | Role |
|---|---|
| `--exclude-ids=<list\|file>` | Skip rows whose `page_id` / Notion URL matches a comma list or a file (one id or URL per line; `#` comments ok) |
| `--exclude-urls=<list\|file>` | Same shape as `--exclude-ids`, counted under `excluded.by_url` |

Rows whose `Status` / `archived` / `in_trash` is archived are skipped automatically. The report `excluded` object is `{ archived, by_id, by_url, total }`.

Accepted snapshot shapes: Notion API `{ id, properties }` pages, **or a flat table** (array / `{ pages|rows|results }`). Flat keys are case-insensitive and optional:

| Key | Role |
|---|---|
| `page_id` (`id`, `notion_page_id`) | Source id → Pieza key `publisher:<page_id>` written to Piezas `Clave de idempotencia` |
| `Name` (`title`) | Title. Numeric-only names warn; they do not fail the run |
| `Layer` | `Products` → Gumroad only · `Events` → Luma · `Social` uses `Channels` |
| `Channels` | JSON-array string (`["WhatsApp","Facebook"]`), real array, or comma/semicolon list. Matched to a Canal by name (accents/case-insensitive). Unknown names are reported without quotes/brackets, never defaulted to Postly |
| `Caption` | Caption base when present |
| `Source Tags` / `sources` | Legacy API-shaped rows |
| `Status`, `url` / `page_url`, `archived`, `in_trash` | Archived rows are excluded. `page_url` maps to `url`. `Postly Error` maps to Publicaciones `Error`. `Eventbrite Event ID` is listed under `ignored_columns` (no matching schema property). Other extras stay in `unknown_columns` |

Matching is by **Canal identity** (name / family), never by Conector alone — a Products row does not fan out to GitHub, Luma, or Restream. Empty Cuentas (or a row with no resolvable Cuenta) sets `status: "error"`; `--live` then exits non-zero. `static-*` catalog ids are valid only in `--offline`. Pieza skip/idempotency uses Piezas `Clave de idempotencia` (`publisher:<page_id>`), not a Publicación key prefix.

---

## Roadmap

Full ledger: **[docs/PROGRESS.md](./docs/PROGRESS.md)** · [repo](https://github.com/crafter-station/openpublisher) · [issues](https://github.com/crafter-station/openpublisher/issues)

- **Completed:** [#12](https://github.com/crafter-station/openpublisher/issues/12) Gumroad · [#13](https://github.com/crafter-station/openpublisher/issues/13) Postly · [#14](https://github.com/crafter-station/openpublisher/issues/14) Skool discover · [#1](https://github.com/crafter-station/openpublisher/issues/1) Publisher unify · [#2](https://github.com/crafter-station/openpublisher/issues/2) Caption · [#5](https://github.com/crafter-station/openpublisher/issues/5) GitHub · [#9](https://github.com/crafter-station/openpublisher/issues/9) Luma create · [#3](https://github.com/crafter-station/openpublisher/issues/3) Notion MCP/CLI · [#16](https://github.com/crafter-station/openpublisher/issues/16) docs reconcile · [#21](https://github.com/crafter-station/openpublisher/pull/21) `WEBHOOK_TOKEN` + `resolveLiveGate`  
- **Next:** [#17](https://github.com/crafter-station/openpublisher/issues/17)–[#19](https://github.com/crafter-station/openpublisher/issues/19) planning (handoff / newsletter / metrics)  
- **Blocked / later:** [#4](https://github.com/crafter-station/openpublisher/issues/4) Skool write · [#6](https://github.com/crafter-station/openpublisher/issues/6) Typefully keys / `TYPEFULLY_PUBLISH_LIVE` (code already live · dry-run) · [#7](https://github.com/crafter-station/openpublisher/issues/7) Postiz keys / `POSTIZ_PUBLISH_LIVE` (code already live · dry-run) · [#8](https://github.com/crafter-station/openpublisher/issues/8) ONCE stub  
- **Catalog only:** [Content OS · Canales en discover](#content-os--canales-en-discover) — no webhooks

---

## Contributing

Internal Crafter Station tooling. Prefer tiny diffs; update [`CAPABILITIES.md`](./CAPABILITIES.md) when adding a distributor. Do not invent publish webhooks for stub/discover connectors.

## License

All rights reserved unless a `LICENSE` file is added later.

---

Made with love by **Crafter Station** x **Núcleo Lab**
