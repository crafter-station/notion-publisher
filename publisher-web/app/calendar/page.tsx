'use client';
import { UNASSIGNED_BRAND, useBrandLibrary, matchesBrand, setActiveBrand } from '../../lib/active-brand';
import { Publications, PublishAction } from '../../components/publications';
import { useTranslations } from '../../lib/i18n';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FilterX,
  Globe,
  ListTodo,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  addLimaDays,
  formatLimaDayLabel,
  formatLimaStamp,
  getLimaParts,
  LIMA_TIMEZONE_LABEL,
  limaDateTimeToUtcIso,
  limaWeekStart,
  quickLimaReschedule,
} from '../../lib/schedule-stagger';
import {
  findNextFreeLimaSlot,
  suggestBestTimeSlotsForWindow,
} from '../../lib/best-time-slots';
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
  type PayloadPreview,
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

function isFutureIso(iso: string): boolean {
  return Date.parse(iso) > Date.now();
}

function resolveQuickEntryScheduleIso(
  entry: CalendarEntry,
  mode: 'plus_1d' | 'next_free',
  windows: SchedulingWindow[] | null,
  occupiedTimestamps: readonly string[],
): string {
  if (mode === 'plus_1d') {
    return quickLimaReschedule('plus_1d', entry.scheduledAt);
  }
  const primaryChannel = entry.items[0]?.channelId ?? 'X';
  const nowMs = Date.now();
  const fromIso =
    Date.parse(entry.scheduledAt) > nowMs
      ? entry.scheduledAt
      : new Date(nowMs).toISOString();
  return findNextFreeLimaSlot(primaryChannel, {
    windows: windows ?? undefined,
    occupiedTimestamps,
    fromIso,
  }).utcIso;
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
  const allQueue = useList<Run>('queue');
  const allDrafts = useList<Draft>('drafts');
  const brandLibrary = useBrandLibrary();
  const activeBrand = brandLibrary.brands.find((b) => b.id === brandLibrary.active);
  const queueData = useMemo(() => allQueue.data.filter((r) => matchesBrand(brandLibrary.active, r.draftId, brandLibrary.assignments)), [allQueue.data, brandLibrary.active, brandLibrary.assignments]);
  const draftData = useMemo(() => allDrafts.data.filter((d) => matchesBrand(brandLibrary.active, d.id, brandLibrary.assignments)), [allDrafts.data, brandLibrary.active, brandLibrary.assignments]);
  const queue = useMemo(() => ({ ...allQueue, data: queueData }), [allQueue, queueData]);
  const drafts = useMemo(() => ({ ...allDrafts, data: draftData }), [allDrafts, draftData]);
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
  const popoverListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!expandedDay) return;
    if (popoverListRef.current) {
      popoverListRef.current.scrollTop = 0;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setExpandedDay(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedDay]);

  const [windows, setWindows] = useState<SchedulingWindow[] | null>(null);
  const [rawDraftId, setDraftId] = useState('');
  const draftId = draftData.some((d) => d.id === rawDraftId) ? rawDraftId : '';
  const [destination, setDestination] = useState('X');
  const [time, setTime] = useState('09:00');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reschedulingKey, setReschedulingKey] = useState<string | null>(null);
  const [rescheduleNotice, setRescheduleNotice] = useState('');
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dropTargetDay, setDropTargetDay] = useState<string | null>(null);

  const allScheduledRuns = queue.data.filter(
    (r) =>
      r.status !== 'canceled' &&
      (Boolean(r.scheduledAt) || r.items.some((i) => Boolean(i.scheduledAt))),
  );

  // Build per-slot entries grouped by (run, effectiveScheduledAt) so same-time
  // batches stay compact while staggered items appear at their own Lima slots.
  const countsByDate: Record<string, number> = {};
  const occupiedTimestamps: string[] = [];
  const entries: CalendarEntry[] = [];
  for (const run of allScheduledRuns) {
    const bySlot = new Map<string, Item[]>();
    for (const item of run.items) {
      const effectiveAt = item.scheduledAt ?? run.scheduledAt;
      if (!effectiveAt) continue;
      if (item.status !== 'canceled') {
        occupiedTimestamps.push(effectiveAt);
      }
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

  function clearFilters() {
    setChannelFilter('');
    setConnectorFilter('');
    setA3Filter('all');
  }

  async function quickRescheduleEntry(
    entry: CalendarEntry,
    mode: 'plus_1d' | 'next_free',
  ) {
    if (reschedulingKey) return;
    setReschedulingKey(entry.key);
    setError('');
    setRescheduleNotice('');
    try {
      const nextIso = resolveQuickEntryScheduleIso(
        entry,
        mode,
        windows,
        occupiedTimestamps,
      );
      const useItemScope =
        entry.run.items.length > 1 &&
        entry.items.length === 1 &&
        Boolean(entry.items[0]?.id);
      const payload = useItemScope
        ? { itemId: entry.items[0].id, scheduledAt: nextIso }
        : { scheduledAt: nextIso };
      await request('queue/' + entry.run.id, 'PATCH', payload);
      setFocusKey(getLimaParts(nextIso).dateKey);
      if (selected?.runId === entry.run.id) {
        setSelected((current) =>
          current ? { ...current, scheduledAt: nextIso } : current,
        );
      }
      setRescheduleNotice(
        `Rescheduled "${entry.run.draftTitle || 'Untitled'}" to ${formatLimaStamp(nextIso)} (${LIMA_TIMEZONE_LABEL}).`,
      );
      queue.reload();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not reschedule this entry.',
      );
    } finally {
      setReschedulingKey(null);
    }
  }

  async function rescheduleEntryToLimaDate(
    entry: CalendarEntry,
    targetDateKey: string,
  ) {
    if (reschedulingKey || targetDateKey === entry.limaDate) return;
    let nextIso: string;
    try {
      nextIso = limaDateTimeToUtcIso(targetDateKey, entry.limaTime);
    } catch {
      setError('Choose a valid target date in America/Lima.');
      return;
    }
    if (!isFutureIso(nextIso)) {
      setError('Choose a future date in America/Lima to reschedule.');
      return;
    }
    setReschedulingKey(entry.key);
    setError('');
    setRescheduleNotice('');
    try {
      const useItemScope =
        entry.run.items.length > 1 &&
        entry.items.length === 1 &&
        Boolean(entry.items[0]?.id);
      const payload = useItemScope
        ? { itemId: entry.items[0].id, scheduledAt: nextIso }
        : { scheduledAt: nextIso };
      await request('queue/' + entry.run.id, 'PATCH', payload);
      setFocusKey(targetDateKey);
      if (selected?.runId === entry.run.id) {
        setSelected((current) =>
          current ? { ...current, scheduledAt: nextIso } : current,
        );
      }
      setRescheduleNotice(
        `Moved "${entry.run.draftTitle || 'Untitled'}" to ${formatLimaStamp(nextIso)} (${LIMA_TIMEZONE_LABEL}).`,
      );
      queue.reload();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not reschedule this entry.',
      );
    } finally {
      setReschedulingKey(null);
    }
  }

  function handleEntryKeyDown(
    event: React.KeyboardEvent<HTMLElement>,
    entry: CalendarEntry,
  ) {
    if (
      !event.shiftKey ||
      (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')
    ) {
      return;
    }
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const targetDateKey = addLimaDays(entry.limaDate, delta);
    void rescheduleEntryToLimaDate(entry, targetDateKey);
  }

  function handleEntryDragStart(
    event: React.DragEvent<HTMLElement>,
    entry: CalendarEntry,
  ) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-open-publisher-entry', entry.key);
    event.dataTransfer.setData('text/plain', entry.key);
    setDraggingKey(entry.key);
  }

  function handleEntryDragEnd() {
    setDraggingKey(null);
    setDropTargetDay(null);
  }

  function handleDayDrop(
    event: React.DragEvent<HTMLDivElement>,
    targetDateKey: string,
  ) {
    event.preventDefault();
    const droppedKey =
      event.dataTransfer.getData('application/x-open-publisher-entry') ||
      event.dataTransfer.getData('text/plain') ||
      draggingKey;
    setDraggingKey(null);
    setDropTargetDay(null);
    if (!droppedKey) return;
    const entry = entries.find((candidate) => candidate.key === droppedKey);
    if (!entry) return;
    void rescheduleEntryToLimaDate(entry, targetDateKey);
  }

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
    const isDragging = draggingKey === entry.key;
    return (
      <button
        key={entry.key}
        type="button"
        draggable={reschedulingKey === null}
        className={
          'op-event op-event-compact ' +
          chipStatus +
          (isSelected ? ' selected' : '') +
          (isDragging ? ' dragging' : '')
        }
        title={entry.run.draftTitle}
        aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight"
        data-calendar-chip={entry.key}
        data-draggable-run={entry.run.id}
        data-run-date={entry.limaDate}
        onDragStart={(event) => handleEntryDragStart(event, entry)}
        onDragEnd={handleEntryDragEnd}
        onKeyDown={(event) => handleEntryKeyDown(event, entry)}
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

  useEffect(() => {
    if (!selected || !expandedDay || expandedDay !== focusKey) return;
    const frame = requestAnimationFrame(() => {
      const list = popoverListRef.current;
      if (!list || list.scrollTop <= 0) return;
      const chips = Array.from(
        list.querySelectorAll<HTMLElement>(':scope > button.op-event-compact'),
      );
      if (!chips.length) return;
      const padTop = parseFloat(getComputedStyle(list).paddingTop) || 8;
      const listTop = list.getBoundingClientRect().top + padTop;
      const firstFull = chips.find(
        (chip) => chip.getBoundingClientRect().top >= listTop - 2,
      );
      if (firstFull) {
        const delta = firstFull.getBoundingClientRect().top - listTop;
        if (delta > 1) {
          list.scrollTop = Math.max(0, list.scrollTop + delta);
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selected, expandedDay, focusKey]);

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
      const data = await request<PayloadPreview>(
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
            All times are in America/Lima (UTC-5). Moving a preview leaves confirmed publications unchanged.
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

      {brandLibrary.active && (
        <div className="op-brand-banner" data-brand-filter-banner="true" data-active-brand={activeBrand?.name ?? brandLibrary.active}>
          <span>
            Showing calendar for{' '}
            <strong>{activeBrand?.name ?? (brandLibrary.active === UNASSIGNED_BRAND ? 'Unassigned drafts' : 'Selected brand')}</strong>
            {activeBrand?.handle ? ` (${activeBrand.handle})` : ''}
          </span>
          <div className="op-brand-banner-actions">
            <button type="button" onClick={() => setActiveBrand('')}>Show all brands</button>
          </div>
        </div>
      )}
      <Publications scheduledOnly />
      <h2>Preview calendar</h2>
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
            <button type="button" onClick={clearFilters}>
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

          {rescheduleNotice && (
            <output
              className="op-notice op-cal-reschedule-notice"
              data-calendar-reschedule-notice="true"
            >
              {rescheduleNotice}
            </output>
          )}

          {hasActiveFilters && entries.length === 0 ? (
            <div className="op-cal-empty-wrap">
              <EmptyStateCard
                compact
                hideDemoSeed
                showComposerLink={false}
                testId="calendar-filtered"
                icon={<FilterX size={18} />}
                title="No scheduled runs match these filters"
                description="Clear the channel, connector, or A3 filters to view your scheduled America/Lima slots."
                primaryAction={
                  <button
                    type="button"
                    className="op-button op-primary"
                    data-calendar-clear-filters="true"
                    onClick={clearFilters}
                  >
                    <FilterX size={14} aria-hidden="true" />
                    Clear filters
                  </button>
                }
              />
            </div>
          ) : view === 'agenda' ? (
            <div className="op-agenda" data-calendar-view="agenda">
              {agendaGroups.length === 0 ? (
                <EmptyStateCard
                  compact
                  testId="calendar-agenda"
                  icon={<ListTodo size={18} />}
                  title="No previews on the agenda"
                  description="Load a six-channel sample campaign with Lima times or schedule a draft in Composer."
                  onSeeded={() => {
                    queue.reload();
                    drafts.reload();
                  }}
                />
              ) : (
                agendaGroups.map((group) => {
                  const isToday = group.dateKey === todayKey;
                  return (
                    <section
                      key={group.dateKey}
                      data-agenda-day={group.dateKey}
                      className={
                        'op-agenda-day ' +
                        (group.dateKey === focusKey ? 'chosen ' : '') +
                        (isToday ? 'today' : '')
                      }
                    >
                      <header className="op-between op-agenda-day-head">
                        <div className="op-row">
                          <h3>{formatLimaDayLabel(group.dateKey)}</h3>
                          {isToday && (
                            <span className="op-tag route">Today</span>
                          )}
                        </div>
                        <small className="op-agenda-day-meta">
                          {group.items.length}{' '}
                          {group.items.length === 1 ? 'slot' : 'slots'} ·{' '}
                          {group.dateKey}
                        </small>
                      </header>
                      <div className="op-agenda-list">
                        {group.items.map((entry) => {
                          const isSelected =
                            selected?.runId === entry.run.id &&
                            selected?.scheduledAt === entry.scheduledAt;
                          const isBusyEntry = reschedulingKey === entry.key;
                          const cardStatus = entry.run.paused
                            ? 'paused'
                            : entry.run.status;
                          return (
                            <article
                              key={entry.key}
                              className={
                                'op-agenda-card ' +
                                cardStatus +
                                (isSelected ? ' selected' : '')
                              }
                            >
                              <button
                                type="button"
                                className={
                                  'op-agenda-item ' +
                                  cardStatus +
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
                                        key={
                                          item.id ?? `${item.channelId}-${idx}`
                                        }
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
                                    <ShieldCheck size={12} /> Preview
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
                              <div className="op-cal-entry-actions op-agenda-actions">
                                <button
                                  type="button"
                                  onClick={() => openEntry(entry)}
                                >
                                  Inspect
                                </button>
                                <button
                                  type="button"
                                  data-entry-reschedule="plus_1d"
                                  disabled={reschedulingKey !== null}
                                  onClick={() =>
                                    void quickRescheduleEntry(entry, 'plus_1d')
                                  }
                                >
                                  <CalendarClock size={12} aria-hidden="true" />
                                  {isBusyEntry ? 'Moving…' : '+1 day'}
                                </button>
                                <button
                                  type="button"
                                  className="op-next-free-btn"
                                  data-entry-reschedule="next_free"
                                  disabled={reschedulingKey !== null}
                                  onClick={() =>
                                    void quickRescheduleEntry(
                                      entry,
                                      'next_free',
                                    )
                                  }
                                >
                                  <Sparkles size={12} aria-hidden="true" />
                                  Next free slot
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  );
                })
              )}
            </div>
          ) : (
            <>
              {view === 'week' && (
                <nav
                  className="op-week-jump-strip"
                  data-calendar-week-strip="true"
                  aria-label="Jump to day in week"
                >
                  {days.map((dateKey, idx) => {
                    const count = entries.filter(
                      (entry) => entry.limaDate === dateKey,
                    ).length;
                    const isTodayPill = dateKey === todayKey;
                    const isActivePill = dateKey === focusKey;
                    return (
                      <button
                        key={dateKey}
                        type="button"
                        aria-pressed={isActivePill}
                        data-week-jump-day={dateKey}
                        className={
                          'op-week-jump-pill' +
                          (isTodayPill ? ' today' : '') +
                          (isActivePill ? ' active' : '')
                        }
                        onClick={() => {
                          setFocusKey(dateKey);
                          const el = document.querySelector(
                            `[data-calendar-day="${dateKey}"]`,
                          );
                          el?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'nearest',
                          });
                        }}
                      >
                        <span className="op-week-jump-dow">
                          {WEEKDAYS[idx % 7]}
                        </span>
                        <strong>{Number(dateKey.slice(8, 10))}</strong>
                        <span
                          className={
                            'op-week-jump-dot' + (count > 0 ? ' has-slots' : '')
                          }
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </nav>
              )}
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
                const isToday = dateKey === todayKey;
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
                const weekDayName = WEEKDAYS[dayIndex % 7];
                return (
                  <div
                    key={dateKey}
                    data-calendar-day={dateKey}
                    data-calendar-drop-day={dateKey}
                    data-drop-active={
                      dropTargetDay === dateKey ? 'true' : undefined
                    }
                    data-calendar-today={isToday ? 'true' : undefined}
                    className={
                      'op-day ' +
                      (outOfMonth ? 'out ' : '') +
                      (isToday ? 'today ' : '') +
                      (dateKey === focusKey ? 'chosen ' : '') +
                      (isExpanded ? 'expanded ' : '') +
                      (dropTargetDay === dateKey ? 'drop-active' : '')
                    }
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      if (dropTargetDay !== dateKey) {
                        setDropTargetDay(dateKey);
                      }
                    }}
                    onDragLeave={(event) => {
                      if (
                        !event.currentTarget.contains(
                          event.relatedTarget as Node | null,
                        ) &&
                        dropTargetDay === dateKey
                      ) {
                        setDropTargetDay(null);
                      }
                    }}
                    onDrop={(event) => handleDayDrop(event, dateKey)}
                  >
                    <button
                      type="button"
                      className={view === 'week' ? 'op-week-day-head' : undefined}
                      aria-label={dateKey}
                      aria-current={isToday ? 'date' : undefined}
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
                      {view === 'week' ? (
                        <>
                          <span className="op-week-day-label">
                            <span className="op-week-day-dow">
                              {weekDayName}
                            </span>
                            <strong>{formatLimaShortDay(dateKey)}</strong>
                          </span>
                          <span className="op-week-day-badges">
                            {isToday && (
                              <span className="op-week-today-pill">Today</span>
                            )}
                            {dayEntries.length > 0 && (
                              <span className="op-week-day-count">
                                {dayEntries.length}
                              </span>
                            )}
                          </span>
                        </>
                      ) : (
                        dayNum
                      )}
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
                    {view === 'month' ? (
                      visibleEntries.map((entry) => renderMonthChip(entry))
                    ) : dayEntries.length === 0 ? (
                      <span className="op-week-empty-hint">No slots</span>
                    ) : (
                      dayEntries.map((entry) => {
                        const isSelected =
                          selected?.runId === entry.run.id &&
                          selected?.scheduledAt === entry.scheduledAt;
                        const isBusyEntry = reschedulingKey === entry.key;
                        const entryStatus = entry.run.paused
                          ? 'paused'
                          : entry.run.status;
                        return (
                          <article
                            key={entry.key}
                            className={
                              'op-week-entry ' +
                              entryStatus +
                              (isSelected ? ' selected' : '') +
                              (draggingKey === entry.key ? ' dragging' : '')
                            }
                          >
                            <button
                              type="button"
                              draggable={reschedulingKey === null}
                              className={
                                'op-event ' +
                                entryStatus +
                                (isSelected ? ' selected' : '') +
                                (draggingKey === entry.key ? ' dragging' : '')
                              }
                              title={entry.run.draftTitle}
                              aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight"
                              data-calendar-chip={entry.key}
                              data-draggable-run={entry.run.id}
                              data-run-date={entry.limaDate}
                              onDragStart={(event) =>
                                handleEntryDragStart(event, entry)
                              }
                              onDragEnd={handleEntryDragEnd}
                              onKeyDown={(event) =>
                                handleEntryKeyDown(event, entry)
                              }
                              onClick={() => openEntry(entry)}
                            >
                              <strong>
                                {entry.limaTime} ·{' '}
                                {entry.run.draftTitle || 'Untitled'}
                              </strong>
                              {entry.items.map((item, idx) => (
                                <span
                                  key={item.id ?? `${item.channelId}-${idx}`}
                                >
                                  <i
                                    title={'A3 ' + item.a3Status}
                                    className={item.a3Status}
                                  />
                                  {channel(item.channelId)} ·{' '}
                                  {provider(item.connectorId)}
                                </span>
                              ))}
                            </button>
                            <div className="op-cal-entry-actions op-week-entry-actions">
                              <button
                                type="button"
                                data-entry-reschedule="plus_1d"
                                disabled={reschedulingKey !== null}
                                title="Move this slot +1 day in America/Lima"
                                onClick={() =>
                                  void quickRescheduleEntry(entry, 'plus_1d')
                                }
                              >
                                {isBusyEntry ? '…' : '+1d'}
                              </button>
                              <button
                                type="button"
                                className="op-next-free-btn"
                                data-entry-reschedule="next_free"
                                disabled={reschedulingKey !== null}
                                title="Move to next free slot in America/Lima"
                                onClick={() =>
                                  void quickRescheduleEntry(entry, 'next_free')
                                }
                              >
                                Next free
                              </button>
                            </div>
                          </article>
                        );
                      })
                    )}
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
                          <div
                            ref={popoverListRef}
                            className="op-day-popover-list"
                          >
                            {dayEntries.map((entry) => renderMonthChip(entry))}
                          </div>
                        </section>
                      </>
                    )}
                  </div>
                );
              })}
              </div>
            </>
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
              windows={windows}
              occupiedTimestamps={occupiedTimestamps}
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
                Plan a publication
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
                {t('Preview')}
              </button>
              <PublishAction scheduled disabled={busy || !draftId} plan={() => ({
                draftId,
                revision: drafts.data.find((draft) => draft.id === draftId)?.revision,
                targets: [{ channel: destination }],
                scheduledAt: limaDateTimeToUtcIso(focusKey, time),
              })} />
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

      {!queue.busy && allScheduledRuns.length === 0 && view !== 'agenda' && (
        <EmptyStateCard
          testId="calendar"
          icon={<CalendarDays size={22} />}
          title="No previews scheduled yet"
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
