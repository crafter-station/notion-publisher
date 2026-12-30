import { channel, provider } from './channel-labels';
import {
  LIMA_TIMEZONE_LABEL,
  formatLimaIso,
  formatLimaStamp,
} from './schedule-stagger';

export const HANDOFF_FORMATS = ['json', 'markdown'] as const;
export type HandoffFormat = (typeof HANDOFF_FORMATS)[number];

export type HandoffItemInput = {
  id: string;
  channelId: string;
  connectorId: string;
  accountLabel: string | null;
  status: string;
  scheduledAt: string | null;
  a3Status: string;
  duplicateWarning: string | null;
  gateReasons: string[];
  payloadPreview: unknown;
  fallbackConnectors?: string[];
  captionCharCount?: number | null;
  captionMaxChars?: number | null;
  captionValid?: boolean | null;
  mediaStatus?: string | null;
  mediaCount?: number;
};

export type HandoffRunInput = {
  id: string;
  draftId: string;
  draftRevision: number;
  draftTitle: string;
  mode: string;
  status: string;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt?: string;
  notionWritebackStatus?: string;
  items: HandoffItemInput[];
};

export type CampaignHandoffInput = {
  workspaceId: string;
  generatedAt?: string;
  filters?: {
    status?: string | null;
    connector?: string | null;
    runId?: string | null;
    draftId?: string;
  };
  runs: HandoffRunInput[];
};

export type HandoffUtmSummary = {
  totalUrls: number;
  taggedUrls: number;
  sources: string[];
  mediums: string[];
  campaigns: string[];
  contents: string[];
};

export type HandoffNormalizedItem = {
  id: string;
  channelId: string;
  channelLabel: string;
  connectorId: string;
  connectorLabel: string;
  accountLabel: string | null;
  status: string;
  dryRunGate: string;
  liveAllowed: false;
  a3Status: string;
  duplicateWarning: string | null;
  dedupKey: string;
  scheduledAtUtc: string | null;
  scheduledAtLimaIso: string | null;
  scheduledAtLimaLabel: string | null;
  gateReasons: string[];
  fallbackConnectors: string[];
  copyExcerpt: string;
  copyCharCount: number;
  captionMaxChars: number | null;
  captionValid: boolean | null;
  mediaStatus: string | null;
  mediaCount: number;
  utmSummary: HandoffUtmSummary;
  firstComment: string | null;
};

export type HandoffNormalizedRun = {
  id: string;
  draftId: string;
  draftRevision: number;
  draftTitle: string;
  mode: string;
  status: string;
  scheduledAtUtc: string | null;
  scheduledAtLimaIso: string | null;
  scheduledAtLimaLabel: string | null;
  createdAtUtc: string;
  createdAtLimaIso: string;
  notionWritebackStatus: string;
  liveAllowed: false;
  items: HandoffNormalizedItem[];
};

export type CampaignHandoffSummary = {
  totalRuns: number;
  activeRuns: number;
  queuedRuns: number;
  totalItems: number;
  readyDryRunItems: number;
  pendingA3Items: number;
  approvedA3Items: number;
  duplicateWarnings: number;
  uniqueChannels: string[];
  uniqueConnectors: string[];
};

export type CampaignHandoffReport = {
  schemaVersion: '1.0';
  generatedAt: string;
  generatedAtLimaIso: string;
  generatedAtLimaLabel: string;
  timezone: 'America/Lima';
  timezoneLabel: typeof LIMA_TIMEZONE_LABEL;
  workspaceId: string;
  dryRunOnly: true;
  liveGate: 'off';
  liveAllowed: false;
  notionWriteMode: 'preview_only';
  filters: {
    status: string | null;
    connector: string | null;
    runId: string | null;
    draftId?: string;
  };
  summary: CampaignHandoffSummary;
  runs: HandoffNormalizedRun[];
};

const SECRET_PATTERNS: readonly RegExp[] = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\bop_[a-fA-F0-9]{16,}\b/g,
  /\bntn_[A-Za-z0-9_-]{8,}\b/g,
  /\bsecret_[A-Za-z0-9_-]{8,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{12,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{8,}\b/g,
  /\bsk-[A-Za-z0-9_-]{12,}\b/g,
  /\bre_[A-Za-z0-9_-]{12,}\b/g,
  /\bAIza[A-Za-z0-9_-]{16,}\b/g,
];

/**
 * Redact any token-like or secret-shaped substrings so exported handoff
 * artifacts never leak credentials even if pasted into draft copy.
 */
export function sanitizeHandoffText(text: string): string {
  let clean = text;
  for (const pattern of SECRET_PATTERNS) {
    clean = clean.replace(pattern, '[REDACTED]');
  }
  return clean;
}

function slugToken(value: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'unassigned';
}

export function computeHandoffDedupKey(
  draftId: string,
  draftRevision: number,
  channelId: string,
  accountLabel: string | null,
): string {
  const safeAccount = accountLabel
    ? slugToken(sanitizeHandoffText(accountLabel))
    : 'unassigned';
  return `dedup:${draftId}:v${draftRevision}:${channelId}:${safeAccount}`;
}

export function extractCopyAndFirstComment(payloadPreview: unknown): {
  copy: string;
  firstComment: string | null;
} {
  if (!payloadPreview || typeof payloadPreview !== 'object') {
    return { copy: '', firstComment: null };
  }
  const payload = payloadPreview as Record<string, unknown>;
  let copy = '';

  if (typeof payload.text === 'string') copy = payload.text;
  else if (typeof payload.caption === 'string') copy = payload.caption;
  else if (typeof payload.status === 'string') copy = payload.status;
  else if (typeof payload.description === 'string') copy = payload.description;
  else if (typeof payload.descriptionMarkdown === 'string')
    copy = payload.descriptionMarkdown;
  else if (typeof payload.content === 'string') copy = payload.content;
  else if (typeof payload.body_markdown === 'string')
    copy = payload.body_markdown;
  else if (typeof payload.body === 'string') copy = payload.body;

  // Typefully platforms.{platform}.posts[].text
  if (!copy && payload.platforms && typeof payload.platforms === 'object') {
    const platforms = payload.platforms as Record<
      string,
      { posts?: { text?: string }[] }
    >;
    const firstPlatform = Object.values(platforms)[0];
    if (firstPlatform?.posts?.length) {
      copy = firstPlatform.posts.map((p) => p.text ?? '').join('\n\n');
    }
  }

  // Postiz posts[0].value[].content or Ghost Admin posts[0]
  if (!copy && Array.isArray(payload.posts) && payload.posts.length > 0) {
    const first = payload.posts[0] as {
      value?: { content?: string }[];
      markdown?: string;
    };
    if (Array.isArray(first?.value)) {
      copy = first.value.map((v) => v.content ?? '').join('\n\n');
    } else if (typeof first?.markdown === 'string') {
      copy = first.markdown;
    }
  }

  // Hashnode GraphQL variables.input.contentMarkdown
  if (!copy && payload.variables && typeof payload.variables === 'object') {
    const vars = payload.variables as {
      input?: { contentMarkdown?: string };
    };
    if (typeof vars.input?.contentMarkdown === 'string') {
      copy = vars.input.contentMarkdown;
    }
  }

  // Native Bluesky record.text
  if (!copy && payload.record && typeof payload.record === 'object') {
    const rec = payload.record as { text?: string };
    if (typeof rec.text === 'string') copy = rec.text;
  }

  // Native Dev.to article.body_markdown
  if (!copy && payload.article && typeof payload.article === 'object') {
    const article = payload.article as { body_markdown?: string };
    if (typeof article.body_markdown === 'string') copy = article.body_markdown;
  }

  // Hacker News link-only fallback
  if (!copy && typeof payload.url === 'string') {
    copy = payload.url;
  }

  let firstComment: string | null = null;
  if (
    typeof payload.firstComment === 'string' &&
    payload.firstComment.trim()
  ) {
    firstComment = payload.firstComment.trim();
  } else if (
    typeof payload.first_comment === 'string' &&
    payload.first_comment.trim()
  ) {
    firstComment = payload.first_comment.trim();
  } else if (
    typeof payload.maker_comment === 'string' &&
    payload.maker_comment.trim()
  ) {
    firstComment = payload.maker_comment.trim();
  }

  return {
    copy: sanitizeHandoffText(copy.trim()),
    firstComment: firstComment ? sanitizeHandoffText(firstComment) : null,
  };
}

const HTTP_URL_RE = /https?:\/\/[^\s<>"'`)\]}]+/g;

function stripTrailingPunctuation(raw: string): string {
  return raw.replace(/[.,;:!?'"]+$/, '');
}

export function extractUtmSummary(
  copy: string,
  firstComment?: string | null,
): HandoffUtmSummary {
  const combined = [copy, firstComment ?? ''].filter(Boolean).join('\n');
  const matches = combined.match(HTTP_URL_RE) ?? [];
  const sources = new Set<string>();
  const mediums = new Set<string>();
  const campaigns = new Set<string>();
  const contents = new Set<string>();
  let totalUrls = 0;
  let taggedUrls = 0;

  for (const rawMatch of matches) {
    const cleaned = stripTrailingPunctuation(rawMatch);
    if (!cleaned) continue;
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      continue;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
    totalUrls += 1;
    const src = parsed.searchParams.get('utm_source')?.trim();
    const med = parsed.searchParams.get('utm_medium')?.trim();
    const camp = parsed.searchParams.get('utm_campaign')?.trim();
    const cont = parsed.searchParams.get('utm_content')?.trim();
    if (src || med || camp || cont) {
      taggedUrls += 1;
      if (src) sources.add(sanitizeHandoffText(src));
      if (med) mediums.add(sanitizeHandoffText(med));
      if (camp) campaigns.add(sanitizeHandoffText(camp));
      if (cont) contents.add(sanitizeHandoffText(cont));
    }
  }

  return {
    totalUrls,
    taggedUrls,
    sources: [...sources],
    mediums: [...mediums],
    campaigns: [...campaigns],
    contents: [...contents],
  };
}

function makeExcerpt(text: string, maxChars = 160): string {
  const singleLine = text.replace(/\s+/g, ' ').trim();
  if (!singleLine) return '(empty copy)';
  const chars = Array.from(singleLine);
  if (chars.length <= maxChars) return singleLine;
  return chars.slice(0, maxChars - 3).join('') + '...';
}

function safeIsoOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString();
}

export function buildCampaignHandoff(
  input: CampaignHandoffInput,
): CampaignHandoffReport {
  const generatedAt =
    safeIsoOrNull(input.generatedAt) ?? new Date().toISOString();
  const generatedAtLimaIso = formatLimaIso(generatedAt);
  const generatedAtLimaLabel = formatLimaStamp(generatedAt);

  const uniqueChannels = new Set<string>();
  const uniqueConnectors = new Set<string>();
  let totalItems = 0;
  let readyDryRunItems = 0;
  let pendingA3Items = 0;
  let approvedA3Items = 0;
  let duplicateWarnings = 0;

  const runs: HandoffNormalizedRun[] = input.runs.map((run) => {
    const runScheduledUtc = safeIsoOrNull(run.scheduledAt);
    const createdUtc = safeIsoOrNull(run.createdAt) ?? generatedAt;

    const normalizedItems: HandoffNormalizedItem[] = run.items.map((item) => {
      totalItems += 1;
      uniqueChannels.add(item.channelId);
      uniqueConnectors.add(item.connectorId);

      if (item.status === 'dry_run_ready') readyDryRunItems += 1;
      if (item.a3Status === 'pending') pendingA3Items += 1;
      if (item.a3Status === 'approved_once') approvedA3Items += 1;
      if (item.duplicateWarning) duplicateWarnings += 1;

      const itemScheduledUtc =
        safeIsoOrNull(item.scheduledAt) ?? runScheduledUtc;
      const { copy, firstComment } = extractCopyAndFirstComment(
        item.payloadPreview,
      );
      const utmSummary = extractUtmSummary(copy, firstComment);
      const safeAccountLabel = item.accountLabel
        ? sanitizeHandoffText(item.accountLabel)
        : null;

      return {
        id: item.id,
        channelId: item.channelId,
        channelLabel: channel(item.channelId),
        connectorId: item.connectorId,
        connectorLabel: provider(item.connectorId),
        accountLabel: safeAccountLabel,
        status: item.status,
        dryRunGate: 'dry-run (live gate off)',
        liveAllowed: false,
        a3Status: item.a3Status,
        duplicateWarning: item.duplicateWarning,
        dedupKey: computeHandoffDedupKey(
          run.draftId,
          run.draftRevision,
          item.channelId,
          safeAccountLabel,
        ),
        scheduledAtUtc: itemScheduledUtc,
        scheduledAtLimaIso: itemScheduledUtc
          ? formatLimaIso(itemScheduledUtc)
          : null,
        scheduledAtLimaLabel: itemScheduledUtc
          ? `${formatLimaStamp(itemScheduledUtc)} America/Lima`
          : null,
        gateReasons: [...item.gateReasons],
        fallbackConnectors: [...(item.fallbackConnectors ?? [])],
        copyExcerpt: makeExcerpt(copy, 160),
        copyCharCount:
          typeof item.captionCharCount === 'number'
            ? item.captionCharCount
            : Array.from(copy).length,
        captionMaxChars:
          typeof item.captionMaxChars === 'number'
            ? item.captionMaxChars
            : null,
        captionValid:
          typeof item.captionValid === 'boolean' ? item.captionValid : null,
        mediaStatus: item.mediaStatus ?? null,
        mediaCount: typeof item.mediaCount === 'number' ? item.mediaCount : 0,
        utmSummary,
        firstComment: firstComment ? makeExcerpt(firstComment, 140) : null,
      };
    });

    return {
      id: run.id,
      draftId: run.draftId,
      draftRevision: run.draftRevision,
      draftTitle: sanitizeHandoffText(run.draftTitle || 'Untitled draft'),
      mode: run.mode || 'dry_run',
      status: run.status,
      scheduledAtUtc: runScheduledUtc,
      scheduledAtLimaIso: runScheduledUtc
        ? formatLimaIso(runScheduledUtc)
        : null,
      scheduledAtLimaLabel: runScheduledUtc
        ? `${formatLimaStamp(runScheduledUtc)} America/Lima`
        : null,
      createdAtUtc: createdUtc,
      createdAtLimaIso: formatLimaIso(createdUtc),
      notionWritebackStatus: run.notionWritebackStatus || 'preview_only',
      liveAllowed: false,
      items: normalizedItems,
    };
  });

  const activeRuns = runs.filter((r) => r.status !== 'canceled').length;
  const queuedRuns = runs.filter((r) => r.status === 'queued').length;

  return {
    schemaVersion: '1.0',
    generatedAt,
    generatedAtLimaIso,
    generatedAtLimaLabel,
    timezone: 'America/Lima',
    timezoneLabel: LIMA_TIMEZONE_LABEL,
    workspaceId: sanitizeHandoffText(input.workspaceId),
    dryRunOnly: true,
    liveGate: 'off',
    liveAllowed: false,
    notionWriteMode: 'preview_only',
    filters: {
      status: input.filters?.status ?? null,
      connector: input.filters?.connector ?? null,
      runId: input.filters?.runId ?? null,
      ...(input.filters?.draftId ? { draftId: input.filters.draftId } : {}),
    },
    summary: {
      totalRuns: runs.length,
      activeRuns,
      queuedRuns,
      totalItems,
      readyDryRunItems,
      pendingA3Items,
      approvedA3Items,
      duplicateWarnings,
      uniqueChannels: [...uniqueChannels],
      uniqueConnectors: [...uniqueConnectors],
    },
    runs,
  };
}

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function formatUtmLine(utm: HandoffUtmSummary): string {
  if (utm.totalUrls === 0) return 'No URLs detected';
  if (utm.taggedUrls === 0) {
    return `${utm.totalUrls} URL(s) detected, 0 UTM-tagged`;
  }
  const parts: string[] = [];
  if (utm.campaigns.length) parts.push(`campaign=${utm.campaigns.join(', ')}`);
  if (utm.sources.length) parts.push(`source=${utm.sources.join(', ')}`);
  if (utm.mediums.length) parts.push(`medium=${utm.mediums.join(', ')}`);
  if (utm.contents.length) parts.push(`content=${utm.contents.join(', ')}`);
  return `${utm.taggedUrls}/${utm.totalUrls} URL(s) UTM-tagged (${parts.join('; ')})`;
}

/**
 * Render a clean, scannable Markdown dry-run handoff checklist for human A3
 * review. Never includes any secret or token values.
 */
export function renderCampaignHandoffMarkdown(
  report: CampaignHandoffReport,
): string {
  const lines: string[] = [
    '# Open Publisher - Campaign Dry-Run Handoff Checklist',
    '',
    '> **Safety & Live Gate:** `DRY-RUN ONLY` | `liveGate: off` | `liveAllowed: false` | `notionWriteMode: preview_only` | **Zero secrets included**',
    '',
    '## Workspace Summary',
    '',
    `- **Workspace ID:** \`${report.workspaceId}\``,
    `- **Generated (${report.timezoneLabel}):** \`${report.generatedAtLimaIso}\` (${report.generatedAtLimaLabel})`,
    `- **Active Filters:** status=\`${report.filters.status ?? 'all'}\`, connector=\`${report.filters.connector ?? 'all'}\`, runId=\`${report.filters.runId ?? 'all'}\``,
    ...(report.filters.draftId ? [`- **Campaign draft:** \`${report.filters.draftId}\``] : []),
    `- **Campaign Runs:** ${report.summary.totalRuns} total (${report.summary.activeRuns} active, ${report.summary.queuedRuns} scheduled)`,
    `- **Destinations:** ${report.summary.totalItems} total (${report.summary.readyDryRunItems} dry-run ready)`,
    `- **A3 Human Approval:** ${report.summary.pendingA3Items} pending, ${report.summary.approvedA3Items} approved once`,
    `- **Duplicate Warnings:** ${report.summary.duplicateWarnings}`,
    `- **Channels:** ${report.summary.uniqueChannels.length ? report.summary.uniqueChannels.map((c) => channel(c)).join(', ') : 'None'}`,
    `- **Connectors:** ${report.summary.uniqueConnectors.length ? report.summary.uniqueConnectors.map((c) => provider(c)).join(', ') : 'None'}`,
    '',
  ];

  if (report.runs.length === 0) {
    lines.push(
      '## Campaigns',
      '',
      '_No dry-run campaign simulations match the current filters._',
      '',
    );
  } else {
    for (let idx = 0; idx < report.runs.length; idx += 1) {
      const run = report.runs[idx];
      lines.push(
        `## ${idx + 1}. ${run.draftTitle} (v${run.draftRevision})`,
        '',
        `- **Run ID:** \`${run.id}\``,
        `- **Draft ID:** \`${run.draftId}\``,
        `- **Run Status:** \`${run.status}\` | **Mode:** \`${run.mode}\` | **Live Allowed:** \`false\``,
        `- **Scheduled (${report.timezone}):** ${run.scheduledAtLimaIso ? `\`${run.scheduledAtLimaIso}\` (${run.scheduledAtLimaLabel})` : 'Unscheduled (manual dry-run)'}`,
        `- **Notion Writeback:** \`${run.notionWritebackStatus}\` (read/preview-only; X Post and Twitter Post kept separate)`,
        '',
        '| Channel | Connector Route | Account | Scheduled (America/Lima) | Dry-Run / Gate | A3 Approval | Dedup Key |',
        '| --- | --- | --- | --- | --- | --- | --- |',
      );

      for (const item of run.items) {
        const scheduleCell = item.scheduledAtLimaIso
          ? `\`${item.scheduledAtLimaIso}\``
          : 'Unscheduled';
        const routeCell = `${item.channelLabel} (${item.channelId})`;
        const connectorCell = `${item.connectorLabel} (\`${item.connectorId}\`)`;
        const accountCell = item.accountLabel || 'Unassigned';
        const gateCell = `${item.status} / ${item.dryRunGate}`;
        lines.push(
          `| ${escapeMdCell(routeCell)} | ${escapeMdCell(connectorCell)} | ${escapeMdCell(accountCell)} | ${escapeMdCell(scheduleCell)} | ${escapeMdCell(gateCell)} | \`${escapeMdCell(item.a3Status)}\` | \`${escapeMdCell(item.dedupKey)}\` |`,
        );
      }

      lines.push('', '### Human A3 Review Checklist', '');

      for (const item of run.items) {
        const checked = item.a3Status === 'approved_once' ? 'x' : ' ';
        const charInfo = item.captionMaxChars
          ? `${item.copyCharCount}/${item.captionMaxChars} chars`
          : `${item.copyCharCount} chars`;
        const fallbackInfo = item.fallbackConnectors.length
          ? item.fallbackConnectors.map((f) => provider(f)).join(', ')
          : 'None';
        const scheduleText = item.scheduledAtLimaIso
          ? `\`${item.scheduledAtLimaIso}\` (${item.scheduledAtLimaLabel})`
          : 'Unscheduled';

        lines.push(
          `- [${checked}] **${item.channelLabel}** via **${item.connectorLabel}** (\`${item.connectorId}\`) - Account: ${item.accountLabel || 'Unassigned'}`,
          `  - **Schedule (America/Lima):** ${scheduleText}`,
          `  - **Dry-Run / Live-Gate:** \`${item.dryRunGate}\` (status: \`${item.status}\`; gates: ${item.gateReasons.length ? item.gateReasons.map((g) => `\`${g}\``).join(', ') : '`none`'})`,
          `  - **A3 Approval:** \`${item.a3Status}\` | **Dedup Key:** \`${item.dedupKey}\`${item.duplicateWarning ? ` | **Duplicate Warning:** \`${item.duplicateWarning}\`` : ''}`,
          `  - **Fallback Routes:** ${fallbackInfo}`,
          `  - **Copy (${charInfo}):** ${item.copyExcerpt}`,
          `  - **UTM Summary:** ${formatUtmLine(item.utmSummary)}`,
          `  - **First Comment / Auto-Plug:** ${item.firstComment ?? 'None'}`,
        );
      }

      lines.push('');
    }
  }

  lines.push(
    '---',
    '',
    '_Dry-Run Attestation: Generated by Open Publisher in strict dry-run mode (`liveGate: off`, `liveAllowed: false`). No external posts were sent, no Notion records were mutated, and zero secret or token values are included._',
    '',
  );

  return sanitizeHandoffText(lines.join('\n'));
}
