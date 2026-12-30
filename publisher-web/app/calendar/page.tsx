'use client';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Globe,
  ListTodo,
  ShieldCheck,
} from 'lucide-react';
import {
  addLimaDays,
  formatLimaDayLabel,
  getLimaParts,
  LIMA_TIMEZONE_LABEL,
  limaDateTimeToUtcIso,
  limaWeekStart,
} from '../../lib/schedule-stagger';
import { suggestBestTimeSlotsForWindow } from '../../lib/best-time-slots';
import { resolveWindow, type SchedulingWindow } from '../../lib/evergreen-windows';
import { CalendarDetailDrawer } from '../../components/calendar-detail-drawer';
import { EvergreenWindowsPanel } from '../../components/evergreen-windows-panel';
import {
  Badge,
  Logo,
  channel,
  provider,
  request,
  useList,
  type Connector,
  type Draft,
  type Item,
  type Run,
  type Simulation,
} from '../../components/dispatch-ui';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
} from '../../components/empty-state-card';

type CalendarView = 'week' | 'month' | 'agenda';
type A3Filter = 'all' | 'approved' | 'pending';

type CalendarEntry = {
  key: string;
  run: Run;
  scheduledAt: string;
  limaDate: string;
  limaTime: string;
  items: Item[];
};

const emptySubscribe = () => () => {};
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

function firstOfLimaMonth(dateKey: string): string {
  return dateKey.slice(0, 8) + '01';
}

function shiftLimaMonth(dateKey: string, deltaMonths: number): string {
  const [y, m] = dateKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1 + deltaMonths, 1, 12, 0, 0));
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

function formatLimaMonthTitle(dateKey: string): string {
  const iso = limaDateTimeToUtcIso(firstOfLimaMonth(dateKey), '12:00');
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
}

function formatLimaShortDay(dateKey: string): string {
  const iso = limaDateTimeToUtcIso(dateKey, '12:00');
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

export default function Calendar() {
  // The server clock may be on a different day from the browser.
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  return hydrated ? (
    <LocalCalendar />
  ) : (
    <div className="op op-page">Cargando calendario…</div>
  );
}

function LocalCalendar() {
  const queue = useList<Run>('queue');
  const drafts = useList<Draft>('drafts');
  const catalog = useList<Connector>('connectors');
  const { reload: reloadQueue } = queue;
  const { reload: reloadDrafts } = drafts;

  useEffect(() => {
    const onDemoChanged = () => {
      reloadQueue();
      reloadDrafts();
    };
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, [reloadQueue, reloadDrafts]);

  const todayKey = getLimaParts(new Date()).dateKey;
  const [focusKey, setFocusKey] = useState(todayKey);
  const [view, setView] = useState<CalendarView>('month');
  const [channelFilter, setChannelFilter] = useState('');
  const [connectorFilter, setConnectorFilter] = useState('');
  const [a3Filter, setA3Filter] = useState<A3Filter>('all');
  const [selected, setSelected] = useState<{
    runId: string;
    itemId: string | null;
    scheduledAt: string;
  } | null>(null);

  const [windows, setWindows] = useState<SchedulingWindow[] | null>(null);
  const [draftId, setDraftId] = useState('');
  const [destination, setDestination] = useState('X');
  const [time, setTime] = useState('09:00');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const allScheduledRuns = queue.data.filter(
    (r) =>
      r.status !== 'canceled' &&
      (Boolean(r.scheduledAt) || r.items.some((i) => Boolean(i.scheduledAt))),
  );

  // Build per-slot entries grouped by (run, effectiveScheduledAt) so same-time
  // batches stay compact while staggered items appear at their own Lima slots.
  const countsByDate: Record<string, number> = {};
  const entries: CalendarEntry[] = [];
  for (const run of allScheduledRuns) {
    const bySlot = new Map<string, Item[]>();
    for (const item of run.items) {
      const effectiveAt = item.scheduledAt ?? run.scheduledAt;
      if (!effectiveAt) continue;
      if (item.channelId === destination && item.status !== 'canceled') {
        const day = getLimaParts(effectiveAt).dateKey;
        countsByDate[day] = (countsByDate[day] ?? 0) + 1;
      }
      if (channelFilter && item.channelId !== channelFilter) continue;
      if (connectorFilter && item.connectorId !== connectorFilter) continue;
      if (a3Filter === 'approved' && item.a3Status !== 'approved_once') {
        continue;
      }
      if (a3Filter === 'pending' && item.a3Status === 'approved_once') {
        continue;
      }
      const list = bySlot.get(effectiveAt) ?? [];
      list.push(item);
      bySlot.set(effectiveAt, list);
    }
    for (const [scheduledAt, items] of bySlot.entries()) {
      const parts = getLimaParts(scheduledAt);
      entries.push({
        key: `${run.id}::${scheduledAt}`,
        run,
        scheduledAt,
        limaDate: parts.dateKey,
        limaTime: parts.timeLabel,
        items,
      });
    }
  }
  entries.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  const activeWindow = windows && resolveWindow(destination, windows);
  const suggestions = activeWindow && !queue.busy && !queue.error
    ? suggestBestTimeSlotsForWindow(
        activeWindow,
        focusKey,
        countsByDate,
        new Date().toISOString(),
      )
    : [];

  const availableChannels = [
    ...new Set([
      ...catalog.data.flatMap((c) => c.channels),
      ...allScheduledRuns.flatMap((r) => r.items.map((i) => i.channelId)),
    ]),
  ].sort((a, b) => channel(a).localeCompare(channel(b), 'es'));

  const availableConnectors = [
    ...new Set([
      ...catalog.data.map((c) => c.id),
      ...allScheduledRuns.flatMap((r) => r.items.map((i) => i.connectorId)),
    ]),
  ].sort((a, b) => provider(a).localeCompare(provider(b), 'es'));

  const monthFirst = firstOfLimaMonth(focusKey);
  const gridStart = limaWeekStart(view === 'week' ? focusKey : monthFirst);
  const days = Array.from({ length: view === 'week' ? 7 : 42 }, (_, i) =>
    addLimaDays(gridStart, i),
  );

  const chosenRun = selected
    ? queue.data.find((r) => r.id === selected.runId && r.status !== 'canceled')
    : undefined;

  const hasActiveFilters =
    Boolean(channelFilter) || Boolean(connectorFilter) || a3Filter !== 'all';

  function move(delta: number) {
    if (view === 'month') {
      setFocusKey(shiftLimaMonth(focusKey, delta));
    } else {
      setFocusKey(addLimaDays(focusKey, delta * 7));
    }
    setSelected(null);
  }

  function openEntry(entry: CalendarEntry) {
    setSelected({
      runId: entry.run.id,
      itemId: entry.items.length === 1 ? (entry.items[0].id ?? null) : null,
      scheduledAt: entry.scheduledAt,
    });
    setFocusKey(entry.limaDate);
    setError('');
  }

  async function scheduleQuick() {
    let iso: string;
    try {
      iso = limaDateTimeToUtcIso(focusKey, time);
    } catch {
      setError('Elige una fecha y hora válidas en America/Lima.');
      return;
    }
    if (Date.parse(iso) <= Date.now()) {
      setError('Elige una fecha y hora futuras en America/Lima.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await request<Simulation>(
        'drafts/' + draftId + '/orchestrate',
        'POST',
        { channels: [destination], scheduledAt: iso },
      );
      setSelected({
        runId: data.run.id,
        itemId: data.items[0]?.id ?? null,
        scheduledAt: data.run.scheduledAt ?? iso,
      });
      queue.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Group entries by Lima date for Agenda view
  const agendaGroups: { dateKey: string; items: CalendarEntry[] }[] = [];
  for (const entry of entries) {
    const last = agendaGroups.at(-1);
    if (last && last.dateKey === entry.limaDate) {
      last.items.push(entry);
    } else {
      agendaGroups.push({ dateKey: entry.limaDate, items: [entry] });
    }
  }

  const periodHeading =
    view === 'week'
      ? `${formatLimaShortDay(days[0])} a ${formatLimaShortDay(days[6])} · ${days[6].slice(0, 4)}`
      : view === 'agenda'
        ? `Agenda cronológica · ${entries.length} ${entries.length === 1 ? 'programación' : 'programaciones'}`
        : formatLimaMonthTitle(focusKey);

  const needsSignIn = [queue.error, drafts.error, catalog.error].includes(SIGN_IN_REQUIRED);
  return (
    <div className="op op-page">
      {needsSignIn && <LocalSignIn />}
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Planificación</span>
          <div className="op-row">
            <h1>Calendario</h1>
            <span className="op-tag route op-tz-badge">
              <Globe size={13} />
              {LIMA_TIMEZONE_LABEL}
            </span>
          </div>
          <p>
            Horarios alineados a America/Lima (UTC-5). Modo dry-run: no envía
            publicaciones externas.
          </p>
        </div>
        <div className="op-row">
          <button
            type="button"
            aria-pressed={view === 'week'}
            onClick={() => setView('week')}
          >
            Semana
          </button>
          <button
            type="button"
            aria-pressed={view === 'month'}
            onClick={() => setView('month')}
          >
            Mes
          </button>
          <button
            type="button"
            aria-pressed={view === 'agenda'}
            onClick={() => setView('agenda')}
          >
            <ListTodo size={14} />
            Agenda
          </button>
        </div>
      </div>

      <section
        className="op-card op-cal-filters"
        aria-label="Filtros del calendario"
      >
        <div className="op-row">
          <label className="op-cal-filter-field">
            <span>Canal</span>
            <select
              aria-label="Filtrar por canal"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
            >
              <option value="">Todos los canales</option>
              {availableChannels.map((id) => (
                <option key={id} value={id}>
                  {channel(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="op-cal-filter-field">
            <span>Conector</span>
            <select
              aria-label="Filtrar por conector"
              value={connectorFilter}
              onChange={(e) => setConnectorFilter(e.target.value)}
            >
              <option value="">Todos los conectores</option>
              {availableConnectors.map((id) => (
                <option key={id} value={id}>
                  {provider(id)}
                </option>
              ))}
            </select>
          </label>
          <div className="op-row op-cal-a3-group">
            <button
              type="button"
              aria-pressed={a3Filter === 'all'}
              onClick={() => setA3Filter('all')}
            >
              Todos
            </button>
            <button
              type="button"
              aria-pressed={a3Filter === 'approved'}
              onClick={() => setA3Filter('approved')}
            >
              Aprobado
            </button>
            <button
              type="button"
              aria-pressed={a3Filter === 'pending'}
              onClick={() => setA3Filter('pending')}
            >
              Pendiente A3
            </button>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setChannelFilter('');
                setConnectorFilter('');
                setA3Filter('all');
              }}
            >
              Limpiar filtros
            </button>
          )}
          <small className="op-cal-count">
            <CalendarDays size={13} />
            {entries.length}{' '}
            {entries.length === 1 ? 'bloque programado' : 'bloques programados'}
          </small>
        </div>
      </section>

      <div className="op-calendar">
        <section className="op-card op-month">
          <div className="op-between">
            <h2>{periodHeading}</h2>
            <div className="op-row">
              <button
                type="button"
                aria-label="Anterior"
                onClick={() => move(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusKey(todayKey);
                  setSelected(null);
                }}
              >
                Hoy
              </button>
              <button
                type="button"
                aria-label="Siguiente"
                onClick={() => move(1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {view === 'agenda' ? (
            <div className="op-agenda" data-calendar-view="agenda">
              {agendaGroups.length === 0 ? (
                <EmptyStateCard
                  compact
                  testId="calendar-agenda"
                  icon={<ListTodo size={18} />}
                  title="No scheduled runs in Agenda view"
                  description="Load the local dry-run demo campaign with staggered America/Lima windows or clear active filters."
                  onSeeded={() => {
                    queue.reload();
                    drafts.reload();
                  }}
                  secondaryAction={
                    hasActiveFilters ? (
                      <button
                        type="button"
                        className="op-button"
                        onClick={() => {
                          setChannelFilter('');
                          setConnectorFilter('');
                          setA3Filter('all');
                        }}
                      >
                        Clear filters
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                agendaGroups.map((group) => (
                  <section
                    key={group.dateKey}
                    className={
                      'op-agenda-day ' +
                      (group.dateKey === focusKey ? 'chosen' : '')
                    }
                  >
                    <header className="op-between">
                      <h3>{formatLimaDayLabel(group.dateKey)}</h3>
                      <small>
                        {group.dateKey === todayKey
                          ? 'Hoy · America/Lima'
                          : group.dateKey}
                      </small>
                    </header>
                    <div className="op-agenda-list">
                      {group.items.map((entry) => {
                        const isSelected =
                          selected?.runId === entry.run.id &&
                          selected?.scheduledAt === entry.scheduledAt;
                        return (
                          <button
                            key={entry.key}
                            type="button"
                            className={
                              'op-agenda-item ' +
                              entry.run.status +
                              (isSelected ? ' selected' : '')
                            }
                            title={entry.run.draftTitle}
                            onClick={() => openEntry(entry)}
                          >
                            <div className="op-agenda-time">
                              <Clock3 size={13} />
                              <strong>{entry.limaTime}</strong>
                              <small>-05:00</small>
                            </div>
                            <div className="op-agenda-main">
                              <strong>
                                {entry.run.draftTitle || 'Sin título'}
                              </strong>
                              <div className="op-row">
                                {entry.items.map((item, idx) => (
                                  <span
                                    key={item.id ?? `${item.channelId}-${idx}`}
                                    className="op-tag"
                                  >
                                    <Logo id={item.channelId} />
                                    {channel(item.channelId)} ·{' '}
                                    {provider(item.connectorId)}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <div className="op-row op-agenda-badges">
                              <span className="op-tag approved_once">
                                <ShieldCheck size={12} /> Dry-run
                              </span>
                              <Badge
                                prefix="A3 · "
                                value={
                                  entry.items.every(
                                    (i) => i.a3Status === 'approved_once',
                                  )
                                    ? 'approved_once'
                                    : 'pending'
                                }
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          ) : (
            <div
              className={'op-grid ' + (view === 'week' ? 'week' : '')}
              data-calendar-view={view}
            >
              {WEEKDAYS.map((dayName) => (
                <b key={dayName}>{dayName}</b>
              ))}
              {days.map((dateKey) => {
                const dayEntries = entries.filter(
                  (entry) => entry.limaDate === dateKey,
                );
                const outOfMonth =
                  view === 'month' &&
                  dateKey.slice(0, 7) !== focusKey.slice(0, 7);
                const dayNum = Number(dateKey.slice(8, 10));
                return (
                  <div
                    key={dateKey}
                    className={
                      'op-day ' +
                      (outOfMonth ? 'out ' : '') +
                      (dateKey === focusKey ? 'chosen' : '')
                    }
                  >
                    <button
                      type="button"
                      aria-label={dateKey}
                      aria-current={dateKey === todayKey ? 'date' : undefined}
                      onClick={() => {
                        setFocusKey(dateKey);
                        setSelected(null);
                        setError('');
                      }}
                    >
                      {view === 'week'
                        ? formatLimaShortDay(dateKey)
                        : dayNum}
                    </button>
                    {dayEntries.map((entry) => {
                      const isSelected =
                        selected?.runId === entry.run.id &&
                        selected?.scheduledAt === entry.scheduledAt;
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          className={
                            'op-event ' +
                            entry.run.status +
                            (isSelected ? ' selected' : '')
                          }
                          title={entry.run.draftTitle}
                          onClick={() => openEntry(entry)}
                        >
                          <strong>
                            {entry.limaTime} · {entry.run.draftTitle}
                          </strong>
                          {entry.items.map((item, idx) => (
                            <span key={item.id ?? `${item.channelId}-${idx}`}>
                              <i
                                title={'A3 ' + item.a3Status}
                                className={item.a3Status}
                              />
                              {channel(item.channelId)} ·{' '}
                              {provider(item.connectorId)}
                            </span>
                          ))}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          <p className="op-legend">
            <i className="approved_once" /> A3 aprobada <i /> Sin aprobación
            activa · Hora {LIMA_TIMEZONE_LABEL}
          </p>
        </section>

        <aside>
          {chosenRun && selected ? (
            <CalendarDetailDrawer
              key={`${chosenRun.id}:${chosenRun.revision}:${selected.itemId ?? 'all'}:${selected.scheduledAt}`}
              run={chosenRun}
              initialItemId={selected.itemId}
              slotScheduledAt={selected.scheduledAt}
              catalog={catalog.data}
              onClose={() => setSelected(null)}
              onMutated={queue.reload}
            />
          ) : (
            <form
              className="op-card op-form"
              onSubmit={(e) => {
                e.preventDefault();
                void scheduleQuick();
              }}
            >
              <h2>
                <CalendarPlus size={19} />
                Añadir simulación
              </h2>
              <small>
                <Globe size={12} /> {LIMA_TIMEZONE_LABEL}
              </small>
              <div className="op-schedule-time">
                <label>
                  Fecha
                  <input
                    type="date"
                    required
                    value={focusKey}
                    onChange={(e) => {
                      if (e.target.value) setFocusKey(e.target.value);
                    }}
                  />
                </label>
                <label>
                  Hora (Lima)
                  <input
                    type="time"
                    value={time}
                    required
                    onChange={(e) => setTime(e.target.value)}
                  />
                </label>
              </div>
              <label>
                Borrador
                <select
                  required
                  value={draftId}
                  onChange={(e) => setDraftId(e.target.value)}
                >
                  <option value="">Elige un borrador</option>
                  {drafts.data.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title || 'Sin título'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Canal
                <select
                  aria-label="Canal"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                >
                  {availableChannels.map((id) => (
                    <option key={id} value={id}>
                      {channel(id)}
                    </option>
                  ))}
                </select>
              </label>
              {activeWindow && suggestions.length > 0 && (
                <section className="op-best-slots" aria-label="Mejores horarios (America/Lima)">
                  <strong className="op-best-slots-label">
                    <Clock3 size={14} /> Mejores horarios (America/Lima)
                  </strong>
                  <span className="op-best-slots-note">
                    {channel(destination)} · Máx. {activeWindow.maxPerDay} al día.
                    {' '}{activeWindow.quietHoursNote}
                  </span>
                  {suggestions.map(({ time: proposed, fitsWindow, nextSlot, rationale }) => (
                    <button
                      key={proposed}
                      type="button"
                      className="op-window-suggestion"
                      title={rationale}
                      data-fits-window={fitsWindow ? 'true' : 'false'}
                      data-apply-date={nextSlot.limaDate}
                      data-apply-time={nextSlot.limaTime}
                      onClick={() => {
                        setFocusKey(nextSlot.limaDate);
                        setTime(nextSlot.limaTime);
                        setError('');
                      }}
                    >
                      <span>
                        {proposed}
                        {fitsWindow ? ' · En ventana' : (
                          <> → {formatLimaShortDay(nextSlot.limaDate)} · {nextSlot.limaTime}</>
                        )}
                      </span>
                      <span className="op-best-slot-hint">Aplicar horario</span>
                    </button>
                  ))}
                </section>
              )}
              <button className="op-primary" disabled={busy || !draftId}>
                Programar simulación
              </button>
              <h3>Borradores recientes</h3>
              {drafts.data.slice(0, 5).map((d) => (
                <button
                  className="op-draft"
                  key={d.id}
                  type="button"
                  aria-pressed={draftId === d.id}
                  onClick={() => setDraftId(d.id)}
                >
                  {d.title || 'Sin título'}
                </button>
              ))}
            </form>
          )}
        </aside>
      </div>

      {!needsSignIn && (
        <details className="op-disclosure">
          <summary>
            <strong>Ventanas horarias (America/Lima) y Cola Evergreen</strong>
            {windows && <small>{windows.length} canales configurados</small>}
            <span>Configurar ventanas</span>
          </summary>
          <EvergreenWindowsPanel windows={windows} setWindows={setWindows} />
        </details>
      )}

      {!queue.busy && allScheduledRuns.length === 0 && (
        <EmptyStateCard
          testId="calendar"
          icon={<CalendarDays size={22} />}
          title="No scheduled dry-run slots yet"
          description="Load a local 6-channel dry-run demo campaign with staggered America/Lima (09:00, 13:00, 18:30) slots, or open the Composer to schedule your own draft."
          onSeeded={() => {
            queue.reload();
            drafts.reload();
          }}
        />
      )}

      {!needsSignIn && (error || queue.error || drafts.error || catalog.error) && (
        <p role="alert">
          {error || queue.error || drafts.error || catalog.error}
        </p>
      )}
    </div>
  );
}
