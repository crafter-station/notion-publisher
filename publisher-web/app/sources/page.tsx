'use client';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Database, FilePlus2, Lock, ShieldCheck } from 'lucide-react';
import { channelCatalog } from '../../lib/channels';
import { connectionProviders } from '../../lib/connection-providers';
import type {
  NotionBridgePreviewResponse,
  NotionBridgeRow,
} from '../../lib/notion-bridge-preview';
import type { ConnectionInventory } from '../../lib/server/connections';
import { EmptyStateCard } from '../../components/empty-state-card';

const BRIDGE_POLICY_LABELS: Record<string, string> = {
  read_only: 'Solo lectura',
  preserve: 'Conservar',
  delivery_record: 'Registro de entrega',
  read_merge_write: 'Leer-mezclar-escribir',
  clear_on_success: 'Limpiar al confirmar',
};

function formatBridgeValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean')
    return value ? 'Sí (marcado)' : 'No (desmarcado)';
  if (typeof value === 'string') return value;
  if (
    typeof value === 'object' &&
    'start' in value &&
    typeof (value as { start?: unknown }).start === 'string'
  ) {
    const dateValue = value as { start: string; end?: string | null };
    return dateValue.end
      ? `${dateValue.start} → ${dateValue.end}`
      : dateValue.start;
  }
  if (typeof value === 'number') return String(value);
  return JSON.stringify(value);
}
type Inventory = {
  checkedAt: string;
  properties: { name: string; type: string }[];
  items: {
    id: string;
    url: string;
    title: string;
    sources: string[];
    channels: string[];
    status: string | null;
    providerStatuses: { provider: string; status: string }[];
    diagnostic: string;
  }[];
  nextCursor: string | null;
};
async function readInventory(cursor?: string) {
  const response = await fetch(
    '/api/v1/notion' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
  );
  const result = (await response.json()) as Inventory & {
    error?: { message: string };
  };
  if (!response.ok)
    throw new Error(result.error?.message || 'No se pudo consultar Notion.');
  return result;
}
async function readConnection(provider: string, signal: AbortSignal): Promise<ConnectionInventory> {
  try {
    const response = await fetch('/api/v1/connections?provider=' + provider, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    });
    const result = await response.json() as {items: ConnectionInventory[]; error?: {message: string}};
    if (!response.ok) throw new Error(result.error?.message || 'No se pudieron consultar las cuentas.');
    if (!Array.isArray(result.items) || result.items.length !== 1 || result.items[0].provider !== provider)
      throw new Error('El proveedor devolvió una respuesta inesperada.');
    return result.items[0];
  } catch (error) {
    return {
      provider, state: 'read_failed', checkedAt: new Date().toISOString(), accounts: [], groups: [],
      message: error instanceof Error && error.name !== 'TimeoutError'
        ? error.message : 'La consulta tardó demasiado. Vuelve a cargar las conexiones.',
    };
  }
}
export default function Sources() {
  const [importing, setImporting] = useState<string | null>(null);
  const [importError, setImportError] = useState('');
  async function openNotion(pageId: string) {
    if (importing) return;
    setImporting(pageId);
    setImportError('');
    try {
      const response = await fetch('/api/v1/notion/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageId }),
      });
      const result = (await response.json()) as {
        id: string;
        error?: { message: string };
      };
      if (!response.ok)
        throw new Error(
          result.error?.message || 'No se pudo abrir el registro.',
        );
      window.location.assign('/?draft=' + encodeURIComponent(result.id));
    } catch (e) {
      setImportError(e instanceof Error ? e.message : 'No se pudo abrir.');
      setImporting(null);
    }
  }
  const [category, setCategory] = useState('Todos');
  const [query, setQuery] = useState('');
  const [route, setRoute] = useState('Todos');
  const [data, setData] = useState<Inventory | null>(null);
  const [error, setError] = useState('');
  const [connections, setConnections] = useState<ConnectionInventory[]>([]);
  const [connectionError, setConnectionError] = useState('');
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const [bridge, setBridge] = useState<NotionBridgePreviewResponse | null>(
    null,
  );
  const [bridgeLoading, setBridgeLoading] = useState(true);
  const [bridgeError, setBridgeError] = useState('');
  const [selectedBridgeId, setSelectedBridgeId] = useState('');
  const [loadingLocalDraft, setLoadingLocalDraft] = useState(false);
  const [localDraftError, setLocalDraftError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  async function loadAsLocalDraft(row: NotionBridgeRow) {
    if (loadingLocalDraft) return;
    setLoadingLocalDraft(true);
    setLocalDraftError('');
    try {
      const response = await fetch('/api/v1/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: row.draftPayload.title,
          body: row.draftPayload.body,
          versions: row.draftPayload.versions,
        }),
      });
      const result = (await response.json()) as {
        id?: string;
        error?: { message: string };
      };
      if (!response.ok || !result.id) {
        throw new Error(
          result.error?.message ||
            'No se pudo crear el borrador local en modo dry-run.',
        );
      }
      window.location.assign('/?draft=' + encodeURIComponent(result.id));
    } catch (e) {
      setLocalDraftError(
        e instanceof Error
          ? e.message
          : 'No se pudo crear el borrador local.',
      );
      setLoadingLocalDraft(false);
    }
  }
  async function load(cursor?: string) {
    if (pending.current) return;
    pending.current = true;

    try {
      const result = await readInventory(cursor);
      setError('');
      setData((previous) =>
        cursor && previous
          ? {
              ...result,
              items: [
                ...new Map(
                  [...previous.items, ...result.items].map((item) => [
                    item.id,
                    item,
                  ]),
                ).values(),
              ],
            }
          : result,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo consultar Notion.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void Promise.all(connectionProviders.map((provider) =>
      readConnection(provider, controller.signal).then((result) => {
        if (!active) return;
        setConnections((previous) => [...previous.filter((item) => item.provider !== provider), result]);
        if (result.state === 'read_failed')
          setConnectionError('Algunas conexiones no se pudieron consultar. Los resultados disponibles se conservan.');
      }),
    )).finally(() => { if (active) setConnectionsLoading(false); });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void fetch('/api/v1/notion/bridge', { signal: controller.signal })
      .then(async (response) => {
        const result = (await response.json()) as NotionBridgePreviewResponse & {
          error?: { message: string };
        };
        if (!response.ok) {
          throw new Error(
            result.error?.message ||
              'No se pudo cargar la vista previa del puente de Notion.',
          );
        }
        if (!active) return;
        setBridge(result);
        setSelectedBridgeId(result.selectedId);
        setBridgeError('');
      })
      .catch((e) => {
        if (!active || (e instanceof Error && e.name === 'AbortError')) return;
        setBridgeError(
          e instanceof Error
            ? e.message
            : 'No se pudo cargar la vista previa del puente de Notion.',
        );
      })
      .finally(() => {
        if (active) setBridgeLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);
  const activeBridgeRow: NotionBridgeRow | null = bridge
    ? bridge.items.find((item) => item.id === selectedBridgeId) ??
      bridge.selected
    : null;
  const visible = channelCatalog.filter(
    (c) =>
      (category === 'Todos' || c.category === category) &&
      (route === 'Todos' || c.routes.some((r) => r === route)) &&
      (c.name + ' ' + c.routes.join(' '))
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const routes = [...new Set(channelCatalog.flatMap((c) => [...c.routes]))];
  const needsSignIn = [bridgeError, error].includes(SIGN_IN_REQUIRED);
  return (
    <div className="settings-page ecosystem-page">
      {needsSignIn && <LocalSignIn />}
      <Link className="back-link" href="/">
        ← Volver al editor
      </Link>
      <div className="eyebrow">OPEN PUBLISHER / CANALES Y CONEXIONES</div>
      <h1>
        Un CMS. Múltiples proveedores.
        <br />
        <em>Todos tus canales.</em>
      </h1>
      <p>
        Organiza en Notion, elige quién entrega y adapta tu contenido a cada
        destino.
      </p>
      <nav className="layer-map" aria-label="Capas de Open Publisher">
        <a href="#notion-bridge">
          <small>01 / CONTENIDO</small>
          <strong>Puente Notion DB</strong>
          <span>Solo lectura y diff dry-run</span>
        </a>
        <a href="#providers">
          <small>02 / ORQUESTACIÓN</small>
          <strong>Proveedores</strong>
          <span>Conexiones y rutas</span>
        </a>
        <a href="#channels">
          <small>03 / DISTRIBUCIÓN</small>
          <strong>{channelCatalog.length} canales</strong>
          <span>4 categorías de publicación</span>
        </a>
      </nav>
      <section
        id="notion-bridge"
        className="op-notion-bridge"
        data-notion-bridge="true"
        data-bridge-collection={
          bridge?.collection ??
          'collection://23bda243-5b46-81f8-9470-000b99ae1182'
        }
      >
        <div className="op-bridge-head">
          <div>
            <div className="eyebrow">
              PUENTE DE COMPATIBILIDAD / NOTION PUBLISHER DB
            </div>
            <h2>
              <Database size={20} aria-hidden="true" />
              Puente Notion Publisher DB (Solo lectura y vista previa)
            </h2>
            <p className="op-bridge-subtitle">
              Inspecciona el mapeo no destructivo sobre la base existente de
              Notion antes de cualquier confirmación real.
            </p>
          </div>
          <div className="op-bridge-badges">
            <span className="op-bridge-pill safe">
              <ShieldCheck size={14} aria-hidden="true" />
              Sin cambios de esquema ni escrituras a Notion
            </span>
            <span className="op-bridge-pill mode">
              {bridge?.mode === 'live_read_only'
                ? 'Modo lectura en vivo (solo lectura)'
                : 'Modo fixture local (dry-run)'}
            </span>
          </div>
        </div>

        <div className="op-bridge-collection-bar">
          <span className="op-bridge-collection-label">Colección origen</span>
          <code className="op-bridge-collection-code">
            {bridge?.collection ??
              'collection://23bda243-5b46-81f8-9470-000b99ae1182'}
          </code>
        </div>

        <div
          className="op-bridge-invariants"
          aria-label="Invariantes protegidos del puente Notion"
        >
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            X Post separado e intacto
          </span>
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            Twitter Post separado e intacto
          </span>
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            Postly Plan intacto
          </span>
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            Por aprobar y Vence: solo lectura
          </span>
          <span className="op-bridge-invariant">
            <Lock size={12} aria-hidden="true" />
            Post ID: leer-mezclar-escribir
          </span>
        </div>

        {bridgeLoading && (
          <output className="op-bridge-status">
            Cargando vista previa del puente de Notion…
          </output>
        )}
        {!needsSignIn && bridgeError && (
          <output className="settings-error">{bridgeError}</output>
        )}
        {bridge?.liveError && (
          <output className="op-bridge-warn">{bridge.liveError}</output>
        )}

        {bridge && activeBridgeRow && (
          <div className="op-bridge-body">
            <div className="op-bridge-controls">
              <label className="op-bridge-select-label">
                <span>
                  {bridge.mode === 'live_read_only'
                    ? 'Registro de Notion (solo lectura)'
                    : 'Fixture local de vista previa (dry-run)'}
                </span>
                <select
                  aria-label="Registro del puente Notion Publisher DB"
                  value={activeBridgeRow.id}
                  onChange={(e) => setSelectedBridgeId(e.target.value)}
                >
                  {bridge.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                      {item.status ? ` · ${item.status}` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div className="op-bridge-cta">
                <button
                  type="button"
                  className="op-bridge-primary-btn"
                  disabled={loadingLocalDraft}
                  onClick={() => void loadAsLocalDraft(activeBridgeRow)}
                >
                  <FilePlus2 size={15} aria-hidden="true" />
                  {loadingLocalDraft
                    ? 'Cargando borrador local…'
                    : 'Cargar como borrador local (dry-run)'}
                </button>
                <small>
                  Crea un borrador local en el editor manteniendo X Post
                  separado. No escribe nada en Notion.
                </small>
              </div>
            </div>

            {localDraftError && (
              <output className="settings-error">{localDraftError}</output>
            )}

            <dl className="op-bridge-meta-grid">
              <div>
                <dt>Por aprobar (solo lectura)</dt>
                <dd>
                  <span
                    className={
                      activeBridgeRow.porAprobar
                        ? 'op-bridge-flag warn'
                        : 'op-bridge-flag ok'
                    }
                  >
                    {activeBridgeRow.porAprobar
                      ? 'Marcado · Sí'
                      : 'Desmarcado · No'}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Vence (solo lectura)</dt>
                <dd>{activeBridgeRow.vence ?? 'Sin fecha'}</dd>
              </div>
              <div>
                <dt>URL publicada</dt>
                <dd>
                  {activeBridgeRow.urlPublicada ? (
                    <a
                      href={activeBridgeRow.urlPublicada}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {activeBridgeRow.urlPublicada}
                    </a>
                  ) : (
                    'Pendiente de entrega confirmada'
                  )}
                </dd>
              </div>
              <div>
                <dt>Postly Plan (intacto)</dt>
                <dd>{activeBridgeRow.postlyPlan || '-'}</dd>
              </div>
            </dl>

            <div className="op-bridge-split-posts">
              <article
                className="op-bridge-snippet"
                data-bridge-field="X Post"
              >
                <header>
                  <strong>X Post</strong>
                  <span>Separado · Mapea solo a X</span>
                </header>
                <p>{activeBridgeRow.xPost || 'Sin contenido en X Post.'}</p>
              </article>
              <article
                className="op-bridge-snippet"
                data-bridge-field="Twitter Post"
              >
                <header>
                  <strong>Twitter Post</strong>
                  <span>Separado · Nunca se fusiona con X Post</span>
                </header>
                <p>
                  {activeBridgeRow.twitterPost ||
                    'Sin contenido en Twitter Post.'}
                </p>
              </article>
            </div>

            <div className="op-bridge-diff-section">
              <div className="op-bridge-diff-head">
                <h3>Vista previa de diff (publisherDiff · solo lectura)</h3>
                <span className="op-bridge-diff-meta">
                  {activeBridgeRow.diff.diff.length} campos auditados · 0
                  escrituras · confirmación humana requerida
                </span>
              </div>
              <div className="op-bridge-table-wrap">
                <table
                  className="op-bridge-table"
                  data-bridge-diff-table="true"
                >
                  <thead>
                    <tr>
                      <th>Campo</th>
                      <th>Política</th>
                      <th>Antes</th>
                      <th>Después</th>
                      <th>Nota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeBridgeRow.diff.diff.map((entry) => (
                      <tr key={entry.field}>
                        <td>
                          <strong>{entry.field}</strong>
                        </td>
                        <td>
                          <span
                            className={`op-bridge-policy ${entry.policy}`}
                          >
                            {BRIDGE_POLICY_LABELS[entry.policy] ?? entry.policy}
                          </span>
                          <small className="op-bridge-policy-code">
                            {entry.policy}
                          </small>
                        </td>
                        <td className="op-bridge-cell-val">
                          {formatBridgeValue(entry.before)}
                        </td>
                        <td className="op-bridge-cell-val">
                          {formatBridgeValue(entry.after)}
                        </td>
                        <td className="op-bridge-cell-note">{entry.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
      <section id="channels" className="catalog-section">
        <div className="source-heading">
          <div>
            <div className="eyebrow">DESTINOS</div>
            <h2>¿Dónde quieres publicar?</h2>
          </div>
          <span>
            {visible.length} de {channelCatalog.length} canales
          </span>
        </div>
        <div className="catalog-toolbar">
          <label>
            <span className="sr-only">Buscar canal o proveedor</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar canal o proveedor…"
            />
          </label>
          <label>
            <span className="sr-only">Filtrar proveedor</span>
            <select value={route} onChange={(e) => setRoute(e.target.value)}>
              <option value="Todos">Todos los proveedores</option>
              {routes.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="category-tabs" aria-label="Categorías">
          {['Todos', 'Social', 'Eventos', 'Productos', 'Música y podcast'].map(
            (c) => (
              <button
                key={c}
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c}
                <span>
                  {
                    channelCatalog.filter(
                      (item) => c === 'Todos' || item.category === c,
                    ).length
                  }
                </span>
              </button>
            ),
          )}
        </div>
        <div className="channel-grid">
          {visible.map((c) => {
            const accounts = connections.flatMap((conn) =>
              conn.accounts.filter(
                (a) =>
                  a.connected &&
                  [
                    ...(conn.provider === 'postiz'
                      ? c.postizIntegrations.map(
                          (integration) => integration.id,
                        )
                      : []),
                    c.name.toLowerCase(),
                    c.id.toLowerCase(),
                    c.name === 'Luma Event Page' ? 'luma' : '',
                    c.name === 'Gumroad Storefront' ? 'gumroad' : '',
                    c.name === 'GitHub Releases' ? 'github' : '',
                    c.name === 'X / Twitter' ? 'twitter' : '',
                    c.name === 'Google Business Profile'
                      ? 'google_business'
                      : '',
                  ]
                    .filter(Boolean)
                    .includes(a.channel.toLowerCase()),
              ),
            );
            return (
              <article className="channel-card" key={c.name}>
                <div className="channel-card-title">
                  {c.logo ? (
                    <Image
                      unoptimized
                      src={'/channels/' + c.logo}
                      alt=""
                      width="32"
                      height="32"
                    />
                  ) : (
                    <div className="channel-monogram">{c.name.slice(0, 2)}</div>
                  )}
                  <div>
                    <h3>{c.name}</h3>
                    <small>{c.category}</small>
                  </div>
                </div>
                <div className="route-tags">
                  {c.routes.map((r) => (
                    <span key={r}>{r}</span>
                  ))}
                </div>
                <p
                  className={
                    accounts.length ? 'connection-ok' : 'channel-pending'
                  }
                >
                  {accounts.length
                    ? `${accounts.length} cuentas verificadas en lectura`
                    : 'Ruta mapeada · cuenta por verificar'}
                </p>
                <details>
                  <summary>Ver ruta y disponibilidad</summary>
                  <p>
                    Notion → {c.routes.join(' / ')} → {c.name}
                  </p>
                  {c.postizIntegrations.length > 0 && (
                    <div>
                      <strong>Modalidades de Postiz</strong>
                      {c.postizIntegrations.map((integration) => (
                        <p key={integration.id}>
                          {integration.name} ·{' '}
                          {connections.some(
                            (conn) =>
                              conn.provider === 'postiz' &&
                              conn.state === 'read_verified' &&
                              conn.accounts.some(
                                (account) =>
                                  account.channel === integration.id &&
                                  account.connected,
                              ),
                          )
                            ? 'Cuenta verificada en lectura'
                            : 'Cuenta por verificar'}
                        </p>
                      ))}
                    </div>
                  )}
                  {accounts.map((a) => (
                    <p key={a.id}>{a.name}</p>
                  ))}
                  <p>
                    {c.routes.some((r) => r === 'Postiz')
                      ? 'Postiz está pendiente de instalación y conexión. '
                      : ''}
                    {c.category === 'Música y podcast'
                      ? 'La integración de distribución con ONCE está pendiente. '
                      : ''}
                    {c.name === 'Eventbrite'
                      ? 'Falta la API key de Eventbrite. '
                      : ''}
                    El catálogo describe cobertura. Los campos, permisos y
                    publicación deben validarse para cada ruta antes de
                    habilitar el envío.
                  </p>
                </details>
              </article>
            );
          })}
        </div>
        {!visible.length && (
          <output>
            No hay canales con estos filtros. Prueba otro nombre o proveedor.
          </output>
        )}
      </section>
      <section id="cms" className="settings-card">
        <div className="source-heading">
          <div>
            <div className="eyebrow">01 / CONTENIDO</div>
            <h2>Notion CMS</h2>
          </div>
          <button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void load();
            }}
          >
            {busy ? 'Consultando…' : 'Actualizar lectura'}
          </button>
        </div>
        {!data && !busy && !error && (
          <EmptyStateCard
            compact
            testId="sources-cms"
            icon={<Database size={18} />}
            title="Notion CMS is strictly read & preview-only"
            description="Fetch read-only Notion records above or load a local 6-channel dry-run demo campaign directly into your workspace without writing to Notion."
          />
        )}
        {data && data.items.length === 0 && (
          <EmptyStateCard
            compact
            testId="sources-cms-empty"
            icon={<Database size={18} />}
            title="No Notion records returned"
            description="Load a local dry-run demo campaign to test the full multi-channel workflow locally while Notion remains untouched."
          />
        )}
        {!needsSignIn && error && <output className="settings-error">{error}</output>}
        {data && (
          <>
            <p className="connection-ok">
              Conexión de lectura verificada · {data.properties.length} campos ·{' '}
              {data.items.length} registros cargados
              {data.nextCursor ? ' · Carga parcial' : ''}
            </p>
            <p>
              Abre un registro como borrador vinculado para editar su texto. Sus
              propiedades originales se conservan. Desde el editor puedes
              comparar cambios y guardar explícitamente el texto en Notion.
            </p>
            <p className="settings-footnote">
              Los estados siguientes pertenecen a publicaciones guardadas en
              Notion. Un registro con error no significa que la conexión del CMS
              esté fallando.
            </p>
            {importError && (
              <output className="settings-error">{importError}</output>
            )}
            <details>
              <summary>Ver registros y diagnósticos de publicación</summary>
              <div className="source-records">
                {data.items.map((item) => (
                  <article key={item.id}>
                    <div>
                      <a href={item.url} target="_blank" rel="noreferrer">
                        {item.title}
                      </a>
                      <small>
                        {[...item.sources, ...item.channels].join(' · ') ||
                          'Sin canales asignados'}
                      </small>
                      <button
                        disabled={!!importing}
                        onClick={() => void openNotion(item.id)}
                      >
                        {importing === item.id
                          ? 'Abriendo…'
                          : 'Abrir borrador vinculado'}
                      </button>
                      {item.diagnostic && (
                        <p className="record-diagnostic">{item.diagnostic}</p>
                      )}
                    </div>
                    <span>
                      {item.providerStatuses?.length
                        ? item.providerStatuses
                            .map((s) => `${s.provider}: ${s.status}`)
                            .join(' · ')
                        : `Registro: ${item.status || 'Sin estado'}`}
                    </span>
                  </article>
                ))}
              </div>
              {data.nextCursor && (
                <button
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    void load(data.nextCursor!);
                  }}
                >
                  Cargar más registros
                </button>
              )}
            </details>
            <details>
              <summary>Ver campos de la plantilla</summary>
              <dl className="source-schema">
                {data.properties.map((p) => (
                  <div key={p.name}>
                    <dt>{p.name}</dt>
                    <dd>{p.type}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </>
        )}
      </section>
      <section id="providers">
        <div className="eyebrow">02 / ORQUESTACIÓN</div>
        <h2>Proveedores y cuentas</h2>
        <p>
          Una ruta puede ofrecer varios canales. Verificar una cuenta no
          verifica todas sus operaciones.
        </p>
        {connectionsLoading && <output>Consultando proveedores…</output>}
        {!needsSignIn && connectionError && (
          <output className="settings-error">{connectionError}</output>
        )}
        <div className="provider-grid">
          {[...connections].sort((a, b) => connectionProviders.indexOf(a.provider as typeof connectionProviders[number]) - connectionProviders.indexOf(b.provider as typeof connectionProviders[number])).map((c) => (
            <details className="settings-card" key={c.provider}>
              <summary>
                <strong>
                  {(
                    {
                      postly: 'Postly',
                      postiz: 'Postiz',
                      gumroad: 'Gumroad',
                      luma: 'Luma',
                      github: 'GitHub',
                      skool: 'MySkool',
                      typefully: 'Typefully vía Composio',
                      reddit: 'Reddit vía Composio',
                    } as Record<string, string>
                  )[c.provider] || c.provider}
                </strong>
                <span>
                  {c.state === 'read_verified'
                    ? `${c.accounts.length} cuentas · Lectura verificada`
                    : c.state === 'missing_configuration'
                      ? 'Por configurar'
                      : c.state === 'subscription_required'
                        ? 'Suscripción requerida'
                        : 'Error de lectura'}
                </span>
              </summary>
              {c.message !== SIGN_IN_REQUIRED && <p>{c.message}</p>}
              {c.coverage && (
                <section aria-label="Cobertura de variantes Postiz">
                  <h3>{c.coverage.active} de {c.coverage.total} variantes con cuenta activa</h3>
                  <p>
                    Catálogo de referencia de Open Publisher. La lectura de cuentas
                    no verifica las aplicaciones OAuth, los permisos ni la publicación.
                  </p>
                  {c.coverage.unverified > 0 && <p>No se pudo consultar el servidor; las variantes siguen sin verificar.</p>}
                  {c.coverage.unknownIdentifiers.length > 0 && (
                    <output>El servidor devolvió identificadores fuera del catálogo: {c.coverage.unknownIdentifiers.join(', ')}. La cobertura requiere revisión.</output>
                  )}
                  <ul className="postiz-coverage-list">
                    {c.coverage.variants.map((variant) => (
                      <li key={variant.id}>
                        <span>{variant.name}</span>
                        <span>{variant.state === 'active'
                          ? `${variant.activeAccounts} cuenta${variant.activeAccounts === 1 ? '' : 's'} activa${variant.activeAccounts === 1 ? '' : 's'}`
                          : variant.state === 'reconnect' ? 'Requiere reconexión'
                          : variant.state === 'missing' ? 'Sin cuenta conectada'
                          : 'Sin verificar'}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {c.accounts.map((a) => (
                <p key={a.id}>
                  {a.name} · {a.channel} ·{' '}
                  {a.connected ? 'Conectada' : 'Requiere reconexión'}
                  {a.hidden ? ' · Oculta' : ''}
                </p>
              ))}
              {c.groups.map((g) => (
                <p key={g.id}>
                  Grupo {g.name} · {g.channelIds.length} destinos
                </p>
              ))}
            </details>
          ))}
          {[
            [
              'Composio',
              'Transporta integraciones como Typefully, Reddit y Eventbrite. La conexión se verifica por toolkit.',
            ],

            ['ONCE', 'Distribución musical mapeada; integración pendiente.'],
            ['Buffer', 'Conector previsto. Cobertura todavía sin verificar.'],
            [
              'Hootsuite',
              'Conector previsto. Cobertura todavía sin verificar.',
            ],
          ].map(([name, note]) => (
            <article className="settings-card" key={name}>
              <h3>{name}</h3>
              <p>{note}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
