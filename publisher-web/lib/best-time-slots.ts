import { nextValidSlotLima, type SchedulingWindow } from './evergreen-windows';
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
  /** Concise Spanish label for UI buttons and tooltips. */
  label: string;
  /** Research-backed Spanish rationale without em dashes. */
  rationale: string;
};

export type BestTimeSuggestion = {
  /** ISO 8601 timestamp with exact -05:00 America/Lima offset. */
  iso: string;
  /** Human-readable Spanish timestamp label in America/Lima. */
  limaLabel: string;
  /** Concise Spanish rationale for the selected window. */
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
    label: '09:00 Lima · Mañana',
    rationale: 'Ventana general de apertura laboral en America/Lima.',
  },
  {
    time: '13:00',
    label: '13:00 Lima · Mediodía',
    rationale: 'Pausa de mediodía con alta revisión en escritorio y móvil.',
  },
  {
    time: '18:30',
    label: '18:30 Lima · Cierre',
    rationale: 'Bloque vespertino de cierre de jornada en America/Lima.',
  },
];

const CHANNEL_BEST_TIME_SLOTS: Record<string, readonly BestTimeSlot[]> = {
  X: [
    {
      time: '09:00',
      label: '09:00 Lima · Arranque',
      rationale: 'Pico de lectura matutina en Perú y costa este de EE. UU.',
    },
    {
      time: '12:30',
      label: '12:30 Lima · Mediodía',
      rationale: 'Alta interacción en pausas cortas de almuerzo.',
    },
    {
      time: '18:30',
      label: '18:30 Lima · Hilos',
      rationale: 'Mayor conversación y lectura de hilos al cerrar la jornada.',
    },
  ],
  LinkedIn: [
    {
      time: '08:30',
      label: '08:30 Lima · Profesional',
      rationale: 'Primer bloque B2B antes de reuniones (fuerte mar-jue).',
    },
    {
      time: '12:00',
      label: '12:00 Lima · Pausa',
      rationale: 'Revisión profesional de mediodía en LatAm y EE. UU.',
    },
    {
      time: '17:30',
      label: '17:30 Lima · Cierre',
      rationale: 'Lectura de casos y lanzamientos al finalizar el día laboral.',
    },
  ],
  Instagram: [
    {
      time: '11:30',
      label: '11:30 Lima · Media mañana',
      rationale: 'Buen alcance inicial en carruseles y descubrimiento.',
    },
    {
      time: '15:00',
      label: '15:00 Lima · Tarde',
      rationale: 'Retención estable en Reels y guardados de piezas visuales.',
    },
    {
      time: '19:30',
      label: '19:30 Lima · Prime',
      rationale: 'Pico nocturno de consumo móvil en America/Lima.',
    },
  ],
  Threads: [
    {
      time: '09:00',
      label: '09:00 Lima · Mañana',
      rationale: 'Respuestas tempranas y conversación ligera al iniciar el día.',
    },
    {
      time: '13:00',
      label: '13:00 Lima · Sobremesa',
      rationale: 'Mayor densidad de publicaciones breves y respuestas.',
    },
    {
      time: '19:00',
      label: '19:00 Lima · Noche',
      rationale: 'Interacción constante en comunidades creativas y tech.',
    },
  ],
  Bluesky: [
    {
      time: '09:30',
      label: '09:30 Lima · Mañana tech',
      rationale: 'Solapamiento activo entre comunidad de LatAm y EE. UU.',
    },
    {
      time: '14:00',
      label: '14:00 Lima · Tarde',
      rationale: 'Feed cronológico con buena visibilidad y menos saturación.',
    },
    {
      time: '18:30',
      label: '18:30 Lima · Cierre',
      rationale: 'Pico vespertino de reposts y debates open-web.',
    },
  ],
  Mastodon: [
    {
      time: '09:00',
      label: '09:00 Lima · EU + LatAm',
      rationale: 'Coincide con la tarde europea y el arranque americano.',
    },
    {
      time: '13:00',
      label: '13:00 Lima · Mediodía',
      rationale: 'Actividad estable en instancias técnicas federadas.',
    },
    {
      time: '18:00',
      label: '18:00 Lima · Tarde',
      rationale: 'Buena visibilidad en timelines cronológicos de tarde.',
    },
  ],
  YouTube: [
    {
      time: '12:00',
      label: '12:00 Lima · Indexación',
      rationale: 'Da margen de indexación antes del pico de tarde-noche.',
    },
    {
      time: '16:00',
      label: '16:00 Lima · Pre-prime',
      rationale: 'Ventana óptima 2 a 3 h antes del consumo máximo nocturno.',
    },
    {
      time: '19:00',
      label: '19:00 Lima · Prime',
      rationale: 'Mayor volumen de reproducción de videos y Shorts en Lima.',
    },
  ],
  TikTok: [
    {
      time: '11:00',
      label: '11:00 Lima · Media mañana',
      rationale: 'Arranque favorable en Para Ti para clips educativos.',
    },
    {
      time: '16:00',
      label: '16:00 Lima · Tarde',
      rationale: 'Incremento sostenido de sesiones móviles por la tarde.',
    },
    {
      time: '20:00',
      label: '20:00 Lima · Noche',
      rationale: 'Pico nocturno de retención y compartidos en Perú.',
    },
  ],
  Reddit: [
    {
      time: '08:30',
      label: '08:30 Lima · Ola US',
      rationale: 'Captura el pico matutino de votos en subreddits técnicos.',
    },
    {
      time: '12:00',
      label: '12:00 Lima · Mediodía',
      rationale: 'Segundo bloque de actividad en comunidades de desarrollo.',
    },
    {
      time: '17:00',
      label: '17:00 Lima · Tarde',
      rationale: 'Buena tracción para demos, feedback y discusiones.',
    },
  ],
  Devto: [
    {
      time: '09:00',
      label: '09:00 Lima · Mañana dev',
      rationale: 'Lectura técnica de inicio de jornada (óptimo mar-jue).',
    },
    {
      time: '13:30',
      label: '13:30 Lima · Tarde dev',
      rationale: 'Tráfico sostenido en el feed principal de desarrolladores.',
    },
  ],
  Hashnode: [
    {
      time: '09:30',
      label: '09:30 Lima · Mañana',
      rationale: 'Mayor lectura de artículos técnicos y suscripciones.',
    },
    {
      time: '14:00',
      label: '14:00 Lima · Tarde',
      rationale: 'Segundo bloque para guías largas y arquitectura.',
    },
  ],
  Medium: [
    {
      time: '08:30',
      label: '08:30 Lima · Digest',
      rationale: 'Alineado con la lectura matutina de ensayos y boletines.',
    },
    {
      time: '13:00',
      label: '13:00 Lima · Mediodía',
      rationale: 'Pausa de lectura prolongada con baja fricción.',
    },
  ],
  Ghost: [
    {
      time: '08:30',
      label: '08:30 Lima · Boletín',
      rationale: 'Alta tasa de apertura al iniciar el día laboral.',
    },
    {
      time: '11:00',
      label: '11:00 Lima · Media mañana',
      rationale: 'Envío limpio fuera de la saturación de las 08:00.',
    },
  ],
  Substack: [
    {
      time: '08:30',
      label: '08:30 Lima · Newsletter',
      rationale: 'Máxima apertura en bandeja de entrada (fuerte mar-jue).',
    },
    {
      time: '11:00',
      label: '11:00 Lima · Lectura',
      rationale: 'Consumo pausado en web y app de Substack.',
    },
  ],
  Email: [
    {
      time: '09:00',
      label: '09:00 Lima · Inbox',
      rationale: 'Mayor tasa de apertura y clics al abrir el correo laboral.',
    },
    {
      time: '14:00',
      label: '14:00 Lima · Tarde',
      rationale: 'Segundo bloque con bandeja más despejada.',
    },
  ],
  ProductHunt: [
    {
      time: '02:01',
      label: '02:01 Lima · 00:01 PT',
      rationale:
        'Reinicio diario de Product Hunt (00:01 PT = 02:01 Lima) para aprovechar las 24 h de votación.',
    },
  ],
  HackerNews: [
    {
      time: '09:00',
      label: '09:00 Lima · Portada HN',
      rationale:
        'Ventana matutina de máxima tracción para Show HN y artículos técnicos.',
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
