# Brands and provider accounts

Run 28, brand model B (approved by Ignacio on 30 December 2026, 17:29 Lima). Dry-run only: nothing is published live.

## Model

- A **provider account** (instance) is one account of a provider, for example Typefully `default` or Typefully `distilledbrew`. It stores a label, an environment variable **name** and its channels. Values are never stored.
- A **brand** has a name, handle, logo, timezone and a per-network mapping to one provider account.
- Every draft needs a brand. Resolving a draft walks draft -> brand -> network -> provider account -> provider.
- Guard: a brand cannot map a provider account that belongs to another brand (HTTP 409 `instance_belongs_to_other_brand`), and resolution blocks any route that points to another brand's account.
- Each resolution is recorded in `publication_resolutions` with the brand, provider, provider account and account label.

## Seeded brands

| Network | TheVeller | DistilledBrew |
| --- | --- | --- |
| X, Threads, Bluesky, Mastodon | Typefully `default` (`TYPEFULLY_API_KEY`) | Typefully `distilledbrew` (`TYPEFULLY_API_KEY_DISTILLEDBREW`) |
| LinkedIn, TikTok, YouTube, Instagram | Postly `TheVeller` (`POSTLY_API_KEY`) | Postly `DistilledBrew` (`POSTLY_API_KEY_DISTILLEDBREW`) |
| Facebook | Postly `TheVeller` (`POSTLY_API_KEY`), confirmed by Ignacio on 2026-12-30 | not mapped |
| Lemmy | not mapped | Postiz `DistilledBrew` (`POSTIZ_API_KEY_DISTILLEDBREW`) |
| daily.dev | not mapped | Postly `DistilledBrew`, squad Crafter Station |

Destination chips and previews show the brand route, for example `via Typefully · DistilledBrew`.

## Connect the second Typefully key locally

1. Open `publisher-web/.dev.vars` (git-ignored, never commit it).
2. Add one line per key, with the real values only on your machine:

```
TYPEFULLY_API_KEY=<TheVeller Typefully key>
TYPEFULLY_API_KEY_DISTILLEDBREW=<DistilledBrew Typefully key>
```

3. Restart the local dev server.
4. Open `/connectors`, section **Provider accounts**, and click **Refresh health**. Each Typefully account shows `configured` when its variable is present, or `missing_env` when it is not. The page only reads whether the name is set; it never shows the value.

## Run the two-Typefully-account test

From `publisher-web`, with the local server running (for example on port 3014):

```
# API test: TheVeller -> Typefully default, DistilledBrew -> Typefully distilledbrew, mismatched route rejected with 409
OPEN_PUBLISHER_TEST_URL=http://127.0.0.1:3014 node scripts/check-brands-two-typefully.mjs

# Browser e2e: destination chips of one draft per brand, screenshots written to the given folder
OPEN_PUBLISHER_TEST_URL=http://127.0.0.1:3014 node scripts/check-brands-two-typefully-e2e.mjs /path/to/screenshots
```

The API test is also part of `npm run test:dry-run`.

CLI: `node ../publisher-cli/publisher.mjs brands list` and `brands resolve --draft <id> --channels X,LinkedIn`.
