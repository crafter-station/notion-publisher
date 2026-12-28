'use client';
import { useState, useEffect } from 'react';
import {
  Search,
  ShieldCheck,
  Plug,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  SlidersHorizontal,
  FileCode2,
  ShieldAlert,
} from 'lucide-react';
import { channelCatalog } from '../../lib/channels';
import { postizIntegrations } from '../../lib/postiz-integrations';
import { compilePostizDryRunPayload } from '../../lib/postiz-dry-run';
import {
  request,
  Badge,
  Logo,
  provider,
  channel,
  routes,
  useList,
  type Connector,
} from '../../components/dispatch-ui';

const reasons: Record<string, string> = {
  global_live_gate_off: 'Envío global desactivado',
  missing_config: 'Faltan variables',
  stub_only: 'Sin publicación disponible',
  discover_only: 'Solo consulta',
  dry_run_only: 'Solo simulación',
};
const layers = [
  ['Social', 'social', 'video', 'community'],
  ['Productos', 'products'],
  ['Eventos', 'events'],
  ['Música y podcast', 'music_podcast'],
];
const notes: Record<string, string> = {
  native_x: 'Hasta 280 caracteres. Identidad propia de X.',
  native_telegram: 'Un vídeo de hasta 50 MB o una foto de hasta 10 MB.',
  native_bluesky: 'Hasta 300 caracteres por publicación.',
  native_mastodon: 'Hasta 500 caracteres. Visibilidad privada por defecto.',
  native_devto: 'Markdown y entre 1 y 4 etiquetas. Solo imágenes.',
  native_hashnode:
    'GraphQL publishPost en borrador. Título, Markdown y hasta 5 etiquetas.',
  native_medium:
    'Borrador en /v1/users/.../posts (publishStatus: draft). Markdown y hasta 5 etiquetas.',
  native_ghost:
    'Admin API en borrador (status: draft). Título, Markdown, portada y etiquetas.',
  native_substack:
    'Newsletter solo en borrador (draft: true) con asunto, subtítulo y Markdown.',
  native_producthunt:
    'Lanzamiento en borrador. Tagline ≤ 60 car., descripción ≤ 260 car. y hasta 3 temas.',
  native_hackernews:
    'Validador local Show HN / envío. Título ≤ 80 car., sin clickbait ni archivos.',
  resend_email:
    'Boletín de Crafter. Se simula un correo por suscriptor sin cargar destinatarios.',
  postly: '5 MB por archivo. Dev.to solo admite imágenes.',
  postiz:
    'Adaptador HTTP limpio (solo GET /integrations + compilador local de borradores).',
  typefully:
    '10 MB sin Pro para Bluesky y Mastodon. El vídeo en X requiere Pro.',
  composio_linkedin: 'Las menciones aparecen como texto plano.',
  skool: 'Solo permite consultar comunidades.',
  restream: 'Simulación sin iniciar transmisiones.',
  once: 'Distribución de audio aún sin implementar.',
};
const healthLabels: Record<string, string> = {
  connected: 'Con conexión',
  disconnected: 'Sin conexión verificada',
  missing_config: 'Falta configuración',
  read_only: 'Solo lectura',
  stub_only: 'Sin envío',
};
type Health = {
  summary: Record<string, number>;
  warnings: string[];
  items: { id: string; status: string }[];
};
type RoutingRule = {
  id: string;
  channelId: string;
  connectorOrder: string[];
  effectiveOrder: string[];
  updatedBy: string;
  updatedAt: string;
};
type RoutingResponse = {
  items: RoutingRule[];
  defaults: Record<string, string[]>;
};

export default function Connectors() {
  const [health, setHealth] = useState<Health | null>(null);
  const [failure, setFailure] = useState('');
  const [routing, setRouting] = useState<RoutingResponse | null>(null);
  const [routingChannel, setRoutingChannel] = useState('Telegram');
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [routingNotice, setRoutingNotice] = useState('');
  const [routingError, setRoutingError] = useState('');

  useEffect(() => {
    request<Health>('accounts/health')
      .then(setHealth)
      .catch((e) => setFailure(e.message));
    request<RoutingResponse>('routing-rules')
      .then(setRouting)
      .catch((e) => setRoutingError(e.message));
  }, []);

  const catalog = useList<Connector>('connectors');
  const [category, choose] = useState('Todos');
  const [query, search] = useState('');
  const [view, setView] = useState('Conectores');
  const [postizVariantId, setPostizVariantId] = useState<string>('x');
  const [postizTitle, setPostizTitle] = useState(
    'Lanzamiento local · Open Publisher',
  );
  const [postizText, setPostizText] = useState(
    'Vista previa local del payload borrador para Postiz (sin envíos reales).',
  );
  const [postizExtra, setPostizExtra] = useState('web, typescript');

  const selectedPostizIntegration =
    postizIntegrations.find((item) => item.id === postizVariantId) ??
    postizIntegrations[0];
  const postizInspectorSettings: Record<string, string> = {
    ['postiz_variant_' + selectedPostizIntegration.channelId]:
      selectedPostizIntegration.id,
  };
  if (selectedPostizIntegration.channelId === 'Devto') {
    postizInspectorSettings.devto_tags = postizExtra;
  } else if (selectedPostizIntegration.channelId === 'Medium') {
    postizInspectorSettings.medium_subtitle = postizExtra;
  } else if (selectedPostizIntegration.channelId === 'Hashnode') {
    postizInspectorSettings.hashnode_publication = 'pub-demo';
    postizInspectorSettings.hashnode_tags = 'tag1:webdev';
  } else if (selectedPostizIntegration.channelId === 'TikTok') {
    postizInspectorSettings.tiktok_method = 'UPLOAD';
    postizInspectorSettings.tiktok_privacy = 'SELF_ONLY';
  } else if (selectedPostizIntegration.channelId === 'Reddit') {
    postizInspectorSettings.reddit_subreddit = 'webdev';
  } else if (selectedPostizIntegration.channelId === 'Discord') {
    postizInspectorSettings.discord_channel = 'general';
  } else if (selectedPostizIntegration.channelId === 'Slack') {
    postizInspectorSettings.slack_channel = 'releases';
  } else if (selectedPostizIntegration.channelId === 'Pinterest') {
    postizInspectorSettings.pinterest_board = 'launches';
  } else if (selectedPostizIntegration.channelId === 'Listmonk') {
    postizInspectorSettings.listmonk_list = 'newsletter';
    postizInspectorSettings.listmonk_preview = postizExtra;
  }
  const postizCompiled = compilePostizDryRunPayload({
    channelId: selectedPostizIntegration.channelId,
    integrationId: 'dry-run-local-account',
    title: postizTitle,
    text: postizText,
    settings: postizInspectorSettings,
    date: '2026-12-28T14:00:00.000Z',
  });

  const configurableChannels = routing
    ? Object.keys(routing.defaults).sort((a, b) =>
        channel(a).localeCompare(channel(b), 'es'),
      )
    : [];
  const savedRule = routing?.items.find((r) => r.channelId === routingChannel);
  const defaultOrder = routing?.defaults[routingChannel] ?? [];
  const baseOrder = savedRule ? savedRule.effectiveOrder : defaultOrder;
  const activeOrder = draftOrder ?? baseOrder;
  const isDirty =
    draftOrder !== null &&
    JSON.stringify(draftOrder) !== JSON.stringify(baseOrder);

  function selectRoutingChannel(nextChannel: string) {
    setRoutingChannel(nextChannel);
    setDraftOrder(null);
    setRoutingNotice('');
    setRoutingError('');
  }

  function moveConnector(index: number, delta: number) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= activeOrder.length) return;
    const next = [...activeOrder];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    setDraftOrder(next);
    setRoutingNotice('');
    setRoutingError('');
  }

  function promotePrimary(index: number) {
    if (index <= 0 || index >= activeOrder.length) return;
    const next = [...activeOrder];
    const [picked] = next.splice(index, 1);
    next.unshift(picked);
    setDraftOrder(next);
    setRoutingNotice('');
    setRoutingError('');
  }

  async function saveRoutingOrder() {
    if (!activeOrder.length || routingBusy) return;
    setRoutingBusy(true);
    setRoutingError('');
    setRoutingNotice('');
    try {
      await request('routing-rules', 'PUT', {
        channelId: routingChannel,
        connectorOrder: activeOrder,
      });
      const fresh = await request<RoutingResponse>('routing-rules');
      setRouting(fresh);
      setDraftOrder(null);
      catalog.reload();
      setRoutingNotice(
        `Prioridad guardada para ${channel(routingChannel)}: ${provider(activeOrder[0])} es la ruta principal.`,
      );
    } catch (e) {
      setRoutingError((e as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  }

  async function resetRoutingOrder() {
    if (routingBusy) return;
    setRoutingBusy(true);
    setRoutingError('');
    setRoutingNotice('');
    try {
      await request('routing-rules', 'PUT', {
        channelId: routingChannel,
        reset: true,
      });
      const fresh = await request<RoutingResponse>('routing-rules');
      setRouting(fresh);
      setDraftOrder(null);
      catalog.reload();
      setRoutingNotice(
        `Se restauró el orden predeterminado para ${channel(routingChannel)}.`,
      );
    } catch (e) {
      setRoutingError((e as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  }

  const visible = channelCatalog.filter(
    (c) =>
      (category === 'Todos' || category === c.category) &&
      [c.name, ...routes(catalog.data, c.id).map((i) => provider(i.id))]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );

  return (
    <main className="op op-page">
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Distribución</span>
          <h1>Conectores y cobertura</h1>
          <p>
            Consulta los límites por canal, configura prioridades de
            enrutamiento y revisa la configuración disponible. Todos los envíos
            están bloqueados.
          </p>
        </div>
        <div className="op-row">
          {['Conectores', 'Canales'].map((v, i) => (
            <button
              type="button"
              key={v}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v} · {i ? channelCatalog.length : catalog.data.length}
            </button>
          ))}
        </div>
      </div>
      <section className="op-card op-health">
        <div className="op-row">
          <ShieldCheck size={18} />
          <strong>Salud de cuentas y límites</strong>
          {health ? (
            Object.entries(health.summary).map(([key, n]) => (
              <span key={key} className={'op-tag ' + key}>
                {n} · {healthLabels[key]}
              </span>
            ))
          ) : (
            <small>{failure || 'Verificando conexiones…'}</small>
          )}
        </div>
        {health && <small>{health.warnings.join(' ')}</small>}
      </section>

      <section className="op-card op-routing-editor">
        <div className="op-between">
          <div>
            <h2>
              <SlidersHorizontal size={17} />
              Reglas de enrutamiento por canal
            </h2>
            <p>
              Define el conector principal y las alternativas de respaldo para
              el espacio. Las preferencias explícitas por solicitud siguen
              teniendo prioridad.
            </p>
          </div>
          {routing && routing.items.length > 0 && (
            <div className="op-row">
              <small>Personalizados:</small>
              {routing.items.map((rule) => (
                <button
                  type="button"
                  key={rule.channelId}
                  aria-pressed={routingChannel === rule.channelId}
                  onClick={() => selectRoutingChannel(rule.channelId)}
                >
                  {channel(rule.channelId)} · {provider(rule.effectiveOrder[0])}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="op-row op-routing-controls">
          <label className="op-routing-select">
            Canal a configurar
            <select
              aria-label="Canal para regla de enrutamiento"
              value={routingChannel}
              disabled={!configurableChannels.length || routingBusy}
              onChange={(e) => selectRoutingChannel(e.target.value)}
            >
              {configurableChannels.map((id) => {
                const customized = routing?.items.some(
                  (r) => r.channelId === id,
                );
                return (
                  <option key={id} value={id}>
                    {channel(id)}
                    {customized ? ' · Personalizada' : ''}
                  </option>
                );
              })}
            </select>
          </label>
          <div className="op-row">
            <button
              type="button"
              className="op-primary"
              disabled={routingBusy || !activeOrder.length || !isDirty}
              onClick={() => void saveRoutingOrder()}
            >
              <Save size={14} />
              Guardar orden
            </button>
            <button
              type="button"
              disabled={routingBusy || (!savedRule && !isDirty)}
              onClick={() => void resetRoutingOrder()}
            >
              <RotateCcw size={14} />
              Restaurar predeterminado
            </button>
          </div>
        </div>

        {activeOrder.length > 0 ? (
          <ol className="op-routing-list">
            {activeOrder.map((connectorId, index) => {
              const info = catalog.data.find((c) => c.id === connectorId);
              return (
                <li key={connectorId} className="op-routing-item">
                  <div className="op-row">
                    <span
                      className={'op-tag ' + (index === 0 ? 'route' : '')}
                    >
                      {index === 0 ? '#1 Principal' : `#${index + 1} Respaldo`}
                    </span>
                    <strong>{provider(connectorId)}</strong>
                    <code className="op-inline-code">{connectorId}</code>
                    {info && <Badge value={info.capabilityMode} />}
                  </div>
                  <div className="op-row">
                    {index > 0 && (
                      <button
                        type="button"
                        disabled={routingBusy}
                        onClick={() => promotePrimary(index)}
                      >
                        Hacer principal
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Subir ${provider(connectorId)}`}
                      disabled={routingBusy || index === 0}
                      onClick={() => moveConnector(index, -1)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Bajar ${provider(connectorId)}`}
                      disabled={routingBusy || index === activeOrder.length - 1}
                      onClick={() => moveConnector(index, 1)}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <small>Cargando conectores disponibles…</small>
        )}

        {routingNotice && <output className="op-notice">{routingNotice}</output>}
        {routingError && <p role="alert">{routingError}</p>}
      </section>

      <section
        className="op-card op-postiz-inspector"
        data-postiz-inspector="true"
      >
        <div className="op-between">
          <div>
            <h2>
              <FileCode2 size={17} />
              Inspector Postiz (Clean-Room Dry-Run)
            </h2>
            <p>
              Compila localmente el payload JSON borrador para cualquiera de las{' '}
              {postizIntegrations.length} variantes de Postiz sin ejecutar
              peticiones de escritura.
            </p>
          </div>
          <div className="op-row">
            <span className="op-tag dry_run">Solo borrador · type: draft</span>
            <span className="op-tag read_only">AGPL aislado</span>
          </div>
        </div>

        <div className="op-postiz-boundary">
          <ShieldAlert size={15} />
          <small>
            Frontera AGPL limpia: Open Publisher se conecta únicamente como
            adaptador HTTP externo sobre la API pública de Postiz (lectura GET{' '}
            <code>/api/public/v1/integrations</code> y compilador local de
            borradores). Sin código AGPL copiado ni envíos en vivo.
          </small>
        </div>

        <div className="op-postiz-grid">
          <div className="op-postiz-controls">
            <label>
              Integración Postiz ({postizIntegrations.length})
              <select
                aria-label="Integración Postiz"
                value={postizVariantId}
                onChange={(e) => setPostizVariantId(e.target.value)}
              >
                {postizIntegrations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.id} ({channel(item.channelId)})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Título de prueba
              <input
                aria-label="Título para inspector Postiz"
                value={postizTitle}
                onChange={(e) => setPostizTitle(e.target.value)}
                maxLength={140}
              />
            </label>
            <label>
              Texto de prueba
              <textarea
                aria-label="Texto para inspector Postiz"
                rows={3}
                value={postizText}
                onChange={(e) => setPostizText(e.target.value)}
              />
            </label>
            {['Devto', 'Medium', 'Listmonk'].includes(
              selectedPostizIntegration.channelId,
            ) && (
              <label>
                {selectedPostizIntegration.channelId === 'Devto'
                  ? 'Etiquetas Dev.to (coma)'
                  : selectedPostizIntegration.channelId === 'Medium'
                    ? 'Subtítulo Medium'
                    : 'Texto de vista previa Listmonk'}
                <input
                  aria-label="Metadato adicional Postiz"
                  value={postizExtra}
                  onChange={(e) => setPostizExtra(e.target.value)}
                  maxLength={200}
                />
              </label>
            )}
          </div>

          <div className="op-postiz-output">
            <div className="op-row op-between">
              <strong>Payload compilado (local)</strong>
              <div className="op-row">
                <span className="op-tag route">
                  __type:{' '}
                  {selectedPostizIntegration.id === 'wrapcast'
                    ? 'warpcast'
                    : selectedPostizIntegration.id}
                </span>
                {postizCompiled.issues.length === 0 ? (
                  <span className="op-tag approved_once">
                    Sin incidencias locales
                  </span>
                ) : (
                  postizCompiled.issues.map((issue) => (
                    <span key={issue} className="op-tag pending">
                      {issue}
                    </span>
                  ))
                )}
              </div>
            </div>
            <pre data-postiz-payload="true">
              {JSON.stringify(postizCompiled.payload, null, 2)}
            </pre>
          </div>
        </div>
      </section>

      {catalog.error && <p role="alert">{catalog.error}</p>}
      {view === 'Conectores' ? (
        layers.map(([title, ...keys]) => (
          <section key={title} className="op-group">
            <h2>{title}</h2>
            <div className="op-providers">
              {catalog.data
                .filter((c) => keys.includes(c.layer))
                .map((c) => (
                  <article className="op-card" key={c.id}>
                    <div className="op-row">
                      <Plug size={17} />
                      <h3>{provider(c.id)}</h3>
                    </div>
                    <div className="op-row">
                      <Badge value={c.capabilityMode} />
                      <small>
                        {c.channels.length}{' '}
                        {c.channels.length === 1 ? 'canal' : 'canales'}
                      </small>
                    </div>
                    <p>
                      {notes[c.id] ??
                        'Hasta ' +
                          Object.values(c.mediaLimits)[0].maxBytes / 1048576 +
                          ' MB por archivo en la simulación.'}
                    </p>
                    <details>
                      <summary>
                        <ShieldCheck size={15} />
                        {healthLabels[
                          health?.items.find((i) => i.id === c.id)?.status ?? ''
                        ] ??
                          (c.configured
                            ? 'Configuración presente'
                            : 'Falta configuración')}
                      </summary>
                      <small>
                        {c.gateReasons.map((r) => reasons[r] ?? r).join(' · ')}.
                        La presencia de variables no confirma una conexión.
                      </small>
                      <code>{c.configKeys.join('\n')}</code>
                    </details>
                  </article>
                ))}
            </div>
          </section>
        ))
      ) : (
        <>
          <div className="op-tools op-row">
            <label className="op-search">
              <Search size={16} />
              <input
                type="search"
                aria-label="Buscar canal o conector"
                placeholder="Buscar canal o conector"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select
              aria-label="Categoría"
              value={category}
              onChange={(e) => choose(e.target.value)}
            >
              {['Todos', ...new Set(channelCatalog.map((c) => c.category))].map(
                (c) => (
                  <option key={c}>{c}</option>
                ),
              )}
            </select>
            <small>
              {visible.length} de {channelCatalog.length} canales
            </small>
          </div>
          <section className="op-card op-matrix">
            <div>
              <b>Canal</b>
              <b>Ruta principal</b>
              <b>Alternativas</b>
              <b>Cobertura</b>
            </div>
            {visible.map((c) => {
              const [primary, ...others] = routes(catalog.data, c.id);
              return (
                <div key={c.id}>
                  <strong>
                    <Logo id={c.id} />
                    {c.name}
                  </strong>
                  <span>
                    {primary ? provider(primary.id) : 'Sin ruta ejecutable'}
                  </span>
                  <span>
                    {others.map((o) => provider(o.id)).join(' · ') ||
                      'Sin alternativa'}
                  </span>
                  {primary ? (
                    <Badge value={primary.capabilityMode} />
                  ) : (
                    <span className="op-tag">Solo catálogo</span>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}
    </main>
  );
}
