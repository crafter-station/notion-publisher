'use client';
import { useTranslations } from '../../lib/i18n';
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
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const MONTH_VISIBLE_LIMIT = 3;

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
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
}

function formatLimaShortDay(dateKey: string): string {
  const iso = limaDateTimeToUtcIso(dateKey, '12:00');
  return new Intl.DateTimeFormat('en-US', {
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
    <div className="op op-page">Loading calendar…</div>
  );
}

function LocalCalendar() {
  const t = useTranslations();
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
  const [expandedDay, setExpandedDay] = useState<string | null>(null);

  useEffect(() => {
    if (!expandedDay) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setExpandedDay(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedDay]);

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
  ].sort((a, b) => channel(a).localeCompare(channel(b), 'en'));

  const availableConnectors = [
    ...new Set([
      ...catalog.data.map((c) => c.id),
      ...allScheduledRuns.flatMap((r) => r.items.map((i) => i.connectorId)),
    ]),
  ].sort((a, b) => provider(a).localeCompare(provider(b), 'en'));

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
    setExpandedDay(null);
  }

  function switchView(nextView: CalendarView) {
    setView(nextView);
    setExpandedDay(null);
  }

  function renderMonthChip(entry: CalendarEntry) {
    const isSelected =
      selected?.runId === entry.run.id &&
      selected?.scheduledAt === entry.scheduledAt;
    const primaryA3 = entry.items.every((item) => item.a3Status === 'approved_once')
      ? 'approved_once'
      : 'pending';
    const chipStatus = entry.run.paused ? 'paused' : entry.run.status;
    return (
      <button
        key={entry.key}
        type="button"
        className={
          'op-event op-event-compact ' +
          chipStatus +
          (isSelected ? ' selected' : '')
        }
        title={entry.run.draftTitle}
        data-calendar-chip={entry.key}
        onClick={() => openEntry(entry)}
      >
        <span className="op-event-head">
          <i title={'A3 ' + primaryA3} className={primaryA3} />
          <time className="op-event-time">{entry.limaTime}</time>
          <strong className="op-event-title">
            {entry.run.draftTitle || 'Untitled'}
          </strong>
        </span>
        <span className="op-event-sub">
          {entry.items.length === 1
            ? `${channel(entry.items[0].channelId)} · ${provider(entry.items[0].connectorId)}`
            : `${entry.items.length} channels`}
        </span>
      </button>
    );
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
      setError('Choose a valid date and time in America/Lima.');
      return;
    }
    if (Date.parse(iso) <= Date.now()) {
      setError('Choose a future date and time in America/Lima.');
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
      ? `${formatLimaShortDay(days[0])} to ${formatLimaShortDay(days[6])} · ${days[6].slice(0, 4)}`
      : view === 'agenda'
        ? `Agenda · ${entries.length} ${entries.length === 1 ? 'event' : 'events'}`
        : formatLimaMonthTitle(focusKey);

  const needsSignIn = [queue.error, drafts.error, catalog.error].includes(SIGN_IN_REQUIRED);
  return (
    <div className="op op-page">
      {needsSignIn && <LocalSignIn />}
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Planning</span>
          <div className="op-row">
            <h1>{t('Calendar')}</h1>
            <span className="op-tag route op-tz-badge">
              <Globe size={13} />
              {LIMA_TIMEZONE_LABEL}
            </span>
          </div>
          <p>
            All times are in America/Lima (UTC-5). Dry-Run never publishes posts.
          </p>
        </div>
        <div className="op-row">
          <button
            type="button"
            aria-pressed={view === 'week'}
            onClick={() => switchView('week')}
          >
            Week
          </button>
          <button
            type="button"
            aria-pressed={view === 'month'}
            onClick={() => switchView('month')}
          >
            Month
          </button>
          <button
            type="button"
            aria-pressed={view === 'agenda'}
            onClick={() => switchView('agenda')}
          >
            <ListTodo size={14} />
            Agenda
          </button>
        </div>
      </div>

      <section
        className="op-card op-cal-filters"
        aria-label="Calendar filters"
      >
        <div className="op-row">
          <label className="op-cal-filter-field">
            <span>Channel</span>
            <select
              aria-label="Filter by channel"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
            >
              <option value="">All channels</option>
              {availableChannels.map((id) => (
                <option key={id} value={id}>
                  {channel(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="op-cal-filter-field">
            <span>Connector</span>
            <select
              aria-label="Filter by connector"
              value={connectorFilter}
              onChange={(e) => setConnectorFilter(e.target.value)}
            >
              <option value="">All connectors</option>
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
              All
            </button>
            <button
              type="button"
              aria-pressed={a3Filter === 'approved'}
              onClick={() => setA3Filter('approved')}
            >
              Approved
            </button>
            <button
              type="button"
              aria-pressed={a3Filter === 'pending'}
              onClick={() => setA3Filter('pending')}
            >
              Pending A3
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
              Clear filters
            </button>
          )}
          <small className="op-cal-count">
            <CalendarDays size={13} />
            {entries.length}{' '}
            {entries.length === 1 ? 'scheduled slot' : 'scheduled slots'}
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
                aria-label="Previous"
                onClick={() => move(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusKey(todayKey);
                  setSelected(null);
                  setExpandedDay(null);
                }}
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next"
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
                  title="No simulations on the agenda"
                  description="Load a sample campaign with Lima times or clear the filters."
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
                          ? 'Today · America/Lima'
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
                                {entry.run.draftTitle || 'Untitled'}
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
                                <ShieldCheck size={12} /> Dry-Run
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
              {days.map((dateKey, dayIndex) => {
                const dayEntries = entries.filter(
                  (entry) => entry.limaDate === dateKey,
                );
                const outOfMonth =
                  view === 'month' &&
                  dateKey.slice(0, 7) !== focusKey.slice(0, 7);
                const dayNum = Number(dateKey.slice(8, 10));
                const hiddenCount =
                  view === 'month'
                    ? Math.max(0, dayEntries.length - MONTH_VISIBLE_LIMIT)
                    : 0;
                const visibleEntries =
                  view === 'month' && hiddenCount > 0
                    ? dayEntries.slice(0, MONTH_VISIBLE_LIMIT)
                    : dayEntries;
                const isExpanded =
                  view === 'month' &&
                  dayEntries.length > 0 &&
                  expandedDay === dateKey;
                return (
                  <div
                    key={dateKey}
                    data-calendar-day={dateKey}
                    className={
                      'op-day ' +
                      (outOfMonth ? 'out ' : '') +
                      (dateKey === focusKey ? 'chosen ' : '') +
                      (isExpanded ? 'expanded' : '')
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
                        if (
                          view === 'month' &&
                          dayEntries.length > 0 &&
                          typeof window !== 'undefined' &&
                          window.matchMedia('(max-width: 640px)').matches
                        ) {
                          setExpandedDay((current) =>
                            current === dateKey ? null : dateKey,
                          );
                          return;
                        }
                        setExpandedDay(null);
                      }}
                    >
                      {view === 'week'
                        ? formatLimaShortDay(dateKey)
                        : dayNum}
                    </button>
                    {view === 'month' && dayEntries.length > 0 && (
                      <button
                        type="button"
                        className="op-day-dots"
                        data-calendar-day-dots={dateKey}
                        aria-label={`Open ${dayEntries.length} scheduled ${dayEntries.length === 1 ? 'item' : 'items'} on ${formatLimaShortDay(dateKey)}`}
                        onClick={() => {
                          setFocusKey(dateKey);
                          setExpandedDay((current) =>
                            current === dateKey ? null : dateKey,
                          );
                        }}
                      >
                        <span className="op-day-dot-row" aria-hidden="true">
                          {dayEntries.slice(0, MONTH_VISIBLE_LIMIT).map((entry) => {
                            const dotStatus = entry.run.paused
                              ? 'paused'
                              : entry.run.status;
                            return (
                              <span
                                key={entry.key}
                                className={'op-day-dot ' + dotStatus}
                              />
                            );
                          })}
                        </span>
                      </button>
                    )}
                    {view === 'month'
                      ? visibleEntries.map((entry) => renderMonthChip(entry))
                      : dayEntries.map((entry) => {
                          const isSelected =
                            selected?.runId === entry.run.id &&
                            selected?.scheduledAt === entry.scheduledAt;
                          return (
                            <button
                              key={entry.key}
                              type="button"
                              className={
                                'op-event ' +
                                (entry.run.paused ? 'paused' : entry.run.status) +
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
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        className="op-day-more"
                        data-calendar-more={dateKey}
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedDay((current) =>
                            current === dateKey ? null : dateKey,
                          )
                        }
                      >
                        +{hiddenCount}
                        <span className="op-day-more-word"> more</span>
                      </button>
                    )}
                    {isExpanded && (
                      <>
                        <div
                          className="op-day-popover-backdrop"
                          aria-hidden="true"
                          onClick={() => setExpandedDay(null)}
                        />
                        <section
                          className={
                            'op-day-popover' +
                            (dayIndex >= 28 ? ' align-bottom' : '') +
                            (dayIndex % 7 >= 4 ? ' align-right' : '')
                          }
                          aria-label={`All ${dayEntries.length} scheduled items on ${formatLimaShortDay(dateKey)}`}
                          data-calendar-day-popover={dateKey}
                        >
                          <div className="op-day-popover-head">
                            <strong>
                              {formatLimaShortDay(dateKey)} · {dayEntries.length}
                            </strong>
                            <button
                              type="button"
                              className="op-day-less"
                              data-calendar-less={dateKey}
                              onClick={() => setExpandedDay(null)}
                            >
                              Show less
                            </button>
                          </div>
                          <div className="op-day-popover-list">
                            {dayEntries.map((entry) => renderMonthChip(entry))}
                          </div>
                        </section>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <p className="op-legend">
            <i className="approved_once" /> A3 approved <i /> No active approval · Time {LIMA_TIMEZONE_LABEL}
          </p>
        </section>

        <aside>
          {chosenRun && selected ? (
            <CalendarDetailDrawer
              key={`${chosenRun.id}:${selected.itemId ?? 'all'}`}
              run={chosenRun}
              initialItemId={selected.itemId}
              slotScheduledAt={selected.scheduledAt}
              catalog={catalog.data}
              onClose={() => setSelected(null)}
              onMutated={(nextScheduledAt) => {
                if (nextScheduledAt) {
                  setSelected((current) =>
                    current && current.runId === chosenRun.id
                      ? { ...current, scheduledAt: nextScheduledAt }
                      : current,
                  );
                  setFocusKey(getLimaParts(nextScheduledAt).dateKey);
                }
                queue.reload();
              }}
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
                Add simulation
              </h2>
              <small>
                <Globe size={12} /> {LIMA_TIMEZONE_LABEL}
              </small>
              <div className="op-schedule-time">
                <label>
                  Date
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
                  Time (Lima)
                  <input
                    type="time"
                    value={time}
                    required
                    onChange={(e) => setTime(e.target.value)}
                  />
                </label>
              </div>
              <label>
                {t('Draft')}
                <select
                  required
                  value={draftId}
                  onChange={(e) => setDraftId(e.target.value)}
                >
                  <option value="">Choose a draft</option>
                  {drafts.data.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title || 'Untitled'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Channel
                <select
                  aria-label="Channel"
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
                <section className="op-best-slots" aria-label="Best times (America/Lima)">
                  <strong className="op-best-slots-label">
                    <Clock3 size={14} /> Best times (America/Lima)
                  </strong>
                  <span className="op-best-slots-note">
                    {channel(destination)} · Max. {activeWindow.maxPerDay} per day.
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
                        {fitsWindow ? ' · Within window' : (
                          <> → {formatLimaShortDay(nextSlot.limaDate)} · {nextSlot.limaTime}</>
                        )}
                      </span>
                      <span className="op-best-slot-hint">Apply time</span>
                    </button>
                  ))}
                </section>
              )}
              <button className="op-primary" disabled={busy || !draftId}>
                {t('Schedule')}
              </button>
              <h3>Recent drafts</h3>
              {drafts.data.slice(0, 5).map((d) => (
                <button
                  className="op-draft"
                  key={d.id}
                  type="button"
                  aria-pressed={draftId === d.id}
                  onClick={() => setDraftId(d.id)}
                >
                  {d.title || 'Untitled'}
                </button>
              ))}
            </form>
          )}
        </aside>
      </div>

      {!needsSignIn && (
        <details className="op-disclosure">
          <summary>
            <strong>Scheduling windows (America/Lima) and evergreen queue</strong>
            {windows && <small>{windows.length} channels configured</small>}
            <span>Edit windows</span>
          </summary>
          <EvergreenWindowsPanel windows={windows} setWindows={setWindows} />
        </details>
      )}

      {!queue.busy && allScheduledRuns.length === 0 && (
        <EmptyStateCard
          testId="calendar"
          icon={<CalendarDays size={22} />}
          title="No simulations scheduled yet"
          description="Load a six-channel sample campaign at 09:00, 13:00 and 18:30 Lima time, or schedule a draft in Composer."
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
