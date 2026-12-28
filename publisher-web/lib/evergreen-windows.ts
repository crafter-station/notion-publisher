import {
  addLimaDays,
  formatLimaIso,
  getLimaParts,
  limaDateTimeToUtcIso,
} from './schedule-stagger';

/** America/Lima is a fixed UTC-5 zone with no daylight-saving transition. */
export const LIMA_TIMEZONE = 'America/Lima' as const;

export const EVERGREEN_CADENCES = [
  'daily',
  'weekly',
  'biweekly',
  'monthly',
] as const;

export type EvergreenCadence = (typeof EVERGREEN_CADENCES)[number];

export const CORE_CHANNELS = [
  'X',
  'Threads',
  'LinkedIn',
  'Bluesky',
  'Instagram',
  'Devto',
  'Hashnode',
  'YouTube',
  'Substack',
  'Newsletter',
] as const;

export type CoreChannel = (typeof CORE_CHANNELS)[number];

export type SchedulingWindow = {
  channel: string;
  timezone: typeof LIMA_TIMEZONE;
  /** Weekday numbers 0 = Sunday through 6 = Saturday in America/Lima. */
  allowedDays: number[];
  /** Inclusive start hour in America/Lima, 0..23. */
  startHour: number;
  /** Exclusive end hour in America/Lima, 1..24. */
  endHour: number;
  quietHoursNote: string;
  maxPerDay: number;
  source?: 'default' | 'saved';
  id?: string | null;
  teamId?: string | null;
  updatedAt?: string | null;
};

export type LimaSlot = {
  isoUtc: string;
  limaIso: string;
  limaDate: string;
  limaTime: string;
  shiftedByWindow: boolean;
};

export type EvergreenScheduleInput = {
  ruleId: string;
  title?: string;
  cadence: EvergreenCadence;
  channels: readonly string[];
  maxRepeats: number;
  cooldownDays: number;
  preferredHourLima: number;
  startIsoUtc?: string;
};

export type EvergreenSimulatedSlot = LimaSlot & {
  ruleId: string;
  channel: string;
  occurrenceIndex: number;
  dedupKey: string;
  requiresA3Approval: true;
  dryRunOnly: true;
  liveAllowed: false;
};

export type EvergreenSimulation = {
  timezone: typeof LIMA_TIMEZONE;
  ruleId: string;
  title: string;
  cadence: EvergreenCadence;
  channels: string[];
  slots: EvergreenSimulatedSlot[];
  requiresA3Approval: true;
  dryRunOnly: true;
  liveAllowed: false;
  externalCallsMade: 0;
};

export class EvergreenWindowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EvergreenWindowError';
  }
}

const CHANNEL_ID = /^[A-Za-z][A-Za-z0-9_-]{0,79}$/;
const X_TOKENS = new Set(['x', 'twitter']);

const CHANNEL_ALIASES: Record<string, string> = {
  x: 'X',
  twitter: 'X',
  'x / twitter': 'X',
  xtwitter: 'X',
  threads: 'Threads',
  linkedin: 'LinkedIn',
  bluesky: 'Bluesky',
  instagram: 'Instagram',
  devto: 'Devto',
  'dev.to': 'Devto',
  hashnode: 'Hashnode',
  youtube: 'YouTube',
  substack: 'Substack',
  newsletter: 'Newsletter',
};

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const TUE_THU = [2, 4];

function windowOf(
  channel: CoreChannel,
  allowedDays: number[],
  startHour: number,
  endHour: number,
  maxPerDay: number,
  quietHoursNote: string,
): SchedulingWindow {
  return {
    channel,
    timezone: LIMA_TIMEZONE,
    allowedDays,
    startHour,
    endHour,
    quietHoursNote,
    maxPerDay,
    source: 'default',
    id: null,
    teamId: null,
    updatedAt: null,
  };
}

/** Built-in America/Lima windows. X and Threads use different hours on purpose. */
export const DEFAULT_SCHEDULING_WINDOWS: readonly SchedulingWindow[] = [
  windowOf(
    'X',
    ALL_DAYS,
    8,
    21,
    3,
    'Horario habitual en America/Lima. X queda separado de Threads.',
  ),
  windowOf(
    'Threads',
    ALL_DAYS,
    9,
    20,
    3,
    'Ventana propia de Threads, independiente de X.',
  ),
  windowOf('LinkedIn', WEEKDAYS, 8, 18, 1, 'Dias laborables en America/Lima.'),
  windowOf('Bluesky', ALL_DAYS, 9, 19, 2, 'Ventana abierta en America/Lima.'),
  windowOf('Instagram', ALL_DAYS, 11, 22, 2, 'Tarde y noche en America/Lima.'),
  windowOf('Devto', WEEKDAYS, 9, 17, 1, 'Publicacion tecnica en dias laborables.'),
  windowOf('Hashnode', WEEKDAYS, 9, 17, 1, 'Publicacion tecnica en dias laborables.'),
  windowOf('YouTube', ALL_DAYS, 12, 21, 1, 'Ventana de video en America/Lima.'),
  windowOf('Substack', TUE_THU, 8, 12, 1, 'Martes y jueves por la manana en Lima.'),
  windowOf(
    'Newsletter',
    TUE_THU,
    7,
    11,
    1,
    'Martes y jueves temprano en America/Lima.',
  ),
];

const pad2 = (value: number) => String(value).padStart(2, '0');

function tokensOf(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function canonicalizeChannel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new EvergreenWindowError('Channel name is empty.');
  const tokens = tokensOf(trimmed);
  const hasX = tokens.some((token) => X_TOKENS.has(token));
  const hasThreads = tokens.includes('threads');
  if (hasX && hasThreads) {
    throw new EvergreenWindowError(
      'X and Threads must stay on separate channels.',
    );
  }
  const lowered = trimmed.toLowerCase().replace(/\s+/g, ' ');
  const compact = lowered.replace(/[^a-z0-9]+/g, '');
  const alias = CHANNEL_ALIASES[lowered] ?? CHANNEL_ALIASES[compact];
  if (alias) return alias;
  if (hasX && tokens.every((token) => X_TOKENS.has(token))) return 'X';
  if (hasThreads && tokens.length === 1) return 'Threads';
  const core = CORE_CHANNELS.find(
    (channel) =>
      channel.toLowerCase() === lowered || channel.toLowerCase() === compact,
  );
  if (core) return core;
  if (!CHANNEL_ID.test(trimmed)) {
    throw new EvergreenWindowError(`Unsupported channel: ${trimmed}`);
  }
  return trimmed;
}

export function normalizeChannels(channels: readonly string[]): string[] {
  if (channels.length < 1 || channels.length > 12) {
    throw new EvergreenWindowError('Choose between 1 and 12 channels.');
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of channels) {
    const channel = canonicalizeChannel(raw);
    if (seen.has(channel)) continue;
    seen.add(channel);
    normalized.push(channel);
  }
  if (!normalized.length) {
    throw new EvergreenWindowError('Choose at least one channel.');
  }
  return normalized;
}

export function fallbackWindow(channel: string): SchedulingWindow {
  return {
    channel,
    timezone: LIMA_TIMEZONE,
    allowedDays: [...WEEKDAYS],
    startHour: 9,
    endHour: 18,
    quietHoursNote: 'Ventana laborable de respaldo en America/Lima.',
    maxPerDay: 1,
    source: 'default',
    id: null,
    teamId: null,
    updatedAt: null,
  };
}

export function mergeSchedulingWindows(
  saved: readonly SchedulingWindow[] = [],
): SchedulingWindow[] {
  const byChannel = new Map(saved.map((window) => [window.channel, window]));
  const merged = DEFAULT_SCHEDULING_WINDOWS.map(
    (window) => byChannel.get(window.channel) ?? window,
  );
  for (const window of saved) {
    if (!DEFAULT_SCHEDULING_WINDOWS.some((item) => item.channel === window.channel)) {
      merged.push(window);
    }
  }
  return merged;
}

export function resolveWindow(
  channel: string,
  windows: readonly SchedulingWindow[] = DEFAULT_SCHEDULING_WINDOWS,
): SchedulingWindow {
  return (
    windows.find((window) => window.channel === channel) ??
    DEFAULT_SCHEDULING_WINDOWS.find((window) => window.channel === channel) ??
    fallbackWindow(channel)
  );
}

function assertIso(isoUtc: string): number {
  const ms = Date.parse(isoUtc);
  if (!Number.isFinite(ms)) {
    throw new EvergreenWindowError('Invalid UTC timestamp.');
  }
  return ms;
}

function assertWindow(window: SchedulingWindow) {
  if (window.timezone !== LIMA_TIMEZONE) {
    throw new EvergreenWindowError('Scheduling windows must use America/Lima.');
  }
  if (
    !window.allowedDays.length ||
    window.allowedDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  ) {
    throw new EvergreenWindowError('allowedDays must list weekday numbers 0..6.');
  }
  if (
    !Number.isInteger(window.startHour) ||
    window.startHour < 0 ||
    window.startHour > 23 ||
    !Number.isInteger(window.endHour) ||
    window.endHour < 1 ||
    window.endHour > 24 ||
    window.endHour <= window.startHour
  ) {
    throw new EvergreenWindowError('Hour bounds must satisfy 0 <= start < end <= 24.');
  }
  if (
    !Number.isInteger(window.maxPerDay) ||
    window.maxPerDay < 1 ||
    window.maxPerDay > 24
  ) {
    throw new EvergreenWindowError('maxPerDay must be between 1 and 24.');
  }
}

export function isWithinSchedulingWindow(
  isoUtc: string,
  window: SchedulingWindow,
): boolean {
  assertWindow(window);
  const ms = Date.parse(isoUtc);
  if (!Number.isFinite(ms)) return false;
  const parts = getLimaParts(isoUtc);
  return (
    window.allowedDays.includes(parts.weekday) &&
    parts.hour >= window.startHour &&
    parts.hour < window.endHour
  );
}

export function nextValidSlotLima(
  startIsoUtc: string,
  window: SchedulingWindow,
): LimaSlot {
  assertWindow(window);
  const startMs = assertIso(startIsoUtc);
  const canonical = new Date(startMs).toISOString();
  if (isWithinSchedulingWindow(canonical, window)) {
    const parts = getLimaParts(canonical);
    return {
      isoUtc: canonical,
      limaIso: formatLimaIso(canonical),
      limaDate: parts.dateKey,
      limaTime: parts.timeLabel,
      shiftedByWindow: false,
    };
  }
  const origin = getLimaParts(canonical);
  for (let delta = 0; delta < 400; delta += 1) {
    const dateKey = addLimaDays(origin.dateKey, delta);
    const noon = limaDateTimeToUtcIso(dateKey, '12:00:00');
    if (!window.allowedDays.includes(getLimaParts(noon).weekday)) continue;
    const candidate = limaDateTimeToUtcIso(
      dateKey,
      `${pad2(window.startHour)}:00:00`,
    );
    if (Date.parse(candidate) < startMs) continue;
    const parts = getLimaParts(candidate);
    return {
      isoUtc: candidate,
      limaIso: formatLimaIso(candidate),
      limaDate: parts.dateKey,
      limaTime: parts.timeLabel,
      shiftedByWindow: true,
    };
  }
  throw new EvergreenWindowError(
    'No America/Lima slot was found within 400 days.',
  );
}

function addLimaMonths(dateKey: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new EvergreenWindowError('Invalid Lima date.');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1, 12));
  const lastDay = new Date(
    Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0, 12),
  ).getUTCDate();
  return `${cursor.getUTCFullYear()}-${pad2(cursor.getUTCMonth() + 1)}-${pad2(Math.min(day, lastDay))}`;
}

function cadenceDate(
  anchorDate: string,
  cadence: EvergreenCadence,
  index: number,
): string {
  if (cadence === 'daily') return addLimaDays(anchorDate, index);
  if (cadence === 'weekly') return addLimaDays(anchorDate, index * 7);
  if (cadence === 'biweekly') return addLimaDays(anchorDate, index * 14);
  return addLimaMonths(anchorDate, index);
}

function preferredInstant(dateKey: string, hour: number): string {
  return limaDateTimeToUtcIso(dateKey, `${pad2(hour)}:00:00`);
}

function assertScheduleInput(input: EvergreenScheduleInput) {
  if (!input.ruleId.trim()) throw new EvergreenWindowError('ruleId is required.');
  if (!(EVERGREEN_CADENCES as readonly string[]).includes(input.cadence)) {
    throw new EvergreenWindowError('Unsupported cadence.');
  }
  if (
    !Number.isInteger(input.maxRepeats) ||
    input.maxRepeats < 1 ||
    input.maxRepeats > 12
  ) {
    throw new EvergreenWindowError('maxRepeats must be between 1 and 12.');
  }
  if (
    !Number.isInteger(input.cooldownDays) ||
    input.cooldownDays < 1 ||
    input.cooldownDays > 60
  ) {
    throw new EvergreenWindowError('cooldownDays must be between 1 and 60.');
  }
  if (
    !Number.isInteger(input.preferredHourLima) ||
    input.preferredHourLima < 0 ||
    input.preferredHourLima > 23
  ) {
    throw new EvergreenWindowError('preferredHourLima must be between 0 and 23.');
  }
}

export function simulateEvergreenSchedule(
  input: EvergreenScheduleInput,
  windows: readonly SchedulingWindow[] = DEFAULT_SCHEDULING_WINDOWS,
): EvergreenSimulation {
  assertScheduleInput(input);
  const channels = normalizeChannels(input.channels);
  const merged = mergeSchedulingWindows(windows);
  const startIso = input.startIsoUtc ?? new Date().toISOString();
  const startMs = assertIso(startIso);
  const anchorDate = getLimaParts(new Date(startMs).toISOString()).dateKey;
  const ruleId = input.ruleId.trim();
  const slots: EvergreenSimulatedSlot[] = [];

  for (const channel of channels) {
    const window = resolveWindow(channel, merged);
    const placedDates: string[] = [];
    let previousDate: string | null = null;
    for (let occurrenceIndex = 0; occurrenceIndex < input.maxRepeats; occurrenceIndex += 1) {
      let nominalDate = cadenceDate(anchorDate, input.cadence, occurrenceIndex);
      if (previousDate) {
        const earliest = addLimaDays(previousDate, input.cooldownDays);
        if (nominalDate < earliest) nominalDate = earliest;
      }
      let nominalIso = preferredInstant(nominalDate, input.preferredHourLima);
      let guard = 0;
      while (Date.parse(nominalIso) < startMs) {
        nominalDate = addLimaDays(nominalDate, 1);
        nominalIso = preferredInstant(nominalDate, input.preferredHourLima);
        guard += 1;
        if (guard > 400) {
          throw new EvergreenWindowError('Could not place a slot after the start instant.');
        }
      }
      let slot = nextValidSlotLima(nominalIso, window);
      guard = 0;
      while (placedDates.filter((date) => date === slot.limaDate).length >= window.maxPerDay) {
        nominalDate = addLimaDays(slot.limaDate, 1);
        nominalIso = preferredInstant(nominalDate, input.preferredHourLima);
        slot = nextValidSlotLima(nominalIso, window);
        guard += 1;
        if (guard > 400) {
          throw new EvergreenWindowError('Could not satisfy maxPerDay for this channel.');
        }
      }
      placedDates.push(slot.limaDate);
      previousDate = slot.limaDate;
      slots.push({
        ...slot,
        ruleId,
        channel,
        occurrenceIndex,
        dedupKey: `evergreen:${ruleId}:${occurrenceIndex}:${channel}`,
        requiresA3Approval: true,
        dryRunOnly: true,
        liveAllowed: false,
      });
    }
  }

  return {
    timezone: LIMA_TIMEZONE,
    ruleId,
    title: input.title?.trim() || ruleId,
    cadence: input.cadence,
    channels,
    slots,
    requiresA3Approval: true,
    dryRunOnly: true,
    liveAllowed: false,
    externalCallsMade: 0,
  };
}
