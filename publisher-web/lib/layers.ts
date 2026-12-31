// Three layers used across the UI, data model and docs.
// Sources: where content comes from. Only Notion (the database) and RSS/JSON feeds.
// Providers: publishing routes that publish on our behalf (Typefully, Postiz, Postly, MySkool, Restream, ...).
// Channels: destinations where content appears (X, YouTube, Skool, Product Hunt, ...).
// MySkool is a provider and a route to the Skool channel. It is not a source.

export type Layer = 'source' | 'provider' | 'channel';

export const sources = [
  { id: 'notion', label: 'Notion database' },
  { id: 'feed', label: 'RSS/JSON feed' },
] as const;

export const isContentSource = (id: string) => sources.some((source) => source.id === id);

export const providerRoutes = [
  { id: 'typefully', label: 'Typefully' },
  { id: 'postiz', label: 'Postiz' },
  { id: 'postly', label: 'Postly' },
  { id: 'composio', label: 'Composio' },
  { id: 'myskool', label: 'MySkool', channel: 'Skool' },
  { id: 'restream', label: 'Restream', note: 'Multistream route to live channels' },
  { id: 'native', label: 'Native adapters' },
  { id: 'manual', label: 'Manual handoff' },
] as const;
