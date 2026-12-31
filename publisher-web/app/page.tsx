'use client';
import { useProviderInstances } from '../lib/use-provider-instances';
import { BRAND_CHANGED_EVENT, DraftBrandBar } from '../components/draft-brand-bar';
import { pickInstanceRoute, routeText } from '../lib/provider-instances';
import { defaultInstanceRoute } from '../lib/destination-route';
import { useTranslations } from '../lib/i18n';
import { LocalSignIn } from '../components/local-sign-in';
import { ChannelLogo } from '../components/brand-logo';
import { MoreChannels } from '../components/more-channels';
import { ChannelMenu } from '../components/channel-menu';
import { AiDraftPopover } from '../components/ai-draft-popover';
import { CoverageMeter } from '../components/coverage-meter';
import { ContentTypeFields, FanOutPanel } from '../components/composer-content-tools';
import { DerivedFields, DestinationPicker } from '../components/destination-picker';
import { DraftLimitChecks } from '../components/draft-limit-checks';
import { ProviderDryRuns } from '../components/provider-dry-run';
import { defaultConnectorFromCatalog, defaultFormat } from '../lib/default-provider-route';
import { inferFamilies, parseDestinations, serializeDestinations, type DestinationSelection } from '../lib/destination-formats';
import { channelCopy as limitCheckChannelCopy } from '../lib/postiz-versions';
import { contentTypeById, type ContentTypeId } from '../lib/content-types';
import { channelCoverageState, coverageLabels } from '../lib/coverage';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ModeSwitcher, type PublisherMode } from '../components/mode-switcher';
import { PlanningView } from '../components/planning-view';
import { PublicationSetPicker, type PublicationSetSnapshot } from '../components/publication-set-picker';
import {
  OrchestrationPanel,
  type OrchestrationActionState,
  type OrchestrationPanelHandle,
} from '../components/orchestration-panel';
import { MediaManager } from '../components/media-manager';
import Link from 'next/link';
import { TypefullyExport } from '../components/typefully-export';
import { RedditPreview } from '../components/reddit-preview';
import { QuoraHandoff } from '../components/quora-handoff';
import {
  ChannelPreviewCard,
  type ChannelPreviewMedia,
} from '../components/channel-preview-card';
import {
  request,
  type Connector,
} from '../components/dispatch-ui';
import {
  postizFields,
  postizVersionKey,
  channelCopy,
} from '../lib/postiz-versions';
import { editorCount, splitEditorPost } from '../lib/editor-text';
import { channelCatalog } from '../lib/channels';
import {
  computeThreadStats,
  threadChannels,
  threadPosts,
  threadText,
} from '../lib/thread-content';
import type { mergeNotionContent } from '../lib/notion-content';
import { CalendarClock, Check, Copy, CopyPlus, Eye, Feather, FolderOpen, GripVertical, Maximize2, Minimize2, PanelLeftClose, PenLine, Play, Plus, Scissors, Settings2, Smartphone, Trash2, Upload, X } from 'lucide-react';
import { DryRunQuickstart } from '../components/dry-run-quickstart';
import {
  DEMO_CLEARED_EVENT,
  DEMO_SEEDED_EVENT,
  EmptyStateCard,
  type DemoSeedResult,
} from '../components/empty-state-card';
import {
  OPEN_PUBLISHER_NEW_DRAFT_EVENT,
  OPEN_PUBLISHER_SELECT_DRAFT_EVENT,
  OPEN_PUBLISHER_TOGGLE_FOCUS_EVENT,
} from '../components/quick-jump-palette';
type DraftSummary = {
  id: string;
  title: string;
  body: string;
  status?: string;
  versions?: Record<string, string>;
  updated_at?: string;
};

function draftExcerpt(draft: DraftSummary): string {
  const raw =
    draft.body?.trim() ||
    Object.values(draft.versions ?? {}).find((v) => v?.trim()) ||
    '';
  if (!raw) return 'No copy yet';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\n\s*---\s*\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function draftActiveChannels(draft: DraftSummary): string[] {
  if (!draft.versions) return [];
  const seen = new Set<string>();
  for (const [key, value] of Object.entries(draft.versions)) {
    if (!value || !value.trim()) continue;
    seen.add(key.replace(/^postiz_/, ''));
  }
  return [...seen];
}

function draftStatusMeta(status?: string): { label: string; tone: string } {
  if (status === 'approved') return { label: 'Approved', tone: 'approved' };
  if (status === 'in_review') return { label: 'In review', tone: 'in_review' };
  return { label: 'Draft', tone: 'draft' };
}
type DraftResponse = {
  id: string;
  revision: number;
  status: string;
  title: string;
  body: string;
  versions: Record<string, string>;
  channelSettings?: Record<string, string>;
  mediaIds?: string[];
  publicationSet?: PublicationSetSnapshot | null;
  notion?: { notion_url: string; imported_at: string } | null;
  items: DraftSummary[];
  error?: { message: string };
};
const categories = [...new Set(channelCatalog.map((c) => c.category))];
const quickChannels = ['X', 'Threads', 'LinkedIn', 'Bluesky', 'Instagram', 'Devto', 'Reddit'];

function CharacterCount({ text, channel, destinations }: { text: string; channel: string; destinations: DestinationSelection[] }) {
  const { charCount, maxChars, unit } = editorCount(channel, text, destinations);
  const ratio = maxChars ? charCount / maxChars : 0;
  return (
    <span className="character-count" data-tone={ratio > 1 ? 'over' : ratio >= 0.8 ? 'near' : 'normal'}>
      {maxChars && (
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="8" fill="none" stroke="var(--op-strong)" strokeWidth="2" />
          <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2"
            pathLength="100" strokeDasharray="100" strokeDashoffset={100 * (1 - Math.min(1, ratio))}
            transform="rotate(-90 10 10)" />
        </svg>
      )}
      {charCount}{maxChars ? ' / ' + maxChars : ''} {unit ?? 'characters'}
      {maxChars && charCount > maxChars && ' · ' + (charCount - maxChars) + ' over limit'}
    </span>
  );
}

export default function Home() {
  const providerInstances = useProviderInstances();
  const [brandPreviewRoutes, setBrandPreviewRoutes] = useState<{ brandId: string; routes: Record<string, string> } | null>(null);
  useEffect(() => {
    const onBrand = (event: Event) => {
      const detail = (event as CustomEvent<{ brandId?: string; resolutions?: { channel: string; resolved: boolean; routeText?: string }[] }>).detail;
      const routes: Record<string, string> = {};
      for (const r of detail?.resolutions ?? []) if (r.resolved && r.routeText) routes[r.channel] = r.routeText;
      setBrandPreviewRoutes(detail?.brandId ? { brandId: detail.brandId, routes } : null);
    };
    window.addEventListener(BRAND_CHANGED_EVENT, onBrand);
    return () => window.removeEventListener(BRAND_CHANGED_EVENT, onBrand);
  }, []);
  const t = useTranslations();
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'write' | 'preview' | 'split'>('write');
  const preview = view !== 'write';
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1280px)');
    function collapse() {
      if (!wide.matches) setView(current => current === 'split' ? 'write' : current);
    }
    wide.addEventListener('change', collapse);
    return () => wide.removeEventListener('change', collapse);
  }, []);
  const [setOperation, setSetOperation] = useState(false);
  const [mode, setMode] = useState<PublisherMode>('write');
  const [title, setTitle] = useState(''),
    [base, setBase] = useState(''),
    [channel, setChannel] = useState('X');
  const [contentType, setContentType] = useState<ContentTypeId>('social');
  const [versions, setVersions] = useState<Record<string, string>>({}),
    [sidebar, setSidebar] = useState(true),
    [focusMode, setFocusMode] = useState(false),
    [mobileDraftsOpen, setMobileDraftsOpen] = useState(false),
    [threadCopied, setThreadCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const orchestrationRef = useRef<OrchestrationPanelHandle | null>(null);
  const [orchestrationAction, setOrchestrationAction] =
    useState<OrchestrationActionState>({
      canPreview: false,
      canPublish: false,
      scheduled: false,
      previewing: false,
      batch: false,
    });
  const [channelSettings, setChannelSettings] = useState<
    Record<string, string>
  >({});
  const [publicationSet, setPublicationSet] = useState<PublicationSetSnapshot | null>(null);
  const [variantGroups, setVariantGroups] = useState<Record<string, string>>({});
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [previewMedia, setPreviewMedia] = useState<ChannelPreviewMedia[]>([]);
  const [dragPostIndex, setDragPostIndex] = useState<number | null>(null);
  const [dropPostIndex, setDropPostIndex] = useState<number | null>(null);
  const [composerFileDrag, setComposerFileDrag] = useState(false);
  const composerFileDragDepth = useRef(0);
  const [slotUploadQueue, setSlotUploadQueue] = useState<File[]>([]);
  const [droppedMediaFile, setDroppedMediaFile] = useState<{ file: File; seq: number } | null>(null);
  const [connectorCatalog, setConnectorCatalog] = useState<Connector[]>([]);
  const [postizCopy, setPostizCopy] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [notion, setNotion] = useState<DraftResponse['notion']>(null);
  const [syncPlan, setSyncPlan] = useState<
    | (ReturnType<typeof mergeNotionContent> & {
        remoteEditedAt?: string;
        outbound?: { available: boolean; fields?: string[]; reason?: string };
        attempts?: { id: string; state: string; created_at: string }[];
      })
    | null
  >(null);
  const [resolutions, setResolutions] = useState<
    Record<string, 'local' | 'notion'>
  >({});
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('draft');
  const [record, setRecord] = useState<{ id: string; revision: number } | null>(
      null,
    ),
    [draftSessionKey, setDraftSessionKey] = useState(0),
    [saved, setSaved] = useState(
      JSON.stringify({
        title: '',
        body: '',
        versions: {},
        channelSettings: {},
        mediaIds: [],
        publicationSet: null,
      }),
    ),
    [saving, setSaving] = useState(false),
    [message, setMessage] = useState(''),
    [drafts, setDrafts] = useState<DraftSummary[]>([]),
    [confirmDeleteDraftId, setConfirmDeleteDraftId] = useState<string | null>(
      null,
    ),
    [deletingDraftId, setDeletingDraftId] = useState<string | null>(null);
  const immediateAutosaveRef = useRef(false);
  const snapshot = JSON.stringify({
      title,
      body: base,
      versions,
      channelSettings,
      mediaIds,
      publicationSet,
    }),
    dirty = snapshot !== saved || Object.keys(variantGroups).length > 0;
  async function reconcileNotion(
    attemptId: string,
    action: 'confirm' | 'keep_notion',
  ) {
    if (!record || dirty || saving || !syncPlan?.remoteEditedAt) return;
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/v1/drafts/' + record.id + '/notion', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId,
          action,
          remoteEditedAt: syncPlan.remoteEditedAt,
        }),
      });
      const data = (await response.json()) as {
        message?: string;
        error?: { message: string };
      };
      if (!response.ok)
        throw new Error(data.error?.message || 'Could not close this attempt.');
      setMessage(data.message || 'Attempt closed.');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not reconcile this attempt.',
      );
    } finally {
      setSyncPlan(null);
      setSaving(false);
    }
  }
  async function pushNotion() {
    if (!record || dirty || saving || !syncPlan?.outbound?.available) return;
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/v1/drafts/' + record.id + '/notion', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revision: record.revision,
          remoteEditedAt: syncPlan.remoteEditedAt,
        }),
      });
      const data = (await response.json()) as {
        notionWritten?: boolean;
        error?: { message: string };
      };
      if (!response.ok)
        throw new Error(
          data.error?.message || 'Could not confirm the save in Notion.',
        );
      setMessage(
        data.notionWritten
          ? 'Saved and verified the text in Notion.'
          : 'Notion already has this text.',
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not save to Notion.',
      );
    } finally {
      setSyncPlan(null);
      setSaving(false);
    }
  }
  async function syncNotion(apply = false) {
    if (!record || dirty || saving) return;
    setSaving(true);
    setMessage('');
    if (apply) setLoading(true);
    try {
      const response = await fetch(
        '/api/v1/drafts/' + record.id + '/notion',
        apply
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                revision: record.revision,
                ...(syncPlan?.conflicts.length
                  ? { resolutions, remoteEditedAt: syncPlan.remoteEditedAt }
                  : {}),
              }),
            }
          : undefined,
      );
      const result = (await response.json()) as ReturnType<
        typeof mergeNotionContent
      > & { remoteEditedAt?: string; error?: { message: string } };
      if (!response.ok)
        throw new Error(
          result.error?.message || 'Could not compare with Notion.',
        );
      if (!apply) {
        setSyncPlan(result);
        setResolutions({});
      } else {
        const fetched = await fetch('/api/v1/drafts/' + record.id);
        const data = (await fetched.json()) as DraftResponse;
        if (!fetched.ok)
          throw new Error(
            data.error?.message || 'Updated. Reopen the draft to continue.',
          );
        setTitle(data.title);
        setBase(data.body);
        setVersions(data.versions);
        setChannelSettings(data.channelSettings || {});
        setContentType(contentTypeById(data.channelSettings?.content_type ?? 'social').id as ContentTypeId);
        setChannel(contentTypeById(data.channelSettings?.content_type ?? 'social').previewChannel);
        setMediaIds(data.mediaIds || []);
        setVariantGroups({});
        setPublicationSet(data.publicationSet || null);
        setRecord({ id: data.id, revision: data.revision });
        setStatus(data.status);
        setNotion(data.notion);
        setSaved(
          JSON.stringify({
            title: data.title,
            body: data.body,
            versions: data.versions,
            channelSettings: data.channelSettings || {},
            mediaIds: data.mediaIds || [],
            publicationSet: data.publicationSet || null,
          }),
        );
        setSyncPlan(null);
        setMessage(
          'Merged changes from Notion and kept your local edits.',
        );
        await refresh();
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not sync with Notion.',
      );
      setSyncPlan(null);
    } finally {
      setSaving(false);
      setLoading(false);
    }
  }
  async function refresh() {
    const res = await fetch('/api/v1/drafts');
    const data = (await res.json()) as DraftResponse;
    if (!res.ok)
      throw new Error(
        data.error?.message || 'Could not load drafts.',
      );
    setDrafts(data.items);
  }
  useEffect(() => {
    void fetch('/api/v1/session')
      .then(async (r) => {
        setSignedIn(r.ok);
        if (r.ok) setRole(((await r.json()) as { role: string }).role);
      })
      .catch(() => setSignedIn(false));
    void fetch('/api/v1/drafts')
      .then(async (r) => {
        const data = (await r.json()) as DraftResponse;
        if (!r.ok)
          throw new Error(
            data.error?.message || 'Could not load drafts.',
          );
        setDrafts(data.items);
      })
      .catch((e) => setMessage(e.message));
    void fetch('/api/v1/connectors')
      .then(async (r) => {
        if (!r.ok) return;
        const data = (await r.json()) as { items?: Connector[] };
        if (Array.isArray(data.items)) setConnectorCatalog(data.items);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!mediaIds.length) return;
    let active = true;
    void Promise.all(
      mediaIds.map(async (id) => {
        const response = await fetch('/api/v1/media/' + encodeURIComponent(id));
        if (!response.ok) return { id, bytes: 0, mime: '' };
        const data = (await response.json()) as {
          fileName?: string;
          declaredType: string;
          size: number;
          variantGroup?: string;
        };
        return {
          id,
          fileName: data.fileName,
          bytes: data.size,
          mime: data.declaredType,
          variantGroup: data.variantGroup,
        };
      }),
    )
      .then((items) => {
        if (active) setPreviewMedia(items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mediaIds]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function newDraft() {
    if (
      saving ||
      (dirty &&
        !window.confirm('You have unsaved changes. Start a new draft?'))
    )
      return;
    setTitle('');
    setBase('');
    setVersions({});
    setChannelSettings({});
    setContentType('social');
    setMediaIds([]);
    setVariantGroups({});
    setPublicationSet(null);
    setRecord(null);
    setNotion(null);
    setSyncPlan(null);
    setStatus('draft');
    setDraftSessionKey((key) => key + 1);
    setSaved(
      JSON.stringify({
        title: '',
        body: '',
        versions: {},
        channelSettings: {},
        mediaIds: [],
        publicationSet: null,
      }),
    );
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState(null, '', '/');
    }
    setMessage('');
    setView('write');
  }
  const failedSave = useRef<{ id?: string; snapshot: string } | null>(null);
  async function save(): Promise<string | null> {
    failedSave.current = null;
    setSaving(true);
    setMessage('');
    const sent = snapshot;
    try {
      const res = await fetch(
        '/api/v1/drafts' + (record ? '/' + record.id : ''),
        {
          method: record ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...JSON.parse(sent),
            revision: record?.revision,
            variantGroups: Object.keys(variantGroups).length ? variantGroups : undefined,
          }),
        },
      );
      const data = (await res.json()) as DraftResponse;
      if (!res.ok)
        throw new Error(data.error?.message || 'Could not save this draft.');
      setRecord({ id: data.id, revision: data.revision });
      setStatus(data.status);
      setSaved(sent);
      setVariantGroups(current => current === variantGroups ? {} : current);
      if (typeof window !== 'undefined') {
        const nextUrl = '/?draft=' + encodeURIComponent(data.id);
        if (window.location.pathname + window.location.search !== nextUrl) {
          window.history.replaceState(null, '', nextUrl);
        }
      }
      await refresh();
      return data.id;
    } catch (e) {
      failedSave.current = { id: record?.id, snapshot: sent };
      setMessage(e instanceof Error ? e.message : 'Could not save this draft.');
      return null;
    } finally {
      setSaving(false);
    }
  }
  const saveNow = useEffectEvent(() => {
    if (!saving && dirty && signedIn && mode === 'write') void save();
  });
  const newDraftNow = useEffectEvent(() => {
    if (!saving && mode === 'write') newDraft();
  });
  const toggleFocusNow = useEffectEvent(() => {
    if (mode === 'write') setFocusMode((current) => !current);
  });
  const exitFocusNow = useEffectEvent(() => {
    if (focusMode) setFocusMode(false);
  });
  const selectDraftFromPalette = useEffectEvent((draftId: string) => {
    if (!draftId || !/^[a-zA-Z0-9-]{1,100}$/.test(draftId)) return;
    if (mode !== 'write') setMode('write');
    void load(draftId);
  });
  const toggleFocusFromPalette = useEffectEvent(() => {
    if (mode !== 'write') {
      setMode('write');
      setFocusMode(true);
      return;
    }
    setFocusMode((current) => !current);
  });
  const newDraftFromPalette = useEffectEvent(() => {
    if (mode !== 'write') setMode('write');
    if (!saving) newDraft();
  });
  useEffect(() => {
    function onSelectDraft(event: Event) {
      const detail = (event as CustomEvent<{ draftId?: string }>).detail;
      if (detail?.draftId) {
        selectDraftFromPalette(detail.draftId);
      }
    }
    function onToggleFocus() {
      toggleFocusFromPalette();
    }
    function onNewDraft() {
      newDraftFromPalette();
    }
    window.addEventListener(OPEN_PUBLISHER_SELECT_DRAFT_EVENT, onSelectDraft);
    window.addEventListener(OPEN_PUBLISHER_TOGGLE_FOCUS_EVENT, onToggleFocus);
    window.addEventListener(OPEN_PUBLISHER_NEW_DRAFT_EVENT, onNewDraft);
    return () => {
      window.removeEventListener(
        OPEN_PUBLISHER_SELECT_DRAFT_EVENT,
        onSelectDraft,
      );
      window.removeEventListener(
        OPEN_PUBLISHER_TOGGLE_FOCUS_EVENT,
        onToggleFocus,
      );
      window.removeEventListener(OPEN_PUBLISHER_NEW_DRAFT_EVENT, onNewDraft);
    };
  }, []);
  useEffect(() => {
    if (!mobileDraftsOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileDraftsOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDraftsOpen]);
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);
  const runComposerCommand = useEffectEvent((command: string) => {
    if (mode !== 'write') setMode('write');
    const click = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
    if (command === 'add-destination') {
      const picker = document.querySelector<HTMLElement>('[data-destination-picker]');
      picker?.scrollIntoView({ block: 'center' });
      document.querySelector<HTMLElement>('[data-destination-more]')?.focus();
    } else if (command === 'next-format') {
      const select = document.querySelector('[data-destination-format-select]') as HTMLSelectElement | null;
      if (select && select.options.length > 1) {
        const next = select.options[(select.selectedIndex + 1) % select.options.length];
        select.value = next.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else if (command === 'schedule') {
      click('[data-topbar-schedule]');
    } else if (command === 'toggle-preview') {
      setView((current) => (current === 'preview' ? 'write' : 'preview'));
    } else if (command === 'thread-add') {
      const button = document.querySelector<HTMLButtonElement>('button.add-thread-post');
      if (button && !button.disabled) button.click();
    } else if (command.startsWith('ai-')) {
      const trigger = document.querySelector<HTMLElement>('[data-ai-draft-trigger="0"]');
      const root = trigger?.closest('[data-ai-draft]');
      const action = command === 'ai-generate' ? '[data-ai-draft-generate]' : command === 'ai-iterate' ? '[data-ai-draft-iterate]' : '[data-ai-draft-expand]';
      const existing = root?.querySelector<HTMLButtonElement>(action);
      if (existing) {
        if (!existing.disabled) existing.click();
      } else if (trigger) {
        trigger.click();
        window.setTimeout(() => {
          const button = trigger.closest('[data-ai-draft]')?.querySelector<HTMLButtonElement>(action);
          if (button && !button.disabled) button.click();
        }, 80);
      }
    }
  });
  useEffect(() => {
    function onCommand(event: Event) {
      const detail = (event as CustomEvent<{ command?: string }>).detail;
      if (detail?.command) runComposerCommand(detail.command);
    }
    window.addEventListener('open-publisher:command', onCommand);
    return () => window.removeEventListener('open-publisher:command', onCommand);
  }, []);
  useEffect(() => {
    if (mode !== 'write') return;
    function handleComposerShortcuts(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        if (!event.repeat) saveNow();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'n' && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        if (!event.repeat) newDraftNow();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        if (!event.repeat) toggleFocusNow();
        return;
      }
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('[role="dialog"]')
      ) {
        exitFocusNow();
      }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.repeat) {
        const key = event.key.toLowerCase();
        if (event.shiftKey && key === 'd') {
          event.preventDefault();
          runComposerCommand('add-destination');
        } else if (event.shiftKey && key === 'm') {
          event.preventDefault();
          runComposerCommand('next-format');
        } else if (event.shiftKey && key === 's') {
          event.preventDefault();
          runComposerCommand('schedule');
        } else if (event.shiftKey && key === 'p') {
          event.preventDefault();
          runComposerCommand('toggle-preview');
        } else if (!event.shiftKey && key === 'j') {
          event.preventDefault();
          runComposerCommand('ai-generate');
        } else if (event.shiftKey && key === 'j') {
          event.preventDefault();
          runComposerCommand('ai-iterate');
        } else if (event.shiftKey && key === 'e') {
          event.preventDefault();
          runComposerCommand('ai-expand');
        }
      }
    }
    window.addEventListener('keydown', handleComposerShortcuts);
    return () => window.removeEventListener('keydown', handleComposerShortcuts);
  }, [mode]);
  useEffect(() => {
    if (!signedIn || role === 'approver' || saving || mode !== 'write' || snapshot === saved) return;
    if (failedSave.current && failedSave.current.id === record?.id && failedSave.current.snapshot === snapshot) return;
    failedSave.current = null;
    if (!base.trim() && !Object.values(versions).some(value => value.trim()) && !mediaIds.length) return;
    if (immediateAutosaveRef.current) {
      immediateAutosaveRef.current = false;
      saveNow();
      return;
    }
    if (!record) return;
    const timer = window.setTimeout(() => saveNow(), 1400);
    return () => window.clearTimeout(timer);
  }, [record, signedIn, role, saving, mode, snapshot, saved, base, versions, mediaIds]);

  async function ensureDraft(): Promise<string | null> {
    if (record?.id) return record.id;
    if (!signedIn || saving) return null;
    return save();
  }
  async function load(id: string) {
    if (saving) return;
    if (
      dirty &&
      !window.confirm('You have unsaved changes. Open another draft?')
    )
      return;
    setSaving(true);
    setLoading(true);
    try {
      const res = await fetch('/api/v1/drafts/' + id);
      const data = (await res.json()) as DraftResponse;
      if (!res.ok) throw new Error(data.error?.message || 'Could not open this draft.');
      setSyncPlan(null);
      setNotion(data.notion);
      setTitle(data.title);
      setBase(data.body);
      setVersions(data.versions);
      setChannelSettings(data.channelSettings || {});
        setContentType(contentTypeById(data.channelSettings?.content_type ?? 'social').id as ContentTypeId);
        setChannel(contentTypeById(data.channelSettings?.content_type ?? 'social').previewChannel);
      setMediaIds(data.mediaIds || []);
      setVariantGroups({});
        setPublicationSet(data.publicationSet || null);
      setRecord({ id: data.id, revision: data.revision });
      setStatus(data.status);
      setDraftSessionKey((key) => key + 1);
      setSaved(
        JSON.stringify({
          title: data.title,
          body: data.body,
          versions: data.versions,
          channelSettings: data.channelSettings || {},
          mediaIds: data.mediaIds || [],
            publicationSet: data.publicationSet || null,
        }),
      );
      if (typeof window !== 'undefined') {
        const nextUrl = '/?draft=' + encodeURIComponent(data.id);
        if (window.location.pathname + window.location.search !== nextUrl) {
          window.history.replaceState(null, '', nextUrl);
        }
      }
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not open this draft.');
    } finally {
      setLoading(false);
      setSaving(false);
    }
  }
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const id = searchParams.get('draft');
    const wantsFocus = searchParams.get('focus') === '1';
    const wantsNew = searchParams.get('new') === '1';
    const rawAttachMedia = searchParams.get('attachMedia');
    const attachMediaId =
      rawAttachMedia && /^[a-zA-Z0-9_-]{1,100}$/.test(rawAttachMedia)
        ? rawAttachMedia
        : null;
    if (wantsFocus || (wantsNew && !id)) {
      if (wantsFocus) searchParams.delete('focus');
      if (wantsNew && !id) searchParams.delete('new');
      const nextSearch = searchParams.toString();
      window.history.replaceState(null, '', nextSearch ? '/?' + nextSearch : '/');
      queueMicrotask(() => {
        setMode('write');
        if (wantsFocus) setFocusMode(true);
        if (wantsNew && !id) setView('write');
      });
      if (wantsNew && !id) return;
    }
    if (!id || !/^[a-zA-Z0-9-]{1,100}$/.test(id)) return;
    let active = true;
    void Promise.resolve()
      .then(async () => {
        if (!active) return;
        setLoading(true);
        const response = await fetch('/api/v1/drafts/' + encodeURIComponent(id));
        const data = (await response.json()) as DraftResponse;
        if (!response.ok)
          throw new Error(data.error?.message || 'Could not open this draft.');
        if (!active) return;
        const baseMediaIds = data.mediaIds || [];
        const nextMediaIds =
          attachMediaId && !baseMediaIds.includes(attachMediaId)
            ? [...baseMediaIds, attachMediaId]
            : baseMediaIds;
        setTitle(data.title);
        setBase(data.body);
        setVersions(data.versions);
        setChannelSettings(data.channelSettings || {});
        setContentType(contentTypeById(data.channelSettings?.content_type ?? 'social').id as ContentTypeId);
        setChannel(contentTypeById(data.channelSettings?.content_type ?? 'social').previewChannel);
        setMediaIds(nextMediaIds);
        setVariantGroups({});
        setPublicationSet(data.publicationSet || null);
        setSyncPlan(null);
        setNotion(data.notion);
        setRecord({ id: data.id, revision: data.revision });
        setStatus(data.status);
        setDraftSessionKey((key) => key + 1);
        setSaved(
          JSON.stringify({
            title: data.title,
            body: data.body,
            versions: data.versions,
            channelSettings: data.channelSettings || {},
            mediaIds: baseMediaIds,
            publicationSet: data.publicationSet || null,
          }),
        );
        if (attachMediaId) {
          if (!baseMediaIds.includes(attachMediaId)) {
            setMessage(
              'Attached media from library. Save the draft to keep it.',
            );
          }
          window.history.replaceState(
            null,
            '',
            '/?draft=' + encodeURIComponent(id),
          );
        }
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function deleteDraft(id: string) {
    if (saving || deletingDraftId) return;
    setDeletingDraftId(id);
    setMessage('');
    try {
      const res = await fetch('/api/v1/drafts/' + encodeURIComponent(id), {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as {
        deleted?: boolean;
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(data.error?.message || 'Could not delete this draft.');
      }
      setConfirmDeleteDraftId(null);
      if (record?.id === id) {
        setTitle('');
        setBase('');
        setVersions({});
        setChannelSettings({});
        setContentType('social');
    setContentType('social');
        setMediaIds([]);
        setVariantGroups({});
        setPublicationSet(null);
        setRecord(null);
        setNotion(null);
        setSyncPlan(null);
        setStatus('draft');
        setDraftSessionKey((key) => key + 1);
        setSaved(
          JSON.stringify({
            title: '',
            body: '',
            versions: {},
            channelSettings: {},
            mediaIds: [],
            publicationSet: null,
          }),
        );
        if (typeof window !== 'undefined' && window.location.search) {
          window.history.replaceState(null, '', '/');
        }
        setView('write');
      }
      setDrafts((current) => current.filter((item) => item.id !== id));
      setMessage('Draft deleted.');
      void refresh().catch(() => {});
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : 'Could not delete this draft.',
      );
    } finally {
      setDeletingDraftId(null);
    }
  }
  function duplicateDraft() {
    if (saving || loading || !record) return;
    const clonedTitle = title.trim() ? `${title.trim()} (Copy)` : 'Untitled (Copy)';
    setTitle(clonedTitle);
    setVersions({ ...versions });
    setChannelSettings({ ...channelSettings });
    setMediaIds([...mediaIds]);
    setVariantGroups({ ...variantGroups });
    setPublicationSet(null);
    setRecord(null);
    setNotion(null);
    setSyncPlan(null);
    setStatus('draft');
    setDraftSessionKey((key) => key + 1);
    setSaved(
      JSON.stringify({
        title: '',
        body: '',
        versions: {},
        channelSettings: {},
        mediaIds: [],
        publicationSet: null,
      }),
    );
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState(null, '', '/');
    }
    setMessage('Duplicated into a new unsaved draft. Save to keep it.');
    setView('write');
  }
  async function copyThread() {
    const textToCopy = supportsThread && posts.length > 1 ? posts.join('\n\n---\n\n') : copy;
    if (!textToCopy.trim()) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setThreadCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setThreadCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      setMessage('Could not copy to clipboard.');
    }
  }
  async function review(action: string) {
    if (!record || dirty || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const res = await fetch(`/api/v1/drafts/${record.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, revision: record.revision }),
      });
      const data = (await res.json()) as DraftResponse;
      if (!res.ok)
        throw new Error(
          data.error?.message || 'Could not update the review.',
        );
      setRecord({ id: data.id, revision: data.revision });
      setStatus(data.status);
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : 'Could not update the review.',
      );
    } finally {
      setSaving(false);
    }
  }
  const destination = channelCatalog.find((c) => c.id === channel)!;
  const channelName = destination.name;
  const isPostizCopy = postizCopy && Object.hasOwn(postizFields, channel);
  const previewInstanceRoute = (channelId: string) => {
    if (brandPreviewRoutes) return brandPreviewRoutes.routes[channelId] ?? null;
    const fallback = isPostizCopy
      ? 'postiz'
      : defaultConnectorFromCatalog(connectorCatalog, channelId, defaultFormat(channelId, channelSettings.destinations));
    if (fallback) return defaultInstanceRoute(channelId, fallback, providerInstances);
    const picked = pickInstanceRoute(channelId, providerInstances);
    return picked ? routeText(picked.providerLabel, picked.accountLabel) : null;
  };
  const versionKey = isPostizCopy ? postizVersionKey(channel) : channel;
  const custom = versions[versionKey] !== undefined,
    copy = channelCopy(versions, base, channel, isPostizCopy);
  const supportsThread = threadChannels.includes(channel);
  const posts = supportsThread ? threadPosts(copy) : [copy];
  const stats = computeThreadStats(posts);
  const overLimit = posts.filter((post) => {
    const { charCount, maxChars } = editorCount(channel, post, parseDestinations(channelSettings.destinations));
    return maxChars && charCount > maxChars;
  }).length;
  const [queueCount, setQueueCount] = useState<number | null>(null);
  const [queueRevision, setQueueRevision] = useState(0);
  function refreshQueueCount() {
    setQueueRevision((revision) => revision + 1);
  }
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    void request<{ count: number }>('queue?count=active')
      .then(({ count }) => {
        if (active) setQueueCount(count);
      })
      .catch(() => {
        if (active) setQueueCount(null);
      });
    return () => {
      active = false;
    };
  }, [signedIn, queueRevision]);
  useEffect(() => {
    const onDemoChanged = () => {
      if (signedIn) {
        refreshQueueCount();
        void refresh().catch(() => {});
      }
    };
    window.addEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
    window.addEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    return () => {
      window.removeEventListener(DEMO_SEEDED_EVENT, onDemoChanged);
      window.removeEventListener(DEMO_CLEARED_EVENT, onDemoChanged);
    };
  }, [signedIn]);
  function handleDemoLoaded(result: DemoSeedResult) {
    void refresh()
      .then(() => load(result.ids.draftId))
      .catch(() => {});
  }
  const search = query.trim().toLowerCase();
  const matches = drafts.filter(draft =>
    draft.title.toLowerCase().includes(search) || draft.body.toLowerCase().includes(search),
  );
  function focusThreadPost(index: number, selection?: [number, number]) {
    requestAnimationFrame(() => {
      const target = document.getElementById('post-' + index) as HTMLTextAreaElement | null;
      if (!target) return;
      target.focus();
      if (selection) {
        const [start, end] = selection;
        target.setSelectionRange(start, end);
      }
    });
  }
  function appendPost() {
    updatePosts([...posts, '']);
    focusThreadPost(posts.length);
  }
  function splitLongPost(index: number) {
    if (loading) return;
    const current = posts[index] ?? '';
    const splitParts = splitEditorPost(channel, current, parseDestinations(channelSettings.destinations));
    if (splitParts.length < 2) return;
    const next = [...posts];
    next.splice(index, 1, ...splitParts);
    if (signedIn && role !== 'approver') {
      immediateAutosaveRef.current = true;
    }
    updatePosts(next);
  }
  function insertOrSplitPost(index: number, offset: number) {
    const current = posts[index];
    const next = [...posts];
    next.splice(index, 1, current.slice(0, offset).trimEnd(), current.slice(offset).trimStart());
    updatePosts(next);
    focusThreadPost(index + 1, [0, 0]);
  }
  function moveThreadPost(from: number, to: number, keepFocus = false, selection?: [number, number]) {
    if (from === to || from < 0 || to < 0 || from >= posts.length || to >= posts.length) return;
    const next = [...posts];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    updatePosts(next);
    if (keepFocus) focusThreadPost(to, selection);
  }
  function updatePosts(next: string[]) {
    // Thread edits always create a channel version; keep shared copy in sync
    // only when shared copy is empty or mirrors this thread, never overwriting
    // distinct shared copy (such as Notion-imported captions).
    const nextThread = threadText(next);
    setVersions({ ...versions, [versionKey]: nextThread });
    if (!isPostizCopy) {
      const previousParagraphs = posts
        .map((part) => part.trim())
        .filter(Boolean)
        .join('\n\n');
      if (
        !base.trim() ||
        base === previousParagraphs ||
        base === threadText(posts)
      ) {
        setBase(
          next
            .map((part) => part.trim())
            .filter(Boolean)
            .join('\n\n'),
        );
      }
    }
  }
  return (
    <div
      className={`publisher${sidebar ? '' : ' compact'}${focusMode && mode === 'write' ? ' focus-mode' : ''}`}
      data-focus-mode={focusMode && mode === 'write' ? 'true' : undefined}
    >
      <aside className="rail">
        <ModeSwitcher
          mode={mode}
          onChange={setMode}
          canNavigate={() =>
            !dirty ||
            window.confirm('You have unsaved changes. Leave the composer?')
          }
        />
        <div className="workspace">
          <b className="avatar">CS</b>
          <div>
            <strong>Crafter Station</strong>
            <small>Publishing studio</small>
          </div>
        </div>
        {mode !== 'write' && (
          <div className="mode-rail-context">
            <strong>
              {mode === 'plan' ? 'Editorial workflow' : 'Results'}
            </strong>
            <p>
              {mode === 'plan'
                ? 'Team drafts, reviews and approvals.'
                : 'Connect a verified analytics provider to see metrics.'}
            </p>
            <button onClick={() => setMode('write')}>Back to draft</button>
          </div>
        )}
        <div hidden={mode !== 'write'}>
          <div
            className="rail-view-tabs"
            data-rail-view-tabs="true"
            aria-label="Studio workspace views"
          >
            <span className="rail-view-tab active" aria-current="page">
              {t('Drafts')}
              <span className="rail-view-count">{drafts.length}</span>
            </span>
            <Link href="/queue" className="rail-view-tab">
              {t('Queue')}
              {signedIn && queueCount !== null && (
                <span className="rail-view-count">{queueCount}</span>
              )}
            </Link>
          </div>
          <button
            type="button"
            className="nav-item rail-new-draft"
            disabled={saving}
            onClick={newDraft}
          >
            + {t('New draft')}
          </button>
          <div className="draft-search">
            <input aria-label="Search drafts" placeholder="Search drafts…"
              value={query} onChange={event => setQuery(event.target.value)} />
            {query && <button aria-label="Clear search" onClick={() => setQuery('')}>×</button>}
          </div>
          <div className="draft-list">
            <div className="eyebrow">{t('Drafts')}</div>
            {search && !matches.length && <small>No results</small>}
            {signedIn && drafts.length === 0 && (
              <EmptyStateCard
                compact
                showComposerLink={false}
                testId="composer-drafts"
                title="No drafts yet"
                description="Load a sample campaign for six channels or start writing."
                onSeeded={handleDemoLoaded}
              />
            )}
            {matches.map((d) => {
              const isConfirming = confirmDeleteDraftId === d.id;
              const isDeleting = deletingDraftId === d.id;
              const draftLabel = d.title || 'Untitled';
              const excerpt = draftExcerpt(d);
              const activeChannels = draftActiveChannels(d);
              const statusMeta = draftStatusMeta(d.status);
              return (
                <div
                  key={d.id}
                  className="draft-row"
                  data-draft-row={d.id}
                  data-active={record?.id === d.id ? 'true' : undefined}
                  data-confirming={isConfirming ? 'true' : undefined}
                >
                  {isConfirming ? (
                    <div className="draft-delete-confirm">
                      <span>Delete draft?</span>
                      <div className="draft-delete-confirm-actions">
                        <button
                          type="button"
                          className="draft-delete-yes"
                          data-draft-delete-confirm={d.id}
                          disabled={isDeleting || saving}
                          onClick={() => void deleteDraft(d.id)}
                        >
                          {isDeleting ? 'Deleting…' : 'Delete'}
                        </button>
                        <button
                          type="button"
                          className="draft-delete-no"
                          data-draft-delete-cancel={d.id}
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteDraftId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="draft-row-open"
                        aria-current={record?.id === d.id ? 'page' : undefined}
                        onClick={() => {
                          setConfirmDeleteDraftId(null);
                          void load(d.id);
                        }}
                      >
                        <span className="draft-card-title">{draftLabel}</span>
                        <span className="draft-card-excerpt">{excerpt}</span>
                        <span className="draft-card-meta">
                          <span
                            className="draft-card-status"
                            data-status={statusMeta.tone}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="draft-card-channels">
                            {activeChannels.length > 0 ? (
                              <>
                                <span
                                  className="draft-card-dots"
                                  aria-hidden="true"
                                >
                                  {activeChannels.slice(0, 4).map((ch) => (
                                    <ChannelLogo key={ch} id={ch} size={12} monochrome />
                                  ))}
                                </span>
                                <span>
                                  {activeChannels.length}{' '}
                                  {activeChannels.length === 1 ? 'ch' : 'chs'}
                                </span>
                              </>
                            ) : (
                              <span>Shared</span>
                            )}
                          </span>
                        </span>
                      </button>
                      {signedIn && role !== 'approver' && (
                        <button
                          type="button"
                          className="draft-row-delete"
                          data-draft-delete={d.id}
                          aria-label={`Delete draft ${draftLabel}`}
                          title="Delete draft"
                          disabled={saving || deletingDraftId !== null}
                          onClick={() => setConfirmDeleteDraftId(d.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </aside>
      <section className="desk">
        <header className="topbar">
          <div>
            <button
              className="icon-button"
              aria-label="Toggle sidebar"
              onClick={() => setSidebar(!sidebar)}
            >
              <PanelLeftClose size={18} />
            </button>
            <strong>
              {mode === 'write'
                ? record
                  ? t('Edit draft')
                  : t('New draft')
                : mode === 'plan'
                  ? t('Plan')
                  : t('Analyze')}
            </strong>
          </div>
          <div className="topbar-actions">
            <small className="save-status" data-saved={!!record && !dirty && !saving} aria-live="polite">
              {loading
                ? 'Opening draft…'
                : signedIn === null
                  ? 'Loading studio…'
                  : saving
                    ? (setOperation ? 'Processing set…' : 'Saving…')
                    : dirty || !record
                      ? 'Unsaved'
                      : 'Saved'}
            </small>
            {mode === 'write' && (
              <button
                type="button"
                className="focus-toggle-button"
                data-focus-toggle="true"
                aria-pressed={focusMode}
                title={focusMode ? 'Exit Focus mode (Esc)' : 'Toggle Focus mode (Cmd+Shift+F)'}
                onClick={() => setFocusMode((current) => !current)}
              >
                {focusMode ? (
                  <Minimize2 size={14} aria-hidden="true" />
                ) : (
                  <Maximize2 size={14} aria-hidden="true" />
                )}
                <span>{focusMode ? t('Exit focus') : t('Focus')}</span>
                <kbd aria-hidden="true" data-shortcut="⌘⇧F" />
              </button>
            )}
            <button
              className="save-button"
              disabled={saving || !dirty || !signedIn}
              onClick={save}
            >
              {loading
                ? 'Opening…'
                : saving
                  ? (setOperation ? 'Processing set…' : 'Saving…')
                  : t('Save draft')}
              {!saving && <kbd aria-hidden="true" data-shortcut="⌘S" />}
            </button>
            {mode === 'write' && (
              <button
                type="button"
                className="topbar-schedule-btn"
                data-topbar-schedule="true"
                title={orchestrationAction.scheduled ? 'Review scheduled publication' : 'Choose a time in America/Lima'}
                onClick={() => {
                  if (focusMode) setFocusMode(false);
                  if (view === 'preview') setView('write');
                  requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                      if (orchestrationAction.scheduled && orchestrationAction.canPublish) {
                        orchestrationRef.current?.publish();
                      } else {
                        orchestrationRef.current?.focusSchedule();
                      }
                    });
                  });
                }}
              >
                <CalendarClock size={14} aria-hidden="true" />
                <span>{t('Schedule')}</span>
              </button>
            )}
            {mode === 'write' && (
              <button
                type="button"
                className="topbar-preview-btn"
                data-topbar-preview="true"
                disabled={
                  !orchestrationAction.canPreview ||
                  orchestrationAction.previewing
                }
                title={
                  orchestrationAction.previewing
                    ? 'Preparing payload preview…'
                    : !record || dirty
                      ? 'Save the draft to preview the payload'
                      : 'Preview the payload'
                }
                onClick={() => {
                  if (focusMode) setFocusMode(false);
                  orchestrationRef.current?.preview();
                }}
              >
                <Play size={13} aria-hidden="true" />
                <span>
                  {orchestrationAction.previewing
                    ? 'Preparing…'
                    : t('Preview payload')}
                </span>
              </button>
            )}
            {mode === 'write' && !orchestrationAction.scheduled && (
              <button type="button" data-topbar-publish="true" className="topbar-publish-btn"
                disabled={!orchestrationAction.canPublish}
                onClick={() => {
                  if (focusMode) setFocusMode(false);
                  orchestrationRef.current?.publish();
                }}>{t('Publish')}</button>
            )}
          </div>
        </header>
        {signedIn === false && <LocalSignIn />}
        <div className="mobile-studio-bar" data-mobile-studio-bar="true">
          <button
            type="button"
            className="mobile-studio-drafts-btn"
            data-mobile-drafts-toggle="true"
            aria-expanded={mobileDraftsOpen}
            aria-controls="mobile-drafts-sheet"
            onClick={() => setMobileDraftsOpen(true)}
          >
            <FolderOpen size={15} aria-hidden="true" />
            <span>{t('Drafts')}</span>
            <span className="mobile-studio-count">{drafts.length}</span>
          </button>
          <button
            type="button"
            className="mobile-studio-new-btn"
            data-mobile-new-draft="true"
            disabled={saving}
            onClick={newDraft}
          >
            <Plus size={15} aria-hidden="true" />
            <span>New</span>
          </button>
          <small
            className="mobile-save-dot"
            data-saved={!!record && !dirty && !saving}
            aria-live="polite"
          >
            {loading
              ? 'Opening…'
              : signedIn === null
                ? 'Loading…'
                : saving
                  ? 'Saving…'
                  : dirty || !record
                    ? 'Unsaved'
                    : 'Saved'}
          </small>
        </div>
        {mobileDraftsOpen && (
          <div className="mobile-drafts-backdrop">
            <button
              type="button"
              className="mobile-drafts-scrim"
              aria-label="Close drafts backdrop"
              onClick={() => setMobileDraftsOpen(false)}
            />
            <dialog
              open
              id="mobile-drafts-sheet"
              className="mobile-drafts-sheet"
              aria-modal="true"
              aria-label="Drafts and studio modes"
              data-mobile-drafts-sheet="true"
            >
              <header className="mobile-drafts-sheet-head">
                <strong>{t('Drafts')} ({drafts.length})</strong>
                <button
                  type="button"
                  className="mobile-drafts-close"
                  aria-label="Close drafts"
                  onClick={() => setMobileDraftsOpen(false)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </header>
              <fieldset className="mobile-drafts-modes" aria-label="Studio mode">
                {(['write', 'plan', 'analyze'] as const).map((nextMode) => (
                  <button
                    key={nextMode}
                    type="button"
                    aria-pressed={mode === nextMode}
                    onClick={() => {
                      if (
                        nextMode !== mode &&
                        dirty &&
                        !window.confirm('You have unsaved changes. Leave the composer?')
                      ) {
                        return;
                      }
                      setMode(nextMode);
                      setMobileDraftsOpen(false);
                    }}
                  >
                    {nextMode === 'write'
                      ? t('Write')
                      : nextMode === 'plan'
                        ? t('Plan')
                        : t('Analyze')}
                  </button>
                ))}
              </fieldset>
              <div className="mobile-drafts-toolbar">
                <button
                  type="button"
                  className="rail-new-draft"
                  disabled={saving}
                  onClick={() => {
                    newDraft();
                    setMobileDraftsOpen(false);
                  }}
                >
                  + {t('New draft')}
                </button>
                <div className="draft-search">
                  <input
                    aria-label="Search drafts in sheet"
                    placeholder="Search drafts…"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear draft search"
                      onClick={() => setQuery('')}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
              <div className="mobile-drafts-list">
                {matches.length === 0 && search && <small>No matching drafts</small>}
                {signedIn && drafts.length === 0 && !search && (
                  <EmptyStateCard
                    compact
                    showComposerLink={false}
                    testId="composer-drafts-mobile"
                    title="No drafts yet"
                    description="Load a sample campaign for six channels or start writing."
                    onSeeded={handleDemoLoaded}
                  />
                )}
                {matches.map((d) => {
                  const isConfirming = confirmDeleteDraftId === d.id;
                  const isDeleting = deletingDraftId === d.id;
                  const draftLabel = d.title || 'Untitled';
                  const excerpt = draftExcerpt(d);
                  const activeChannels = draftActiveChannels(d);
                  const statusMeta = draftStatusMeta(d.status);
                  return (
                    <div
                      key={d.id}
                      className="draft-row"
                      data-active={record?.id === d.id ? 'true' : undefined}
                      data-confirming={isConfirming ? 'true' : undefined}
                    >
                      {isConfirming ? (
                        <div className="draft-delete-confirm">
                          <span>Delete draft?</span>
                          <div className="draft-delete-confirm-actions">
                            <button
                              type="button"
                              className="draft-delete-yes"
                              disabled={isDeleting || saving}
                              onClick={() => void deleteDraft(d.id)}
                            >
                              {isDeleting ? 'Deleting…' : 'Delete'}
                            </button>
                            <button
                              type="button"
                              className="draft-delete-no"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteDraftId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="draft-row-open"
                            aria-current={record?.id === d.id ? 'page' : undefined}
                            onClick={() => {
                              setConfirmDeleteDraftId(null);
                              setMode('write');
                              setMobileDraftsOpen(false);
                              void load(d.id);
                            }}
                          >
                            <span className="draft-card-title">{draftLabel}</span>
                            <span className="draft-card-excerpt">{excerpt}</span>
                            <span className="draft-card-meta">
                              <span
                                className="draft-card-status"
                                data-status={statusMeta.tone}
                              >
                                {statusMeta.label}
                              </span>
                              <span className="draft-card-channels">
                                {activeChannels.length > 0 ? (
                                  <>
                                    <span
                                      className="draft-card-dots"
                                      aria-hidden="true"
                                    >
                                      {activeChannels.slice(0, 4).map((ch) => (
                                        <i key={ch} data-ch={ch.toLowerCase()} />
                                      ))}
                                    </span>
                                    <span>
                                      {activeChannels.length}{' '}
                                      {activeChannels.length === 1 ? 'ch' : 'chs'}
                                    </span>
                                  </>
                                ) : (
                                  <span>Shared</span>
                                )}
                              </span>
                            </span>
                          </button>
                          {signedIn && role !== 'approver' && (
                            <button
                              type="button"
                              className="draft-row-delete"
                              aria-label={`Delete draft ${draftLabel}`}
                              disabled={saving || deletingDraftId !== null}
                              onClick={() => setConfirmDeleteDraftId(d.id)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </dialog>
          </div>
        )}
        <div className="mobile-mode-switcher">
          <ModeSwitcher
            mode={mode}
            onChange={setMode}
            canNavigate={() =>
              !dirty ||
              window.confirm('You have unsaved changes. Leave the composer?')
            }
          />
        </div>
        <div hidden={mode !== 'write'}>
          <nav className="mobile-navigation" aria-label="Mobile navigation">
            <button disabled={saving} onClick={newDraft}>
              + {t('New draft')}
            </button>
            <select
              aria-label="Open draft"
              value={record?.id || ''}
              disabled={saving}
              onChange={(e) => {
                if (e.target.value) void load(e.target.value);
              }}
            >
              <option value="">{t('Drafts')}</option>
              {drafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title || 'Untitled'}
                </option>
              ))}
            </select>
            <Link href="/sources">Channels</Link>
            <Link href="/reviews">{t('Reviews')}</Link>
            <Link href="/settings">Team and agents</Link>
          </nav>
          <h1 className="sr-only">{t('Composer')}</h1>
          {signedIn && (
            <DryRunQuickstart
              hasDrafts={drafts.length > 0}
              hasAdaptedDraft={Object.keys(versions).length > 0}
              onDemoLoaded={handleDemoLoaded}
            />
          )}
          {signedIn && <PublicationSetPicker value={publicationSet} onChange={setPublicationSet} onBusyChange={busy => {setSaving(busy); setSetOperation(busy);}} disabled={saving} canEdit={role === 'administrator' || role === 'editor'} />}
          <div className="composer-shell" data-view={view}>
            <section className="composer">
              {focusMode && (
                <div className="focus-mode-bar" data-focus-mode-bar="true">
                  <span>Focus mode · Distraction-free writing</span>
                  <button
                    type="button"
                    className="focus-mode-exit-btn"
                    onClick={() => setFocusMode(false)}
                  >
                    <Minimize2 size={13} aria-hidden="true" />
                    <span>{t('Exit focus')}</span>
                    <kbd aria-hidden="true" data-shortcut="Esc" />
                  </button>
                </div>
              )}
              <div className="composer-toolbar">
                <span>
                  <Feather size={17} /> {t('Draft')}
                </span>
                <div className="composer-toolbar-actions">
                  <button
                    type="button"
                    className="composer-action-btn"
                    data-copy-thread="true"
                    data-copied={threadCopied ? 'true' : undefined}
                    disabled={!copy.trim()}
                    onClick={() => void copyThread()}
                  >
                    {threadCopied ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={14} aria-hidden="true" />
                    )}
                    <span>{threadCopied ? t('Copied') : t('Copy thread')}</span>
                  </button>
                  {record && (
                    <button
                      type="button"
                      className="composer-action-btn"
                      data-duplicate-draft="true"
                      disabled={saving || loading}
                      onClick={duplicateDraft}
                    >
                      <CopyPlus size={14} aria-hidden="true" />
                      <span>{t('Duplicate')}</span>
                    </button>
                  )}
                  <output data-thread-preflight-pill="true" data-over-limit={overLimit > 0}>
                    {posts.length} {posts.length === 1 ? 'post' : 'posts'} ·{' '}
                    {overLimit ? `${overLimit} over limit` : 'All within limit'}
                  </output>
                  <div className="segmented">
                    <button
                      aria-pressed={!preview}
                      onClick={() => setView('write')}
                    >
                      {t('Write')}
                    </button>
                    <button
                      aria-pressed={view === 'preview'}
                      onClick={() => setView('preview')}
                    >
                      {t('Preview')}
                    </button>
                    <button className="split-toggle" aria-pressed={view === 'split'} onClick={() => setView('split')}>
                      {t('Split preview')}
                    </button>
                  </div>
                </div>
              </div>
              {notion && (
                <div className="catalog-editor-link">
                  <a href={notion.notion_url} target="_blank" rel="noreferrer">
                    View original in Notion ↗
                  </a>
                  <small>
                    Saving updates Open Publisher. Compare versions to merge changes or save your text to Notion.
                  </small>
                  <button
                    disabled={saving || dirty}
                    onClick={() => void syncNotion()}
                  >
                    Compare with Notion
                  </button>
                  {dirty && (
                    <small>Save your changes before comparing.</small>
                  )}
                  {syncPlan && (
                    <div className="notion-comparison">
                      <strong>
                        {syncPlan.conflicts.length
                          ? 'Conflicting changes'
                          : syncPlan.remoteChanged
                            ? 'New changes in Notion'
                            : 'No new changes in Notion'}
                      </strong>
                      {syncPlan.localChanged && (
                        <p>
                          We keep local edits when they affect different fields.
                        </p>
                      )}
                      {syncPlan.conflicts.map((conflict) => (
                        <details key={conflict.field}>
                          <summary>{conflict.field}</summary>
                          <p>Composer: {conflict.local ?? '(deleted)'}</p>
                          <p>Notion: {conflict.remote ?? '(deleted)'}</p>
                          <label>
                            Keep version for {conflict.field}
                            <select
                              disabled={saving || dirty}
                              value={resolutions[conflict.field] || ''}
                              onChange={(event) =>
                                setResolutions({
                                  ...resolutions,
                                  [conflict.field]: event.target.value as
                                    | 'local'
                                    | 'notion',
                                })
                              }
                            >
                              <option value="" disabled>
                                Choose a version
                              </option>
                              <option value="local">Composer</option>
                              <option value="notion">Notion</option>
                            </select>
                          </label>
                        </details>
                      ))}
                      {syncPlan.attempts?.some((attempt) =>
                        ['writing', 'uncertain'].includes(attempt.state),
                      ) ? (
                        <div>
                          <p>
                            A save is in progress or unconfirmed. It will not retry automatically.
                          </p>
                          {role === 'administrator' ? (
                            syncPlan.attempts
                              .filter((attempt) =>
                                ['writing', 'uncertain'].includes(
                                  attempt.state,
                                ),
                              )
                              .map((attempt) => (
                                <div key={attempt.id}>
                                  <p>
                                    Sent:{' '}
                                    {new Date(
                                      attempt.created_at,
                                    ).toLocaleString('en')}
                                    . Recovery becomes available after two minutes.
                                  </p>
                                  <button
                                    disabled={saving || dirty}
                                    onClick={() =>
                                      void reconcileNotion(
                                        attempt.id,
                                        'confirm',
                                      )
                                    }
                                  >
                                    Verify text and close attempt
                                  </button>
                                  <details>
                                    <summary>
                                      Keep the current Notion content
                                    </summary>
                                    <p>
                                      Review the original record linked above. Closing this attempt keeps the current Notion content and your local draft. Compare them again before resending.
                                    </p>
                                    <button
                                      disabled={saving || dirty}
                                      onClick={() =>
                                        void reconcileNotion(
                                          attempt.id,
                                          'keep_notion',
                                        )
                                      }
                                    >
                                      I reviewed Notion. Close without resending
                                    </button>
                                  </details>
                                </div>
                              ))
                          ) : (
                            <p>
                              An administrator can verify and close this attempt.
                            </p>
                          )}
                        </div>
                      ) : syncPlan.outbound?.available &&
                        !!syncPlan.outbound.fields?.length ? (
                        <div>
                          <p>
                            Fields to update:{' '}
                            {syncPlan.outbound.fields.join(', ')}.
                          </p>
                          <small>
                            Edited fields are saved as plain text. Avoid editing them in Notion while saving.
                          </small>
                          <button
                            disabled={saving || dirty}
                            onClick={() => void pushNotion()}
                          >
                            Save changes to Notion
                          </button>
                        </div>
                      ) : syncPlan.outbound?.reason ? (
                        <p>{syncPlan.outbound.reason}</p>
                      ) : null}
                      {syncPlan.remoteChanged && (
                        <button
                          disabled={
                            saving ||
                            dirty ||
                            syncPlan.conflicts.some(
                              (conflict) => !resolutions[conflict.field],
                            )
                          }
                          onClick={() => void syncNotion(true)}
                        >
                          Merge changes from Notion
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="composer-channel-strip">
                <fieldset className="quick-channels" aria-label="Main channels">
                  {quickChannels.map(id => (
                    <button
                      key={id}
                      type="button"
                      data-quick-channel={id}
                      aria-pressed={channel === id}
                      onClick={() => setChannel(id)}
                      data-custom={!!(versions[id]?.trim() || versions[postizVersionKey(id)]?.trim())}
                      data-other-type={contentTypeById(contentType).channels.includes(id) ? undefined : 'true'}
                    >
                      <ChannelLogo id={id} size={14} />
                      <span>{id === 'Devto' ? 'Dev.to' : id}</span>
                    </button>
                  ))}
                  {!quickChannels.includes(channel) && (
                    <button
                      type="button"
                      data-quick-channel={channel}
                      aria-pressed="true"
                      onClick={() => setChannel(channel)}
                    >
                      <ChannelLogo id={channel} size={14} />
                      <span>{destination.name}</span>
                    </button>
                  )}
                </fieldset>
                <MoreChannels>
                  <ChannelMenu
                    items={channelCatalog.map((c) => ({
                      id: c.id,
                      name: c.name,
                      custom: versions[c.id] !== undefined,
                      otherType: !contentTypeById(contentType).channels.includes(c.id),
                    }))}
                    value={channel}
                    onSelect={(id) => {
                      setChannel(id);
                      const menu = document.querySelector<HTMLDetailsElement>('.more-channels');
                      if (menu) {
                        menu.open = false;
                        menu.querySelector('summary')?.focus();
                      }
                    }}
                  />
                  <label htmlFor="destination-channel" className="sr-only">Destination channel</label>
                  <select
                    className="sr-only channel-menu-native"
                    tabIndex={-1}
                    aria-hidden="true"
                    id="destination-channel"
                    aria-label="Destination channel"
                    value={channel}
                    onChange={(e) => {
                      setChannel(e.target.value);
                      const menu = e.currentTarget.closest('details');
                      if (menu) {
                        menu.open = false;
                        menu.querySelector('summary')?.focus();
                      }
                    }}
                  >
                    {categories.map((category) => (
                      <optgroup key={category} label={category}>
                        {channelCatalog
                          .filter((c) => c.category === category)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                              {versions[c.id] !== undefined
                                ? ' · Custom copy'
                                : ''}
                              {contentTypeById(contentType).channels.includes(c.id)
                                ? ''
                                : ' · Other type'}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>


                  <details className="channel-context more-channels-context">
                    <summary>Channel routes and availability</summary>
                    <small>
                      {destination.category} · Routes:{' '}
                      {destination.routes.join(' / ')}
                      {channelCoverageState(destination) !== 'covered' && (
                        <>
                          {' · '}
                          <span className="gap-label" data-gap-label={channelCoverageState(destination)}>
                            {coverageLabels[channelCoverageState(destination)]}
                          </span>
                        </>
                      )}
                    </small>
                    <small>
                      Write your copy here. Publishing fields and native previews for this channel are still in development.
                    </small>
                  </details>
                </MoreChannels>
                <CoverageMeter compact />
              </div>
              <div className="composer-panes">
                <div
                  hidden={view === 'preview'}
                  className="writing-area"
                  data-composer-dropzone="true"
                  data-file-drag={composerFileDrag ? 'true' : undefined}
                  onDragEnter={(event) => {
                    if (dragPostIndex !== null || !event.dataTransfer.types.includes('Files')) return;
                    event.preventDefault();
                    composerFileDragDepth.current += 1;
                    setComposerFileDrag(true);
                  }}
                  onDragOver={(event) => {
                    if (dragPostIndex !== null || !event.dataTransfer.types.includes('Files')) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'copy';
                  }}
                  onDragLeave={(event) => {
                    if (dragPostIndex !== null || !event.dataTransfer.types.includes('Files')) return;
                    composerFileDragDepth.current = Math.max(0, composerFileDragDepth.current - 1);
                    if (composerFileDragDepth.current === 0) setComposerFileDrag(false);
                  }}
                  onDrop={(event) => {
                    if (dragPostIndex !== null || !event.dataTransfer.types.includes('Files')) return;
                    event.preventDefault();
                    composerFileDragDepth.current = 0;
                    setComposerFileDrag(false);
                    const file = event.dataTransfer.files[0];
                    if (file) setDroppedMediaFile({ file, seq: Date.now() });
                  }}
                >
                  {composerFileDrag && (
                    <output className="composer-file-drop-banner" data-composer-drop-banner="true">
                      <Upload size={15} aria-hidden="true" />
                      <span>Drop images or video to attach</span>
                    </output>
                  )}

                  <input
                    className="draft-title"
                    aria-label="Internal title"
                    placeholder="Give your draft a title"
                    readOnly={loading}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                  <FanOutPanel
                    title={title}
                    body={base}
                    contentType={contentType}
                    onAccept={(channelId, variant) =>
                      setVersions((prev) => ({ ...prev, [channelId]: variant }))
                    }
                  />
                  <label
                    htmlFor={supportsThread ? 'post-0' : 'copy'}
                    className={custom ? 'copy-scope-label' : 'sr-only'}
                  >
                    {custom
                      ? `Copy for ${channelName}${isPostizCopy ? ' · Postiz' : ''}`
                      : 'Shared copy'}
                  </label>
                  {supportsThread ? (
                    <div
                      className="thread-editor"
                      aria-label={`Posts for ${channelName}`}
                    >
                      {posts.map((post, index) => (
                        <div
                          className="thread-post"
                          key={index}
                          data-thread-post={index}
                          draggable={posts.length > 1 && !loading}
                          data-dragging={dragPostIndex === index ? 'true' : undefined}
                          data-drop-target={
                            dropPostIndex === index &&
                            dragPostIndex !== null &&
                            dragPostIndex !== index
                              ? 'true'
                              : undefined
                          }
                          onDragStart={(event) => {
                            if (posts.length < 2 || loading) {
                              event.preventDefault();
                              return;
                            }
                            if (event.target instanceof HTMLTextAreaElement) {
                              event.preventDefault();
                              return;
                            }
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/x-open-publisher-post', String(index));
                            setDragPostIndex(index);
                            setDropPostIndex(index);
                          }}
                          onDragOver={(event) => {
                            const hasPostDrag =
                              dragPostIndex !== null ||
                              event.dataTransfer.types.includes('text/x-open-publisher-post');
                            if (!hasPostDrag || dragPostIndex === index) return;
                            event.preventDefault();
                            event.dataTransfer.dropEffect = 'move';
                            if (dropPostIndex !== index) setDropPostIndex(index);
                          }}
                          onDragLeave={(event) => {
                            if (dragPostIndex === null) return;
                            if (!event.currentTarget.contains(event.relatedTarget as Node | null) && dropPostIndex === index) {
                              setDropPostIndex(null);
                            }
                          }}
                          onDrop={(event) => {
                            const transferred = event.dataTransfer.getData('text/x-open-publisher-post');
                            const parsed = transferred !== '' ? Number(transferred) : Number.NaN;
                            const from = dragPostIndex ?? (Number.isInteger(parsed) ? parsed : null);
                            if (from === null) return;
                            event.preventDefault();
                            event.stopPropagation();
                            setDragPostIndex(null);
                            setDropPostIndex(null);
                            if (from !== index) moveThreadPost(from, index, true);
                          }}
                          onDragEnd={() => {
                            setDragPostIndex(null);
                            setDropPostIndex(null);
                          }}
                        >
                          <span className="thread-node" aria-hidden="true">CS</span>
                          <div className="thread-post-heading">
                            <div className="thread-post-title">
                              {posts.length > 1 && (
                                <button
                                  className="thread-drag-handle"
                                  type="button"
                                  disabled={loading}
                                  draggable={!loading}
                                  onClick={() => focusThreadPost(index)}
                                  aria-label={`Reorder post ${index + 1} with Alt and arrow keys`}
                                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                                  title="Drag or use Alt+Up/Down to reorder post"
                                  onKeyDown={(event) => {
                                    if (loading || !event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
                                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                                    event.preventDefault();
                                    const to = index + (event.key === 'ArrowUp' ? -1 : 1);
                                    moveThreadPost(index, to);
                                    document.querySelector<HTMLElement>(
                                      `[data-thread-post="${to}"] .thread-drag-handle`,
                                    )?.focus();
                                  }}
                                >
                                  <GripVertical size={14} />
                                </button>
                              )}
                              <label htmlFor={`post-${index}`}>
                                Post {index + 1}
                              </label>
                              <AiDraftPopover
                                postIndex={index}
                                current={post}
                                channel={channel}
                                title={title}
                                contentType={contentType}
                                disabled={loading}
                                onApply={(text) =>
                                  updatePosts(posts.map((value, i) => (i === index ? text : value)))
                                }
                                onExpand={(channelId, variant) =>
                                  setVersions((prev) => ({ ...prev, [channelId]: variant }))
                                }
                              />
                            </div>
                            {posts.length > 1 && (
                              <div className="thread-actions">
                                <button
                                  type="button"
                                  disabled={loading || index === 0}
                                  aria-label={`Move post ${index + 1} up`}
                                  title="Move up (Alt+Up)"
                                  onClick={() => moveThreadPost(index, index - 1, true)}
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  disabled={loading || index === posts.length - 1}
                                  aria-label={`Move post ${index + 1} down`}
                                  title="Move down (Alt+Down)"
                                  onClick={() => moveThreadPost(index, index + 1, true)}
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  disabled={loading || posts.length === 1}
                                  aria-label={`Delete post ${index + 1}`}
                                  onClick={() =>
                                    updatePosts(
                                      posts.filter((_, i) => i !== index),
                                    )
                                  }
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                          <textarea
                            id={`post-${index}`}
                            rows={1}
                            ref={(field) => {
                              if (!field || CSS.supports('field-sizing', 'content')) return;
                              field.style.height = 'auto';
                              field.style.height = `${field.scrollHeight}px`;
                            }}
                            placeholder={
                              index
                                ? 'Continue the thread…'
                                : 'Start your post…'
                            }
                            readOnly={loading}
                            value={post}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' && event.shiftKey && (event.metaKey || event.ctrlKey)) {
                                event.preventDefault();
                                if (!loading && !event.repeat) {
                                  insertOrSplitPost(index, event.currentTarget.selectionStart);
                                }
                                return;
                              }
                              if (
                                event.altKey &&
                                !event.metaKey &&
                                !event.ctrlKey &&
                                !event.shiftKey &&
                                event.key === 'ArrowUp' &&
                                index > 0 &&
                                !loading
                              ) {
                                event.preventDefault();
                                moveThreadPost(index, index - 1, true, [
                                  event.currentTarget.selectionStart,
                                  event.currentTarget.selectionEnd,
                                ]);
                                return;
                              }
                              if (
                                event.altKey &&
                                !event.metaKey &&
                                !event.ctrlKey &&
                                !event.shiftKey &&
                                event.key === 'ArrowDown' &&
                                index < posts.length - 1 &&
                                !loading
                              ) {
                                event.preventDefault();
                                moveThreadPost(index, index + 1, true, [
                                  event.currentTarget.selectionStart,
                                  event.currentTarget.selectionEnd,
                                ]);
                              }
                            }}
                            onChange={(e) =>
                              updatePosts(
                                posts.map((text, i) =>
                                  i === index ? e.target.value : text,
                                ),
                              )
                            }
                          />
                          <small className="thread-post-meta">
                            <CharacterCount text={post} channel={channel} destinations={parseDestinations(channelSettings.destinations)} />
                            {(() => {
                              const { charCount, maxChars } =
                                editorCount(channel, post, parseDestinations(channelSettings.destinations));
                              if (!maxChars || charCount <= maxChars) return null;
                              return (
                                <button
                                  type="button"
                                  className="split-long-post-btn"
                                  data-split-long-post={index}
                                  disabled={loading}
                                  onClick={() => splitLongPost(index)}
                                >
                                  <Scissors size={12} aria-hidden="true" />
                                  Split into thread
                                </button>
                              );
                            })()}
                            <span>
                              {(() => {
                                const count = editorCount(channel, post, parseDestinations(channelSettings.destinations));
                                if (!post.trim()) return 'Add text to this post';
                                return count.maxChars && count.charCount > count.maxChars ? 'Shorten or split this post' : 'Ready';
                              })()}
                            </span>
                          </small>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="add-thread-post"
                        disabled={loading}
                        onClick={appendPost}
                      >
                        + Add post to thread <kbd aria-hidden="true" data-shortcut="⌘⇧↵" />
                      </button>
                      <div className="thread-stats-footer" data-thread-stats="true">
                        <span>
                          {stats.postCount}{' '}
                          {stats.postCount === 1 ? 'post' : 'posts'} ·{' '}
                          {stats.wordCount}{' '}
                          {stats.wordCount === 1 ? 'word' : 'words'} ·{' '}
                          {stats.charCount}{' '}
                          {stats.charCount === 1 ? 'char' : 'chars'} ·{' '}
                          {stats.readLabel}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <textarea
                      id="copy"
                      placeholder="What would you like to share?"
                      readOnly={loading}
                      value={copy}
                      onChange={(e) =>
                        custom || isPostizCopy
                          ? setVersions({
                              ...versions,
                              [versionKey]: e.target.value,
                            })
                          : setBase(e.target.value)
                      }
                    />
                  )}
                  <MediaManager
                    key={draftSessionKey}
                    draftId={record?.id || null}
                    onEnsureDraft={
                      signedIn && role !== 'approver' ? ensureDraft : undefined
                    }
                    revision={record?.revision}
                    groups={variantGroups}
                    onGroup={(id, value) => setVariantGroups(previous => ({ ...previous, [id]: value }))}
                    mediaIds={mediaIds}
                    disabled={loading || saving || role === 'approver'}
                    externalDragActive={composerFileDrag}
                    droppedFile={droppedMediaFile}
                    onClearDroppedFile={() => {
                      setDroppedMediaFile(null);
                      if (slotUploadQueue.length) {
                        setDroppedMediaFile({ file: slotUploadQueue[0], seq: Date.now() + 1 });
                        setSlotUploadQueue((queue) => queue.slice(1));
                      }
                    }}
                    onAttach={(id) =>
                      setMediaIds((ids) =>
                        ids.includes(id) ? ids : [...ids, id],
                      )
                    }
                    onRemove={(id) => {
                      setMediaIds((ids) => ids.filter((value) => value !== id));
                      setVariantGroups(previous => {
                        const next = { ...previous };
                        delete next[id];
                        return next;
                      });
                    }}
                  />
                  <DraftBrandBar draftId={record?.id || null} channels={parseDestinations(channelSettings.destinations).map((d) => d.channel)} />
                  <DestinationPicker
                    defaultConnectors={connectorCatalog}
                    draftId={record?.id || null}
                    value={parseDestinations(channelSettings.destinations)}
                    disabled={loading || saving || role === 'approver'}
                    onChange={(next) => {
                      const serialized = serializeDestinations(next);
                      const families = inferFamilies(next);
                      setChannelSettings((prev) => ({ ...prev, destinations: serialized, content_type: families[0] }));
                      setContentType(families[0]);
                      if (next.length && channel !== next[0].channel && next.some((d) => channelCatalog.some((c) => c.id === d.channel))) setChannel(next[0].channel);
                    }}
                  />
                  <DerivedFields
                    destinations={parseDestinations(channelSettings.destinations)}
                    settings={channelSettings}
                    disabled={loading || saving || role === 'approver'}
                    onChange={(key, value) => setChannelSettings((prev) => ({ ...prev, [key]: value }))}
                  />
                  <DraftLimitChecks
                    destinations={parseDestinations(channelSettings.destinations)}
                    title={title}
                    bodyFor={(destinationChannel) => limitCheckChannelCopy(versions, base, destinationChannel, postizCopy && Object.hasOwn(postizFields, destinationChannel))}
                    settings={channelSettings}
                    hasMedia={mediaIds.length > 0}
                    mediaIds={mediaIds}
                  />
                  <ProviderDryRuns
                    defaultConnectors={connectorCatalog}
                    draftId={record?.id ?? null}
                    destinations={parseDestinations(channelSettings.destinations)}
                    title={title}
                    bodyFor={(destinationChannel) => limitCheckChannelCopy(versions, base, destinationChannel, postizCopy && Object.hasOwn(postizFields, destinationChannel))}
                    settings={channelSettings}
                    mediaIds={mediaIds}
                    onRestreamFileIdChange={(value) => setChannelSettings((prev) => ({ ...prev, restream_file_id: value }))}
                  />
                  {inferFamilies(parseDestinations(channelSettings.destinations))
                    .filter((family) => parseDestinations(channelSettings.destinations).length > 0 || family !== 'social')
                    .map((family) => (
                      <div key={family} data-inferred-family={family}>
                  <ContentTypeFields
                      contentType={family}
                      mediaItems={mediaIds.map((id) => previewMedia.find((m) => m.id === id) ?? { id, mime: '' })}
                      mediaDisabled={loading || saving || role === 'approver'}
                      onMediaFiles={(files) => {
                        if (!files.length) return;
                        if (!droppedMediaFile && !slotUploadQueue.length) {
                          setDroppedMediaFile({ file: files[0], seq: Date.now() });
                          setSlotUploadQueue(files.slice(1));
                        } else {
                          setSlotUploadQueue((queue) => [...queue, ...files]);
                        }
                      }}
                      onMediaRemove={(id) => setMediaIds((ids) => ids.filter((value) => value !== id))}
                      onMediaMove={(id, direction) =>
                        setMediaIds((ids) => {
                          const from = ids.indexOf(id);
                          const to = from + direction;
                          if (from < 0 || to < 0 || to >= ids.length) return ids;
                          const next = [...ids];
                          [next[from], next[to]] = [next[to], next[from]];
                          return next;
                        })
                      }
                      settings={channelSettings}
                      onChange={(key, value) =>
                        setChannelSettings((prev) => ({ ...prev, [key]: value }))
                      }
                    />
                        </div>
                    ))}
                  {channel === 'Reddit' && !isPostizCopy && (
                    <fieldset className="reddit-fields">
                      <legend>Reddit options · Composio</legend>
                      <label>
                        Reddit title
                        <input
                          value={channelSettings.reddit_title || ''}
                          placeholder={title || 'Use draft title'}
                          maxLength={300}
                          disabled={loading}
                          onChange={(e) =>
                            setChannelSettings({
                              ...channelSettings,
                              reddit_title: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Community
                        <input
                          value={channelSettings.reddit_subreddit || ''}
                          placeholder="r/community"
                          disabled={loading}
                          onChange={(e) =>
                            setChannelSettings({
                              ...channelSettings,
                              reddit_subreddit: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Post type
                        <select
                          value={channelSettings.reddit_kind || ''}
                          disabled={loading}
                          onChange={(e) =>
                            setChannelSettings({
                              ...channelSettings,
                              reddit_kind: e.target.value,
                            })
                          }
                        >
                          <option value="">
                            Auto-detect from Notion fields
                          </option>
                          <option value="self">Text</option>
                          <option value="link">Link</option>
                        </select>
                      </label>
                      <label>
                        Destination URL
                        <input
                          type="url"
                          value={channelSettings.reddit_link || ''}
                          placeholder="https://…"
                          disabled={loading}
                          onChange={(e) =>
                            setChannelSettings({
                              ...channelSettings,
                              reddit_link: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Flair ID
                        <input
                          value={channelSettings.reddit_flair || ''}
                          placeholder="Flair ID for this community"
                          disabled={loading}
                          onChange={(e) =>
                            setChannelSettings({
                              ...channelSettings,
                              reddit_flair: e.target.value,
                            })
                          }
                        />
                      </label>
                      <p>
                        These settings are saved with your draft. For linked records, you can compare and save them in Notion.
                      </p>
                    </fieldset>
                  )}
                  <div className="editor-footer">
                    {supportsThread ? (
                      <span>{posts.length} {posts.length === 1 ? 'post' : 'posts'}</span>
                    ) : (
                      <CharacterCount text={copy} channel={channel} destinations={parseDestinations(channelSettings.destinations)} />
                    )}
                    <span>Editable copy and versions</span>
                  </div>
                </div>
              {preview && (
                <div className="preview-area">
                  <div className="op-pv-channel-bar">
                    <div
                      className="op-pv-tabs"
                      role="toolbar"
                      aria-label="Switch preview channel"
                    >
                      {[
                        'X',
                        'LinkedIn',
                        'Threads',
                        'Bluesky',
                        'Mastodon',
                        'Devto',
                        'Hashnode',
                        'Medium',
                        'Ghost',
                        'Substack',
                        'ProductHunt',
                        'HackerNews',
                        'Instagram',
                        'TikTok',
                        'Reddit',
                        'Email',
                      ].map((id) => (
                        <button
                          type="button"
                          key={id}
                          aria-pressed={channel === id}
                          onClick={() => setChannel(id)}
                        >
                          {channelCatalog.find((c) => c.id === id)?.name ?? id}
                        </button>
                      ))}
                    </div>
                    {view === 'preview' && (
                      <label className="op-pv-all-channels">
                        <span className="sr-only">All preview channels</span>
                        <select
                          aria-label="All preview channels"
                          value={channel}
                          onChange={(e) => setChannel(e.target.value)}
                        >
                          {categories.map((category) => (
                            <optgroup key={category} label={category}>
                              {channelCatalog
                                .filter((c) => c.category === category)
                                .map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                    {versions[c.id] !== undefined
                                      ? ' · Custom'
                                      : ''}
                                  </option>
                                ))}
                            </optgroup>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                  <ChannelPreviewCard
                    channelId={channel}
                    brandDraftId={record?.id ?? null}
                    keepConnectorRoute={isPostizCopy}
                    instanceRoute={previewInstanceRoute(channel)}
                    connectorId={
                      isPostizCopy
                        ? 'postiz'
                        : defaultConnectorFromCatalog(connectorCatalog, channel, defaultFormat(channel, channelSettings.destinations))
                    }
                    title={title}
                    body={copy}
                    settings={channelSettings}
                    media={
                      mediaIds.length
                        ? previewMedia
                            .filter((m) => mediaIds.includes(m.id))
                            .map((m) => ({
                              ...m,
                              variantGroup:
                                variantGroups[m.id] ?? m.variantGroup,
                            }))
                        : []
                    }
                  />
                  {channel === 'Quora' && (
                    <QuoraHandoff
                      title={title}
                      body={copy}
                      getDraftId={async () =>
                        record && !dirty ? record.id : await save()
                      }
                    />
                  )}
                  {channel === 'Reddit' && !isPostizCopy && (
                    <RedditPreview
                      title={title}
                      body={copy}
                      settings={channelSettings}
                      linked={!!notion}
                      inherited={!custom}
                      signedIn={signedIn === true}
                    />
                  )}
                </div>
              )}
              </div>
              <output className="draft-notice">
                {message ||
                  (record
                    ? 'Team draft · Version ' + record.revision
                    : 'Save your draft to continue on another device.')}
              </output>
            </section>
            <aside className="inspector">
              {view === 'write' && (
                <div className="inspector-preview" data-inspector-preview="true">
                  <div className="inspector-preview-head">
                    <ChannelLogo id={channel} size={14} />
                    <span>{channelName} preview</span>
                  </div>
  <ChannelPreviewCard
    channelId={channel}
    brandDraftId={record?.id ?? null}
    keepConnectorRoute={isPostizCopy}
    instanceRoute={previewInstanceRoute(channel)}
    connectorId={
      isPostizCopy
        ? 'postiz'
        : defaultConnectorFromCatalog(connectorCatalog, channel, defaultFormat(channel, channelSettings.destinations))
    }
    title={title}
    body={copy}
    settings={channelSettings}
    media={
      mediaIds.length
        ? previewMedia
            .filter((m) => mediaIds.includes(m.id))
            .map((m) => ({
              ...m,
              variantGroup:
                variantGroups[m.id] ?? m.variantGroup,
            }))
        : []
    }
  />
  {channel === 'Quora' && (
    <QuoraHandoff
      title={title}
      body={copy}
      getDraftId={async () =>
        record && !dirty ? record.id : await save()
      }
    />
  )}
  {channel === 'Reddit' && !isPostizCopy && (
    <RedditPreview
      title={title}
      body={copy}
      settings={channelSettings}
      linked={!!notion}
      inherited={!custom}
      signedIn={signedIn === true}
    />
  )}
                </div>
              )}
              <details className="inspector-tools" data-inspector-tools="true">
                <summary>Tools</summary>
              <h2>
                <Settings2 size={18} /> Copy for {channelName}
              </h2>
              {Object.hasOwn(postizFields, channel) && (
                <label className="option">
                  <span>Copy variant</span>
                  <select
                    aria-label="Provider variant"
                    value={isPostizCopy ? 'postiz' : 'general'}
                    onChange={(e) => setPostizCopy(e.target.value === 'postiz')}
                  >
                    <option value="general">Channel default</option>
                    <option value="postiz">Postiz</option>
                  </select>
                </label>
              )}
              {isPostizCopy && (
                <p>
                  Postiz uses the default channel copy until you customize it.
                </p>
              )}
              <p>Keep the shared copy or tailor it to this channel.</p>
              <label
                className="option"
                aria-label="Customize channel copy"
              >
                <span>
                  <strong>Customize copy</strong>
                  <small>Create a separate version</small>
                </span>
                <input
                  type="checkbox"
                  disabled={loading}
                  checked={custom}
                  onChange={(e) => {
                    const next = { ...versions };
                    if (e.target.checked) next[versionKey] = copy;
                    else delete next[versionKey];
                    setVersions(next);
                  }}
                />
              </label>
              <hr />
              <OrchestrationPanel
                key={draftSessionKey}
                record={record}
                disabled={dirty || saving || loading || role === 'approver'}
                canEdit={role !== 'approver' && !saving && !loading}
                channel={channel}
                title={title}
                body={base}
                versions={versions}
                settings={channelSettings}
                mediaIds={mediaIds}
                groups={variantGroups}
                postiz={isPostizCopy}
                publicationSet={publicationSet}
                actionRef={orchestrationRef}
                onPreviewed={refreshQueueCount}
                onActionStateChange={setOrchestrationAction}
                onSetting={(key, value) =>
                  setChannelSettings((prev) => {
                    if (!value) {
                      const next = { ...prev };
                      delete next[key];
                      return next;
                    }
                    return { ...prev, [key]: value };
                  })
                }
                onApplyAdaptedCopy={(nextVersions, nextSettings) => {
                  if (Object.keys(nextVersions).length) {
                    setVersions((prev) => ({ ...prev, ...nextVersions }));
                  }
                  if (nextSettings && Object.keys(nextSettings).length) {
                    setChannelSettings((prev) => {
                      const next = { ...prev };
                      for (const [k, v] of Object.entries(nextSettings)) {
                        if (!v) delete next[k];
                        else next[k] = v;
                      }
                      return next;
                    });
                  }
                }}
              />
              <div className="review-controls">
                <h3>
                  {status === 'approved'
                    ? 'Approved'
                    : status === 'in_review'
                      ? 'In review'
                      : t('Draft')}
                </h3>
                <p>
                  {dirty
                    ? 'Save changes before requesting or completing a review. Editing approved content returns it to draft.'
                    : 'Approval applies to this version only.'}
                </p>
                {status === 'draft' && (
                  <button
                    className="save-button"
                    disabled={!record || dirty || saving}
                    onClick={() => void review('submit')}
                  >
                    {t('Request review')}
                  </button>
                )}
                {status === 'in_review' &&
                  ['administrator', 'approver'].includes(role) && (
                    <>
                      <button
                        className="save-button"
                        disabled={dirty || saving}
                        onClick={() => void review('approve')}
                      >
                        Approve version
                      </button>
                      <button
                        disabled={dirty || saving}
                        onClick={() => void review('return')}
                      >
                        Return to draft
                      </button>
                    </>
                  )}
              </div>
              <hr />
              {record && (
                <TypefullyExport
                  key={record.id + JSON.stringify(publicationSet)}
                  allowedAccounts={publicationSet?.accounts.filter(account => account.provider === 'typefully').map(account => account.accountId)}
                  draftId={record.id}
                  revision={record.revision}
                  dirty={dirty || saving || loading}
                />
              )}
              <h3>How to prepare a post</h3>
              {[
                [
                  'Write your message',
                  'Start with the shared copy.',
                ],
                [
                  'Tailor each version',
                  'Switch channels without changing the original.',
                ],
                [
                  'Check the preview',
                  'See how your post will look on each channel.',
                ],
              ].map(([a, b], i) => (
                <div className="instruction" key={a}>
                  <span>0{i + 1}</span>
                  <div>
                    <strong>{a}</strong>
                    <p>{b}</p>
                  </div>
                </div>
              ))}
              <div className="mobile-note">
                <Smartphone size={18} />
                Your studio works on mobile, too.
              </div>
              </details>
            </aside>
          </div>
          <footer className="desk-footer">
            <span>Fewer tabs. More room to write.</span>
            <span>Open Publisher / Crafter Station</span>
          </footer>
          <div className="mobile-action-bar" data-mobile-action-bar="true" role="toolbar" aria-label="Composer actions">
            <button
              type="button"
              className="mobile-action-btn"
              data-mobile-preview-toggle="true"
              aria-pressed={view === 'preview'}
              onClick={() => setView(view === 'preview' ? 'write' : 'preview')}
            >
              {view === 'preview' ? (
                <>
                  <PenLine size={16} aria-hidden="true" />
                  <span>{t('Write')}</span>
                </>
              ) : (
                <>
                  <Eye size={16} aria-hidden="true" />
                  <span>{t('Preview')}</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="mobile-action-btn"
              data-mobile-publish-btn="true"
              onClick={() => {
                if (view === 'preview') setView('write');
                if (focusMode) setFocusMode(false);
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    const tools = document.querySelector<HTMLDetailsElement>('[data-inspector-tools="true"]');
                    if (tools) tools.open = true;
                    const panel = document.querySelector<HTMLElement>('[data-publication-panel="true"]');
                    for (let parent = panel?.parentElement; parent; parent = parent.parentElement) {
                      if (parent instanceof HTMLDetailsElement) parent.open = true;
                    }
                    (panel ?? document.querySelector('.inspector'))
                      ?.scrollIntoView({ behavior: 'instant', block: 'start' });
                  });
                });
              }}
            >
              <CalendarClock size={16} aria-hidden="true" />
              <span>{t('Publish')}</span>
            </button>
            <button
              type="button"
              className="save-button mobile-action-save"
              disabled={saving || !dirty || !signedIn}
              onClick={save}
            >
              {loading
                ? 'Opening…'
                : saving
                  ? (setOperation ? 'Processing…' : 'Saving…')
                  : t('Save draft')}
            </button>
          </div>
        </div>
        {mode === 'plan' && (
          <PlanningView
            onOpen={(id) => {
              void load(id);
              setMode('write');
            }}
          />
        )}
        {mode === 'analyze' && (
          <section className="mode-view">
            <h1>{t('Analyze')}</h1>
            <p>Track how your posts perform across channels.</p>
            <div className="analytics-empty">
              <h2>No analytics connected</h2>
              <p>
                Current connections do not import performance metrics. Channel data will appear here once analytics access is verified.
              </p>
              <button onClick={() => setMode('write')}>
                Back to writing
              </button>
            </div>
          </section>
        )}
      </section>
    </div>
  );
}
