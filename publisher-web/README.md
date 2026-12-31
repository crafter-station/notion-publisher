# Open Publisher web

Save a draft, choose channels and review the visual mockups. **Preview payload** is local and never sends anything. **Publish** resolves the destinations for review. Confirming submits real writes. In **Events**, review Luma, Eventbrite and Meetup separately. Partiful, Quora and Hacker News require manual handoff.

## Run

Use Node 22.13 or newer. Provide server bindings for D1 (`DB`), private R2 (`BUCKET`) and the desired providers. Keep credentials out of source control. Hosted administrator bootstrap requires `OPEN_PUBLISHER_OWNER_EMAIL`.

```sh
npm ci
npx wrangler d1 migrations apply DB --local --config wrangler.local.json
LOOPBACK_PORT=3021 LOOPBACK_INTERNAL_PORT=3022 npm run dev:loopback
```

Open [the composer](http://127.0.0.1:3021/) or [Events](http://127.0.0.1:3021/events). The loopback launcher generates a private scheduler token and checks for due publications every 15 seconds. Closing the browser is safe. Stopping the server delays delivery until it starts again. A bare vinext process needs a separate authenticated tick source.

## Publishing accounts

| Destination | Server configuration |
| --- | --- |
| Typefully | `TYPEFULLY_API_KEY`. Pin `TYPEFULLY_SOCIAL_SET_ID` if more than one set is available. |
| Zernio | `ZERNIO_API_KEY`, optional `ZERNIO_API_KEY_2` (and further `_N` keys or a brand suffix). Pin `ZERNIO_<CHANNEL>_ID` when several connected accounts match. Webhook secret `ZERNIO_WEBHOOK_SECRET`. Snapchat Spotlight and stories publish only through Zernio. |
| Postly | `POSTLY_API_KEY`, `POSTLY_WORKSPACE_ID`. Pin `POSTLY_<CHANNEL>_ID` to a single social account when several match. |
| Postiz | `POSTIZ_API_KEY`, optional `POSTIZ_BASE_URL` and `POSTIZ_<CHANNEL>_ID`. |
| Reddit | `COMPOSIO_API_KEY`, `COMPOSIO_USER_ID`, `COMPOSIO_REDDIT_CONNECTED_ACCOUNT_ID` and a subreddit. |
| daily.dev | `DAILY_DEV_TOKEN` and optional `DAILY_DEV_SQUAD_ID`. |
| Events | `LUMA_API_KEY`, `EVENTBRITE_API_TOKEN` plus organization ID, or `MEETUP_ACCESS_TOKEN` plus group URL name. |
| Restream | `RESTREAM_ACCESS_TOKEN` creates an event without starting the stream. |
| Native | `X_USER_ACCESS_TOKEN`, `DEVTO_API_KEY`, `TELEGRAM_BOT_TOKEN` with `TELEGRAM_CHAT_ID`, or `MASTODON_ACCESS_TOKEN` with `MASTODON_BASE_URL`. MySkool needs `SKOOL_API_KEY` and `SKOOL_GROUP_ID`. |
| Buffer | `BUFFER_API_KEY` (GraphQL at api.buffer.com). Extra orgs: `BUFFER_API_KEY_2`. Pin `BUFFER_X_ID`. Public HTTPS media URLs only. See [BUFFER-METRICOOL.md](../docs/open-publisher/BUFFER-METRICOOL.md). |
| Metricool | `METRICOOL_API_TOKEN` and `METRICOOL_USER_ID` (Advanced/Custom). Extra brands: `_2` suffix. Pin `METRICOOL_X_ID=1:twitter`. Public HTTPS media URLs only. |

A brand selects a specific instance per channel. Its credential suffix also applies to workspace IDs, account pins and related settings. DistilledBrew uses `TYPEFULLY_API_KEY_DISTILLEDBREW`, `POSTLY_API_KEY_DISTILLEDBREW` and `POSTLY_WORKSPACE_ID_DISTILLEDBREW`. Missing mappings, ambiguous selections and changed routes stop delivery. Review any legacy daily.dev mapping to Postly and select a daily.dev instance instead.

Typefully, Postly and Zernio upload private image or video attachments from R2. Other adapters reject attached files. Instagram, TikTok and YouTube require media. YouTube needs one video and a title. First comments require Postly. Eventbrite supports online events with ticket quantities and no cover or physical venue. Configure attendee access separately. Meetup and Luma accept free tickets here.

Each channel has its own receipt or error. Retry only a definitive failure. For an unknown outcome or an interrupted write, check the provider first. The scheduler uses the original confirmed content even after edits and fails if account resolution changes. Cancel scheduled items from Queue. Preview history has no path to delivery.

Run `npm run typecheck`, `npm run lint` and `npm run test:dry-run` for isolated verification. See the [runbook](../docs/open-publisher/HOW-TO-RUN.md).

## Connectors detected on this machine

The app runtime cannot read local files, so `npm run agents:bridge` (127.0.0.1:3119) looks for provider keys in MCP configs, CLIs and provider config files. Restart it after updating. It rejects requests from web pages, and the app only calls it when opened on localhost.

`/connectors` lists what was found, with the channels known for each connector. `/sources` shows only detected content inputs, such as Notion. Nothing is stored until **Import** is clicked. The bridge then sends that one credential encrypted with a key derived from the vault master key, and the app saves it as a new account without changing existing ones. **Check channels** makes a read-only request to the provider with that credential. **Remove import** deletes only the imported account and its vault entry.

| Endpoint | Body | Result |
| --- | --- | --- |
| `GET /api/v1/local-connectors` | | `{ bridge, items }`, names and metadata only |
| `POST /api/v1/local-connectors/import` | `{ detectionId }` | `{ outcome, instanceId, label, missingEnvVars }` |
| `DELETE /api/v1/local-connectors/import/:instanceId` | | `{ removed, instanceId, detectionId }` |
| `POST /api/v1/local-connectors/channels` | `{ detectionId }` | `{ state, channels }` |

These need a signed-in browser session; API tokens are refused. `npm run test:local-connectors` covers the flow with invented credentials.

## Agent access

Create a scoped credential in `/settings`. Configure these outside source control:

- `OPEN_PUBLISHER_URL`: the HTTPS Site origin (loopback HTTP is allowed for development).
- `OPEN_PUBLISHER_TOKEN`: the individual 90-day application token; permissions follow current team membership.
- `OPEN_PUBLISHER_SITES_TOKEN`: the existing Sites API access credential for a private Site. It is sent separately as `OAI-Sites-Authorization` and does not replace the individual application token.

```
node scripts/open-publisher.mjs --help
node scripts/open-publisher.mjs doctor
node scripts/open-publisher-mcp.mjs
```

The stdio entrypoint forwards the hosted `/api/v1/mcp` catalog and calls, so it
exposes the same 21 tools as HTTP MCP, including Notion import/compare/pull/push and
private Typefully drafts. Configure a stdio-capable client to run Node with the
absolute script path and the environment variables above. Keep secrets in the
client's protected environment, never in a committed configuration file.

The CLI accepts JSON on stdin for commands with arguments. For example:

```
printf '%s' '{"id":"DRAFT_ID"}' | node scripts/open-publisher.mjs typefullyStatus
```

No write operation retries automatically. On a revision conflict, read the draft
again and reconcile. An uncertain Typefully attempt must be reconciled externally
before another copy is attempted.

Validation: local stdio → HTTP MCP passed discovery and authenticated
create/read/conflict checks. Production stdio → hosted HTTP MCP also passed
with a valid, temporary read-only application token and the existing Sites API
credential: 14 tools, 47 channels and rejected writes. After revoking the test
token in the UI, production returned `401 invalid_token` as expected.

Installation inside each named ChatGPT/Claude/Codex/Cursor/Hermes client remains
unverified. Chat clients requiring OAuth instead of explicit HTTP headers need
a separately supported connection path; this stdio bridge does not provide OAuth.

## Composer checks and previews

The composer checks draft text and attached media against documented format
limits. **Provider previews** creates copyable and downloadable local
previews without sending content. See the
[format documentation](../docs/open-publisher/FORMATS.md) for details.

## Provider discovery

Inventory checks verify read access only. Some catalog integrations provide previews or manual handoff only.

Deploy through Sites using `.openai/hosting.json`; keep runtime secrets in Sites.
Do not create a second Site or commit `.dev.vars`, local D1 state or build output.

Postiz inventory uses server-only `POSTIZ_API_BASE_URL` and `POSTIZ_API_KEY`.
For the local Docker installation, use `http://localhost:4007/api/public/v1`.
Hosted Sites requires a reachable HTTPS service; a local Docker install alone
is not reachable from the hosted Worker. `/api/v1/connections` (also exposed by
MCP) verifies the inventory, including disabled accounts and an empty server.
No Postiz publication or account connection is inferred from that read check.

Notion imports preserve the 31 documented Postiz text overrides as independent
`versions.postiz_<channelId>` values. The editor's provider variant selector
edits those independently of `versions.<channelId>` used by the general channel
and Typefully. A missing Postiz override inherits general channel copy, then
shared body. `/api/v1/channels` exposes each key, Notion field and fallback for
agents. Snapshot mapping v3 preserves v1/v2 merge baselines. Bidirectional Notion sync remains separate.

Current destination catalog: 66 channels. Postiz contributes 34 registered
integrations grouped by destination, including separate LinkedIn Page and
Instagram Standalone variants plus Moltbook. `/api/v1/channels` exposes their
exact identifiers in `postizIntegrations`; Sources shows each variant's account
read status separately. Catalog coverage does not imply connected accounts.

## Notion text writeback

`lib/notion-write-plan.ts` builds a minimal text-property update and previews
reimport before accepting it. It handles X thread continuation, provider-specific
Postiz copy and text size limits. Ambiguous shared aliases, unsupported channel
fields and empty overrides that cannot round-trip are rejected rather than lost.
The write payload never touches status, dates, URLs or publication controls. Edited rich-text
fields become plain text; untouched fields preserve their existing formatting.

Run `node scripts/check-notion-write-plan.mjs` for the offline regression check.
Limits follow https://developers.notion.com/reference/request-limits.
GET `/api/v1/drafts/:id/notion` includes an outbound plan and recent attempt states.
PUT requires the saved draft revision and remoteEditedAt from comparison. It
requires local incorporation/resolution of remote changes, claims a unique active
write for the page, rereads before PATCH, and verifies content after PATCH. The
editor exposes an explicit “Guardar texto en Notion” action; CLI has pushNotion.
Migration 0004 adds the durable attempt journal. Uncertain attempts block further
writes until an administrator reconciles the selected attempt. No automatic retries.
Notion does not offer compare-and-swap in this integration: a fresh read narrows
but cannot eliminate races with edits made directly in Notion. This is explicit
text writeback, not automatic bidirectional sync or a full-schema migration.

`node scripts/check-notion-write-route.mjs` tests actual route SQL with SQLite and
mocked Notion, including unique concurrent claims, stale revisions, timeout locks,
pre-send cancellation and mismatched readback. Transport is separately tested.
Opt-in `OPEN_PUBLISHER_LIVE_NOTION_WRITE=1 node scripts/check-notion-write-live.mjs`
creates one private, source-less CMS fixture through the local dev server. Its
creation receipt is persisted locally to avoid duplicate creates on uncertain results.
Live write/readback passed 2026-09-14 for page
`3dbda243-5b46-81f8-9f8d-facb3b3ea0a9`, attempt
`b4514f45-2ede-4c5c-9b94-be060678aa83`. No social post was created.
This smoke verifies local server → real Notion, not the hosted deployment.
Visual/mobile QA and client-specific MCP setup remain pending.


MCP `publisher_push_notion` reuses the HTTP PUT writeback handler. Call
`publisher_compare_notion` first; use its revision and remoteEditedAt. Resolve
remote changes through `publisher_pull_notion` and compare again if required.
Read-only tokens cannot push. A pending/uncertain attempt must be reconciled;
never retry automatically. The stdio bridge forwards this tool without a second
implementation. The tool is marked as an external, potentially destructive write
because it replaces selected existing text (and its formatting) in Notion.


Recovery is available in the comparison UI, CLI `reconcileNotion` and MCP
`publisher_reconcile_notion` (HTTP PATCH on the existing linked Notion route).
An administrator supplies attemptId, current remoteEditedAt and action `confirm`
or `keep_notion`. The first requires matching text; the second acknowledges the
current remote content without resending. Both leave the local draft and merge
baseline unchanged. Attempts younger than two minutes cannot be closed. This
quiet period exceeds normal bounded network calls, but does not provide a remote
lock or prove that an upstream operation can never complete late. Recompare
before any new send. Test coverage uses SQLite and mocked Notion; production
reconciliation with a real uncertain attempt has not yet been exercised.

## Reddit fields and Notion synchronization

Draft create/update accepts optional `channelSettings`: `reddit_title`, `reddit_subreddit`, `reddit_kind` (`self` / `link`), `reddit_link`, and `reddit_flair`. The editor exposes these under Reddit, General del canal. They use the same revision and approval reset as text. Omitted settings preserve existing values on PATCH for older clients; an explicit empty object clears them. CLI and MCP create/update share this contract.

Notion mapping v4 imports these five properties and merges them independently of text. The explicit Notion write action supports their rich text, select and URL types and clears values using the correct property shape. Existing mapping baselines are retained so upgrading does not reinterpret old snapshots. Missing/mismatched properties block the write with an actionable error. Notion API races and uncertain-write handling remain as described above.

`node scripts/check-channel-settings.mjs` exercises real draft handlers against SQLite migrations, compatibility, clearing, revision checks, Notion mapping and conflicts. `OPEN_PUBLISHER_LIVE_NOTION_WRITE=1 node scripts/check-channel-settings-live.mjs` updates only the existing private CMS fixture, verifies it has no source/channel assignments, and tests local API → actual Notion readback. This does not publish Reddit content. Community permissions, flair existence and publishing remain separate work.

### Vista previa de Reddit

El editor representa publicaciones de texto y enlace con título específico (o título del borrador), comunidad, Markdown, listas y citas. Marca campos incompletos y límites de título/cuerpo. La vista es una simulación: icono de comunidad, flair, medios, miniatura y reglas de comunidad aún no se consultan a Reddit. La cuenta se verifica al abrir la vista mediante `GET /api/v1/connections/reddit`, autenticado con las mismas reglas que el inventario general. Composio ejecuta `REDDIT_GET_REDDIT_USER_ABOUT` (`username: me`, versión `20260826_00`) y solo devuelve el nombre público en el inventario; no expone preferencias, correo, suscripciones ni el perfil completo. Las cuentas suspendidas no se presentan como conectadas. HTML no se ejecuta y las imágenes Markdown se muestran como marcadores sin descargar medios externos.

Para registros de Notion con tipo automático, los medios pueden cambiar el tipo efectivo: seleccionar Texto o Enlace elimina esa ambigüedad. El publicador heredado usa `Reddit Body`, no `Caption`; la vista avisa de activar Personalizar texto y sincronizar si se está heredando texto general.

Verificación: `node scripts/check-reddit-preview.mjs`. Revisa formato texto/enlace, límites Unicode, URL inválida, HTML/URL insegura, representación Markdown y avisos de Notion. Se verificaron ambos formatos en navegador local y el formato texto a 375 px sin desbordamiento horizontal; no equivale a una publicación real ni a paridad visual completa con todos los clientes de Reddit.

### Cobertura de Postiz por variante

Fuentes muestra las 34 variantes del catálogo de referencia, incluidas LinkedIn Page e Instagram Standalone. `GET /api/v1/connections` y `publisher_connections` exponen el mismo objeto `coverage`: active, reconnect, missing, unverified, variants y unknownIdentifiers. Varias cuentas de una variante no aumentan la cobertura de otras. Una lectura fallida mantiene todas sin verificar; una lectura válida vacía las marca sin cuenta. El catálogo no confirma la versión instalada en un servidor remoto, ni la presencia de claves OAuth, permisos o capacidad de publicación.

Las consultas de conexiones pueden limitarse con `GET /api/v1/connections?provider=postly` (postly, postiz, typefully, reddit, gumroad, luma, github o skool). Sin filtro conserva la respuesta agregada. La pantalla consulta cada proveedor por separado y muestra sus resultados progresivamente; un fallo conserva las demás conexiones. Todas las rutas requieren la autenticación existente.

### Bandeja de revisiones

`/reviews` separa Pendientes, Aprobados y Borradores y abre cada contenido en el editor para revisarlo. En escritorio y móvil se accede desde la navegación principal. La lista muestra hasta 100 registros recientes por estado del espacio autenticado. La API acepta `GET /api/v1/drafts?status=in_review` (también draft/approved); MCP `publisher_list_drafts` acepta el argumento opcional `status`. El filtro se aplica en la base de datos antes del límite. La consulta sin filtro conserva su comportamiento anterior.

`TEST_BASE_URL=http://localhost:3001 node scripts/check-review-queue.mjs` verifica por HTTP y MCP: selección por estado, envío, aprobación, invalidación tras editar y rechazo de una revisión antigua. Crea solo un borrador local, sin publicación externa. La interfaz solo muestra acciones de aprobación cuando el rol confirmado es administrator o approver; la API mantiene la validación de permisos.

### Agent connection diagnostics

`doctor` checks configuration, authenticated API access, the channel catalog, MCP initialization and discovery, and a read-only session call. It checks that API and MCP resolve to the same workspace. Exit 0 means those checks passed; exit 1 includes a stage-specific diagnosis. It does not publish, inspect post content, create credentials, or prove client installation. Reports omit credentials and account identities.

Sites native MCP discovery is not yet configured: the Sites connector rejects `include_mcp_connection` because the publication does not declare an MCP server. This is separate from the existing HTTP/stdio endpoint and its two authentication headers. No manifest or authentication changes have been guessed to bypass this requirement.
