'use client';
import { useState, useEffect } from 'react';
import { Search, ShieldCheck, Plug } from 'lucide-react';
import { channelCatalog } from '../../lib/channels';
import {
  request,
  Badge,
  Logo,
  provider,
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
  resend_email:
    'Boletín de Crafter. Se simula un correo por suscriptor sin cargar destinatarios.',
  postly: '5 MB por archivo. Dev.to solo admite imágenes.',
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
export default function Connectors() {
  const [health, setHealth] = useState<Health | null>(null),
    [failure, setFailure] = useState('');
  useEffect(() => {
    request<Health>('accounts/health')
      .then(setHealth)
      .catch((e) => setFailure(e.message));
  }, []);

  const catalog = useList<Connector>('connectors'),
    [category, choose] = useState('Todos'),
    [query, search] = useState(''),
    [view, setView] = useState('Conectores');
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
            Consulta los límites por canal y la configuración disponible. Todos
            los envíos están bloqueados.
          </p>
        </div>
        <div className="op-row">
          {['Conectores', 'Canales'].map((v, i) => (
            <button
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
            <small>{visible.length} de 48 canales</small>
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
