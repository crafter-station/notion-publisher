# Provider adapters

Open Publisher is a social publishing **orchestrator**. It sits on top of Typefully, Postly, Zernio, Metricool, Buffer, Upload-Post, Postiz and native destinations (daily.dev, Luma, Restream, …). Each provider can have **N accounts**. Example: three free Zernio accounts × two channels each = six channels at no cost.

Credentials are resolved by **environment variable name**. The in-app Connect flow stores the secret in the local credential vault (AES-GCM). `setting(name)` reads the vault first, then Worker/env bindings (CI and `.dev.vars` still work). Never store secret values in plaintext SQLite, logs, client bundles, or API responses. The UI only sees a last-4 hint.

Existing Typefully and Postly publish paths stay in `publisher-web/lib/server/orchestrator.ts`. New adapters plug into the registry below and must not change those switch cases.

## Adapter interface

Register from any module (client-safe, no I/O, no secrets):

```ts
import { registerProviderAdapter, type ProviderAdapter } from '../lib/orchestration';

registerProviderAdapter({
  id: 'zernio',                 // stable slug; same id replaces the built-in preview
  label: 'Zernio',
  envBase: 'ZERNIO_API_KEY',    // first account; account 2 uses ZERNIO_API_KEY_2. The credential resolver maps envBase (+ suffix) onto the vault, then env.
  fallbackRank: 30,             // lower wins when quota and capability tie
  kind: 'social',               // social | events | games | other
  implementation: 'preview adapter', // existing | preview adapter | stub
  supportedChannels: ['X', 'Instagram'],
  media: ['text', 'image', 'video', 'carousel', 'thread'],
  scheduling: true,
  quota: { channelLimit: 2, postLimit: 10, period: 'plan' }, // null limit = unlimited
  discoverChannels(ctx) {
    // ctx.envVarName is the NAME. ctx.mock is true in tests (OPEN_PUBLISHER_PROVIDER_MOCK=1).
    // Return { id, nativeId, handle?, displayName?, source } rows. Never publish. Never return secrets.
    return [];
  },
  buildPreview: (input) => ({ /* dry-run payload, sent: false */ }),
});
```

Built-in preview adapters already exist for Zernio, Metricool and Buffer. Registering the same `id` **replaces** that preview so a self-contained live module can land without editing this core. The live Zernio module does that from `publisher-web/lib/zernio-orchestration.ts` (`registerZernioAdapter`, envBase `ZERNIO_API_KEY`, account N uses `ZERNIO_API_KEY_N`).

Helpers:

| Function | Role |
| --- | --- |
| `registerProviderAdapter` | Plug in (or replace) an adapter |
| `getProviderAdapter` / `listProviderAdapters` | Lookup, ordered by `fallbackRank` |
| `normalizeChannelRows` | Map provider-native rows onto catalog channel ids |
| `pickRoute` / `routeReceipt` | Choose an account; explain the route |
| `toRouteAccount` | Map a stored `provider_instances` row onto router input |

## Provider accounts

Table `provider_instances` is the registry:

- N rows per provider, each tied to a brand (`brand_id`)
- `env_var_name` only (for example `ZERNIO_API_KEY_2`)
- `status`: `connected` / `error` / `missing_env` / `disconnected` / `invalid_key`
- `quota_json`: plan limits plus `postsUsed` / `channelsUsed`
- `discovered_channels_json`: channels found when the account was connected
- `last_tested_at`: last Test connection time
- Secrets live in `credential_vault` (ciphertext + iv + last-4 hint), never on this row

API (session required; never live-publishes):

- `GET/POST /api/v1/provider-instances`
- `PATCH/DELETE /api/v1/provider-instances/:id`
- `POST /api/v1/provider-instances/:id/discover`
- `POST /api/v1/provider-instances/:id/connect` `{ fields: { ENV_BASE: value } }`
- `POST /api/v1/provider-instances/:id/test`
- `POST /api/v1/provider-instances/:id/disconnect`
- `GET /api/connect/:provider/start?instanceId=` opens OAuth in a **new browser tab** with loopback `http://127.0.0.1:<port>/api/connect/:provider/callback`
- `POST /api/v1/orchestration/route` `{ brandId, channels, media?, scheduled? }`

UI: `/providers` is Connect apps (catalog + Your apps). `/providers/:id` is the provider detail page. Composer offers `Connect {provider} to post to {channel}` when a selected channel has no connected account.

## Router

For each selected channel, `pickRoute` scores eligible accounts:

1. Brand mapping (`preferredAccountId`) wins
2. Same brand only (unassigned accounts are skipped when a brand is set)
3. Channel support (discovered or declared on that account)
4. Capability (media kind, scheduling)
5. Remaining free-plan posts, then free channel slots
6. Adapter `fallbackRank` (Typefully 10 → Postly 20 → Zernio 30 → Buffer 40 → Metricool 50 → …)
7. Account `position`, then id

The chosen route is shown in the composer (`data-route-explanation`) and on the publish receipt (`data-publish-receipt-route`). Resolution still records `via Typefully · DistilledBrew` (brand name on the chip) so existing brand tests keep passing.

## Tests

Mocks only (`OPEN_PUBLISHER_PROVIDER_MOCK=1`). Never hit a real provider.

- `publisher-web/scripts/check-orchestration-router.mjs` — unit: quota fallback, brand isolation, adapter replace
- `publisher-web/scripts/check-orchestration-quota.mjs` — API: two Zernio accounts, discover, router picks remaining quota
- `publisher-web/scripts/check-orchestration-quota-e2e.mjs` — browser screenshot of Providers + composer
