export type CatalogIcon =
  | { kind: 'svg'; path: string; hex: string }
  | { kind: 'glyph'; letter: string };

export type CatalogChannel = {
  id: string;
  name: string;
  category: string;
  group: string;
  family?: string;
  providers: string[];
  icon: CatalogIcon;
  origin: string;
};

export type CatalogProvider = {
  id: string;
  label: string;
  status: string;
  channels: string[];
  icon: CatalogIcon;
  origin: string;
};

export type Catalog = {
  generatedAt: string;
  sources: string[];
  channels: CatalogChannel[];
  providers: CatalogProvider[];
};
