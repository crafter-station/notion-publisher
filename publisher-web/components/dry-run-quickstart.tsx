'use client';
import { useTranslations, type Label } from '../lib/i18n';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ArrowUpRight,
  Rocket,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  triggerDemoSeed,
  type DemoSeedResult,
} from './empty-state-card';

const DISMISSED_KEY = 'op_quickstart_dismissed_v1';
const COLLAPSED_KEY = 'op_quickstart_collapsed_v1';
const CHECKED_KEY = 'op_quickstart_checked_v1';
const STORAGE_CHANGE_EVENT = 'op:quickstart-storage';

type QuickstartStepId = 'seed' | 'adapt' | 'orchestrate' | 'audit';

type QuickstartPrefs = {
  dismissed: boolean;
  collapsed: boolean;
  checked: Partial<Record<QuickstartStepId, boolean>>;
};

const DEFAULT_PREFS: QuickstartPrefs = {
  dismissed: false,
  collapsed: true,
  checked: {},
};

const DEFAULT_SNAPSHOT = JSON.stringify(DEFAULT_PREFS);

function subscribePrefs(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', onStoreChange);
  window.addEventListener(STORAGE_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener(STORAGE_CHANGE_EVENT, onStoreChange);
  };
}

function readPrefsSnapshot(): string {
  if (typeof window === 'undefined') return DEFAULT_SNAPSHOT;
  try {
    const dismissed = window.localStorage.getItem(DISMISSED_KEY) === '1';
    const collapsedRaw = window.localStorage.getItem(COLLAPSED_KEY);
    const collapsed =
      collapsedRaw === null ? DEFAULT_PREFS.collapsed : collapsedRaw === '1';
    let checked: Partial<Record<QuickstartStepId, boolean>> = {};
    const raw = window.localStorage.getItem(CHECKED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<
        Record<QuickstartStepId, boolean>
      >;
      if (parsed && typeof parsed === 'object') checked = parsed;
    }
    return JSON.stringify({ dismissed, collapsed, checked });
  } catch {
    return DEFAULT_SNAPSHOT;
  }
}

function notifyPrefsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(STORAGE_CHANGE_EVENT));
  }
}

type DryRunQuickstartProps = {
  hasDrafts: boolean;
  hasAdaptedDraft: boolean;
  onDemoLoaded?: (result: DemoSeedResult) => void;
};

export function DryRunQuickstart({
  hasDrafts,
  hasAdaptedDraft,
  onDemoLoaded,
}: DryRunQuickstartProps) {
  const t = useTranslations();
  const prefsSnapshot = useSyncExternalStore(
    subscribePrefs,
    readPrefsSnapshot,
    () => DEFAULT_SNAPSHOT,
  );
  const prefs = JSON.parse(prefsSnapshot) as QuickstartPrefs;
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 768px)');
    const sync = () => setIsMobile(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  const guideCollapsed = isMobile ? !mobileExpanded : prefs.collapsed;
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onSeeded = () => setDemoLoaded(true);
    const onCleared = () => setDemoLoaded(false);
    window.addEventListener(DEMO_SEEDED_EVENT, onSeeded);
    window.addEventListener(DEMO_CLEARED_EVENT, onCleared);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onSeeded);
      window.removeEventListener(DEMO_CLEARED_EVENT, onCleared);
    };
  }, []);

  function updateDismissed(next: boolean) {
    try {
      window.localStorage.setItem(DISMISSED_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
    notifyPrefsChanged();
  }

  function updateCollapsed(next: boolean) {
    try {
      window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
    notifyPrefsChanged();
  }

  function toggleStep(stepId: QuickstartStepId) {
    const next = { ...prefs.checked, [stepId]: !prefs.checked[stepId] };
    try {
      window.localStorage.setItem(CHECKED_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
    notifyPrefsChanged();
  }

  async function handleLoadDemo() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await triggerDemoSeed();
      setDemoLoaded(true);
      setNotice(
        result.alreadySeeded
          ? `${result.demoTag} Demo campaign already loaded.`
          : `${result.demoTag} Demo loaded with six channels, Lima schedules, and one pending A3 review.`,
      );
      onDemoLoaded?.(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load the demo campaign.',
      );
    } finally {
      setBusy(false);
    }
  }

  const steps: {
    id: QuickstartStepId;
    num: string;
    label: Label;
    title: string;
    detail: string;
    done: boolean;
    href?: string;
    hrefLabel?: string;
  }[] = [
    {
      id: 'seed',
      label: 'Import',
      num: '01',
      title: 'Load a demo or import from Notion',
      detail:
        'Try a local campaign with six channels or browse Notion records.',
      done: Boolean(prefs.checked.seed || demoLoaded || hasDrafts),
      href: '/sources',
      hrefLabel: 'View sources',
    },
    {
      id: 'adapt',
      label: 'Adapt copy',
      num: '02',
      title: 'Adapt copy and check files',
      detail:
        'Edit each channel and check file limits. X and Threads stay separate.',
      done: Boolean(prefs.checked.adapt || hasAdaptedDraft),
    },
    {
      id: 'orchestrate',
      label: 'Simulate',
      num: '03',
      title: 'Simulate delivery and check the queue',
      detail:
        'Stagger posts in Lima time and review each one in the queue.',
      done: Boolean(prefs.checked.orchestrate || demoLoaded),
      href: '/queue',
      hrefLabel: 'View queue',
    },
    {
      id: 'audit',
      label: 'Safety',
      num: '04',
      title: 'Review safety settings',
      detail:
        'Check that publishing is off, credentials are hidden, and Notion is protected.',
      done: Boolean(prefs.checked.audit),
      href: '/settings#safety-audit',
      hrefLabel: 'View settings',
    },
  ];

  const completedCount = steps.filter((step) => step.done).length;

  if (prefs.dismissed) {
    return (
      <div className="op-quickstart-restore" data-quickstart-dismissed="true">
        <button
          type="button"
          className="op-quickstart-restore-btn"
          onClick={() => updateDismissed(false)}
        >
          <Rocket size={13} aria-hidden="true" />
          Show Dry-Run guide ({completedCount}/4)
        </button>
      </div>
    );
  }

  return (
    <section
      className="op-quickstart"
      data-quickstart-banner="true"
      data-mobile-expanded={mobileExpanded ? 'true' : 'false'}
      aria-label="Dry-Run steps"
    >
      <span className="op-quickstart-badge">
        <ShieldCheck size={14} aria-hidden="true" />
        {t('Dry-Run guide')} · {completedCount}/4
      </span>
      <ol className="op-quickstart-steps" hidden={guideCollapsed}>
        {steps.map((step) => (
          <li
            key={step.id}
            className={step.done ? 'done' : undefined}
            data-quickstart-step={step.id}
            title={step.detail}
          >
            <button
              type="button"
              className="op-quickstart-check"
              aria-pressed={step.done}
              aria-label={`Toggle step ${step.num}: ${step.title}`}
              onClick={() => toggleStep(step.id)}
            >
              {step.done ? (
                <CheckCircle2 size={16} aria-hidden="true" />
              ) : (
                <Circle size={16} aria-hidden="true" />
              )}
              {t(step.label)}
            </button>
            {step.href && (
              <Link
                href={step.href}
                aria-label={step.hrefLabel}
                title={step.hrefLabel}
              >
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            )}
          </li>
        ))}
      </ol>
      <div className="op-quickstart-controls">
        <button
          type="button"
          className="op-quickstart-demo-btn"
          data-quickstart-load-demo="true"
          disabled={busy}
          onClick={() => void handleLoadDemo()}
        >
          <Sparkles size={13} aria-hidden="true" />
          {busy ? 'Loading…' : t('Load demo campaign')}
        </button>
        <button
          type="button"
          className="op-quickstart-icon-btn"
          data-quickstart-toggle="true"
          aria-expanded={!guideCollapsed}
          aria-label={
            guideCollapsed
              ? 'Expand Dry-Run guide'
              : 'Collapse Dry-Run guide'
          }
          onClick={() => {
            if (
              typeof window !== 'undefined' &&
              window.matchMedia('(max-width: 768px)').matches
            ) {
              setMobileExpanded(!mobileExpanded);
              return;
            }
            updateCollapsed(!prefs.collapsed);
          }}
        >
          {guideCollapsed ? (
            <ChevronDown size={15} aria-hidden="true" />
          ) : (
            <ChevronUp size={15} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className="op-quickstart-icon-btn"
          aria-label="Hide Dry-Run guide"
          onClick={() => updateDismissed(true)}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      {notice && <output className="op-quickstart-notice">{notice}</output>}
      {error && (
        <p role="alert" className="op-quickstart-error">
          {error}
        </p>
      )}
    </section>
  );
}
