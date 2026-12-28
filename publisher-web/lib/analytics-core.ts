export const ANALYTICS_RANGES = ['7d', '30d', 'all'] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

/** America/Lima uses a permanent UTC-5 offset (no daylight saving time). */
const LIMA_OFFSET_MS = -300 * 60_000;

export type AnalyticsSummary = {
  totalRuns: number;
  totalItems: number;
  uniqueTargets: number;
  dedupWarnings: number;
  readyItems: number;
  blockedItems: number;
  scheduledItems: number;
  draftCount: number;
  presetCount: number;
  customRoutingRules: number;
};

export type AnalyticsA3Funnel = {
  pending: number;
  approved: number;
  rejected: number;
  expired: number;
  total: number;
};

export type AnalyticsPreflight = {
  mediaReady: number;
  mediaWarnings: number;
  mediaBlocked: number;
  captionValid: number;
  captionWarnings: number;
  captionBlocked: number;
};

export type AnalyticsChannelRow = {
  channel: string;
  total: number;
  ready: number;
  blocked: number;
  scheduled: number;
  dedupWarnings: number;
};

export type AnalyticsConnectorRow = {
  connector: string;
  total: number;
  fallbackUsed: number;
  configured: boolean;
};

export type AnalyticsStatusRow = {
  status: string;
  count: number;
};

export type AnalyticsDailyPoint = {
  date: string;
  runs: number;
  items: number;
  ready: number;
  blocked: number;
};

export type AnalyticsCoverageLayer = {
  layer: string;
  connectors: number;
  destinations: number;
};

export type AnalyticsCoverage = {
  totalConnectors: number;
  configuredConnectors: number;
  totalDestinations: number;
  layers: AnalyticsCoverageLayer[];
};

export type PublisherAnalyticsReport = {
  range: AnalyticsRange;
  timezone: 'America/Lima';
  generatedAt: string;
  liveAllowed: false;
  dryRunOnly: true;
  summary: AnalyticsSummary;
  a3Funnel: AnalyticsA3Funnel;
  preflight: AnalyticsPreflight;
  byChannel: AnalyticsChannelRow[];
  byConnector: AnalyticsConnectorRow[];
  byStatus: AnalyticsStatusRow[];
  dailySeries: AnalyticsDailyPoint[];
  coverage: AnalyticsCoverage;
};

export type RawAnalyticsRun = {
  id: string;
  draftId: string;
  status: string;
  scheduledAt: string | null;
  createdAt: string;
};

export type RawAnalyticsItem = {
  id: string;
  runId: string;
  channelId: string;
  connectorId: string;
  accountLabel: string | null;
  status: string;
  scheduledAt: string | null;
  diagnosticsJson: string | null;
  createdAt: string;
};

export type RawAnalyticsApproval = {
  id: string;
  status: string;
  expiresAt: string | null;
  createdAt: string;
};

export type RawConnectorMetadata = {
  id: string;
  layer: string;
  channels: readonly string[];
  configured: boolean;
  primaryChannels: readonly string[];
};

export type AnalyticsAggregateInput = {
  range: AnalyticsRange;
  now?: Date;
  runs: readonly RawAnalyticsRun[];
  items: readonly RawAnalyticsItem[];
  approvals: readonly RawAnalyticsApproval[];
  activeTargetCounts?: ReadonlyMap<string, number>;
  draftCount: number;
  presetCount: number;
  customRoutingRules: number;
  connectors: readonly RawConnectorMetadata[];
  totalDestinations: number;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

export function toLimaDateKey(input: string | Date): string | null {
  const ms = input instanceof Date ? input.getTime() : Date.parse(input);
  if (!Number.isFinite(ms)) return null;
  const shifted = new Date(ms + LIMA_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function addLimaCalendarDays(
  dateKey: string,
  deltaDays: number,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new RangeError('Invalid America/Lima date key.');
  const shifted = new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]) + deltaDays,
      12,
      0,
      0,
    ),
  );
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function limaStartOfDayUtcIso(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new RangeError('Invalid America/Lima date key.');
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 5, 0, 0),
  ).toISOString();
}

export function getRangeWindow(range: AnalyticsRange, now: Date = new Date()) {
  const todayKey = toLimaDateKey(now);
  if (!todayKey) {
    throw new RangeError('Invalid reference timestamp for analytics range.');
  }
  if (range === 'all') {
    return {
      cutoffIso: null as string | null,
      sqlPrefilterIso: null as string | null,
      dateKeys: null as string[] | null,
    };
  }
  const days = range === '7d' ? 7 : 30;
  const startKey = addLimaCalendarDays(todayKey, -(days - 1));
  const dateKeys: string[] = [];
  for (let i = 0; i < days; i += 1) {
    dateKeys.push(addLimaCalendarDays(startKey, i));
  }
  const cutoffIso = limaStartOfDayUtcIso(startKey);
  const sqlPrefilterIso = limaStartOfDayUtcIso(
    addLimaCalendarDays(startKey, -1),
  );
  return { cutoffIso, sqlPrefilterIso, dateKeys };
}

type ParsedDiagnostics = {
  mediaPreflight?: {
    status?: string;
  };
  captionValidation?: {
    valid?: boolean;
    warnings?: unknown[];
  };
};

function parseDiagnostics(raw: string | null): ParsedDiagnostics | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as ParsedDiagnostics;
  } catch {
    return null;
  }
}

const LAYER_ORDER = [
  'social',
  'products',
  'events',
  'music_podcast',
  'video',
  'community',
];

export function aggregatePublisherAnalytics(
  input: AnalyticsAggregateInput,
): PublisherAnalyticsReport {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const { cutoffIso, dateKeys } = getRangeWindow(input.range, now);
  const cutoffMs = cutoffIso ? Date.parse(cutoffIso) : null;

  // Build active target counts from all supplied runs/items if not precomputed by SQL
  const activeTargetCounts = new Map<string, number>();
  if (input.activeTargetCounts) {
    for (const [k, v] of input.activeTargetCounts.entries()) {
      activeTargetCounts.set(k, v);
    }
  } else {
    const allRunsById = new Map(input.runs.map((run) => [run.id, run]));
    for (const item of input.items) {
      const run = allRunsById.get(item.runId);
      if (!run || run.status === 'canceled') continue;
      const key = `${run.draftId}\0${item.channelId}\0${item.accountLabel ?? ''}`;
      activeTargetCounts.set(key, (activeTargetCounts.get(key) ?? 0) + 1);
    }
  }

  const filteredRuns = input.runs.filter((run) => {
    if (cutoffMs === null) return true;
    const ms = Date.parse(run.createdAt);
    return Number.isFinite(ms) && ms >= cutoffMs;
  });
  const runById = new Map(filteredRuns.map((run) => [run.id, run]));

  const filteredItems = input.items.filter((item) => runById.has(item.runId));

  const filteredApprovals = input.approvals.filter((approval) => {
    if (cutoffMs === null) return true;
    const ms = Date.parse(approval.createdAt);
    return Number.isFinite(ms) && ms >= cutoffMs;
  });

  const connectorConfigured = new Map<string, boolean>();
  const primaryConnectorByChannel = new Map<string, string>();
  for (const connector of input.connectors) {
    connectorConfigured.set(connector.id, connector.configured);
    for (const ch of connector.primaryChannels) {
      primaryConnectorByChannel.set(ch, connector.id);
    }
  }

  const dailyMap = new Map<string, AnalyticsDailyPoint>();
  if (dateKeys) {
    for (const date of dateKeys) {
      dailyMap.set(date, { date, runs: 0, items: 0, ready: 0, blocked: 0 });
    }
  }

  for (const run of filteredRuns) {
    const dateKey = toLimaDateKey(run.createdAt);
    if (!dateKey) continue;
    const bucket = dailyMap.get(dateKey) ?? {
      date: dateKey,
      runs: 0,
      items: 0,
      ready: 0,
      blocked: 0,
    };
    bucket.runs += 1;
    dailyMap.set(dateKey, bucket);
  }

  const uniqueTargets = new Set<string>();
  const channelMap = new Map<string, AnalyticsChannelRow>();
  const connectorMap = new Map<string, AnalyticsConnectorRow>();
  const statusMap = new Map<string, number>();

  let dedupWarnings = 0;
  let readyItems = 0;
  let blockedItems = 0;
  let scheduledItems = 0;

  const preflight: AnalyticsPreflight = {
    mediaReady: 0,
    mediaWarnings: 0,
    mediaBlocked: 0,
    captionValid: 0,
    captionWarnings: 0,
    captionBlocked: 0,
  };

  for (const item of filteredItems) {
    const run = runById.get(item.runId);
    if (!run) continue;

    const isReady = item.status === 'dry_run_ready';
    const effectiveSchedule =
      run.status !== 'canceled' ? (item.scheduledAt ?? run.scheduledAt) : null;
    const isScheduled = Boolean(effectiveSchedule);
    const dupKey = `${run.draftId}\0${item.channelId}\0${item.accountLabel ?? ''}`;
    const hasDedupWarning =
      run.status !== 'canceled' && (activeTargetCounts.get(dupKey) ?? 0) > 1;

    uniqueTargets.add(`${item.channelId}\0${item.accountLabel ?? ''}`);
    if (isReady) readyItems += 1;
    else blockedItems += 1;
    if (isScheduled) scheduledItems += 1;
    if (hasDedupWarning) dedupWarnings += 1;

    // Channel breakdown
    const channelRow = channelMap.get(item.channelId) ?? {
      channel: item.channelId,
      total: 0,
      ready: 0,
      blocked: 0,
      scheduled: 0,
      dedupWarnings: 0,
    };
    channelRow.total += 1;
    if (isReady) channelRow.ready += 1;
    else channelRow.blocked += 1;
    if (isScheduled) channelRow.scheduled += 1;
    if (hasDedupWarning) channelRow.dedupWarnings += 1;
    channelMap.set(item.channelId, channelRow);

    // Connector breakdown
    const primaryConnector = primaryConnectorByChannel.get(item.channelId);
    const usedFallback = Boolean(
      primaryConnector && primaryConnector !== item.connectorId,
    );
    const connectorRow = connectorMap.get(item.connectorId) ?? {
      connector: item.connectorId,
      total: 0,
      fallbackUsed: 0,
      configured: connectorConfigured.get(item.connectorId) ?? false,
    };
    connectorRow.total += 1;
    if (usedFallback) connectorRow.fallbackUsed += 1;
    connectorMap.set(item.connectorId, connectorRow);

    // Status breakdown
    statusMap.set(item.status, (statusMap.get(item.status) ?? 0) + 1);

    // Daily bucket aligned to the run's America/Lima calendar date
    const runDateKey = toLimaDateKey(run.createdAt);
    if (runDateKey) {
      const bucket = dailyMap.get(runDateKey) ?? {
        date: runDateKey,
        runs: 0,
        items: 0,
        ready: 0,
        blocked: 0,
      };
      bucket.items += 1;
      if (isReady) bucket.ready += 1;
      else bucket.blocked += 1;
      dailyMap.set(runDateKey, bucket);
    }

    // Preflight diagnostics scorecard
    const diagnostics = parseDiagnostics(item.diagnosticsJson);
    const mediaStatus = diagnostics?.mediaPreflight?.status;
    if (mediaStatus === 'ok' || mediaStatus === 'auto_selected_variant') {
      preflight.mediaReady += 1;
    } else if (mediaStatus === 'warning') {
      preflight.mediaWarnings += 1;
    } else if (mediaStatus === 'blocked') {
      preflight.mediaBlocked += 1;
    }

    const caption = diagnostics?.captionValidation;
    if (caption && typeof caption.valid === 'boolean') {
      if (!caption.valid) {
        preflight.captionBlocked += 1;
      } else if (
        Array.isArray(caption.warnings) &&
        caption.warnings.length > 0
      ) {
        preflight.captionWarnings += 1;
      } else {
        preflight.captionValid += 1;
      }
    }
  }

  // A3 approval funnel (mutually exclusive buckets summing to total)
  const a3Funnel: AnalyticsA3Funnel = {
    pending: 0,
    approved: 0,
    rejected: 0,
    expired: 0,
    total: 0,
  };
  for (const approval of filteredApprovals) {
    const expiresMs = approval.expiresAt ? Date.parse(approval.expiresAt) : NaN;
    const isExpired = Number.isFinite(expiresMs) && expiresMs <= nowMs;
    if (approval.status === 'revoked') {
      a3Funnel.rejected += 1;
    } else if (approval.status === 'consumed') {
      a3Funnel.approved += 1;
    } else if (isExpired) {
      a3Funnel.expired += 1;
    } else if (approval.status === 'approved_once') {
      a3Funnel.approved += 1;
    } else {
      a3Funnel.pending += 1;
    }
  }
  a3Funnel.total =
    a3Funnel.pending + a3Funnel.approved + a3Funnel.rejected + a3Funnel.expired;

  const byChannel = Array.from(channelMap.values()).sort(
    (a, b) => b.total - a.total || a.channel.localeCompare(b.channel),
  );
  const byConnector = Array.from(connectorMap.values()).sort(
    (a, b) => b.total - a.total || a.connector.localeCompare(b.connector),
  );
  const byStatus = Array.from(statusMap.entries())
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => b.count - a.count || a.status.localeCompare(b.status));

  const dailySeries = dateKeys
    ? dateKeys.map(
        (date) =>
          dailyMap.get(date) ?? {
            date,
            runs: 0,
            items: 0,
            ready: 0,
            blocked: 0,
          },
      )
    : Array.from(dailyMap.values()).sort((a, b) =>
        a.date.localeCompare(b.date),
      );

  // Catalog coverage grouped by layer
  const layerMap = new Map<
    string,
    { connectors: number; destinations: Set<string> }
  >();
  for (const connector of input.connectors) {
    const entry = layerMap.get(connector.layer) ?? {
      connectors: 0,
      destinations: new Set<string>(),
    };
    entry.connectors += 1;
    for (const ch of connector.channels) {
      entry.destinations.add(ch);
    }
    layerMap.set(connector.layer, entry);
  }
  const orderedLayers = Array.from(layerMap.keys()).sort((a, b) => {
    const ia = LAYER_ORDER.indexOf(a);
    const ib = LAYER_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
  const layers: AnalyticsCoverageLayer[] = orderedLayers.map((layer) => {
    const entry = layerMap.get(layer)!;
    return {
      layer,
      connectors: entry.connectors,
      destinations: entry.destinations.size,
    };
  });

  return {
    range: input.range,
    timezone: 'America/Lima',
    generatedAt: now.toISOString(),
    liveAllowed: false,
    dryRunOnly: true,
    summary: {
      totalRuns: filteredRuns.length,
      totalItems: filteredItems.length,
      uniqueTargets: uniqueTargets.size,
      dedupWarnings,
      readyItems,
      blockedItems,
      scheduledItems,
      draftCount: input.draftCount,
      presetCount: input.presetCount,
      customRoutingRules: input.customRoutingRules,
    },
    a3Funnel,
    preflight,
    byChannel,
    byConnector,
    byStatus,
    dailySeries,
    coverage: {
      totalConnectors: input.connectors.length,
      configuredConnectors: input.connectors.filter((c) => c.configured).length,
      totalDestinations: input.totalDestinations,
      layers,
    },
  };
}

function escapeCsvField(
  value: string | number | boolean | null | undefined,
): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

function csvRow(
  fields: readonly (string | number | boolean | null | undefined)[],
): string {
  return fields.map(escapeCsvField).join(',');
}

/**
 * Clean RFC 4180 CSV serializer exporting channel, connector, and daily
 * breakdown rows with CRLF line endings.
 */
export function analyticsToCsv(report: PublisherAnalyticsReport): string {
  const rows: string[] = [
    csvRow([
      'section',
      'key',
      'runs',
      'total',
      'ready',
      'blocked',
      'scheduled',
      'dedup_warnings',
      'fallback_used',
      'configured',
    ]),
  ];

  for (const row of report.byChannel) {
    rows.push(
      csvRow([
        'channel',
        row.channel,
        '',
        row.total,
        row.ready,
        row.blocked,
        row.scheduled,
        row.dedupWarnings,
        '',
        '',
      ]),
    );
  }

  for (const row of report.byConnector) {
    rows.push(
      csvRow([
        'connector',
        row.connector,
        '',
        row.total,
        '',
        '',
        '',
        '',
        row.fallbackUsed,
        row.configured ? 'true' : 'false',
      ]),
    );
  }

  for (const day of report.dailySeries) {
    rows.push(
      csvRow([
        'daily',
        day.date,
        day.runs,
        day.items,
        day.ready,
        day.blocked,
        '',
        '',
        '',
        '',
      ]),
    );
  }

  return rows.join('\r\n') + '\r\n';
}
