# Open Publisher Go-Live Checklist

Date: 2026-12-30 (America/Lima). Branch: `feat/open-publisher-web`.

This checklist lists exactly what Ignacio must add before Open Publisher can move beyond dry-run. Nothing here enables live publishing by itself. The global live gate stays off (`liveGate: dry-run`, `liveAllowed: false`), and Notion writeback stays blocked.

Rules:
- Put secret values only in local env files or the hosting secret store. Never paste them into chat, docs, commits, or screenshots.
- The connectors wizard on `/connectors` can copy env templates that contain variable NAMES only.
- With keys present and the live gate off, each configured connector reports **Ready for dry-run**. Live publishing remains blocked until a separate, explicit approval.

## Readiness states

| Probe field | Meaning |
| --- | --- |
| `status: env-missing` | One or more required env var names are absent. |
| `status: configured-gated` | All required env var names are present. Live publishing is still blocked by the global live gate. |
| `dryRunReadiness: ready` | The connector can run every dry-run step (preview, simulate, queue, payload inspection). |
| `dryRunReadiness: missing-config` | Required env var names are absent. |
| `dryRunReadiness: not-applicable` | Honest stub (`once`). Never reports success. |

Verify locally:

```bash
cd publisher-web
node scripts/check-go-live-readiness.mjs
```

The check uses placeholder strings, makes zero network calls, and never contacts a provider.

## Primary providers

### Typefully (via Composio)

Account needed: a Composio account with a connected Typefully account.

| Env var | What to add |
| --- | --- |
| `COMPOSIO_API_KEY` | Composio project API key |
| `COMPOSIO_USER_ID` | Composio user id that owns the connected account |
| `COMPOSIO_TYPEFULLY_CONNECTED_ACCOUNT_ID` | Connected account id for Typefully inside Composio |

Channels reached: X, LinkedIn, Threads, Bluesky, Mastodon (through the Typefully social set).

### Postly

Account needed: a Postly account and workspace with the target social accounts connected in Postly.

| Env var | What to add |
| --- | --- |
| `POSTLY_API_KEY` | Postly API key |
| `POSTLY_WORKSPACE_ID` | Postly workspace id |

### Composio (managed OAuth connectors)

Account needed: a Composio account with each target network connected through Composio OAuth.

| Connector | Env vars |
| --- | --- |
| Shared | `COMPOSIO_API_KEY`, `COMPOSIO_USER_ID` |
| `composio_linkedin` | `COMPOSIO_LINKEDIN_CONNECTED_ACCOUNT_ID` |
| `composio_reddit` | `COMPOSIO_REDDIT_CONNECTED_ACCOUNT_ID` |
| `composio_telegram` | `COMPOSIO_TELEGRAM_CONNECTED_ACCOUNT_ID` |
| `composio_discord` | `COMPOSIO_DISCORD_CONNECTED_ACCOUNT_ID` |
| `composio_youtube` | `COMPOSIO_YOUTUBE_CONNECTED_ACCOUNT_ID` |
| `composio_eventbrite` | `COMPOSIO_EVENTBRITE_CONNECTED_ACCOUNT_ID`, `COMPOSIO_EVENTBRITE_ORGANIZATION_ID` |

### Native X

Account needed: an X developer app with a user access token that can write posts.

| Env var | What to add |
| --- | --- |
| `X_USER_ACCESS_TOKEN` | X user access token |

### Native Bluesky

Account needed: a Bluesky account and an app password created in Bluesky settings.

| Env var | What to add |
| --- | --- |
| `BLUESKY_IDENTIFIER` | Bluesky handle or email |
| `BLUESKY_APP_PASSWORD` | Bluesky app password |

### Native LinkedIn (`native_linkedin`)

Account needed: a LinkedIn developer app with OAuth Posts API (`/rest/posts`) access for a member (`urn:li:person:...`) or organization (`urn:li:organization:...`) URN. Default LinkedIn routing stays `composio_linkedin` first; `native_linkedin` is available as an optional route.

| Env var | What to add |
| --- | --- |
| `LINKEDIN_ACCESS_TOKEN` | LinkedIn OAuth access token with Posts API write scope |
| `LINKEDIN_AUTHOR_URN` | Member (`urn:li:person:...`) or organization (`urn:li:organization:...`) URN |

### Native Threads (`native_threads`)

Account needed: a Meta Threads Graph API app with a Threads user access token and user id. Uses the two-step container creation (`/v1.0/{user_id}/threads`) then publish (`/v1.0/{user_id}/threads_publish`) flow, chaining thread replies via `reply_to_id`. Default Threads routing stays **Typefully first** (`typefully`), with `native_threads` available as an optional route.

| Env var | What to add |
| --- | --- |
| `THREADS_ACCESS_TOKEN` | Threads Graph API user access token |
| `THREADS_USER_ID` | Threads numeric user id |

### Other native adapters (optional)

| Connector | Env vars |
| --- | --- |
| `native_telegram` | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |
| `native_mastodon` | `MASTODON_BASE_URL`, `MASTODON_ACCESS_TOKEN` |
| `native_devto` | `DEVTO_API_KEY` |
| `native_hashnode` | `HASHNODE_TOKEN`, `HASHNODE_PUBLICATION_ID` |
| `native_medium` | `MEDIUM_INTEGRATION_TOKEN`, `MEDIUM_AUTHOR_ID` |
| `native_ghost` | `GHOST_ADMIN_URL`, `GHOST_ADMIN_API_KEY` |
| `native_substack` | `SUBSTACK_PUBLICATION_URL`, `SUBSTACK_SESSION_TOKEN` |
| `native_producthunt` | `PRODUCTHUNT_DEVELOPER_TOKEN` |
| `native_hackernews` | `HN_USERNAME` |
| `resend_email` | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_AUDIENCE_ID` |

## Notion

Account needed: a Notion internal integration with read access to the Publisher database. Writeback stays blocked.

| Env var | What to add |
| --- | --- |
| `NOTION_TOKEN` | Notion integration token |
| `NOTION_DATABASE_ID` | Publisher database id |

Without these, `/sources` uses dry-run fixtures (`notion.mode: fixture-fallback`). With both present, the probe reports `notion.dryRunReadiness: ready` and `notion.mode: live-read-configured`, while `notion.writeback` stays `blocked`.

Optional Notion overrides are listed in `docs/open-publisher/HOW-TO-RUN.md`.

## Still required before any live publish

- Ignacio's explicit approval to turn on live publishing. This checklist does not grant it.
- A Cloudflare deploy only after Ignacio approves publishing.
- No merge to `main` without that approval.
