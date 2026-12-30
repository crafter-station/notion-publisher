'use client';
import { useTranslations, type Label } from '../lib/i18n';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Command,
  Database,
  Images,
  Keyboard,
  Layers3,
  PenLine,
  Plug,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { triggerDemoClear, triggerDemoSeed } from './empty-state-card';

type PaletteTab = 'commands' | 'shortcuts';

type PaletteItem = {
  id: string;
  group: 'routes' | 'actions';
  label: Label;
  hint: string;
  keywords: string;
  href?: string;
  actionId?: 'load-demo' | 'safety-audit' | 'clear-demo';
  icon: typeof PenLine;
};

type ShortcutItem = {
  id: string;
  keys: readonly string[];
  description: string;
};

const SHORTCUT_ITEMS: readonly ShortcutItem[] = [
  {
    id: 'shortcut-quick-jump',
    keys: ['⌘K', 'Ctrl+K'],
    description: 'Open Quick Jump & Shortcuts',
  },
  {
    id: 'shortcut-save',
    keys: ['⌘S', 'Ctrl+S'],
    description: 'Save draft',
  },
  {
    id: 'shortcut-new-draft',
    keys: ['⌘N', 'Ctrl+N'],
    description: 'New draft',
  },
  {
    id: 'shortcut-focus-mode',
    keys: ['⌘⇧F', 'Ctrl+Shift+F'],
    description: 'Toggle Focus mode',
  },
  {
    id: 'shortcut-thread-split',
    keys: ['⌘⇧↵', 'Ctrl+Shift+Enter'],
    description: 'Add / split thread post',
  },
  {
    id: 'shortcut-thread-reorder',
    keys: ['Alt+↑', 'Alt+↓'],
    description: 'Reorder active thread post',
  },
  {
    id: 'shortcut-sheet',
    keys: ['?'],
    description: 'Open keyboard shortcuts sheet',
  },
  {
    id: 'shortcut-close',
    keys: ['Esc'],
    description: 'Close palette or drawer',
  },
];

const PALETTE_ITEMS: readonly PaletteItem[] = [
  {
    id: 'route-composer',
    group: 'routes',
    label: 'Composer',
    hint: '/',
    keywords: 'editor write draft composer home inicio borrador',
    href: '/',
    icon: PenLine,
  },
  {
    id: 'route-queue',
    group: 'routes',
    label: 'Queue',
    hint: '/queue',
    keywords: 'queue cola dispatch simulations dry-run batch import export',
    href: '/queue',
    icon: Layers3,
  },
  {
    id: 'route-calendar',
    group: 'routes',
    label: 'Calendar',
    hint: '/calendar',
    keywords: 'calendar calendario schedule lima stagger agenda week month',
    href: '/calendar',
    icon: CalendarDays,
  },
  {
    id: 'route-media',
    group: 'routes',
    label: 'Media',
    hint: '/media',
    keywords: 'media library biblioteca imágenes vídeos archivos preflight',
    href: '/media',
    icon: Images,
  },
  {
    id: 'route-connectors',
    group: 'routes',
    label: 'Connectors',
    hint: '/connectors',
    keywords: 'connectors conectores probe health postiz routing rules 27',
    href: '/connectors',
    icon: Plug,
  },
  {
    id: 'route-reviews',
    group: 'routes',
    label: 'Reviews',
    hint: '/reviews',
    keywords: 'reviews revisiones approvals a3 human signoff',
    href: '/reviews',
    icon: ClipboardCheck,
  },
  {
    id: 'route-analytics',
    group: 'routes',
    label: 'Analytics',
    hint: '/analytics',
    keywords: 'analytics analitica metrics telemetry charts csv json',
    href: '/analytics',
    icon: BarChart3,
  },
  {
    id: 'route-sources',
    group: 'routes',
    label: 'Sources',
    hint: '/sources',
    keywords: 'sources fuentes notion bridge channels catalog read-only',
    href: '/sources',
    icon: Database,
  },
  {
    id: 'route-settings',
    group: 'routes',
    label: 'Settings',
    hint: '/settings',
    keywords: 'settings ajustes team tokens mcp safety audit',
    href: '/settings',
    icon: Settings,
  },
  {
    id: 'action-load-demo',
    group: 'actions',
    label: 'Load demo campaign',
    hint: 'Local D1 · no external requests',
    keywords: 'demo seed dry-run sample campaign quickstart onboarding',
    actionId: 'load-demo',
    icon: Sparkles,
  },
  {
    id: 'action-safety-audit',
    group: 'actions',
    label: 'View safety audit',
    hint: '/settings#safety-audit',
    keywords: 'safety audit live gate dry-run secrets invariants',
    actionId: 'safety-audit',
    icon: ShieldCheck,
  },
  {
    id: 'action-clear-demo',
    group: 'actions',
    label: 'Clear demo data',
    hint: '[DRY-RUN DEMO] only',
    keywords: 'clear delete remove reset demo cleanup',
    actionId: 'clear-demo',
    icon: Trash2,
  },
];

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

type QuickJumpPaletteProps = {
  open: boolean;
  onOpenChange: (next: boolean) => void;
};

export function QuickJumpPalette({
  open,
  onOpenChange,
}: QuickJumpPaletteProps) {
  const [initialTab, setInitialTab] = useState<PaletteTab>('commands');

  useEffect(() => {
    function handleGlobalKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!open) {
          setInitialTab('commands');
          onOpenChange(true);
        } else {
          onOpenChange(false);
        }
        return;
      }
      if (
        !open &&
        event.key === '?' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        setInitialTab('shortcuts');
        onOpenChange(true);
        return;
      }
      if (open && event.key === 'Escape') {
        event.preventDefault();
        setInitialTab('commands');
        onOpenChange(false);
      }
    }
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;
  return (
    <QuickJumpModal
      initialTab={initialTab}
      onClose={() => {
        setInitialTab('commands');
        onOpenChange(false);
      }}
    />
  );
}

function QuickJumpModal({
  initialTab,
  onClose,
}: {
  initialTab: PaletteTab;
  onClose: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<PaletteTab>(initialTab);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const shortcutsTabRef = useRef<HTMLButtonElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...PALETTE_ITEMS];
    return PALETTE_ITEMS.filter((item) =>
      `${t(item.label)} ${item.hint} ${item.keywords}`.toLowerCase().includes(q),
    );
  }, [query, t]);

  const safeActiveIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const frame = window.requestAnimationFrame(() => {
      if (initialTab === 'shortcuts') {
        shortcutsTabRef.current?.focus();
      } else {
        inputRef.current?.focus();
      }
    });
    return () => {
      window.cancelAnimationFrame(frame);
      previousFocus?.focus();
    };
  }, [initialTab]);

  useEffect(() => {
    if (tab === 'commands') {
      inputRef.current?.focus();
    }
  }, [tab]);

  async function executeItem(item: PaletteItem) {
    if (busyAction) return;
    setError('');
    setFeedback('');

    if (item.href) {
      onClose();
      router.push(item.href);
      return;
    }

    if (item.actionId === 'safety-audit') {
      onClose();
      router.push('/settings#safety-audit');
      return;
    }

    if (item.actionId === 'load-demo') {
      setBusyAction('load-demo');
      try {
        const result = await triggerDemoSeed();
        setFeedback(
          result.alreadySeeded
            ? `${result.demoTag} Demo campaign already loaded.`
            : `${result.demoTag} Demo loaded with six channels, Lima schedules, and one pending A3 review.`,
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not load the demo campaign.',
        );
      } finally {
        setBusyAction(null);
      }
      return;
    }

    if (item.actionId === 'clear-demo') {
      setBusyAction('clear-demo');
      try {
        await triggerDemoClear();
        setFeedback('[DRY-RUN DEMO] Demo data cleared.');
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not clear demo data.',
        );
      } finally {
        setBusyAction(null);
      }
    }
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex(
          (prev) => (prev - 1 + filtered.length) % filtered.length,
        );
      }
    } else if (event.key === 'Enter' && filtered[safeActiveIndex]) {
      event.preventDefault();
      void executeItem(filtered[safeActiveIndex]);
    }
  }

  const routeItems = filtered.filter((item) => item.group === 'routes');
  const actionItems = filtered.filter((item) => item.group === 'actions');
  const allActionItems = PALETTE_ITEMS.filter((item) => item.group === 'actions');

  return (
    <div className="op-quick-jump-backdrop">
      <button
        type="button"
        className="op-quick-jump-scrim"
        tabIndex={-1}
        aria-label="Close Quick Jump"
        onClick={onClose}
      />
      <dialog
        open
        // oxlint-disable-next-line jsx-a11y/no-redundant-roles -- Explicit role="dialog" ensures AT and DOM checks see role="dialog" on <dialog>.
        role="dialog"
        aria-modal="true"
        aria-labelledby="op-quick-jump-title"
        className="op-quick-jump-dialog"
        data-quick-jump-dialog="true"
        data-quick-jump-view={tab}
      >
        <div className="op-quick-jump-header">
          <div className="op-quick-jump-title-row">
            {tab === 'shortcuts' ? (
              <Keyboard size={16} aria-hidden="true" />
            ) : (
              <Command size={16} aria-hidden="true" />
            )}
            <h2 id="op-quick-jump-title">{t('Quick Jump')}</h2>
          </div>
          <div
            className="op-quick-jump-tabs"
            role="tablist"
            aria-label="Quick Jump views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'commands'}
              data-quick-jump-tab="commands"
              className={`op-quick-jump-tab${tab === 'commands' ? ' active' : ''}`}
              onClick={() => setTab('commands')}
            >
              Commands
            </button>
            <button
              ref={shortcutsTabRef}
              type="button"
              role="tab"
              aria-selected={tab === 'shortcuts'}
              data-quick-jump-tab="shortcuts"
              className={`op-quick-jump-tab${tab === 'shortcuts' ? ' active' : ''}`}
              onClick={() => setTab('shortcuts')}
            >
              Shortcuts
            </button>
          </div>
          <button
            type="button"
            className="op-quick-jump-close"
            aria-label="Close Quick Jump"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {tab === 'commands' && (
          <label className="op-quick-jump-search">
            <Search size={15} aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              aria-label="Filter sections and actions"
              placeholder="Find a section or local action…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
            />
          </label>
        )}

        {feedback && (
          <output
            className="op-quick-jump-feedback"
            data-quick-jump-feedback="true"
          >
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>{feedback}</span>
          </output>
        )}
        {error && (
          <p role="alert" className="op-quick-jump-error">
            {error}
          </p>
        )}

        <div
          className="op-quick-jump-body"
          aria-label={tab === 'shortcuts' ? 'Keyboard shortcuts' : 'Quick Jump'}
        >
          {tab === 'commands' ? (
            <>
              {routeItems.length > 0 && (
                <div className="op-quick-jump-group">
                  <div className="op-quick-jump-group-label">
                    {t('Sections')} ({routeItems.length})
                  </div>
                  {routeItems.map((item) => {
                    const index = filtered.indexOf(item);
                    const Icon = item.icon;
                    const isCurrent = item.href === pathname;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={isCurrent ? 'page' : undefined}
                        className={`op-quick-jump-item${index === safeActiveIndex ? ' active' : ''}`}
                        data-quick-jump-route={item.href}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => void executeItem(item)}
                      >
                        <span className="op-quick-jump-item-left">
                          <Icon size={15} aria-hidden="true" />
                          <span>{t(item.label)}</span>
                          {isCurrent && (
                            <span className="op-quick-jump-current">Current</span>
                          )}
                        </span>
                        <kbd>{item.hint}</kbd>
                      </button>
                    );
                  })}
                </div>
              )}

              {actionItems.length > 0 && (
                <div className="op-quick-jump-group">
                  <div className="op-quick-jump-group-label">Local actions</div>
                  {actionItems.map((item) => {
                    const index = filtered.indexOf(item);
                    const Icon = item.icon;
                    const isBusy = busyAction === item.actionId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={busyAction !== null}
                        className={`op-quick-jump-item${index === safeActiveIndex ? ' active' : ''}`}
                        data-quick-jump-action={item.actionId}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => void executeItem(item)}
                      >
                        <span className="op-quick-jump-item-left">
                          <Icon size={15} aria-hidden="true" />
                          <span>{isBusy ? 'Working…' : t(item.label)}</span>
                        </span>
                        <small>{item.hint}</small>
                      </button>
                    );
                  })}
                </div>
              )}

              {filtered.length === 0 && (
                <p className="op-quick-jump-empty">
                  No matching sections or actions.
                </p>
              )}
            </>
          ) : (
            <>
              <div
                className="op-quick-jump-group op-shortcuts-sheet"
                data-shortcuts-sheet="true"
              >
                <div className="op-quick-jump-group-label">
                  Keyboard shortcuts ({SHORTCUT_ITEMS.length})
                </div>
                <ul className="op-shortcuts-list">
                  {SHORTCUT_ITEMS.map((shortcut) => (
                    <li
                      key={shortcut.id}
                      className="op-shortcut-row"
                      data-shortcut-row={shortcut.id}
                    >
                      <span>{shortcut.description}</span>
                      <span className="op-shortcut-keys">
                        {shortcut.keys.map((keyLabel, idx) => (
                          <span key={keyLabel} className="op-shortcut-key-group">
                            {idx > 0 && (
                              <span className="op-shortcut-sep" aria-hidden="true">
                                /
                              </span>
                            )}
                            <kbd>{keyLabel}</kbd>
                          </span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="op-quick-jump-group op-shortcuts-actions">
                <div className="op-quick-jump-group-label">
                  Quick dry-run actions
                </div>
                {allActionItems.map((item) => {
                  const Icon = item.icon;
                  const isBusy = busyAction === item.actionId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={busyAction !== null}
                      className="op-quick-jump-item"
                      data-quick-jump-action={item.actionId}
                      onClick={() => void executeItem(item)}
                    >
                      <span className="op-quick-jump-item-left">
                        <Icon size={15} aria-hidden="true" />
                        <span>{isBusy ? 'Working…' : t(item.label)}</span>
                      </span>
                      <small>{item.hint}</small>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <footer className="op-quick-jump-footer">
          {tab === 'commands' ? (
            <>
              <span>
                <kbd>↑↓</kbd> Navigate
              </span>
              <span>
                <kbd>Enter</kbd> Select
              </span>
            </>
          ) : (
            <span>
              <kbd>?</kbd> Shortcuts sheet
            </span>
          )}
          <span>
            <kbd>Esc</kbd> Close
          </span>
          <span>
            <kbd>⌘K</kbd> Commands
          </span>
        </footer>
      </dialog>
    </div>
  );
}
