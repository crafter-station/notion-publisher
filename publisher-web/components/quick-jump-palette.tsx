'use client';
import { abortWithReason } from '../lib/abort';
import { useTranslations, type Label } from '../lib/i18n';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Send,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Command,
  Database,
  FilePlus2,
  FileText,
  Images,
  Keyboard,
  Layers3,
  Maximize2,
  Moon,
  PanelLeft,
  PenLine,
  Plug,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { getAppTheme, toggleAppTheme, type AppTheme } from '../lib/theme';
import { triggerDemoClear, triggerDemoSeed } from './empty-state-card';
import { OPEN_PUBLISHER_TOGGLE_SIDEBAR_EVENT } from '../lib/sidebar-state';

export const OPEN_PUBLISHER_SELECT_DRAFT_EVENT = 'open-publisher:select-draft';
export const OPEN_PUBLISHER_TOGGLE_FOCUS_EVENT = 'open-publisher:toggle-focus';
export const OPEN_PUBLISHER_NEW_DRAFT_EVENT = 'open-publisher:new-draft';

type PaletteTab = 'commands' | 'shortcuts';

type DraftSearchEntry = {
  id: string;
  title: string;
  body?: string;
  status?: string;
  updated_at?: string;
};

type ActionId =
  | 'new-draft'
  | 'toggle-sidebar'
  | 'toggle-focus'
  | 'toggle-theme'
  | 'load-demo'
  | 'safety-audit'
  | 'clear-demo'
  | 'add-destination'
  | 'next-format'
  | 'thread-add'
  | 'schedule'
  | 'toggle-preview'
  | 'ai-generate'
  | 'ai-iterate'
  | 'ai-expand'
  | 'ai-suggest-channels'
  | 'ai-adapt-cascade'
  | 'ai-chat';

const COMPOSER_COMMANDS: readonly ActionId[] = [
  'add-destination',
  'next-format',
  'thread-add',
  'schedule',
  'toggle-preview',
  'ai-generate',
  'ai-iterate',
  'ai-expand',
  'ai-suggest-channels',
  'ai-adapt-cascade',
  'ai-chat',
];

type PaletteItem = {
  id: string;
  group: 'routes' | 'actions';
  label: Label;
  hint: string;
  keywords: string;
  href?: string;
  actionId?: ActionId;
  icon: typeof PenLine;
};

type NavigableItem =
  | {
      kind: 'draft';
      id: string;
      draftId: string;
      label: string;
      hint: string;
    }
  | {
      kind: 'static';
      id: string;
      item: PaletteItem;
    };

type ShortcutScope = 'Global' | 'Composer' | 'Quick Jump';

type ShortcutItem = {
  id: string;
  keys: readonly string[];
  description: string;
  scope: ShortcutScope;
};

const SHORTCUT_SCOPES: readonly ShortcutScope[] = ['Global', 'Composer', 'Quick Jump'];

const SHORTCUT_ITEMS: readonly ShortcutItem[] = [
  {
    id: 'shortcut-quick-jump',
    keys: ['⌘K', 'Ctrl+K'],
    description: 'Open Quick Jump & Shortcuts',
    scope: 'Global',
  },
  {
    id: 'shortcut-sheet',
    keys: ['?'],
    description: 'Open keyboard shortcuts sheet',
    scope: 'Global',
  },
  {
    id: 'shortcut-toggle-sidebar',
    keys: ['⌘B', 'Ctrl+B'],
    description: 'Toggle sidebar',
    scope: 'Global',
  },
  {
    id: 'shortcut-save',
    keys: ['⌘S', 'Ctrl+S'],
    description: 'Save draft (Composer)',
    scope: 'Composer',
  },
  {
    id: 'shortcut-new-draft',
    keys: ['⌘N', 'Ctrl+N'],
    description: 'New draft (Composer)',
    scope: 'Composer',
  },
  {
    id: 'shortcut-focus-mode',
    keys: ['⌘⇧F', 'Ctrl+Shift+F'],
    description: 'Toggle Focus mode (Composer)',
    scope: 'Composer',
  },
  {
    id: 'shortcut-thread-split',
    keys: ['⌘⇧↵', 'Ctrl+Shift+Enter'],
    description: 'Add or split thread post (Composer)',
    scope: 'Composer',
  },
  {
    id: 'shortcut-thread-reorder',
    keys: ['Alt+↑', 'Alt+↓'],
    description: 'Reorder active thread post (Composer)',
    scope: 'Composer',
  },
  {
    id: 'shortcut-palette-nav',
    keys: ['↑', '↓', 'Enter'],
    description: 'Navigate and select Quick Jump items',
    scope: 'Quick Jump',
  },
  {
    id: 'shortcut-palette-tab',
    keys: ['Tab'],
    description: 'Show shortcuts from the search field',
    scope: 'Quick Jump',
  },
  { id: 'shortcut-add-destination', keys: ['⌘⇧D', 'Ctrl+Shift+D'], description: 'Add destination (Composer)', scope: 'Composer' },
  { id: 'shortcut-next-format', keys: ['⌘⇧M', 'Ctrl+Shift+M'], description: 'Switch format of the first destination (Composer)', scope: 'Composer' },
  { id: 'shortcut-schedule', keys: ['⌘⇧S', 'Ctrl+Shift+S'], description: 'Jump to schedule slot picker (Composer)', scope: 'Composer' },
  { id: 'shortcut-preview', keys: ['⌘⇧P', 'Ctrl+Shift+P'], description: 'Toggle preview (Composer)', scope: 'Composer' },
  { id: 'shortcut-ai-generate', keys: ['⌘J', 'Ctrl+J'], description: 'AI generate first draft (Composer)', scope: 'Composer' },
  { id: 'shortcut-ai-iterate', keys: ['⌘⇧J', 'Ctrl+Shift+J'], description: 'AI iterate on draft (Composer)', scope: 'Composer' },
  { id: 'shortcut-ai-expand', keys: ['⌘⇧E', 'Ctrl+Shift+E'], description: 'AI expand to channels (Composer)', scope: 'Composer' },
  {
    id: 'shortcut-close',
    keys: ['Esc'],
    description: 'Close palette, drawer, or exit Focus mode',
    scope: 'Global',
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
    keywords: 'queue cola dispatch previews batch import export',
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
    id: 'route-providers',
    group: 'routes',
    label: 'Providers',
    hint: '/providers',
    keywords: 'providers proveedores accounts connections zernio typefully postly buffer metricool quota',
    href: '/providers',
    icon: Share2,
  },
  {
    id: 'route-agents',
    group: 'routes',
    label: 'Agents & Integrations',
    hint: '/agents',
    keywords: 'agents agentes claude codex gemini mcp subscription cli integrations',
    href: '/agents',
    icon: Sparkles,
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
    id: 'route-formats',
    group: 'routes',
    label: 'Channel formats',
    hint: '/formats',
    keywords: 'formats formatos channels canales limits limites character characters source',
    href: '/formats',
    icon: FileText,
  },
  {
    id: 'route-events',
    group: 'routes',
    label: 'Events',
    hint: '/events',
    keywords: 'events eventos luma eventbrite meetup partiful tickets venue',
    href: '/events',
    icon: CalendarDays,
  },
  {
    id: 'route-onboarding',
    group: 'routes',
    label: 'Onboarding / Setup',
    hint: '/onboarding',
    keywords: 'onboarding setup inicio start connect sources providers first run wizard',
    href: '/onboarding',
    icon: Plug,
  },
  {
    id: 'route-channels',
    group: 'routes',
    label: 'Game publishing proposals',
    hint: '/channels',
    keywords: 'channels canales games juegos publishing proposals',
    href: '/channels',
    icon: Layers3,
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
    id: 'action-new-draft',
    group: 'actions',
    label: 'New draft',
    hint: '⌘N',
    keywords: 'new draft create compose blank borrador nuevo',
    actionId: 'new-draft',
    icon: FilePlus2,
  },
  {
    id: 'action-toggle-sidebar',
    group: 'actions',
    label: 'Toggle sidebar',
    hint: '⌘B',
    keywords: 'sidebar rail collapse expand hide show toggle barra lateral',
    actionId: 'toggle-sidebar',
    icon: PanelLeft,
  },
  {
    id: 'action-toggle-focus',
    group: 'actions',
    label: 'Toggle Focus mode',
    hint: '⌘⇧F',
    keywords: 'focus distraction free zen mode composer enfoque',
    actionId: 'toggle-focus',
    icon: Maximize2,
  },
  {
    id: 'action-add-destination',
    group: 'actions',
    label: 'Add destination',
    hint: '⌘⇧D',
    keywords: 'destination channel pick add destino',
    actionId: 'add-destination',
    icon: Send,
  },
  {
    id: 'action-next-format',
    group: 'actions',
    label: 'Switch format of first destination',
    hint: '⌘⇧M',
    keywords: 'format switch next long short reel live',
    actionId: 'next-format',
    icon: FileText,
  },
  {
    id: 'action-thread-add',
    group: 'actions',
    label: 'Add post to thread',
    hint: '⌘⇧↵',
    keywords: 'thread split post add hilo',
    actionId: 'thread-add',
    icon: Layers3,
  },
  {
    id: 'action-schedule',
    group: 'actions',
    label: 'Schedule',
    hint: '⌘⇧S',
    keywords: 'schedule slot calendar programar',
    actionId: 'schedule',
    icon: CalendarDays,
  },
  {
    id: 'action-toggle-preview',
    group: 'actions',
    label: 'Toggle preview',
    hint: '⌘⇧P',
    keywords: 'preview toggle view vista previa',
    actionId: 'toggle-preview',
    icon: Maximize2,
  },
  {
    id: 'action-ai-generate',
    group: 'actions',
    label: 'AI generate first draft',
    hint: '⌘J',
    keywords: 'ai generate draft write',
    actionId: 'ai-generate',
    icon: Sparkles,
  },
  {
    id: 'action-ai-iterate',
    group: 'actions',
    label: 'AI iterate on draft',
    hint: '⌘⇧J',
    keywords: 'ai iterate refine rewrite',
    actionId: 'ai-iterate',
    icon: Sparkles,
  },
  {
    id: 'action-ai-expand',
    group: 'actions',
    label: 'AI expand to channels',
    hint: '⌘⇧E',
    keywords: 'ai expand fan out channels',
    actionId: 'ai-expand',
    icon: Sparkles,
  },
  {
    id: 'action-ai-suggest-channels',
    group: 'actions',
    label: 'Suggest channels',
    hint: '',
    keywords: 'ai suggest channels destinations',
    actionId: 'ai-suggest-channels',
    icon: Sparkles,
  },
  {
    id: 'action-ai-adapt-cascade',
    group: 'actions',
    label: 'Adapt cascade',
    hint: '',
    keywords: 'ai adapt cascade all channels versions',
    actionId: 'ai-adapt-cascade',
    icon: Layers3,
  },
  {
    id: 'action-ai-chat',
    group: 'actions',
    label: 'Open draft chat',
    hint: '',
    keywords: 'ai chat assistant draft',
    actionId: 'ai-chat',
    icon: Sparkles,
  },
  {
    id: 'action-toggle-theme',
    group: 'actions',
    label: 'Toggle Light / Dark theme',
    hint: 'Light / Dark',
    keywords: 'theme appearance light dark mode color claro oscuro',
    actionId: 'toggle-theme',
    icon: Sun,
  },
  {
    id: 'action-load-demo',
    group: 'actions',
    label: 'Load demo campaign',
    hint: 'Local workspace database',
    keywords: 'demo seed sample campaign quickstart onboarding',
    actionId: 'load-demo',
    icon: Sparkles,
  },
  {
    id: 'action-safety-audit',
    group: 'actions',
    label: 'View safety audit',
    hint: '/settings#safety-audit',
    keywords: 'safety audit secrets invariants',
    actionId: 'safety-audit',
    icon: ShieldCheck,
  },
  {
    id: 'action-clear-demo',
    group: 'actions',
    label: 'Clear demo data',
    hint: '[DEMO] only',
    keywords: 'clear delete remove reset demo cleanup',
    actionId: 'clear-demo',
    icon: Trash2,
  },
];

const DRAFT_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  in_review: 'In review',
  approved: 'Approved',
};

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
        event.stopPropagation();
        event.preventDefault();
        setInitialTab('commands');
        onOpenChange(false);
      }
    }
    window.addEventListener('keydown', handleGlobalKeyDown, true);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown, true);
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
  const [drafts, setDrafts] = useState<DraftSearchEntry[]>([]);
  const [theme, setTheme] = useState<AppTheme>(() => getAppTheme());
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const shortcutsTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void fetch('/api/v1/drafts', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { items?: DraftSearchEntry[] };
        if (active && Array.isArray(data.items)) {
          setDrafts(data.items);
        }
      })
      .catch(() => {
        // Graceful fallback when unauthenticated or offline.
      });
    return () => {
      active = false;
      abortWithReason(controller, 'Cancelled');
    };
  }, []);

  const matchedDrafts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return drafts.slice(0, 5);
    return drafts
      .filter((draft) =>
        `${draft.title || 'Untitled'} ${draft.body ?? ''} ${draft.status ?? ''}`
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 8);
  }, [drafts, query]);

  const filteredStatic = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...PALETTE_ITEMS];
    return PALETTE_ITEMS.filter((item) =>
      `${t(item.label)} ${item.hint} ${item.keywords}`.toLowerCase().includes(q),
    );
  }, [query, t]);

  const routeItems = useMemo(
    () => filteredStatic.filter((item) => item.group === 'routes'),
    [filteredStatic],
  );
  const actionItems = useMemo(
    () => filteredStatic.filter((item) => item.group === 'actions'),
    [filteredStatic],
  );
  const allActionItems = useMemo(
    () => PALETTE_ITEMS.filter((item) => item.group === 'actions'),
    [],
  );

  const navigableItems = useMemo<NavigableItem[]>(() => {
    const list: NavigableItem[] = [];
    for (const draft of matchedDrafts) {
      const statusLabel = draft.status
        ? (DRAFT_STATUS_LABELS[draft.status] ?? draft.status)
        : 'Draft';
      list.push({
        kind: 'draft',
        id: `draft-${draft.id}`,
        draftId: draft.id,
        label: draft.title?.trim() || 'Untitled',
        hint: statusLabel,
      });
    }
    for (const item of routeItems) {
      list.push({ kind: 'static', id: item.id, item });
    }
    for (const item of actionItems) {
      list.push({ kind: 'static', id: item.id, item });
    }
    return list;
  }, [matchedDrafts, routeItems, actionItems]);

  const safeActiveIndex =
    navigableItems.length === 0
      ? 0
      : Math.min(activeIndex, navigableItems.length - 1);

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
    } else {
      shortcutsTabRef.current?.focus();
    }
  }, [tab]);

  useEffect(() => {
    if (tab !== 'commands') return;
    const activeNode = dialogRef.current?.querySelector(
      '.op-quick-jump-item.active',
    );
    if (activeNode instanceof HTMLElement) {
      activeNode.scrollIntoView({ block: 'nearest' });
    }
  }, [safeActiveIndex, tab]);

  function selectDraft(draftId: string) {
    onClose();
    if (pathname === '/') {
      window.dispatchEvent(
        new CustomEvent(OPEN_PUBLISHER_SELECT_DRAFT_EVENT, {
          detail: { draftId },
        }),
      );
      return;
    }
    router.push('/?draft=' + encodeURIComponent(draftId));
  }

  async function executeItem(item: PaletteItem) {
    if (busyAction) return;
    setError('');
    setFeedback('');

    if (item.href) {
      onClose();
      router.push(item.href);
      return;
    }

    if (item.actionId && COMPOSER_COMMANDS.includes(item.actionId)) {
      onClose();
      const command = item.actionId;
      if (pathname === '/') {
        window.dispatchEvent(new CustomEvent('open-publisher:command', { detail: { command } }));
      } else {
        router.push('/');
      }
      return;
    }
    if (item.actionId === 'toggle-theme') {
      const next = toggleAppTheme();
      setTheme(next);
      onClose();
      return;
    }

    if (item.actionId === 'toggle-sidebar') {
      onClose();
      if (pathname === '/') {
        window.dispatchEvent(new CustomEvent(OPEN_PUBLISHER_TOGGLE_SIDEBAR_EVENT));
        return;
      }
      router.push('/');
      return;
    }

    if (item.actionId === 'toggle-focus') {
      onClose();
      if (pathname === '/') {
        window.dispatchEvent(new CustomEvent(OPEN_PUBLISHER_TOGGLE_FOCUS_EVENT));
        return;
      }
      router.push('/?focus=1');
      return;
    }

    if (item.actionId === 'new-draft') {
      onClose();
      if (pathname === '/') {
        window.dispatchEvent(new CustomEvent(OPEN_PUBLISHER_NEW_DRAFT_EVENT));
        return;
      }
      router.push('/?new=1');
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
        setFeedback('[DEMO] Demo data cleared.');
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not clear demo data.',
        );
      } finally {
        setBusyAction(null);
      }
    }
  }

  function executeNavigable(entry: NavigableItem) {
    if (entry.kind === 'draft') {
      selectDraft(entry.draftId);
      return;
    }
    void executeItem(entry.item);
  }

  function handleDialogKeyDown(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Tab') {
      if (event.target === inputRef.current && !event.shiftKey) {
        event.preventDefault();
        setTab('shortcuts');
        return;
      }
      const controls = event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled)',
      );
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey ? event.target === first : event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
      return;
    }
    if ((event.metaKey || event.ctrlKey) && ['n', 's', 'f'].includes(event.key.toLowerCase())) {
      event.stopPropagation();
      if (event.key.toLowerCase() !== 'f' || event.shiftKey) event.preventDefault();
      return;
    }
    if (event.target instanceof HTMLElement && event.target.closest('[role="tab"]')) {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        setTab(tab === 'commands' ? 'shortcuts' : 'commands');
      }
      return;
    }
    if (event.target !== inputRef.current) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (navigableItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % navigableItems.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (navigableItems.length > 0) {
        setActiveIndex(
          (prev) => (prev - 1 + navigableItems.length) % navigableItems.length,
        );
      }
    } else if (event.key === 'Enter') {
      if (navigableItems[safeActiveIndex]) {
        event.preventDefault();
        executeNavigable(navigableItems[safeActiveIndex]);
      }
    }
  }

  function renderActionHint(item: PaletteItem): string {
    if (item.actionId === 'toggle-theme') {
      return theme === 'light' ? 'Switch to Dark' : 'Switch to Light';
    }
    return item.hint;
  }

  function renderActionIcon(item: PaletteItem) {
    if (item.actionId === 'toggle-theme') {
      return theme === 'light' ? (
        <Moon size={15} aria-hidden="true" />
      ) : (
        <Sun size={15} aria-hidden="true" />
      );
    }
    const Icon = item.icon;
    return <Icon size={15} aria-hidden="true" />;
  }

  const draftOffset = 0;
  const routeOffset = matchedDrafts.length;
  const actionOffset = matchedDrafts.length + routeItems.length;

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
        ref={dialogRef}
        open
        // oxlint-disable-next-line jsx-a11y/no-redundant-roles -- Explicit role="dialog" ensures AT and DOM checks see role="dialog" on <dialog>.
        role="dialog"
        aria-modal="true"
        aria-labelledby="op-quick-jump-title"
        className="op-quick-jump-dialog"
        data-quick-jump-dialog="true"
        data-quick-jump-view={tab}
        onKeyDown={handleDialogKeyDown}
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
              aria-label="Filter drafts, sections and actions"
              placeholder="Search drafts, sections, or actions…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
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
              {matchedDrafts.length > 0 && (
                <div
                  className="op-quick-jump-group"
                  data-quick-jump-group="drafts"
                >
                  <div className="op-quick-jump-group-label">
                    {t('Drafts')} ({matchedDrafts.length})
                  </div>
                  {matchedDrafts.map((draft, idx) => {
                    const index = draftOffset + idx;
                    const draftTitle = draft.title?.trim() || 'Untitled';
                    const statusLabel = draft.status
                      ? (DRAFT_STATUS_LABELS[draft.status] ?? draft.status)
                      : 'Draft';
                    return (
                      <button
                        key={draft.id}
                        type="button"
                        className={`op-quick-jump-item${index === safeActiveIndex ? ' active' : ''}`}
                        data-quick-jump-draft={draft.id}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => selectDraft(draft.id)}
                      >
                        <span className="op-quick-jump-item-left">
                          <FileText size={15} aria-hidden="true" />
                          <span className="op-quick-jump-item-label">
                            {draftTitle}
                          </span>
                        </span>
                        <small>{statusLabel}</small>
                      </button>
                    );
                  })}
                </div>
              )}

              {routeItems.length > 0 && (
                <div
                  className="op-quick-jump-group"
                  data-quick-jump-group="routes"
                >
                  <div className="op-quick-jump-group-label">
                    {t('Sections')} ({routeItems.length})
                  </div>
                  {routeItems.map((item, idx) => {
                    const index = routeOffset + idx;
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
                          <span className="op-quick-jump-item-label">
                            {t(item.label)}
                          </span>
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
                <div
                  className="op-quick-jump-group"
                  data-quick-jump-group="actions"
                >
                  <div className="op-quick-jump-group-label">Local actions</div>
                  {actionItems.map((item, idx) => {
                    const index = actionOffset + idx;
                    const isBusy = busyAction === item.actionId;
                    const isKbdHint =
                      item.actionId === 'new-draft' ||
                      item.actionId === 'toggle-focus';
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
                          {renderActionIcon(item)}
                          <span className="op-quick-jump-item-label">
                            {isBusy ? 'Working…' : t(item.label)}
                          </span>
                        </span>
                        {isKbdHint ? (
                          <kbd>{item.hint}</kbd>
                        ) : (
                          <small>{renderActionHint(item)}</small>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {navigableItems.length === 0 && (
                <p className="op-quick-jump-empty">
                  No matching drafts, sections, or actions.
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
                {SHORTCUT_SCOPES.map((scope) => (
                  <div key={scope} className="op-shortcut-scope" data-shortcut-scope={scope}>
                    <div className="op-shortcut-scope-label">{scope}</div>
                    <ul className="op-shortcuts-list">
                      {SHORTCUT_ITEMS.filter((shortcut) => shortcut.scope === scope).map((shortcut) => (
                        <li
                          key={shortcut.id}
                          className="op-shortcut-row"
                          data-shortcut-row={shortcut.id}
                        >
                          <span>{shortcut.description.replace(/ \(Composer\)$/, '')}</span>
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
                ))}
              </div>

              <div className="op-quick-jump-group op-shortcuts-actions">
                <div className="op-quick-jump-group-label">
                  Quick actions
                </div>
                {allActionItems.map((item) => {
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
                        {renderActionIcon(item)}
                        <span className="op-quick-jump-item-label">
                          {isBusy ? 'Working…' : t(item.label)}
                        </span>
                      </span>
                      <small>{renderActionHint(item)}</small>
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
            <kbd>Tab</kbd> {tab === 'commands' ? 'Shortcuts from search' : 'Next control'}
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
          <span>
            <kbd>⌘K</kbd> Close
          </span>
        </footer>
      </dialog>
    </div>
  );
}
