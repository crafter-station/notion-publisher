# publisher-cli

Agent-friendly CLI over the Open Publisher local API. Dry-run only. It never publishes live and never prints credentials.

## Requirements

- The local web app running on this machine, for example `npm run dev` in `publisher-web` (default http://localhost:3000).
- Node.js 20 or newer. No extra dependencies.

## Usage

```sh
node publisher-cli/publisher.mjs health --json
node publisher-cli/publisher.mjs channels --json
node publisher-cli/publisher.mjs draft create --title "Launch" --body "Shared copy" --json
node publisher-cli/publisher.mjs simulate --draft <draft-id> --channels X,LinkedIn,Skool --json
```

| Command | Server API |
| --- | --- |
| `health` | GET /api/v1/accounts/health and GET /api/v1/connectors |
| `channels` | GET /api/v1/channels |
| `draft create` | POST /api/v1/drafts (`--title`, `--body` or `--body-file`) |
| `simulate` | POST /api/v1/drafts/:id/orchestrate (`--draft`, `--channels`) |

## Contract

- Output is one JSON object when `--json` is set or when stdout is not a TTY. Errors are `{"ok": false, "error": {"code", "message"}}`.
- Exit codes: 0 ok, 1 request failed, 2 usage error.
- `--base <url>` or `OPEN_PUBLISHER_URL` selects the server. Only http://localhost, 127.0.0.1 or [::1] are accepted.
- Authentication uses the local development sign-in (`/signin-with-chatgpt`), the same session the test fixtures use. The session cookie is kept in memory and never printed.

## Not yet

- Fan-out and schedule commands (phase 1 follow-up).
- Packaging as a `publisher` binary.
