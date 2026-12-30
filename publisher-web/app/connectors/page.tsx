'use client';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useState, useEffect, useCallback } from 'react';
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
  Activity,
  RefreshCw,
  Copy,
  Check,
  Terminal,
  Clock3,
} from 'lucide-react';
import { channelCatalog } from '../../lib/channels';
import { postizIntegrations } from '../../lib/postiz-integrations';
import {
  inspectPostizDryRun,
  type PostizDryRunInspectorResult,
} from '../../lib/postiz-dry-run-inspector';
import type { MediaItem } from '../../lib/media-preflight';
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
const primaryProviders = [
  { name: 'Typefully', id: 'typefully' },
  { name: 'Postly', id: 'postly' },
  { name: 'Composio', id: 'composio' },
  { name: 'APIs nativas', id: 'native' },
] as const;

const SAMPLE_MEDIA: Record<string, MediaItem[]> = {
  none: [],
  photo: [
    {
      id: 'sample-photo-01',
      mime: 'image/jpeg',
      bytes: 420_000,
    },
  ],
  video: [
    {
      id: 'sample-video-01',
      mime: 'video/mp4',
      bytes: 4_800_000,
    },
  ],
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
type ProbeStatus = 'ready-dry-run' | 'env-missing' | 'configured-gated';
const probeLabels: Record<ProbeStatus, string> = {
  'ready-dry-run': 'Listo para simular',
  'env-missing': 'Faltan variables',
  'configured-gated': 'Envío bloqueado',
};
type ProbeItem = {
  connectorId: string;
  layer: string;
  channels: string[];
  primaryChannels: string[];
  capabilityMode: string;
  status: ProbeStatus;
  configured: boolean;
  requiredEnvVars: string[];
  missingEnvVars: string[];
  liveGate: 'dry-run';
  liveAllowed: false;
  fallbackRoute: {
    primaryAlternative: string | null;
    alternatives: string[];
    byChannel: Record<string, string[]>;
    note: string;
  };
  rateLimitGuidance: {
    limitSummary: string;
    retryPolicy: string;
    maxRetries: number;
    backoffStrategy: string;
  };
  postizDiscovery?: {
    performed: boolean;
    method: 'GET';
    endpoint: '/api/public/v1/integrations';
    configured: boolean;
    reachable: boolean;
    statusCode: number | null;
    accountCount: number;
    accounts: {
      id: string;
      name: string;
      identifier: string;
      disabled: boolean;
    }[];
  };
};
type ProbeReport = {
  probedAt: string;
  workspaceId: string;
  scope: string;
  liveGate: 'dry-run';
  liveAllowed: false;
  dryRunEnforced: true;
  externalMutationsPerformed: false;
  summary: {
    total: number;
    'ready-dry-run': number;
    'configured-gated': number;
    'env-missing': number;
  };
  items: ProbeItem[];
};

export default function Connectors() {
  const [health, setHealth] = useState<Health | null>(null);
  const [failure, setFailure] = useState('');
  const [probeReport, setProbeReport] = useState<ProbeReport | null>(null);
  const [probeMap, setProbeMap] = useState<Record<string, ProbeItem>>({});
  const [probeBusy, setProbeBusy] = useState(false);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [probeError, setProbeError] = useState('');
  const [probeNotice, setProbeNotice] = useState('');

  const [routing, setRouting] = useState<RoutingResponse | null>(null);
  const [routingChannel, setRoutingChannel] = useState('Telegram');
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [routingNotice, setRoutingNotice] = useState('');
  const [routingError, setRoutingError] = useState('');

  const runDryRunProbe = useCallback(async (connectorId?: string) => {
    setProbeError('');
    setProbeNotice('');
    if (connectorId) {
      setProbingId(connectorId);
    } else {
      setProbeBusy(true);
    }
    try {
      const report = await request<ProbeReport>(
        'connectors/probe',
        'POST',
        connectorId ? { connectorId } : {},
      );
      if (connectorId) {
        setProbeMap((prev) => {
          const next = { ...prev };
          for (const item of report.items) {
            next[item.connectorId] = item;
          }
          return next;
        });
        setProbeNotice(
          `Comprobación local de ${provider(connectorId)} completada sin escrituras externas.`,
        );
      } else {
        setProbeReport(report);
        const mapped: Record<string, ProbeItem> = {};
        for (const item of report.items) {
          mapped[item.connectorId] = item;
        }
        setProbeMap(mapped);
        setProbeNotice(
          `Se comprobaron ${report.summary.total} conectores en modo de simulación.`,
        );
      }
    } catch (e) {
      setProbeError((e as Error).message);
    } finally {
      setProbeBusy(false);
      setProbingId(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    request<Health>('accounts/health')
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch((e) => {
        if (active) setFailure(e.message);
      });
    request<RoutingResponse>('routing-rules')
      .then((data) => {
        if (active) setRouting(data);
      })
      .catch((e) => {
        if (active) setRoutingError(e.message);
      });
    request<ProbeReport>('connectors/probe', 'POST', {})
      .then((report) => {
        if (!active) return;
        setProbeReport(report);
        const mapped: Record<string, ProbeItem> = {};
        for (const item of report.items) {
          mapped[item.connectorId] = item;
        }
        setProbeMap(mapped);
      })
      .catch((e) => {
        if (active) setProbeError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const catalog = useList<Connector>('connectors');
  const [category, choose] = useState('Todos');
  const [query, search] = useState('');
  const [view, setView] = useState('Conectores');

  // Interactive Clean-Room Postiz Dry-Run Payload Inspector state
  const [postizVariantId, setPostizVariantId] = useState<string>('x');
  const [postizAccountId, setPostizAccountId] = useState(
    'dry-run-local-account',
  );
  const [postizTitle, setPostizTitle] = useState(
    'Lanzamiento local · Open Publisher',
  );
  const [postizText, setPostizText] = useState(
    'Vista previa local del borrador para Postiz (sin envíos reales).',
  );
  const [postizExtra, setPostizExtra] = useState('web, typescript');
  const [postizScheduleLima, setPostizScheduleLima] =
    useState('2026-12-29T09:00');
  const [postizMediaPreset, setPostizMediaPreset] = useState<
    'none' | 'photo' | 'video'
  >('none');
  const [postizServerResult, setPostizServerResult] =
    useState<PostizDryRunInspectorResult | null>(null);
  const [postizBusy, setPostizBusy] = useState(false);
  const [postizApiError, setPostizApiError] = useState('');
  const [curlCopied, setCurlCopied] = useState(false);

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

  const localPostizCheck = inspectPostizDryRun({
    channelId: selectedPostizIntegration.channelId,
    variantId: selectedPostizIntegration.id,
    integrationId: postizAccountId,
    title: postizTitle,
    text: postizText,
    media: SAMPLE_MEDIA[postizMediaPreset],
    settings: postizInspectorSettings,
    scheduleLima: postizScheduleLima,
  });

  const activePostizResult =
    postizServerResult &&
    postizServerResult.variantId === selectedPostizIntegration.id &&
    postizServerResult.schedule.input === postizScheduleLima
      ? postizServerResult
      : localPostizCheck.ok
        ? localPostizCheck.data
        : null;

  async function compilePostizViaApi() {
    if (postizBusy) return;
    setPostizBusy(true);
    setPostizApiError('');
    try {
      const response = await request<PostizDryRunInspectorResult>(
        'postiz/dry-run',
        'POST',
        {
          channelId: selectedPostizIntegration.channelId,
          variantId: selectedPostizIntegration.id,
          integrationId: postizAccountId,
          title: postizTitle,
          text: postizText,
          media: SAMPLE_MEDIA[postizMediaPreset],
          settings: postizInspectorSettings,
          scheduleLima: postizScheduleLima,
        },
      );
      setPostizServerResult(response);
    } catch (e) {
      setPostizApiError((e as Error).message);
    } finally {
      setPostizBusy(false);
    }
  }

  async function copyCurlPreview() {
    if (!activePostizResult?.curlPreview) return;
    try {
      await navigator.clipboard.writeText(activePostizResult.curlPreview);
      setCurlCopied(true);
      setTimeout(() => setCurlCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in headless contexts.
    }
  }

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
      void runDryRunProbe();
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
      void runDryRunProbe();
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

  const [selectedAccounts, setSelectedAccounts] = useState<Record<string, string>>({});

  const needsSignIn = [catalog.error, probeError, routingError].includes(SIGN_IN_REQUIRED);
  return (
    <div className="op op-page">
      {needsSignIn && <LocalSignIn />}
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Distribución</span>
          <h1>Conectores y cobertura</h1>
          <p>Revisa las credenciales y elige la ruta de cada canal sin publicar.</p>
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

      <section
        className="op-card op-health op-readiness-panel"
        data-health-readiness="true"
      >
        <div className="op-between op-readiness-head">
          <div className="op-row">
            <ShieldCheck size={18} />
            <strong>Estado de cuentas y credenciales</strong>
            <span className="op-probe-gate" data-live-gate="dry-run">
              Solo simulación
            </span>
          </div>
          <button
            type="button"
            className="op-primary"
            data-run-probe="true"
            disabled={probeBusy}
            onClick={() => void runDryRunProbe()}
          >
            <RefreshCw size={14} className={probeBusy ? 'op-spin' : ''} />
            {probeBusy ? 'Comprobando…' : 'Comprobar conexiones'}
          </button>
        </div>

        <div className="op-row op-readiness-pills">
          {probeReport ? (
            <>
              <span
                className="op-probe-pill ready-dry-run"
                data-probe-summary="ready-dry-run"
              >
                {probeReport.summary['ready-dry-run']} · listos para simular
              </span>
              <span
                className="op-probe-pill configured-gated"
                data-probe-summary="configured-gated"
              >
                {probeReport.summary['configured-gated']} · con envío bloqueado
              </span>
              <span
                className="op-probe-pill env-missing"
                data-probe-summary="env-missing"
              >
                {probeReport.summary['env-missing']} · sin configurar
              </span>
            </>
          ) : (
            <small>Comprobando conexiones en modo de solo lectura…</small>
          )}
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

        {probeReport && (
          <div className="op-readiness-grid" data-readiness-spotlight="true">
            {primaryProviders.map(({ name, id }) => {
              const accounts = Object.values(probeMap).filter(
                (entry) => entry.connectorId === id || entry.connectorId.startsWith(id + '_'),
              );
              const item =
                accounts.find((entry) => entry.connectorId === selectedAccounts[id]) ??
                accounts[0];
              if (!item) return null;
              return (
                <div
                  key={id}
                  className="op-readiness-card"
                  data-readiness-card={item.connectorId}
                >
                  <div className="op-between">
                    <strong className="op-readiness-title">
                      <Activity size={14} />
                      {name}
                    </strong>
                    <span
                      className={'op-probe-pill ' + item.status}
                      data-probe-status={item.status}
                    >
                      {probeLabels[item.status]}
                    </span>
                  </div>
                  {accounts.length > 1 && (
                    <select
                      aria-label={`Conector de ${name}`}
                      value={item.connectorId}
                      onChange={(event) => setSelectedAccounts({
                        ...selectedAccounts,
                        [id]: event.target.value,
                      })}
                    >
                      {accounts.map(({ connectorId }) => (
                        <option key={connectorId} value={connectorId}>
                          {provider(connectorId)}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="op-row op-readiness-meta">
                    <span className="op-probe-gate" data-live-gate={item.liveGate}>
                      Solo simulación
                    </span>
                    <small data-fallback-route="true">
                      Respaldo:{' '}
                      {item.fallbackRoute.primaryAlternative
                        ? provider(item.fallbackRoute.primaryAlternative)
                        : 'Simulación manual'}
                    </small>
                  </div>
                  <div className="op-env-pill-row" data-missing-env="true">
                    {item.missingEnvVars.length > 0 ? (
                      item.missingEnvVars.map((envName) => (
                        <code key={envName} className="op-env-pill missing">
                          {envName}
                        </code>
                      ))
                    ) : (
                      <span className="op-env-pill ok">
                        Variables completas
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {probeNotice && (
          <output className="op-notice" data-probe-notice="true">
            {probeNotice}
          </output>
        )}
        {!needsSignIn && probeError && <p role="alert">{probeError}</p>}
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
                    <span className={'op-tag ' + (index === 0 ? 'route' : '')}>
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
        {!needsSignIn && routingError && <p role="alert">{routingError}</p>}
      </section>

      <details className="op-disclosure">
        <summary>
          <strong>Compatibilidad Postiz (avanzado · solo borrador AGPL aislado)</strong>
        </summary>
        <section
          className="op-card op-postiz-inspector"
          data-postiz-inspector="true"
        >
          <div className="op-between">
            <div>
              <h2>
                <FileCode2 size={17} />
                Vista previa local de la solicitud a Postiz
              </h2>
              <p>
                Compila y valida localmente el borrador de{' '}
                <code>/api/public/v1/posts</code> para cualquiera de las{' '}
                {postizIntegrations.length} variantes de Postiz, convierte
                horarios de America/Lima a ISO UTC y genera un comando curl seguro
                sin enviar peticiones HTTP POST.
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
              Frontera AGPL limpia: Open Publisher solo implementa el contrato
              público de la API REST de Postiz (lectura GET{' '}
              <code>/api/public/v1/integrations</code> y compilador local de
              borradores). Nunca copia código fuente AGPL, nunca envía HTTP POST y
              siempre usa el placeholder <code>&lt;POSTIZ_API_KEY&gt;</code>.
            </small>
          </div>

          <div className="op-postiz-grid">
            <div className="op-postiz-controls">
              <label>
                Integración Postiz ({postizIntegrations.length})
                <select
                  aria-label="Integración Postiz"
                  value={postizVariantId}
                  onChange={(e) => {
                    setPostizVariantId(e.target.value);
                    setPostizServerResult(null);
                  }}
                >
                  {postizIntegrations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.id} ({channel(item.channelId)})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                ID de cuenta Postiz (integrationId)
                <input
                  aria-label="ID de cuenta Postiz"
                  value={postizAccountId}
                  onChange={(e) => {
                    setPostizAccountId(e.target.value);
                    setPostizServerResult(null);
                  }}
                  maxLength={120}
                />
              </label>
              <label>
                Horario America/Lima (UTC-5)
                <input
                  type="datetime-local"
                  aria-label="Horario America/Lima Postiz"
                  value={postizScheduleLima}
                  onChange={(e) => {
                    setPostizScheduleLima(e.target.value);
                    setPostizServerResult(null);
                  }}
                />
              </label>
              <label>
                Media de prueba (validación local)
                <select
                  aria-label="Media de prueba Postiz"
                  value={postizMediaPreset}
                  onChange={(e) => {
                    setPostizMediaPreset(
                      e.target.value as 'none' | 'photo' | 'video',
                    );
                    setPostizServerResult(null);
                  }}
                >
                  <option value="none">Sin adjuntos (solo texto)</option>
                  <option value="photo">Foto de ejemplo (image/jpeg)</option>
                  <option value="video">Vídeo de ejemplo (video/mp4)</option>
                </select>
              </label>
              <label>
                Título de prueba
                <input
                  aria-label="Título para inspector Postiz"
                  value={postizTitle}
                  onChange={(e) => {
                    setPostizTitle(e.target.value);
                    setPostizServerResult(null);
                  }}
                  maxLength={140}
                />
              </label>
              <label>
                Texto de prueba
                <textarea
                  aria-label="Texto para inspector Postiz"
                  rows={3}
                  value={postizText}
                  onChange={(e) => {
                    setPostizText(e.target.value);
                    setPostizServerResult(null);
                  }}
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
                    onChange={(e) => {
                      setPostizExtra(e.target.value);
                      setPostizServerResult(null);
                    }}
                    maxLength={200}
                  />
                </label>
              )}
              <button
                type="button"
                className="op-primary"
                data-postiz-compile="true"
                disabled={postizBusy}
                onClick={() => void compilePostizViaApi()}
              >
                <Terminal size={14} />
                {postizBusy
                  ? 'Validando en servidor…'
                  : 'Compile & Validate via API'}
              </button>
              {postizApiError && <p role="alert">{postizApiError}</p>}
            </div>

            <div className="op-postiz-output">
              <div className="op-row op-between">
                <strong>
                  Solicitud preparada{' '}
                  {postizServerResult ? '(API /api/v1/postiz/dry-run)' : '(local)'}
                </strong>
                <div className="op-row">
                  <span className="op-tag route">
                    __type:{' '}
                    {activePostizResult?.postizType ??
                      (selectedPostizIntegration.id === 'wrapcast'
                        ? 'warpcast'
                        : selectedPostizIntegration.id)}
                  </span>
                  {activePostizResult && (
                    <span
                      className="op-tag read_only"
                      data-postiz-utc={activePostizResult.schedule.utcIso}
                    >
                      <Clock3 size={12} />
                      UTC: {activePostizResult.schedule.utcIso}
                    </span>
                  )}
                  {activePostizResult &&
                  activePostizResult.validation.issues.length === 0 ? (
                    <span className="op-tag approved_once">
                      Sin incidencias locales
                    </span>
                  ) : (
                    activePostizResult?.validation.issues.map((issue) => (
                      <span key={issue} className="op-tag pending">
                        {issue}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <pre data-postiz-payload="true">
                {activePostizResult
                  ? JSON.stringify(activePostizResult.payload, null, 2)
                  : '{}'}
              </pre>

              <div className="op-row op-between op-curl-head">
                <strong>
                  Vista previa de curl (<code>&lt;POSTIZ_API_KEY&gt;</code>{' '}
                  de ejemplo · sin enviar la solicitud POST)
                </strong>
                <button
                  type="button"
                  className="op-safety-copy-btn"
                  onClick={() => void copyCurlPreview()}
                >
                  {curlCopied ? <Check size={13} /> : <Copy size={13} />}
                  {curlCopied ? 'Copiado' : 'Copiar curl'}
                </button>
              </div>
              <pre data-postiz-curl="true" className="op-postiz-curl">
                {activePostizResult?.curlPreview ?? ''}
              </pre>
            </div>
          </div>
        </section>
      </details>

      {!needsSignIn && catalog.error && <p role="alert">{catalog.error}</p>}
      {view === 'Conectores' ? (
        layers.map(([title, ...keys]) => (
          <section key={title} className="op-group">
            <h2>{title}</h2>
            <div className="op-providers">
              {catalog.data
                .filter((c) => keys.includes(c.layer))
                .map((c) => {
                  const probe = probeMap[c.id];
                  const fallbackList = probe?.fallbackRoute.alternatives ?? [];
                  return (
                    <article
                      className="op-card op-connector-card"
                      key={c.id}
                      data-connector-card={c.id}
                    >
                      <div className="op-between">
                        <div className="op-row">
                          <Plug size={17} />
                          <h3>{provider(c.id)}</h3>
                        </div>
                        <button
                          type="button"
                          className="op-probe-mini-btn"
                          aria-label={`Comprobar ${provider(c.id)}`}
                          disabled={probingId === c.id || probeBusy}
                          onClick={() => void runDryRunProbe(c.id)}
                        >
                          <RefreshCw
                            size={12}
                            className={probingId === c.id ? 'op-spin' : ''}
                          />
                          Comprobar
                        </button>
                      </div>
                      <div className="op-row">
                        {probe && (
                          <span
                            className={'op-probe-pill ' + probe.status}
                            data-probe-status={probe.status}
                          >
                            {probeLabels[probe.status]}
                          </span>
                        )}
                        <span className="op-probe-gate" data-live-gate="dry-run">
                          Solo simulación
                        </span>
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

                      {probe && (
                        <div className="op-connector-readiness">
                          <div className="op-env-pill-row" data-missing-env="true">
                            {probe.missingEnvVars.length > 0 ? (
                              probe.missingEnvVars.map((envKey) => (
                                <code
                                  key={envKey}
                                  className="op-env-pill missing"
                                >
                                  {envKey}
                                </code>
                              ))
                            ) : (
                              <span className="op-env-pill ok">
                                Variables completas
                              </span>
                            )}
                          </div>
                          <small data-fallback-route="true">
                            <strong>Respaldo:</strong>{' '}
                            {fallbackList.length > 0
                              ? fallbackList
                                  .slice(0, 3)
                                  .map((alt) => provider(alt))
                                  .join(' · ')
                              : 'Solo simulación manual'}
                          </small>
                          {probe.postizDiscovery && (
                            <small className="op-postiz-probe-note">
                              <strong>Consulta GET de Postiz:</strong>{' '}
                              {probe.postizDiscovery.performed
                                ? probe.postizDiscovery.reachable
                                  ? `OK (${probe.postizDiscovery.accountCount} integraciones)`
                                  : `HTTP ${probe.postizDiscovery.statusCode ?? 502}`
                                : 'Requiere POSTIZ_API_KEY y POSTIZ_BASE_URL'}
                            </small>
                          )}
                        </div>
                      )}

                      <details>
                        <summary>
                          <ShieldCheck size={15} />
                          {healthLabels[
                            health?.items.find((i) => i.id === c.id)?.status ??
                              ''
                          ] ??
                            (c.configured
                              ? 'Configuración presente'
                              : 'Falta configuración')}
                        </summary>
                        <small>
                          {c.gateReasons
                            .map((r) => reasons[r] ?? r)
                            .join(' · ')}
                          . La presencia de variables no confirma una conexión.
                        </small>
                        {probe && (
                          <div className="op-rate-guidance">
                            <small>
                              <strong>Límite de solicitudes:</strong>{' '}
                              {probe.rateLimitGuidance.limitSummary}
                            </small>
                            <small>
                              <strong>Reintentos ({probe.rateLimitGuidance.backoffStrategy}, máximo {probe.rateLimitGuidance.maxRetries}):</strong>{' '}
                              {probe.rateLimitGuidance.retryPolicy}
                            </small>
                          </div>
                        )}
                        <code>{c.configKeys.join('\n')}</code>
                      </details>
                    </article>
                  );
                })}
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
    </div>
  );
}
