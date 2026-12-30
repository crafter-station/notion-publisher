export const STAGGER_MODES = [
  'same',
  'stagger_15m',
  'stagger_30m',
  'stagger_60m',
  'lima_windows',
] as const;

export type StaggerMode = (typeof STAGGER_MODES)[number];

/** America/Lima has a permanent UTC-5 offset (no daylight saving time). */
export const LIMA_OFFSET_MINUTES = -300;
const LIMA_OFFSET_MS = LIMA_OFFSET_MINUTES * 60_000;
export const LIMA_TIMEZONE_LABEL = 'America/Lima (UTC-5)';

export const LIMA_PRIME_WINDOWS: readonly {
  readonly hour: number;
  readonly minute: number;
  readonly label: string;
}[] = [
  { hour: 9, minute: 0, label: '09:00' },
  { hour: 13, minute: 0, label: '13:00' },
  { hour: 18, minute: 30, label: '18:30' },
];

export type LimaDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday .. 6 = Saturday in America/Lima */
  weekday: number;
  /** YYYY-MM-DD in America/Lima */
  dateKey: string;
  /** HH:mm in America/Lima */
  timeLabel: string;
};

export type StaggeredSlot = {
  channelId: string;
  index: number;
  /** Canonical UTC ISO 8601 timestamp (e.g. 2026-12-29T14:00:00.000Z). */
  scheduledAt: string;
  /** ISO 8601 timestamp with explicit -05:00 offset (e.g. 2026-12-29T09:00:00-05:00). */
  limaIso: string;
  /** YYYY-MM-DD in America/Lima */
  limaDate: string;
  /** HH:mm in America/Lima */
  limaTime: string;
  /** Whole minutes elapsed from the base scheduled timestamp. */
  offsetMinutes: number;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

function toEpochMs(input: string | Date): number {
  const ms = input instanceof Date ? input.getTime() : Date.parse(input);
  if (!Number.isFinite(ms)) {
    throw new RangeError('Invalid ISO timestamp for schedule computation.');
  }
  return ms;
}

/** Extract wall-clock date/time components in America/Lima (UTC-5). */
export function getLimaParts(input: string | Date): LimaDateParts {
  const ms = toEpochMs(input);
  const shifted = new Date(ms + LIMA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday: shifted.getUTCDay(),
    dateKey: `${year}-${pad2(month)}-${pad2(day)}`,
    timeLabel: `${pad2(hour)}:${pad2(minute)}`,
  };
}

/** Format a timestamp as ISO 8601 with explicit -05:00 America/Lima offset. */
export function formatLimaIso(input: string | Date): string {
  const p = getLimaParts(input);
  return `${p.dateKey}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}-05:00`;
}

/** Format a timestamp as YYYY-MM-DDTHH:mm in America/Lima for datetime-local inputs. */
export function limaInputFromIso(input: string | Date): string {
  const p = getLimaParts(input);
  return `${p.dateKey}T${p.timeLabel}`;
}

/** Convert a Lima wall-clock date (YYYY-MM-DD) and time (HH:mm) to a UTC ISO string. */
export function limaDateTimeToUtcIso(dateKey: string, timeHHmm: string): string {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeHHmm.trim());
  if (!dateMatch || !timeMatch) {
    throw new RangeError('Invalid Lima date or time format.');
  }
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = timeMatch[3] ? Number(timeMatch[3]) : 0;
  const utcMs = Date.UTC(year, month - 1, day, hour + 5, minute, second, 0);
  return new Date(utcMs).toISOString();
}

/** Parse a datetime-local value (YYYY-MM-DDTHH:mm) interpreted in America/Lima to UTC ISO. */
export function limaLocalInputToUtcIso(value: string): string {
  const [datePart, timePart] = value.split('T');
  if (!datePart || !timePart) {
    throw new RangeError('Invalid Lima datetime-local input.');
  }
  return limaDateTimeToUtcIso(datePart, timePart);
}

/** Add whole calendar days to a YYYY-MM-DD key in America/Lima. */
export function addLimaDays(dateKey: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new RangeError('Invalid Lima date key.');
  const ms = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]) + deltaDays,
    12,
    0,
    0,
  );
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** Return the Monday (YYYY-MM-DD) of the Lima week containing dateKey. */
export function limaWeekStart(dateKey: string): string {
  const iso = limaDateTimeToUtcIso(dateKey, '12:00');
  const { weekday } = getLimaParts(iso);
  const offsetToMonday = (weekday + 6) % 7;
  return addLimaDays(dateKey, -offsetToMonday);
}

/** Format a human-readable date/time label strictly in America/Lima. */
export function formatLimaStamp(input: string | Date): string {
  const ms = toEpochMs(input);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(ms));
}

/** Format a human-readable day heading strictly in America/Lima. */
export function formatLimaDayLabel(dateKey: string): string {
  const iso = limaDateTimeToUtcIso(dateKey, '12:00');
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

const STEP_MINUTES: Partial<Record<StaggerMode, number>> = {
  stagger_15m: 15,
  stagger_30m: 30,
  stagger_60m: 60,
};

function nextLimaWindowMs(afterMs: number, inclusive: boolean): number {
  const startParts = getLimaParts(new Date(afterMs));
  let dayOffset = 0;
  while (dayOffset <= 366) {
    const candidateDay = addLimaDays(startParts.dateKey, dayOffset);
    for (const win of LIMA_PRIME_WINDOWS) {
      const candidateMs = Date.parse(
        limaDateTimeToUtcIso(candidateDay, win.label),
      );
      if (inclusive ? candidateMs >= afterMs : candidateMs > afterMs) {
        return candidateMs;
      }
    }
    dayOffset += 1;
  }
  return afterMs;
}

/**
 * Pure deterministic scheduler that computes per-channel timestamps with
 * America/Lima (-05:00) support. Never makes external calls.
 */
export function computeStaggeredSchedule(
  channels: readonly string[],
  baseScheduledAt: string | Date,
  mode: StaggerMode = 'same',
): StaggeredSlot[] {
  const baseMs = toEpochMs(baseScheduledAt);
  if (channels.length === 0) return [];

  if (mode === 'same') {
    const scheduledAt = new Date(baseMs).toISOString();
    const limaIso = formatLimaIso(scheduledAt);
    const parts = getLimaParts(scheduledAt);
    return channels.map((channelId, index) => ({
      channelId,
      index,
      scheduledAt,
      limaIso,
      limaDate: parts.dateKey,
      limaTime: parts.timeLabel,
      offsetMinutes: 0,
    }));
  }

  const stepMinutes = STEP_MINUTES[mode];
  if (stepMinutes !== undefined) {
    return channels.map((channelId, index) => {
      const slotMs = baseMs + index * stepMinutes * 60_000;
      const scheduledAt = new Date(slotMs).toISOString();
      const limaIso = formatLimaIso(scheduledAt);
      const parts = getLimaParts(scheduledAt);
      return {
        channelId,
        index,
        scheduledAt,
        limaIso,
        limaDate: parts.dateKey,
        limaTime: parts.timeLabel,
        offsetMinutes: index * stepMinutes,
      };
    });
  }

  // mode === 'lima_windows': assign across 09:00, 13:00, 18:30 America/Lima
  const slots: StaggeredSlot[] = [];
  let cursorMs = baseMs;
  for (let index = 0; index < channels.length; index += 1) {
    const slotMs = nextLimaWindowMs(cursorMs, index === 0);
    const scheduledAt = new Date(slotMs).toISOString();
    const limaIso = formatLimaIso(scheduledAt);
    const parts = getLimaParts(scheduledAt);
    slots.push({
      channelId: channels[index],
      index,
      scheduledAt,
      limaIso,
      limaDate: parts.dateKey,
      limaTime: parts.timeLabel,
      offsetMinutes: Math.round((slotMs - baseMs) / 60_000),
    });
    cursorMs = slotMs;
  }
  return slots;
}

/** Quick one-click reschedule helper aligned to America/Lima (UTC-5). */
export function quickLimaReschedule(
  preset: 'plus_1h' | 'plus_1d' | 'tomorrow_0900' | 'tomorrow_1830',
  currentScheduledAt?: string | null,
  now: Date = new Date(),
): string {
  const nowMs = now.getTime();
  if (preset === 'plus_1h') {
    const baseMs =
      currentScheduledAt &&
      Number.isFinite(Date.parse(currentScheduledAt)) &&
      Date.parse(currentScheduledAt) > nowMs
        ? Date.parse(currentScheduledAt)
        : nowMs;
    return new Date(baseMs + 60 * 60_000).toISOString();
  }
  if (preset === 'plus_1d') {
    const hasValidCurrent =
      Boolean(currentScheduledAt) &&
      Number.isFinite(Date.parse(currentScheduledAt!));
    const baseParts = hasValidCurrent
      ? getLimaParts(currentScheduledAt!)
      : getLimaParts(now);
    const shiftedDate = addLimaDays(baseParts.dateKey, 1);
    const shiftedIso = limaDateTimeToUtcIso(shiftedDate, baseParts.timeLabel);
    if (Date.parse(shiftedIso) > nowMs) {
      return shiftedIso;
    }
    const tomorrowLima = addLimaDays(getLimaParts(now).dateKey, 1);
    return limaDateTimeToUtcIso(tomorrowLima, baseParts.timeLabel);
  }
  const todayLima = getLimaParts(now).dateKey;
  const tomorrowLima = addLimaDays(todayLima, 1);
  return limaDateTimeToUtcIso(
    tomorrowLima,
    preset === 'tomorrow_0900' ? '09:00' : '18:30',
  );
}
