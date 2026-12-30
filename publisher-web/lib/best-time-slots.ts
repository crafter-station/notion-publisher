import {
  DEFAULT_SCHEDULING_WINDOWS,
  nextValidSlotLima,
  resolveWindow,
  type SchedulingWindow,
} from './evergreen-windows';
import {
  addLimaDays,
  formatLimaIso,
  formatLimaStamp,
  getLimaParts,
  limaDateTimeToUtcIso,
  LIMA_TIMEZONE_LABEL,
} from './schedule-stagger';

export type BestTimeSlot = {
  /** 24-hour HH:mm wall-clock time in America/Lima (UTC-5). */
  time: string;
  /** Concise label for UI buttons and tooltips. */
  label: string;
  /** Reason for suggesting this time. */
  rationale: string;
};

export type BestTimeSuggestion = {
  /** ISO 8601 timestamp with exact -05:00 America/Lima offset. */
  iso: string;
  /** Human-readable timestamp label in America/Lima. */
  limaLabel: string;
  /** Concise rationale for the selected window. */
  rationale: string;
};

export type UpcomingBestTimeSlot = BestTimeSlot & BestTimeSuggestion;

const CHANNEL_ALIASES: Record<string, string> = {
  x: 'X',
  twitter: 'X',
  linkedin: 'LinkedIn',
  instagram: 'Instagram',
  threads: 'Threads',
  bluesky: 'Bluesky',
  mastodon: 'Mastodon',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  reddit: 'Reddit',
  devto: 'Devto',
  'dev.to': 'Devto',
  hashnode: 'Hashnode',
  medium: 'Medium',
  ghost: 'Ghost',
  substack: 'Substack',
  email: 'Email',
  resend: 'Email',
  producthunt: 'ProductHunt',
  'product hunt': 'ProductHunt',
  ph: 'ProductHunt',
  hackernews: 'HackerNews',
  'hacker news': 'HackerNews',
  hn: 'HackerNews',
};

const DEFAULT_SLOTS: readonly BestTimeSlot[] = [
  {
    time: '09:00',
    label: '09:00 Lima · Morning',
    rationale: 'Start of the workday in Lima.',
  },
  {
    time: '13:00',
    label: '13:00 Lima · Midday',
    rationale: 'People check their phones and computers over lunch.',
  },
  {
    time: '18:30',
    label: '18:30 Lima · Evening',
    rationale: 'End of the workday in Lima.',
  },
];

const CHANNEL_BEST_TIME_SLOTS: Record<string, readonly BestTimeSlot[]> = {
  X: [
    {
      time: '09:00',
      label: '09:00 Lima · Morning',
      rationale: 'Morning reading peaks in Peru and on the US East Coast.',
    },
    {
      time: '12:30',
      label: '12:30 Lima · Midday',
      rationale: 'Readers check in during short lunch breaks.',
    },
    {
      time: '18:30',
      label: '18:30 Lima · Threads',
      rationale: 'Readers catch up on threads after work.',
    },
  ],
  LinkedIn: [
    {
      time: '08:30',
      label: '08:30 Lima · Business',
      rationale: 'Reach professionals before meetings, especially Tuesday through Thursday.',
    },
    {
      time: '12:00',
      label: '12:00 Lima · Lunch break',
      rationale: 'Midday check-in for professionals in Latin America and the US.',
    },
    {
      time: '17:30',
      label: '17:30 Lima · Evening',
      rationale: 'Readers catch up on case studies and launches after work.',
    },
  ],
  Instagram: [
    {
      time: '11:30',
      label: '11:30 Lima · Late morning',
      rationale: 'A good time for people to discover carousels.',
    },
    {
      time: '15:00',
      label: '15:00 Lima · Afternoon',
      rationale: 'Viewers watch Reels and save visual posts throughout the afternoon.',
    },
    {
      time: '19:30',
      label: '19:30 Lima · Prime time',
      rationale: 'Mobile viewing peaks in the evening in Lima.',
    },
  ],
  Threads: [
    {
      time: '09:00',
      label: '09:00 Lima · Morning',
      rationale: 'Start the day with quick replies and conversations.',
    },
    {
      time: '13:00',
      label: '13:00 Lima · After lunch',
      rationale: 'Short posts and replies pick up after lunch.',
    },
    {
      time: '19:00',
      label: '19:00 Lima · Evening',
      rationale: 'Creative and tech communities stay active in the evening.',
    },
  ],
  Bluesky: [
    {
      time: '09:30',
      label: '09:30 Lima · Tech',
      rationale: 'Readers in Latin America and the US are online at the same time.',
    },
    {
      time: '14:00',
      label: '14:00 Lima · Afternoon',
      rationale: 'A quieter chronological feed gives posts more visibility.',
    },
    {
      time: '18:30',
      label: '18:30 Lima · Evening',
      rationale: 'Reposts and open web discussions pick up after work.',
    },
  ],
  Mastodon: [
    {
      time: '09:00',
      label: '09:00 Lima · Europe + LatAm',
      rationale: 'Afternoon in Europe overlaps with morning in the Americas.',
    },
    {
      time: '13:00',
      label: '13:00 Lima · Midday',
      rationale: 'Tech communities on federated servers stay active around noon.',
    },
    {
      time: '18:00',
      label: '18:00 Lima · Afternoon',
      rationale: 'Posts are easy to find in chronological feeds in the afternoon.',
    },
  ],
  YouTube: [
    {
      time: '12:00',
      label: '12:00 Lima · Indexing',
      rationale: 'Allow time for indexing before the evening peak.',
    },
    {
      time: '16:00',
      label: '16:00 Lima · Before peak',
      rationale: 'Post two to three hours before peak evening viewing.',
    },
    {
      time: '19:00',
      label: '19:00 Lima · Prime time',
      rationale: 'Video and Shorts viewing peaks in Lima.',
    },
  ],
  TikTok: [
    {
      time: '11:00',
      label: '11:00 Lima · Late morning',
      rationale: 'Educational clips can reach the For You feed before lunch.',
    },
    {
      time: '16:00',
      label: '16:00 Lima · Afternoon',
      rationale: 'Mobile viewing picks up through the afternoon.',
    },
    {
      time: '20:00',
      label: '20:00 Lima · Evening',
      rationale: 'Watch time and shares peak in Peru.',
    },
  ],
  Reddit: [
    {
      time: '08:30',
      label: '08:30 Lima · US morning',
      rationale: 'Voting peaks in technical subreddits in the morning.',
    },
    {
      time: '12:00',
      label: '12:00 Lima · Midday',
      rationale: 'Developer communities get a second wave of activity.',
    },
    {
      time: '17:00',
      label: '17:00 Lima · Afternoon',
      rationale: 'A good time for demos, feedback and discussion.',
    },
  ],
  Devto: [
    {
      time: '09:00',
      label: '09:00 Lima · Developer morning',
      rationale: 'Technical readers check in before work, especially Tuesday through Thursday.',
    },
    {
      time: '13:30',
      label: '13:30 Lima · Developer afternoon',
      rationale: 'The main developer feed sees steady traffic.',
    },
  ],
  Hashnode: [
    {
      time: '09:30',
      label: '09:30 Lima · Morning',
      rationale: 'Readers browse technical articles and subscribe in the morning.',
    },
    {
      time: '14:00',
      label: '14:00 Lima · Afternoon',
      rationale: 'Readers have time for longer tutorials and architecture guides.',
    },
  ],
  Medium: [
    {
      time: '08:30',
      label: '08:30 Lima · Digest',
      rationale: 'Morning readers catch up on essays and newsletters.',
    },
    {
      time: '13:00',
      label: '13:00 Lima · Midday',
      rationale: 'Lunch breaks leave time for longer reads.',
    },
  ],
  Ghost: [
    {
      time: '08:30',
      label: '08:30 Lima · Newsletter',
      rationale: 'Readers open newsletters at the start of the workday.',
    },
    {
      time: '11:00',
      label: '11:00 Lima · Late morning',
      rationale: 'Avoid the 08:00 inbox rush.',
    },
  ],
  Substack: [
    {
      time: '08:30',
      label: '08:30 Lima · Newsletter',
      rationale: 'Inbox opens peak in the morning, especially Tuesday through Thursday.',
    },
    {
      time: '11:00',
      label: '11:00 Lima · Reading',
      rationale: 'Readers spend time on the Substack site and app.',
    },
  ],
  Email: [
    {
      time: '09:00',
      label: '09:00 Lima · Inbox',
      rationale: 'Readers open and click through emails as they start work.',
    },
    {
      time: '14:00',
      label: '14:00 Lima · Afternoon',
      rationale: 'Inboxes are quieter after lunch.',
    },
  ],
  ProductHunt: [
    {
      time: '02:01',
      label: '02:01 Lima · 00:01 PT',
      rationale:
        'Product Hunt resets at 00:01 PT (02:01 Lima), giving launches a full 24 hours of voting.',
    },
  ],
  HackerNews: [
    {
      time: '09:00',
      label: '09:00 Lima · HN front page',
      rationale:
        'Morning readers are active on Show HN and technical posts.',
    },
  ],
};

function normalizeChannelId(channelId: string): string {
  const trimmed = channelId.trim();
  if (!trimmed) return '';
  if (Object.hasOwn(CHANNEL_BEST_TIME_SLOTS, trimmed)) return trimmed;
  const alias = CHANNEL_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;
  return trimmed;
}

function resolveFromMs(fromIso?: string): number {
  if (fromIso === undefined) return Date.now();
  const parsed = Date.parse(fromIso);
  if (!Number.isFinite(parsed)) {
    throw new RangeError('Invalid ISO timestamp passed to best-time helper.');
  }
  return parsed;
}

function nextOccurrenceForSlot(
  slot: BestTimeSlot,
  fromMs: number,
): { candidateMs: number; suggestion: BestTimeSuggestion } {
  const startDateKey = getLimaParts(new Date(fromMs)).dateKey;
  for (let dayOffset = 0; dayOffset <= 2; dayOffset += 1) {
    const candidateDate = addLimaDays(startDateKey, dayOffset);
    const utcIso = limaDateTimeToUtcIso(candidateDate, slot.time);
    const candidateMs = Date.parse(utcIso);
    if (candidateMs > fromMs) {
      const iso = formatLimaIso(new Date(candidateMs));
      return {
        candidateMs,
        suggestion: {
          iso,
          limaLabel: `${formatLimaStamp(iso)} · ${LIMA_TIMEZONE_LABEL}`,
          rationale: slot.rationale,
        },
      };
    }
  }
  const fallbackDate = addLimaDays(startDateKey, 1);
  const fallbackIso = formatLimaIso(
    new Date(Date.parse(limaDateTimeToUtcIso(fallbackDate, slot.time))),
  );
  return {
    candidateMs: Date.parse(fallbackIso),
    suggestion: {
      iso: fallbackIso,
      limaLabel: `${formatLimaStamp(fallbackIso)} · ${LIMA_TIMEZONE_LABEL}`,
      rationale: slot.rationale,
    },
  };
}

/**
 * Return deterministic, research-backed recommended publishing windows
 * in America/Lima (UTC-5) for the requested channel.
 */
export function getBestTimeSlots(channelId: string): readonly BestTimeSlot[] {
  const canonical = normalizeChannelId(channelId);
  return CHANNEL_BEST_TIME_SLOTS[canonical] ?? DEFAULT_SLOTS;
}

/**
 * Compute the next recommended publishing slot strictly after `fromIso`
 * (defaults to now) formatted with an exact -05:00 America/Lima offset.
 */
export function suggestNextBestSlotLima(
  channelId: string,
  fromIso?: string,
): BestTimeSuggestion {
  const fromMs = resolveFromMs(fromIso);
  const slots = getBestTimeSlots(channelId);
  let best: { candidateMs: number; suggestion: BestTimeSuggestion } | null =
    null;

  for (const slot of slots) {
    const candidate = nextOccurrenceForSlot(slot, fromMs);
    if (!best || candidate.candidateMs < best.candidateMs) {
      best = candidate;
    }
  }

  return best!.suggestion;
}

/**
 * Return every recommended window for a channel mapped to its next upcoming
 * America/Lima occurrence, sorted chronologically.
 */
export function getUpcomingBestTimeSlotsLima(
  channelId: string,
  fromIso?: string,
): UpcomingBestTimeSlot[] {
  const fromMs = resolveFromMs(fromIso);
  return getBestTimeSlots(channelId)
    .map((slot) => {
      const { candidateMs, suggestion } = nextOccurrenceForSlot(slot, fromMs);
      return {
        candidateMs,
        entry: { ...slot, ...suggestion },
      };
    })
    .sort((a, b) => a.candidateMs - b.candidateMs)
    .map((item) => item.entry);
}

function windowAwareScore(input: {
  fitsWindow: boolean;
  hourFits: boolean;
  dayFits: boolean;
  delayHours: number;
  index: number;
  catalogLength: number;
}): number {
  const closeness = Math.max(0, 240 - Math.round(input.delayHours * 10));
  return (
    (input.fitsWindow ? 1000 : 0) +
    (input.hourFits ? 200 : 0) +
    (input.dayFits ? 100 : 0) +
    closeness +
    (input.catalogLength - input.index) * 3
  );
}

/**
 * Score each America/Lima catalog time against one scheduling window.
 * A slot that is already inside the window keeps its instant. Otherwise the
 * suggestion moves to the next allowed Lima day at the window start, then
 * forward again while that day is already at maxPerDay. Catalog order is
 * preserved so each button stays tied to its recommended clock time.
 */
export function suggestBestTimeSlotsForWindow(
  window: SchedulingWindow,
  dateKey: string,
  countsByDate: Readonly<Record<string, number>> = {},
  afterIso?: string,
) {
  const after = afterIso === undefined ? -Infinity : resolveFromMs(afterIso);
  const today = afterIso ? getLimaParts(afterIso).dateKey : dateKey;
  const start = dateKey < today ? today : dateKey;
  const catalog = getBestTimeSlots(window.channel);

  return catalog.map((slot, index) => {
    const original = limaDateTimeToUtcIso(start, slot.time);
    const originalParts = getLimaParts(original);
    let nextSlot = nextValidSlotLima(original, window);
    if (Date.parse(nextSlot.isoUtc) <= after) {
      nextSlot = nextValidSlotLima(
        limaDateTimeToUtcIso(addLimaDays(start, 1), slot.time),
        window,
      );
    }
    while ((countsByDate[nextSlot.limaDate] ?? 0) >= window.maxPerDay) {
      nextSlot = nextValidSlotLima(
        limaDateTimeToUtcIso(addLimaDays(nextSlot.limaDate, 1), '00:00'),
        window,
      );
    }
    const fitsWindow =
      nextSlot.limaDate === dateKey && nextSlot.isoUtc === original;
    const hourFits =
      originalParts.hour >= window.startHour &&
      originalParts.hour < window.endHour;
    const dayFits = window.allowedDays.includes(originalParts.weekday);
    const delayHours = Math.max(
      0,
      (Date.parse(nextSlot.isoUtc) - Date.parse(original)) / 3_600_000,
    );
    return {
      ...slot,
      fitsWindow,
      score: windowAwareScore({
        fitsWindow,
        hourFits,
        dayFits,
        delayHours,
        index,
        catalogLength: catalog.length,
      }),
      nextSlot: { ...nextSlot, shiftedByWindow: !fitsWindow },
      hourLima: Number(nextSlot.limaTime.slice(0, 2)),
      quietHoursNote: window.quietHoursNote,
      maxPerDay: window.maxPerDay,
    };
  });
}

export type NextFreeLimaSlot = {
  /** ISO 8601 timestamp with exact -05:00 America/Lima offset. */
  iso: string;
  /** Canonical UTC ISO 8601 timestamp. */
  utcIso: string;
  /** YYYY-MM-DD in America/Lima. */
  limaDate: string;
  /** HH:mm in America/Lima. */
  limaTime: string;
  /** Short weekday label in America/Lima, e.g. "Thu". */
  weekdayShort: string;
  /** Concise UI chip text, e.g. "Next free Lima slot: Thu 09:00 Lima". */
  chipLabel: string;
  /** Number of occupied slots or full days skipped. */
  skippedCount: number;
};

const FALLBACK_LIMA_TIMES = ['09:00', '13:00', '18:30'] as const;
const SLOT_COLLISION_MS = 15 * 60_000;

/**
 * Find the next available future America/Lima publishing slot for a channel
 * respecting its configured evergreen/scheduling window while skipping
 * occupied timestamps and days that have already reached maxPerDay.
 */
export function findNextFreeLimaSlot(
  channelId: string,
  options: {
    windows?: readonly SchedulingWindow[];
    occupiedTimestamps?: readonly string[];
    countsByDate?: Readonly<Record<string, number>>;
    fromIso?: string;
  } = {},
): NextFreeLimaSlot {
  const fromMs = resolveFromMs(options.fromIso);
  const canonical = normalizeChannelId(channelId) || channelId;
  const window = resolveWindow(
    canonical,
    options.windows?.length ? options.windows : DEFAULT_SCHEDULING_WINDOWS,
  );
  const pad2 = (value: number) => String(value).padStart(2, '0');

  const candidateSet = new Set<string>();
  const addIfInWindow = (hhmm: string) => {
    const hour = Number(hhmm.slice(0, 2));
    if (
      Number.isInteger(hour) &&
      hour >= window.startHour &&
      hour < window.endHour
    ) {
      candidateSet.add(hhmm);
    }
  };
  for (const slot of getBestTimeSlots(canonical)) {
    addIfInWindow(slot.time);
  }
  for (const fallbackTime of FALLBACK_LIMA_TIMES) {
    addIfInWindow(fallbackTime);
  }
  if (candidateSet.size === 0) {
    candidateSet.add(`${pad2(window.startHour)}:00`);
  }
  const candidateTimes = [...candidateSet].sort((a, b) => a.localeCompare(b));

  const occupiedMsList = (options.occupiedTimestamps ?? [])
    .map((ts) => Date.parse(ts))
    .filter((ms) => Number.isFinite(ms));
  const countsByDate = options.countsByDate ?? {};
  const startDateKey = getLimaParts(new Date(fromMs)).dateKey;
  const weekdayFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    weekday: 'short',
  });
  const shortDateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    month: 'short',
    day: 'numeric',
  });

  let skippedCount = 0;
  for (let dayOffset = 0; dayOffset <= 120; dayOffset += 1) {
    const dateKey = addLimaDays(startDateKey, dayOffset);
    const noonIso = limaDateTimeToUtcIso(dateKey, '12:00');
    const weekday = getLimaParts(noonIso).weekday;
    if (!window.allowedDays.includes(weekday)) continue;
    if ((countsByDate[dateKey] ?? 0) >= window.maxPerDay) {
      skippedCount += 1;
      continue;
    }
    for (const time of candidateTimes) {
      const utcIso = limaDateTimeToUtcIso(dateKey, time);
      const candidateMs = Date.parse(utcIso);
      if (candidateMs <= fromMs + 60_000) continue;
      const collides = occupiedMsList.some(
        (occupiedMs) => Math.abs(occupiedMs - candidateMs) < SLOT_COLLISION_MS,
      );
      if (collides) {
        skippedCount += 1;
        continue;
      }
      const iso = formatLimaIso(new Date(candidateMs));
      const weekdayShort = weekdayFormatter.format(new Date(candidateMs));
      const dateSuffix =
        dayOffset >= 7
          ? ` (${shortDateFormatter.format(new Date(candidateMs))})`
          : '';
      return {
        iso,
        utcIso,
        limaDate: dateKey,
        limaTime: time,
        weekdayShort,
        chipLabel: `Next free Lima slot: ${weekdayShort} ${time} Lima${dateSuffix}`,
        skippedCount,
      };
    }
  }

  // Guaranteed deterministic fallback even if 120 days were completely full.
  const fallback = suggestNextBestSlotLima(
    canonical,
    new Date(fromMs + 121 * 86_400_000).toISOString(),
  );
  const fallbackMs = Date.parse(fallback.iso);
  const fallbackParts = getLimaParts(fallback.iso);
  const weekdayShort = weekdayFormatter.format(new Date(fallbackMs));
  return {
    iso: fallback.iso,
    utcIso: new Date(fallbackMs).toISOString(),
    limaDate: fallbackParts.dateKey,
    limaTime: fallbackParts.timeLabel,
    weekdayShort,
    chipLabel: `Next free Lima slot: ${weekdayShort} ${fallbackParts.timeLabel} Lima`,
    skippedCount,
  };
}
