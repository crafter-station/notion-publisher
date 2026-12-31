'use client';
import { abortWithReason, isAbortError } from '../../lib/abort';
import { useTranslations } from '../../lib/i18n';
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
  { value: 'all', label: 'All' },
];

const LAYER_LABELS: Record<string, string> = {
  social: 'Social',
  products: 'Products',
  events: 'Events',
  music_podcast: 'Music and podcasts',
  video: 'Video',
  community: 'Community',
};

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--op-surface)',
  border: '1px solid var(--op-strong)',
  borderRadius: '10px',
  color: 'var(--op-ink)',
  fontSize: '12px',
  boxShadow: 'var(--op-shadow-popover)',
};

const TOOLTIP_LABEL_STYLE = {
  color: 'var(--op-quiet)',
  fontWeight: 600,
  marginBottom: '4px',
};

const TOOLTIP_ITEM_STYLE = { color: 'var(--op-ink)' };
const TOOLTIP_CURSOR = { fill: 'var(--op-hover)', stroke: 'var(--op-strong)' };
const AXIS_LINE_STYLE = { stroke: 'var(--op-line)' };
const AXIS_TICK_STYLE = { fill: 'var(--op-quiet)', fontSize: 11 };
const LEGEND_STYLE = { fontSize: '12px', color: 'var(--op-quiet)' };

const RANGE_LABELS: Record<AnalyticsRange, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  all: 'All time',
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
  const t = useTranslations();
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
    const controller = new AbortController();
    request<PublisherAnalyticsReport>(
      `analytics?range=${encodeURIComponent(range)}&format=json`,
      'GET',
      undefined,
      controller.signal,
    )
      .then((data) => {
        if (active) {
          setState({ key: requestKey, report: data, error: '' });
        }
      })
      .catch((err: unknown) => {
        if (active && !isAbortError(err, controller.signal)) {
          setState((prev) => ({
            key: requestKey,
            report: prev.report,
            error:
              err instanceof Error
                ? err.message
                : 'Could not load local analytics.',
          }));
        }
      });
    return () => {
      active = false;
      abortWithReason(controller, 'Cancelled');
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
          : 'Could not export the JSON report.',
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
        throw new Error('Could not generate the CSV file.');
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
          : 'Could not export the CSV report.',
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
    <div
      className="op op-page op-studio"
      data-analytics-range={range}
      data-analytics-loaded-range={report?.range ?? ''}
    >
      {needsSignIn && <LocalSignIn />}
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Insights</span>
          <div className="op-row">
            <h1>{t('Analytics')}</h1>
            <span className="op-telemetry">
              <ShieldCheck size={14} aria-hidden="true" />
              Local metrics
            </span>
          </div>
        </div>
        <div className="op-analytics-toolbar">
          <fieldset className="op-range" aria-label="Date range">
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
          </fieldset>
          <button
            type="button"
            disabled={loading}
            onClick={() => setRefreshTick((n) => n + 1)}
            aria-label="Refresh analytics"
          >
            <RefreshCw size={14} />
            {t('Refresh')}
          </button>
          <button
            type="button"
            disabled={loading || exporting !== null}
            onClick={() => void handleExportJson()}
          >
            <FileJson size={14} />
            Export JSON
          </button>
          <button
            type="button"
            disabled={loading || exporting !== null}
            onClick={() => void handleExportCsv()}
          >
            <Download size={14} />
            Export CSV
          </button>
        </div>
      </div>

      {!needsSignIn && error && <p role="alert">{error}</p>}

      {loading && !report ? (
        <section className="op-card op-empty">
          Loading local metrics…
        </section>
      ) : report ? (
        <>
          <dl className="op-analytics-kpi" aria-label="Key metrics">
            <div className="op-card">
              <dt>
                <Layers3 size={14} />
                Previews
              </dt>
              <dd>{report.summary.totalRuns}</dd>
              <small>
                {report.summary.draftCount} drafts ·{' '}
                {report.summary.presetCount} presets
              </small>
            </div>
            <div className="op-card">
              <dt>
                <Activity size={14} />
                Items
              </dt>
              <dd>{report.summary.totalItems}</dd>
              <small>
                {report.summary.readyItems} ready ·{' '}
                {report.summary.blockedItems} blocked ·{' '}
                {report.summary.scheduledItems} scheduled
              </small>
            </div>
            <div className="op-card">
              <dt>
                <Target size={14} />
                Unique destinations
              </dt>
              <dd>{report.summary.uniqueTargets}</dd>
              <small>
                {report.summary.customRoutingRules}{' '}
                {report.summary.customRoutingRules === 1
                  ? 'custom rule'
                  : 'custom rules'}
              </small>
            </div>
            <div className="op-card">
              <dt>
                <AlertTriangle size={14} />
                Duplicate warnings
              </dt>
              <dd>{report.summary.dedupWarnings}</dd>
              <small>Active items sharing a draft, channel and account</small>
            </div>
            <div className="op-card">
              <dt>
                <ClipboardCheck size={14} />
                A3 approvals
              </dt>
              <dd>
                {report.a3Funnel.approved}/{report.a3Funnel.total}
              </dd>
              <small>
                {report.a3Funnel.pending} pending ·{' '}
                {report.a3Funnel.expired} expired
              </small>
            </div>
            <div className="op-card">
              <dt>
                <Plug size={14} />
                Coverage
              </dt>
              <dd>
                {report.coverage.configuredConnectors}/
                {report.coverage.totalConnectors}
              </dd>
              <small>
                {report.coverage.totalDestinations} destinations in the catalog
              </small>
            </div>
          </dl>

          {report.summary.totalRuns === 0 ? (
            <EmptyStateCard
              testId="analytics"
              icon={<BarChart3 size={22} />}
              title="No local data for this period"
              description="Load a six-channel sample campaign to see daily volume, validation results and A3 approvals."
              onSeeded={() => setRefreshTick((n) => n + 1)}
            />
          ) : (
            <>
              <section className="op-card op-analytics-card op-analytics-card-full">
                <div className="op-analytics-card-head">
                  <div>
                    <h2>Daily volume</h2>
                    <p>
                      Previews and items per day in{' '}
                      {report.timezone} (UTC-5) · {RANGE_LABELS[report.range]}.
                    </p>
                  </div>
                  <span className="op-tag queued">{report.timezone}</span>
                </div>
                <div className="op-chart-box" data-analytics-chart="daily">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart
                      data={dailyChartData}
                      margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--op-line)" />
                      <XAxis
                        dataKey="label"
                        stroke="var(--op-line)"
                        axisLine={AXIS_LINE_STYLE}
                        tickLine={AXIS_LINE_STYLE}
                        tick={AXIS_TICK_STYLE}
                      />
                      <YAxis
                        allowDecimals={false}
                        stroke="var(--op-line)"
                        axisLine={AXIS_LINE_STYLE}
                        tickLine={AXIS_LINE_STYLE}
                        tick={AXIS_TICK_STYLE}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={TOOLTIP_LABEL_STYLE}
                        itemStyle={TOOLTIP_ITEM_STYLE}
                        cursor={TOOLTIP_CURSOR}
                      />
                      <Legend wrapperStyle={LEGEND_STYLE} />
                      <Area
                        type="monotone"
                        dataKey="runs"
                        name="Previews"
                        stroke="var(--op-blue)"
                        fill="var(--op-blue)"
                        fillOpacity={0.22}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="ready"
                        name="Ready items"
                        stroke="var(--op-success)"
                        fill="var(--op-success)"
                        fillOpacity={0.2}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="blocked"
                        name="Blocked items"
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
                      <h2>Readiness by channel</h2>
                      <p>
                        Top channels by item volume, split into ready and blocked items.
                      </p>
                    </div>
                    <span className="op-tag">
                      {report.byChannel.length}{' '}
                      {report.byChannel.length === 1 ? 'channel' : 'channels'}
                    </span>
                  </div>
                  <div className="op-chart-box" data-analytics-chart="channels">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={channelChartData}
                        margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--op-line)" />
                        <XAxis
                          dataKey="label"
                          stroke="var(--op-line)"
                          axisLine={AXIS_LINE_STYLE}
                          tickLine={AXIS_LINE_STYLE}
                          tick={AXIS_TICK_STYLE}
                        />
                        <YAxis
                          allowDecimals={false}
                          stroke="var(--op-line)"
                          axisLine={AXIS_LINE_STYLE}
                          tickLine={AXIS_LINE_STYLE}
                          tick={AXIS_TICK_STYLE}
                        />
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          labelStyle={TOOLTIP_LABEL_STYLE}
                          itemStyle={TOOLTIP_ITEM_STYLE}
                          cursor={TOOLTIP_CURSOR}
                        />
                        <Legend wrapperStyle={LEGEND_STYLE} />
                        <Bar
                          dataKey="ready"
                          name="Ready"
                          stackId="readiness"
                          fill="var(--op-success)"
                          radius={[0, 0, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="blocked"
                          name="Blocked"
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
                          <th>Channel</th>
                          <th className="num">Total</th>
                          <th className="num">Ready</th>
                          <th className="num">Blocked</th>
                          <th className="num">Sched.</th>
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
                      <h2>Connector and fallback usage</h2>
                      <p>
                        How often previews use each connector and its fallback routes.
                      </p>
                    </div>
                    <span className="op-tag">
                      {report.byConnector.length} active
                    </span>
                  </div>
                  <div
                    className="op-chart-box"
                    data-analytics-chart="connectors"
                  >
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={connectorChartData}
                        margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--op-line)" />
                        <XAxis
                          dataKey="label"
                          stroke="var(--op-line)"
                          axisLine={AXIS_LINE_STYLE}
                          tickLine={AXIS_LINE_STYLE}
                          tick={AXIS_TICK_STYLE}
                        />
                        <YAxis
                          allowDecimals={false}
                          stroke="var(--op-line)"
                          axisLine={AXIS_LINE_STYLE}
                          tickLine={AXIS_LINE_STYLE}
                          tick={AXIS_TICK_STYLE}
                        />
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          labelStyle={TOOLTIP_LABEL_STYLE}
                          itemStyle={TOOLTIP_ITEM_STYLE}
                          cursor={TOOLTIP_CURSOR}
                        />
                        <Legend wrapperStyle={LEGEND_STYLE} />
                        <Bar
                          dataKey="total"
                          name="Total items"
                          fill="var(--op-blue)"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={false}
                        />
                        <Bar
                          dataKey="fallbackUsed"
                          name="Fallback used"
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
                          <th>Connector</th>
                          <th className="num">Items</th>
                          <th className="num">Fallback</th>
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
                                  ? 'Configured'
                                  : 'Missing variables'}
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
                    A3 approval funnel
                  </h2>
                  <p>
                    One-time human decisions recorded in this workspace.
                  </p>
                </div>
                <span className="op-tag">Total · {report.a3Funnel.total}</span>
              </div>
              <div className="op-funnel-list">
                {[
                  {
                    key: 'pending',
                    label: 'Pending',
                    value: report.a3Funnel.pending,
                    tone: 'warn',
                  },
                  {
                    key: 'approved',
                    label: 'Approved / used',
                    value: report.a3Funnel.approved,
                    tone: 'ready',
                  },
                  {
                    key: 'rejected',
                    label: 'Revoked / rejected',
                    value: report.a3Funnel.rejected,
                    tone: 'blocked',
                  },
                  {
                    key: 'expired',
                    label: 'Expired',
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
                  Open Reviews
                </Link>
              </div>
            </section>

            <section className="op-card op-analytics-card">
              <div className="op-analytics-card-head">
                <div>
                  <h2>
                    <CheckCircle2 size={17} />
                    File and copy validation
                  </h2>
                  <p>
                    Local validation results from each item’s diagnostics.
                  </p>
                </div>
              </div>

              <div className="op-score-block">
                <div className="op-funnel-meta">
                  <strong>File checks</strong>
                  <span>{mediaTotal} checked</span>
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
                  <span>Ready: {report.preflight.mediaReady}</span>
                  <span>Warnings: {report.preflight.mediaWarnings}</span>
                  <span>Blocked: {report.preflight.mediaBlocked}</span>
                </div>
              </div>

              <div className="op-score-block">
                <div className="op-funnel-meta">
                  <strong>Copy checks</strong>
                  <span>{captionTotal} checked</span>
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
                  <span>Valid: {report.preflight.captionValid}</span>
                  <span>Warnings: {report.preflight.captionWarnings}</span>
                  <span>Blocked: {report.preflight.captionBlocked}</span>
                </div>
              </div>

              {report.byStatus.length > 0 && (
                <div className="op-row">
                  <small>Item statuses:</small>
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
                <h2>Catalog coverage by layer</h2>
                <p>
                  {report.coverage.configuredConnectors} of{' '}
                  {report.coverage.totalConnectors} connectors configured locally and {report.coverage.totalDestinations} mapped destinations.
                </p>
              </div>
              <Link href="/connectors" className="op-button">
                View connectors
              </Link>
            </div>
            <div className="op-layer-grid">
              {report.coverage.layers.map((layer) => (
                <div className="op-layer-tile" key={layer.layer}>
                  <strong>{LAYER_LABELS[layer.layer] ?? layer.layer}</strong>
                  <small>
                    {layer.connectors}{' '}
                    {layer.connectors === 1 ? 'connector' : 'connectors'} ·{' '}
                    {layer.destinations}{' '}
                    {layer.destinations === 1 ? 'destination' : 'destinations'}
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
