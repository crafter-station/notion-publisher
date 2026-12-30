import { compilePostizDryRunPayload } from './postiz-dry-run';
import { postizIntegrations } from './postiz-integrations';
import { formatLimaIso, limaDateTimeToUtcIso } from './schedule-stagger';
import type { MediaItem } from './media-preflight';

export type PostizDryRunInspectorInput = {
  channelId?: string;
  variantId?: string;
  integrationId?: string;
  title?: string;
  text?: string;
  media?: MediaItem[];
  settings?: Record<string, string>;
  /** America/Lima wall-clock (`YYYY-MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm:ss`) or ISO 8601 string with offset/Z. */
  scheduleLima?: string;
  /** Optional ISO 8601 date fallback. */
  date?: string;
  /** Optional Postiz host for safe curl preview ONLY (never fetched). */
  baseUrl?: string;
};

export type PostizDryRunInspectorResult = {
  dryRun: true;
  liveAllowed: false;
  httpPostSent: false;
  agplCleanRoom: true;
  endpoint: '/api/public/v1/posts';
  channelId: string;
  variantId: string | null;
  postizType: string | null;
  schedule: {
    input: string | null;
    timezone: 'America/Lima';
    limaIso: string | null;
    utcIso: string;
    valid: boolean;
  };
  validation: {
    valid: boolean;
    readyWithoutMediaUpload: boolean;
    issues: string[];
  };
  payload: ReturnType<typeof compilePostizDryRunPayload>['payload'];
  curlPreview: string;
};

const DEFAULT_CURL_BASE = 'https://<POSTIZ_HOST>';

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseScheduleToUtc(raw?: string): {
  valid: boolean;
  utcIso: string;
  limaIso: string | null;
} {
  if (!raw || !raw.trim()) {
    const nowIso = new Date().toISOString();
    return { valid: true, utcIso: nowIso, limaIso: formatLimaIso(nowIso) };
  }
  const trimmed = raw.trim();

  // Case 1: America/Lima wall-clock without offset (e.g. from <input type="datetime-local">).
  const wallMatch =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (wallMatch) {
    const year = Number(wallMatch[1]);
    const month = Number(wallMatch[2]);
    const day = Number(wallMatch[3]);
    const hour = Number(wallMatch[4]);
    const minute = Number(wallMatch[5]);
    const second = wallMatch[6] ? Number(wallMatch[6]) : 0;
    const validCalendar =
      year >= 2000 &&
      year <= 2100 &&
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= daysInMonth(year, month) &&
      hour >= 0 &&
      hour <= 23 &&
      minute >= 0 &&
      minute <= 59 &&
      second >= 0 &&
      second <= 59;
    if (!validCalendar) {
      return {
        valid: false,
        utcIso: new Date().toISOString(),
        limaIso: null,
      };
    }
    const dateKey = `${wallMatch[1]}-${wallMatch[2]}-${wallMatch[3]}`;
    const timeKey = `${wallMatch[4]}:${wallMatch[5]}${wallMatch[6] ? ':' + wallMatch[6] : ''}`;
    const utcIso = limaDateTimeToUtcIso(dateKey, timeKey);
    return {
      valid: true,
      utcIso,
      limaIso: formatLimaIso(utcIso),
    };
  }

  // Case 2: ISO 8601 timestamp with explicit Z or timezone offset.
  if (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      trimmed,
    )
  ) {
    const parsedMs = Date.parse(trimmed);
    if (Number.isFinite(parsedMs)) {
      const utcIso = new Date(parsedMs).toISOString();
      return {
        valid: true,
        utcIso,
        limaIso: formatLimaIso(utcIso),
      };
    }
  }

  return {
    valid: false,
    utcIso: new Date().toISOString(),
    limaIso: null,
  };
}

function sanitizeBaseUrlForCurl(raw?: string): string {
  if (!raw?.trim()) return DEFAULT_CURL_BASE;
  const candidate = raw.trim();
  if (!URL.canParse(candidate)) return DEFAULT_CURL_BASE;
  const parsed = new URL(candidate);
  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !(
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname))
    )
  ) {
    return DEFAULT_CURL_BASE;
  }
  return parsed.href.replace(/\/$/, '').replace(/\/api\/public\/v1$/, '');
}

function escapeSingleQuotedShell(value: string): string {
  return value.replace(/'/g, "'\\''");
}

/**
 * Clean-room local Postiz `/api/public/v1/posts` dry-run compiler & validator.
 * Never reads real API keys, never sends HTTP requests, and always emits
 * `Authorization: <POSTIZ_API_KEY>` in the curl preview.
 */
export function inspectPostizDryRun(
  input: PostizDryRunInspectorInput,
):
  | { ok: true; data: PostizDryRunInspectorResult }
  | { ok: false; code: string; message: string } {
  const variant = input.variantId
    ? postizIntegrations.find((item) => item.id === input.variantId)
    : undefined;
  if (input.variantId && !variant) {
    return {
      ok: false,
      code: 'unknown_postiz_variant',
      message: `Unknown Postiz integration variant: ${input.variantId}`,
    };
  }

  const channelId = input.channelId?.trim() || variant?.channelId;
  if (!channelId) {
    return {
      ok: false,
      code: 'channel_or_variant_required',
      message: 'Provide channelId or variantId to compile a Postiz dry-run draft.',
    };
  }
  if (variant && input.channelId && variant.channelId !== channelId) {
    return {
      ok: false,
      code: 'variant_channel_mismatch',
      message: `Variant ${variant.id} belongs to channel ${variant.channelId}, not ${channelId}.`,
    };
  }

  const matchingVariants = postizIntegrations.filter(
    (item) => item.channelId === channelId,
  );
  if (!matchingVariants.length) {
    return {
      ok: false,
      code: 'unsupported_postiz_channel',
      message: `Channel ${channelId} is not mapped to any Postiz integration variant.`,
    };
  }

  const resolvedVariant =
    variant ??
    matchingVariants.find(
      (item) => item.id === input.settings?.['postiz_variant_' + channelId],
    ) ??
    (matchingVariants.length === 1 ? matchingVariants[0] : undefined);

  const mergedSettings: Record<string, string> = {
    ...input.settings,
    ...(resolvedVariant
      ? { ['postiz_variant_' + channelId]: resolvedVariant.id }
      : {}),
  };

  const media = input.media ?? [];
  const extraIssues: string[] = [];
  for (const item of media) {
    if (!/^(image|video|audio)\/[a-zA-Z0-9.+-]+$/.test(item.mime)) {
      extraIssues.push('unsupported_media_mime');
      break;
    }
  }

  const scheduleInput = input.scheduleLima ?? input.date;
  const parsedSchedule = parseScheduleToUtc(scheduleInput);
  if (!parsedSchedule.valid) {
    extraIssues.push('invalid_schedule');
  }

  const compiled = compilePostizDryRunPayload({
    channelId,
    integrationId: input.integrationId,
    title: input.title ?? '',
    text: input.text ?? '',
    media,
    settings: mergedSettings,
    date: parsedSchedule.utcIso,
  });

  const allIssues = [...new Set([...compiled.issues, ...extraIssues])];
  const readyWithoutMediaUpload = allIssues.every(
    (issue) => issue === 'postiz_upload_required',
  );

  const safeBase = sanitizeBaseUrlForCurl(input.baseUrl);
  const endpointUrl = `${safeBase}/api/public/v1/posts`;
  const serializedPayload = JSON.stringify(compiled.payload);
  const curlPreview = [
    `curl -X POST '${escapeSingleQuotedShell(endpointUrl)}' \\`,
    `  -H 'Authorization: <POSTIZ_API_KEY>' \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -d '${escapeSingleQuotedShell(serializedPayload)}'`,
  ].join('\n');

  const rawType = compiled.payload.posts[0]?.settings?.__type;
  const postizType = typeof rawType === 'string' ? rawType : null;

  return {
    ok: true,
    data: {
      dryRun: true,
      liveAllowed: false,
      httpPostSent: false,
      agplCleanRoom: true,
      endpoint: '/api/public/v1/posts',
      channelId,
      variantId: resolvedVariant?.id ?? null,
      postizType,
      schedule: {
        input: scheduleInput ?? null,
        timezone: 'America/Lima',
        limaIso: parsedSchedule.limaIso,
        utcIso: parsedSchedule.utcIso,
        valid: parsedSchedule.valid,
      },
      validation: {
        valid: allIssues.length === 0,
        readyWithoutMediaUpload,
        issues: allIssues,
      },
      payload: compiled.payload,
      curlPreview,
    },
  };
}
