'use client';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileJson,
  Layers3,
  Plug,
  RefreshCw,
  ShieldCheck,
  Target,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AnalyticsRange,
  PublisherAnalyticsReport,
} from '../../lib/analytics-core';
import {
  Badge,
  Logo,
  channel,
  provider,
  request,
} from '../../components/dispatch-ui';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from '../../components/empty-state-card';

const RANGE_OPTIONS: readonly { value: AnalyticsRange; label: string }[] = [
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: 'all', label: 'Todo' },
];

const LAYER_LABELS: Record<string, string> = {
  social: 'Social',
  products: 'Productos',
  events: 'Eventos',
  music_podcast: 'Música y podcast',
  video: 'Video',
  community: 'Comunidad',
};

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--op-surface)',
  border: '1px solid var(--op-strong)',
  borderRadius: '10px',
  color: 'var(--op-ink)',
  fontSize: '12px',
};

function shortLimaDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

function pct(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function triggerDownload(content: BlobPart, fileName: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [refreshTick, setRefreshTick] = useState(0);
  const requestKey = `${range}::${refreshTick}`;
  const [state, setState] = useState<{
    key: string;
    report: PublisherAnalyticsReport | null;
    error: string;
  }>({ key: '', report: null, error: '' });
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);

  useEffect(() => {
    let active = true;
    request<PublisherAnalyticsReport>(
      `analytics?range=${encodeURIComponent(range)}&format=json`,
    )
      .then((data) => {
        if (active) {
          setState({ key: requestKey, report: data, error: '' });
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setState((prev) => ({
            key: requestKey,
            report: prev.report,
            error:
              err instanceof Error
                ? err.message
                : 'No se pudo cargar la analítica local.',
          }));
        }
      });
    return () => {
      active = false;
    };
  }, [range, requestKey]);

  useEffect(() => {
    const onDemoChanged = () => setRefreshTick((n) => n + 1);
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, []);

  const loading = state.key !== requestKey;
  const report = state.report;
  const error = exportError || (state.key === requestKey ? state.error : '');

  async function handleExportJson() {
    if (exporting) return;
    setExporting('json');
    setExportError('');
    try {
      const payload =
        report ??
        (await request<PublisherAnalyticsReport>(
          `analytics?range=${encodeURIComponent(range)}&format=json`,
        ));
      triggerDownload(
        JSON.stringify(payload, null, 2),
        `open-publisher-analytics-${range}.json`,
        'application/json;charset=utf-8',
      );
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'No se pudo exportar el reporte JSON.',
      );
    } finally {
      setExporting(null);
    }
  }

  async function handleExportCsv() {
    if (exporting) return;
    setExporting('csv');
    setExportError('');
    try {
      const res = await fetch(
        `/api/v1/analytics?range=${encodeURIComponent(range)}&format=csv`,
        { cache: 'no-store' },
      );
      if (!res.ok) {
        throw new Error('No se pudo generar el archivo CSV.');
      }
      const csvText = await res.text();
      triggerDownload(
        csvText,
        'open-publisher-analytics.csv',
        'text/csv;charset=utf-8',
      );
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'No se pudo exportar el reporte CSV.',
      );
    } finally {
      setExporting(null);
    }
  }

  const dailyChartData = (report?.dailySeries ?? []).map((point) => ({
    ...point,
    label: shortLimaDate(point.date),
  }));

  const channelChartData = (report?.byChannel ?? [])
    .slice(0, 10)
    .map((row) => ({
      ...row,
      label: channel(row.channel),
    }));

  const connectorChartData = (report?.byConnector ?? [])
    .slice(0, 10)
    .map((row) => ({
      ...row,
      label: provider(row.connector),
    }));

  const mediaTotal = report
    ? report.preflight.mediaReady +
      report.preflight.mediaWarnings +
      report.preflight.mediaBlocked
    : 0;
  const captionTotal = report
    ? report.preflight.captionValid +
      report.preflight.captionWarnings +
      report.preflight.captionBlocked
    : 0;

  const needsSignIn = error === SIGN_IN_REQUIRED;
  return (
    <div className="op op-page" data-analytics-range={range}>
      {needsSignIn && <LocalSignIn />}
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Telemetría local</span>
          <h1>Analítica de orquestación</h1>
          <p>
            Resumen local de simulaciones, preparación por canal, uso de
            conectores, embudo A3 y preflight en horario America/Lima (UTC-5).
          </p>
        </div>

        <div className="op-analytics-toolbar">
          <div className="op-row">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={range === opt.value}
                onClick={() => setRange(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => setRefreshTick((n) => n + 1)}
            aria-label="Actualizar analítica"
          >
            <RefreshCw size={14} />
            Actualizar
          </button>
          <button
            type="button"
            disabled={loading || exporting !== null}
            onClick={() => void handleExportJson()}
          >
            <FileJson size={14} />
            Exportar JSON
          </button>
          <button
            type="button"
            disabled={loading || exporting !== null}
            onClick={() => void handleExportCsv()}
          >
            <Download size={14} />
            Exportar CSV
          </button>
        </div>
      </div>

      <section className="op-analytics-banner" aria-label="Aviso de modo Dry-Run">
        <ShieldCheck size={18} />
        <div>
          <strong>Solo telemetría local · Dry-Run activo</strong>
          <p>
            Todas las cifras provienen de tus tablas locales D1 (simulaciones,
            ítems, aprobaciones A3, borradores, presets y reglas de
            enrutamiento). No existen métricas externas de redes sociales ni
            publicaciones reales.
          </p>
        </div>
      </section>

      {!needsSignIn && error && <p role="alert">{error}</p>}

      {loading && !report ? (
        <section className="op-card op-empty">
          Cargando telemetría local de orquestación…
        </section>
      ) : report ? (
        <>
          <dl className="op-analytics-kpi" aria-label="Indicadores principales">
            <div className="op-card">
              <dt>
                <Layers3 size={14} />
                Simulaciones
              </dt>
              <dd>{report.summary.totalRuns}</dd>
              <small>
                {report.summary.draftCount} borradores ·{' '}
                {report.summary.presetCount} presets guardados
              </small>
            </div>
            <div className="op-card">
              <dt>
                <Activity size={14} />
                Ítems
              </dt>
              <dd>{report.summary.totalItems}</dd>
              <small>
                {report.summary.readyItems} listos ·{' '}
                {report.summary.blockedItems} bloqueados ·{' '}
                {report.summary.scheduledItems} programados
              </small>
            </div>
            <div className="op-card">
              <dt>
                <Target size={14} />
                Destinos únicos
              </dt>
              <dd>{report.summary.uniqueTargets}</dd>
              <small>
                {report.summary.customRoutingRules}{' '}
                {report.summary.customRoutingRules === 1
                  ? 'regla personalizada'
                  : 'reglas personalizadas'}
              </small>
            </div>
            <div className="op-card">
              <dt>
                <AlertTriangle size={14} />
                Duplicados evitados
              </dt>
              <dd>{report.summary.dedupWarnings}</dd>
              <small>Alertas de colisión activa en cola</small>
            </div>
            <div className="op-card">
              <dt>
                <ClipboardCheck size={14} />
                Aprobaciones A3
              </dt>
              <dd>
                {report.a3Funnel.approved}/{report.a3Funnel.total}
              </dd>
              <small>
                {report.a3Funnel.pending} pendientes ·{' '}
                {report.a3Funnel.expired} vencidas
              </small>
            </div>
            <div className="op-card">
              <dt>
                <Plug size={14} />
                Cobertura
              </dt>
              <dd>
                {report.coverage.configuredConnectors}/
                {report.coverage.totalConnectors}
              </dd>
              <small>
                {report.coverage.totalDestinations} destinos en catálogo
              </small>
            </div>
          </dl>

          {report.summary.totalRuns === 0 ? (
            <EmptyStateCard
              testId="analytics"
              icon={<BarChart3 size={22} />}
              title="No local telemetry in this range"
              description="Load a local 6-channel dry-run demo campaign to populate channel readiness charts, America/Lima daily series, preflight scorecards, and A3 funnel metrics."
              onSeeded={() => setRefreshTick((n) => n + 1)}
            />
          ) : (
            <>
              <section className="op-card op-analytics-card op-analytics-card-full">
                <div className="op-analytics-card-head">
                  <div>
                    <h2>Volumen diario de orquestación</h2>
                    <p>
                      Corridas e ítems agrupados por fecha calendario en{' '}
                      {report.timezone} (UTC-5).
                    </p>
                  </div>
                  <span className="op-tag queued">{report.timezone}</span>
                </div>
                <div className="op-chart-box" data-analytics-chart="daily">
                  <ResponsiveContainer width="100%" height={260} minWidth={0}>
                    <AreaChart
                      data={dailyChartData}
                      margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--op-line)" />
                      <XAxis
                        dataKey="label"
                        stroke="var(--op-muted)"
                        tick={{ fill: 'var(--op-quiet)', fontSize: 11 }}
                      />
                      <YAxis
                        allowDecimals={false}
                        stroke="var(--op-muted)"
                        tick={{ fill: 'var(--op-quiet)', fontSize: 11 }}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Area
                        type="monotone"
                        dataKey="runs"
                        name="Simulaciones"
                        stroke="var(--op-blue)"
                        fill="var(--op-blue)"
                        fillOpacity={0.22}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="ready"
                        name="Ítems listos"
                        stroke="var(--op-success)"
                        fill="var(--op-success)"
                        fillOpacity={0.2}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="blocked"
                        name="Ítems bloqueados"
                        stroke="var(--op-amber)"
                        fill="var(--op-amber)"
                        fillOpacity={0.18}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <div className="op-analytics-grid">
                <section className="op-card op-analytics-card">
                  <div className="op-analytics-card-head">
                    <div>
                      <h2>Preparación por canal</h2>
                      <p>
                        Principales canales ordenados por volumen de ítems
                        (listos vs. bloqueados).
                      </p>
                    </div>
                    <span className="op-tag">
                      {report.byChannel.length}{' '}
                      {report.byChannel.length === 1 ? 'canal' : 'canales'}
                    </span>
                  </div>
                  <div className="op-chart-box" data-analytics-chart="channels">
                    <ResponsiveContainer width="100%" height={260} minWidth={0}>
                      <BarChart
                        data={channelChartData}
                        margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--op-line)" />
                        <XAxis
                          dataKey="label"
                          stroke="var(--op-muted)"
                          tick={{ fill: 'var(--op-quiet)', fontSize: 11 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          stroke="var(--op-muted)"
                          tick={{ fill: 'var(--op-quiet)', fontSize: 11 }}
                        />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar
                          dataKey="ready"
                          name="Listos"
                          stackId="readiness"
                          fill="var(--op-success)"
                          radius={[0, 0, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="blocked"
                          name="Bloqueados"
                          stackId="readiness"
                          fill="var(--op-amber)"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="op-analytics-table-wrap">
                    <table className="op-analytics-table">
                      <thead>
                        <tr>
                          <th>Canal</th>
                          <th className="num">Total</th>
                          <th className="num">Listos</th>
                          <th className="num">Bloq.</th>
                          <th className="num">Prog.</th>
                          <th className="num">Dup.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.byChannel.map((row) => (
                          <tr key={row.channel}>
                            <td>
                              <div className="op-row">
                                <Logo id={row.channel} />
                                <span>{channel(row.channel)}</span>
                              </div>
                            </td>
                            <td className="num">{row.total}</td>
                            <td className="num">{row.ready}</td>
                            <td className="num">{row.blocked}</td>
                            <td className="num">{row.scheduled}</td>
                            <td className="num">{row.dedupWarnings}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="op-card op-analytics-card">
                  <div className="op-analytics-card-head">
                    <div>
                      <h2>Distribución de conectores y respaldo</h2>
                      <p>
                        Uso real por conector en simulaciones y cuántas veces se
                        activó una ruta de respaldo.
                      </p>
                    </div>
                    <span className="op-tag">
                      {report.byConnector.length} activos
                    </span>
                  </div>
                  <div
                    className="op-chart-box"
                    data-analytics-chart="connectors"
                  >
                    <ResponsiveContainer width="100%" height={260} minWidth={0}>
                      <BarChart
                        data={connectorChartData}
                        margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--op-line)" />
                        <XAxis
                          dataKey="label"
                          stroke="var(--op-muted)"
                          tick={{ fill: 'var(--op-quiet)', fontSize: 11 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          stroke="var(--op-muted)"
                          tick={{ fill: 'var(--op-quiet)', fontSize: 11 }}
                        />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar
                          dataKey="total"
                          name="Total ítems"
                          fill="var(--op-blue)"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="fallbackUsed"
                          name="Respaldo usado"
                          fill="var(--op-quiet)"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="op-analytics-table-wrap">
                    <table className="op-analytics-table">
                      <thead>
                        <tr>
                          <th>Conector</th>
                          <th className="num">Ítems</th>
                          <th className="num">Respaldo</th>
                          <th>Variables</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.byConnector.map((row) => (
                          <tr key={row.connector}>
                            <td>{provider(row.connector)}</td>
                            <td className="num">{row.total}</td>
                            <td className="num">{row.fallbackUsed}</td>
                            <td>
                              <span
                                className={
                                  'op-tag ' +
                                  (row.configured
                                    ? 'dry_run_ready'
                                    : 'missing_config')
                                }
                              >
                                {row.configured
                                  ? 'Configurado'
                                  : 'Sin variables'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </>
          )}

          <div className="op-analytics-grid">
            <section className="op-card op-analytics-card">
              <div className="op-analytics-card-head">
                <div>
                  <h2>
                    <ClipboardCheck size={17} />
                    Embudo de aprobaciones A3
                  </h2>
                  <p>
                    Decisiones humanas de un solo uso registradas localmente en
                    el espacio de trabajo.
                  </p>
                </div>
                <span className="op-tag">Total · {report.a3Funnel.total}</span>
              </div>
              <div className="op-funnel-list">
                {[
                  {
                    key: 'pending',
                    label: 'Pendientes',
                    value: report.a3Funnel.pending,
                    tone: 'warn',
                  },
                  {
                    key: 'approved',
                    label: 'Aprobadas / consumidas',
                    value: report.a3Funnel.approved,
                    tone: 'ready',
                  },
                  {
                    key: 'rejected',
                    label: 'Revocadas / rechazadas',
                    value: report.a3Funnel.rejected,
                    tone: 'blocked',
                  },
                  {
                    key: 'expired',
                    label: 'Vencidas',
                    value: report.a3Funnel.expired,
                    tone: 'muted',
                  },
                ].map((stage) => {
                  const share = pct(stage.value, report.a3Funnel.total);
                  return (
                    <div className="op-funnel-row" key={stage.key}>
                      <div className="op-funnel-meta">
                        <span>{stage.label}</span>
                        <strong>
                          {stage.value} ({share}%)
                        </strong>
                      </div>
                      <div className="op-bar-track">
                        <span
                          className={'op-bar-seg ' + stage.tone}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="op-row">
                <Link href="/reviews" className="op-button">
                  Abrir Revisiones y A3
                </Link>
              </div>
            </section>

            <section className="op-card op-analytics-card">
              <div className="op-analytics-card-head">
                <div>
                  <h2>
                    <CheckCircle2 size={17} />
                    Scorecard de preflight (Media y Copy)
                  </h2>
                  <p>
                    Resultados de validación local guardados en el diagnóstico
                    de cada ítem.
                  </p>
                </div>
              </div>

              <div className="op-score-block">
                <div className="op-funnel-meta">
                  <strong>Preflight de archivos (Media)</strong>
                  <span>{mediaTotal} evaluados</span>
                </div>
                <div className="op-bar-track">
                  <span
                    className="op-bar-seg ready"
                    style={{
                      width: `${pct(report.preflight.mediaReady, mediaTotal)}%`,
                    }}
                  />
                  <span
                    className="op-bar-seg warn"
                    style={{
                      width: `${pct(report.preflight.mediaWarnings, mediaTotal)}%`,
                    }}
                  />
                  <span
                    className="op-bar-seg blocked"
                    style={{
                      width: `${pct(report.preflight.mediaBlocked, mediaTotal)}%`,
                    }}
                  />
                </div>
                <div className="op-score-legend">
                  <span>Listos: {report.preflight.mediaReady}</span>
                  <span>Advertencias: {report.preflight.mediaWarnings}</span>
                  <span>Bloqueados: {report.preflight.mediaBlocked}</span>
                </div>
              </div>

              <div className="op-score-block">
                <div className="op-funnel-meta">
                  <strong>Validación de texto (Copy)</strong>
                  <span>{captionTotal} evaluados</span>
                </div>
                <div className="op-bar-track">
                  <span
                    className="op-bar-seg ready"
                    style={{
                      width: `${pct(report.preflight.captionValid, captionTotal)}%`,
                    }}
                  />
                  <span
                    className="op-bar-seg warn"
                    style={{
                      width: `${pct(report.preflight.captionWarnings, captionTotal)}%`,
                    }}
                  />
                  <span
                    className="op-bar-seg blocked"
                    style={{
                      width: `${pct(report.preflight.captionBlocked, captionTotal)}%`,
                    }}
                  />
                </div>
                <div className="op-score-legend">
                  <span>Válidos: {report.preflight.captionValid}</span>
                  <span>Advertencias: {report.preflight.captionWarnings}</span>
                  <span>Bloqueados: {report.preflight.captionBlocked}</span>
                </div>
              </div>

              {report.byStatus.length > 0 && (
                <div className="op-row">
                  <small>Estados de ítems:</small>
                  {report.byStatus.map((row) => (
                    <Badge
                      key={row.status}
                      value={row.status}
                      prefix={`${row.count} · `}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="op-card op-analytics-card">
            <div className="op-analytics-card-head">
              <div>
                <h2>Cobertura del catálogo por capa</h2>
                <p>
                  {report.coverage.configuredConnectors} de{' '}
                  {report.coverage.totalConnectors} conectores con variables
                  locales y {report.coverage.totalDestinations} destinos
                  mapeados.
                </p>
              </div>
              <Link href="/connectors" className="op-button">
                Ver conectores
              </Link>
            </div>
            <div className="op-layer-grid">
              {report.coverage.layers.map((layer) => (
                <div className="op-layer-tile" key={layer.layer}>
                  <strong>{LAYER_LABELS[layer.layer] ?? layer.layer}</strong>
                  <small>
                    {layer.connectors}{' '}
                    {layer.connectors === 1 ? 'conector' : 'conectores'} ·{' '}
                    {layer.destinations}{' '}
                    {layer.destinations === 1 ? 'destino' : 'destinos'}
                  </small>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
