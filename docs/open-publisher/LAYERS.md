# Sources, providers and channels

Updated 2026-12-30 (America/Lima), following Ignacio's correction at 16:22.

| Layer | Meaning | Members |
| --- | --- | --- |
| Sources | Where content comes from | Notion (the database), RSS/JSON feeds |
| Providers | Publishing routes that publish on our behalf | Typefully, Postiz, Postly, Composio, MySkool, Restream, native adapters, manual handoff |
| Channels | Destinations where content appears | X, YouTube, Skool, Product Hunt, and the rest of the channel catalog |

- MySkool is a provider: a route to the Skool channel. It is not a source.
- Skool is a channel (community posts).
- Restream is a provider: a multistream route to live channels.
- GitHub Releases is a channel. GitHub is not a source.
- Miro is neither a source nor a channel and is not part of the model.
- Capability-based routing maps a channel plus a format to a provider (`publisher-web/lib/provider-capabilities.ts`). If no provider is verified for that format, the route label says manual handoff.
- The data model for the layers is `publisher-web/lib/layers.ts`. The Sources page labels Notion and RSS/JSON feeds as sources and marks the channel and provider lists as reference.
