import {
  publisherCollection,
  publisherDiff,
} from './notion-write-plan';
import type { NotionProperty } from './server/notion';

export type NotionBridgeSource = 'local_fixture' | 'live_notion';

export type NotionBridgeMode = 'local_fixture' | 'live_read_only';

export type NotionBridgeDiffResult = ReturnType<typeof publisherDiff>;

export type NotionBridgeDraftPayload = {
  title: string;
  body: string;
  versions: Record<string, string>;
};

export type NotionBridgeRow = {
  id: string;
  source: NotionBridgeSource;
  title: string;
  body: string;
  url: string | null;
  updatedAt: string;
  channels: string[];
  porAprobar: boolean;
  vence: string | null;
  urlPublicada: string | null;
  status: string | null;
  postId: string;
  postlyError: string;
  xPost: string;
  twitterPost: string;
  postlyPlan: string;
  draftPayload: NotionBridgeDraftPayload;
  diff: NotionBridgeDiffResult;
};

export type NotionBridgeProtectedInvariants = {
  xPostSeparateFromTwitterPost: true;
  untouchedFields: ['X Post', 'Twitter Post', 'Postly Plan'];
  readOnlyFields: ['Por aprobar', 'Vence'];
  zeroSchemaChanges: true;
  noLiveNotionWrites: true;
  postIdMergePolicy: 'read_merge_write';
  postlyErrorPolicy: 'clear_on_success';
};

export type NotionBridgePreviewResponse = {
  collection: typeof publisherCollection;
  mode: NotionBridgeMode;
  notionConfigured: boolean;
  liveError: string | null;
  previewOnly: true;
  notionWritten: false;
  requiresConfirmation: true;
  liveAllowed: false;
  schemaMutationsAllowed: false;
  protectedInvariants: NotionBridgeProtectedInvariants;
  untouched: string[];
  invariants: Record<string, boolean>;
  postIdMerge: NotionBridgeDiffResult['postIdMerge'];
  selectedId: string;
  selected: NotionBridgeRow;
  items: NotionBridgeRow[];
  fixtures: NotionBridgeRow[];
};

export type NotionBridgeRawRow = {
  id: string;
  source: NotionBridgeSource;
  url?: string | null;
  updatedAt?: string;
  properties: Record<string, NotionProperty>;
};

export const NOTION_BRIDGE_FIXTURE_ROWS: NotionBridgeRawRow[] = [
  {
    id: 'fixture-launch-thread',
    source: 'local_fixture',
    url: null,
    updatedAt: '2026-12-27T18:30:00.000Z',
    properties: {
      Name: {
        type: 'title',
        title: [
          {
            plain_text: 'Lanzamiento Open Publisher · Hilo multicanal',
          },
        ],
      },
      Caption: {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Prepara tu campaña desde un solo borrador, revisa cada vista previa y solicita aprobación A3 antes de habilitar cualquier envío real.',
          },
        ],
      },
      Channels: {
        type: 'multi_select',
        multi_select: [
          { name: 'X' },
          { name: 'Threads' },
          { name: 'LinkedIn' },
        ],
      },
      'Por aprobar': {
        type: 'checkbox',
        checkbox: true,
      },
      Vence: {
        type: 'date',
        date: { start: '2026-12-30' },
      },
      'URL publicada': {
        type: 'url',
        url: null,
      },
      Status: {
        type: 'status',
        status: { name: 'Por revisar' },
      },
      'Post ID': {
        type: 'rich_text',
        rich_text: [
          { plain_text: 'x: 18712049102\n' },
          { plain_text: 'threads: pending' },
        ],
      },
      'Postly Error': {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Threads: token expirado en el intento anterior (solo se limpia tras éxito confirmado)',
          },
        ],
      },
      'X Post': {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Abrimos el puente de solo lectura con Notion en Open Publisher: vista previa exacta por canal y cero escrituras automáticas.',
          },
        ],
      },
      'Twitter Post': {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Texto legado en Twitter Post (campo separado para historial/Threads): nunca se fusiona ni sobrescribe con X Post.',
          },
        ],
      },
      'Postly Plan': {
        type: 'rich_text',
        rich_text: [
          { plain_text: 'Postly Starter · ventana 10:00 America/Lima' },
        ],
      },
      'LinkedIn Post': {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Integramos el Publisher DB de Notion sin tocar su esquema: lectura estricta, difusión simulada en dry-run y aprobación humana obligatoria.',
          },
        ],
      },
    },
  },
  {
    id: 'fixture-release-digest',
    source: 'local_fixture',
    url: null,
    updatedAt: '2026-12-26T15:00:00.000Z',
    properties: {
      Name: {
        type: 'title',
        title: [
          {
            plain_text: 'Resumen semanal · Compatibilidad Notion Publisher DB',
          },
        ],
      },
      Caption: {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Tres reglas para operar sobre una base de Notion existente sin romper automatizaciones: lectura previa, combinación segura de Post ID y columnas intocables.',
          },
        ],
      },
      Channels: {
        type: 'multi_select',
        multi_select: [
          { name: 'X' },
          { name: 'LinkedIn' },
          { name: 'Threads' },
        ],
      },
      'Por aprobar': {
        type: 'checkbox',
        checkbox: false,
      },
      Vence: {
        type: 'date',
        date: { start: '2027-01-05' },
      },
      'URL publicada': {
        type: 'url',
        url: 'https://www.threads.net/@openpublisher/post/C9demoDigest01',
      },
      Status: {
        type: 'status',
        status: { name: 'Publicado parcial' },
      },
      'Post ID': {
        type: 'rich_text',
        rich_text: [
          { plain_text: 'threads: th_984210\n' },
          { plain_text: 'linkedin: li_44109' },
        ],
      },
      'Postly Error': {
        type: 'rich_text',
        rich_text: [],
      },
      'X Post': {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Regla al conectar Notion: jamás cambiar el esquema y siempre releer Post ID antes de combinar nuevos identificadores.',
          },
        ],
      },
      'Twitter Post': {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Copia independiente conservada en Twitter Post: se muestra por separado para confirmar que permanece intacta.',
          },
        ],
      },
      'Postly Plan': {
        type: 'rich_text',
        rich_text: [{ plain_text: 'Postly Digest · miércoles 09:00 PET' }],
      },
      'LinkedIn Post': {
        type: 'rich_text',
        rich_text: [
          {
            plain_text:
              'Cuando un equipo editorial ya trabaja en Notion, Open Publisher se adapta al esquema existente en modo solo lectura y dry-run.',
          },
        ],
      },
    },
  },
];

function readPlainText(
  properties: Record<string, NotionProperty>,
  field: string,
): string {
  const prop = properties[field];
  if (!prop) return '';
  if (prop.rich_text) {
    return prop.rich_text.map((part) => part.plain_text ?? '').join('');
  }
  if (prop.title) {
    return prop.title.map((part) => part.plain_text ?? '').join('');
  }
  if (prop.select?.name) return prop.select.name;
  if (prop.status?.name) return prop.status.name;
  return '';
}

function readTitle(properties: Record<string, NotionProperty>): string {
  const titleProp = Object.values(properties).find(
    (prop) => prop.type === 'title' || Array.isArray(prop.title),
  );
  const value = titleProp?.title?.map((part) => part.plain_text ?? '').join('');
  return value?.trim() || 'Sin título';
}

export function buildNotionBridgeRow(row: NotionBridgeRawRow): NotionBridgeRow {
  const { properties } = row;
  const title = readTitle(properties);
  const body = readPlainText(properties, 'Caption');
  const xPost = readPlainText(properties, 'X Post');
  const twitterPost = readPlainText(properties, 'Twitter Post');
  const postlyPlan = readPlainText(properties, 'Postly Plan');
  const linkedinPost = readPlainText(properties, 'LinkedIn Post');
  const postId = readPlainText(properties, 'Post ID');
  const postlyError = readPlainText(properties, 'Postly Error');

  // Keep X strictly sourced from X Post; never merge Twitter Post into X.
  const versions: Record<string, string> = {};
  if (xPost.trim()) versions.X = xPost;
  if (twitterPost.trim()) versions.Threads = twitterPost;
  if (linkedinPost.trim()) versions.LinkedIn = linkedinPost;

  const diff = publisherDiff(properties);

  return {
    id: row.id,
    source: row.source,
    title,
    body: body || xPost || title,
    url: row.url ?? null,
    updatedAt: row.updatedAt ?? '2026-12-27T00:00:00.000Z',
    channels:
      properties.Channels?.multi_select?.map((item) => item.name) ??
      Object.keys(versions),
    porAprobar: Boolean(properties['Por aprobar']?.checkbox),
    vence: properties.Vence?.date?.start ?? null,
    urlPublicada: properties['URL publicada']?.url ?? null,
    status:
      properties.Status?.status?.name ??
      properties.Status?.select?.name ??
      null,
    postId,
    postlyError,
    xPost,
    twitterPost,
    postlyPlan,
    draftPayload: {
      title,
      body: body || xPost || title,
      versions,
    },
    diff,
  };
}

export function listLocalNotionBridgeFixtures(): NotionBridgeRow[] {
  return NOTION_BRIDGE_FIXTURE_ROWS.map(buildNotionBridgeRow);
}

export function buildNotionBridgePreview(options?: {
  fixtureId?: string;
  notionConfigured?: boolean;
  liveRows?: NotionBridgeRawRow[];
  liveError?: string | null;
}): NotionBridgePreviewResponse | null {
  const fixtures = listLocalNotionBridgeFixtures();
  const liveItems = (options?.liveRows ?? []).map(buildNotionBridgeRow);
  const notionConfigured = Boolean(options?.notionConfigured);
  const mode: NotionBridgeMode =
    notionConfigured && liveItems.length > 0
      ? 'live_read_only'
      : 'local_fixture';
  const items = mode === 'live_read_only' ? liveItems : fixtures;

  let selected: NotionBridgeRow | undefined;
  if (options?.fixtureId) {
    selected =
      items.find((item) => item.id === options.fixtureId) ??
      fixtures.find((item) => item.id === options.fixtureId);
    if (!selected) return null;
  } else {
    selected = items[0];
  }

  return {
    collection: publisherCollection,
    mode,
    notionConfigured,
    liveError: options?.liveError ?? null,
    previewOnly: true,
    notionWritten: false,
    requiresConfirmation: true,
    liveAllowed: false,
    schemaMutationsAllowed: false,
    protectedInvariants: {
      xPostSeparateFromTwitterPost: true,
      untouchedFields: ['X Post', 'Twitter Post', 'Postly Plan'],
      readOnlyFields: ['Por aprobar', 'Vence'],
      zeroSchemaChanges: true,
      noLiveNotionWrites: true,
      postIdMergePolicy: 'read_merge_write',
      postlyErrorPolicy: 'clear_on_success',
    },
    untouched: selected.diff.untouched,
    invariants: selected.diff.invariants,
    postIdMerge: selected.diff.postIdMerge,
    selectedId: selected.id,
    selected,
    items,
    fixtures,
  };
}
