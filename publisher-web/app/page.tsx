'use client';
import { BrandSwitcher } from '../components/brand-switcher';
import { ActiveLibraryFilters, NewDraftChevron, StudioLibraryControls, type LibraryFilters } from '../components/studio-library-controls';
import { ACTIVE_BRAND_CHANGED_EVENT, UNASSIGNED_BRAND, draftLibraryView, matchesBrand, refreshBrandLibrary, setActiveBrand, useBrandLibrary, type LibraryPublication, type LibraryView } from '../lib/active-brand';
import { createPortal } from 'react-dom';
import { AlertTriangle, Search } from 'lucide-react';
import { useProviderInstances } from '../lib/use-provider-instances';
import { BRAND_CHANGED_EVENT, DraftBrandBar } from '../components/draft-brand-bar';
import { useComposerAxis } from '../hooks/use-composer-axis';
import { pickInstanceRoute, routeText } from '../lib/provider-instances';
import { defaultInstanceRoute } from '../lib/destination-route';
import { useTranslations } from '../lib/i18n';
import { LocalSignIn } from '../components/local-sign-in';
import { ChannelLogo } from '../components/brand-logo';
import { ConnectAppsLink } from '../components/connect-apps-rail';
import { AiDraftPopover } from '../components/ai-draft-popover';
import { RefinePost } from '../components/refine-post';
import { PostMedia, PostTools } from '../components/post-tools';
import { CloneEditor, CloneFrame, CloneLinkCard, ClonePost, cloneIdentity, extractFirstUrl, isCloneChannel, type CloneChannel, type CloneMediaItem, type CloneTextareaProps } from '../components/channel-clone';
import { useMediaThumbnails } from '../components/mode-media-slot';
import { groupMediaByPost, movePost, parsePostMedia, POST_MEDIA_KEY, remapPostMedia, removePost, serializePostMedia, shiftForInsert, type PostMediaMap } from '../lib/post-media';
import { CASCADE_AI_EVENT } from '../components/cascade-ai-toolbar';
import { ComposerAssistant, COMPOSER_CHAT_EVENT } from '../components/composer-chat';
import { ContentTypeFields, FanOutPanel } from '../components/composer-content-tools';
import { DerivedFields } from '../components/destination-picker';
import { ComposerChannels, ComposerChannelSettings } from '../components/composer-channels';
import { accountForDestination, collectChannelAccounts, PREVIEW_ACCOUNT_STORAGE_KEY, previewAccountLabel } from '../lib/channel-accounts';
import { isCustomCopy, normalizePrimary, primaryChannelOf, resyncChannel, unsyncChannel } from '../lib/channel-sync';
import { DraftLimitChecks } from '../components/draft-limit-checks';
import { defaultConnectorFromCatalog, defaultFormat } from '../lib/default-provider-route';
import { inferFamilies, familyForDestination, formatsFor, parseDestinations, serializeDestinations, type DestinationSelection } from '../lib/destination-formats';
import { channelCopy as limitCheckChannelCopy } from '../lib/postiz-versions';
import { contentTypeById, type ContentTypeId } from '../lib/content-types';
import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type DragEvent as ReactDragEvent, type ReactNode } from 'react';
import { isCancelledError } from '../lib/abort';
import {
  OPEN_PUBLISHER_TOGGLE_SIDEBAR_EVENT,
  getSidebarCollapsedServerSnapshot,
  getSidebarCollapsedSnapshot,
  subscribeSidebarCollapsed,
  syncSidebarDomAttribute,
  toggleSidebarCollapsed,
} from '../lib/sidebar-state';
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
import { formatLimaStamp } from '../lib/schedule-stagger';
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
import { resolveFirstComment } from '../lib/channel-settings';
import { validationByChannel, type PostInput } from '../lib/validate-post';
import { channelCatalog, sortChannelIdsByPopularity, sortChannelsByPopularity } from '../lib/channels';
import {
  computeThreadStats,
  threadChannels,
  threadPosts,
  threadText,
} from '../lib/thread-content';
import type { mergeNotionContent } from '../lib/notion-content';
import { CalendarClock, Check, Copy, CopyPlus, Eye, Feather, FolderOpen, GripVertical, Link2, Maximize2, MessageSquare, Minimize2, PanelLeftClose, PanelLeftOpen, PenLine, Plus, Save, Scissors, Settings2, Smartphone, Trash2, Unlink, Upload, X } from 'lucide-react';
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
  created_at?: string;
  channelSettings?: Record<string, string>;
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

function draftTags(draft: DraftSummary): string[] {
  return [...new Set(String(draft.channelSettings?.shared_tags ?? '').split(',').map((v) => v.trim().replace(/^#/, '')).filter(Boolean))];
}

function draftActiveChannels(draft: DraftSummary): string[] {
  const labelOf = (id: string) => channelCatalog.find((c) => c.id === id)?.name ?? id;
  const destinations = draft.channelSettings?.destinations;
  if (destinations !== undefined) {
    return sortChannelIdsByPopularity(parseDestinations(destinations).map((d) => d.channel), labelOf);
  }
  if (!draft.versions) return [];
  const seen = new Set<string>();
  for (const [key, value] of Object.entries(draft.versions)) {
    if (!value || !value.trim()) continue;
    seen.add(key.replace(/^postiz_/, ''));
  }
  return sortChannelIdsByPopularity([...seen], labelOf);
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
  const library = useBrandLibrary();
  const [pendingBrand, setPendingBrand] = useState<string | null>(null);
  const [libraryView, setLibraryView] = useState<LibraryView>('drafts');
  const [libraryFilters, setLibraryFilters] = useState<LibraryFilters>({ sort: 'updated-desc', platform: '', tag: '' });
  const [headerChannels, setHeaderChannels] = useState<HTMLDivElement | null>(null);
  const [composerShell, setComposerShell] = useState<HTMLDivElement | null>(null);
  useComposerAxis(composerShell);
  const activeForNew = library.active && library.active !== UNASSIGNED_BRAND ? library.active : '';
  const newDraftBrand = pendingBrand ?? activeForNew;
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
    [storedChannel, setChannel] = useState('X');
  const [copyTab, setCopyTab] = useState<{ session: number; channel: string } | null>(null);
  const [resyncConfirm, setResyncConfirm] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleNote, setScheduleNote] = useState('');
  const schedulePopoverRef = useRef<HTMLDivElement | null>(null);
  const [contentType, setContentType] = useState<ContentTypeId>('social');
  const sidebarCollapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    getSidebarCollapsedSnapshot,
    getSidebarCollapsedServerSnapshot,
  );
  const sidebar = !sidebarCollapsed;
  const [sidebarHydrated, setSidebarHydrated] = useState(false);
  useEffect(() => {
    setSidebarHydrated(true);
    syncSidebarDomAttribute(sidebarCollapsed);
  }, [sidebarCollapsed]);
  const [versions, setVersions] = useState<Record<string, string>>({}),
    [focusMode, setFocusMode] = useState(false),
    [mobileDraftsOpen, setMobileDraftsOpen] = useState(false),
    [threadCopied, setThreadCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const orchestrationRef = useRef<OrchestrationPanelHandle | null>(null);
  const [orchestrationAction, setOrchestrationAction] =
    useState<OrchestrationActionState>({
      canPublish: false,
      scheduled: false,
      batch: false,
    });
  const [channelSettings, setChannelSettings] = useState<
    Record<string, string>
  >({});
  const [publicationSet, setPublicationSet] = useState<PublicationSetSnapshot | null>(null);
  const [variantGroups, setVariantGroups] = useState<Record<string, string>>({});
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [previewMedia, setPreviewMedia] = useState<ChannelPreviewMedia[]>([]);
  const previewAccountKey = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener('open-publisher:preview-account', onStoreChange);
      window.addEventListener('storage', onStoreChange);
      return () => {
        window.removeEventListener('open-publisher:preview-account', onStoreChange);
        window.removeEventListener('storage', onStoreChange);
      };
    },
    () => window.localStorage.getItem(PREVIEW_ACCOUNT_STORAGE_KEY),
    () => null,
  );
  const localMediaUrlsRef = useRef<Record<string, string>>({});
  useEffect(() => {
    const urls = localMediaUrlsRef.current;
    return () => {
      for (const url of Object.values(urls)) URL.revokeObjectURL(url);
    };
  }, []);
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
    await refreshBrandLibrary();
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
      .catch((e) => { if (!isCancelledError(e)) setMessage(e instanceof Error ? e.message : 'Could not load drafts.'); });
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
        const localUrl = localMediaUrlsRef.current[id];
        const response = await fetch('/api/v1/media/' + encodeURIComponent(id));
        if (!response.ok) return { id, bytes: 0, mime: '', previewUrl: localUrl };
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
          previewUrl: localUrl,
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
  function newDraft(): boolean {
    if (
      saving ||
      (dirty &&
        !window.confirm('You have unsaved changes. Start a new draft?'))
    )
      return false;
    setPendingBrand(null);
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
    return true;
  }
  function switchActiveBrand(id: string) {
    if (saving || id === library.active) return;
    if (record) {
      const current = library.assignments[record.id] ?? '';
      if (id && current !== (id === UNASSIGNED_BRAND ? '' : id)) {
        if (!newDraft()) return;
      }
    }
    setPendingBrand(null);
    setActiveBrand(id);
    setLibraryView('drafts');
  }
  const onExternalBrandChange = useEffectEvent((nextBrand: string) => {
    setPendingBrand(null);
    if (record && !saving && !dirty && nextBrand) {
      const current = library.assignments[record.id] ?? '';
      const expected = nextBrand === UNASSIGNED_BRAND ? '' : nextBrand;
      if (current !== expected) {
        newDraft();
      }
    }
  });
  useEffect(() => {
    function handleBrandChange(event: Event) {
      const nextBrand = (event as CustomEvent<{ active?: string }>).detail?.active ?? '';
      onExternalBrandChange(nextBrand);
    }
    window.addEventListener(ACTIVE_BRAND_CHANGED_EVENT, handleBrandChange);
    return () => window.removeEventListener(ACTIVE_BRAND_CHANGED_EVENT, handleBrandChange);
  }, []);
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
            ...(!record && newDraftBrand ? { brandId: newDraftBrand } : {}),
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
    function onToggleSidebar() {
      toggleSidebarCollapsed();
    }
    window.addEventListener(OPEN_PUBLISHER_SELECT_DRAFT_EVENT, onSelectDraft);
    window.addEventListener(OPEN_PUBLISHER_TOGGLE_FOCUS_EVENT, onToggleFocus);
    window.addEventListener(OPEN_PUBLISHER_NEW_DRAFT_EVENT, onNewDraft);
    window.addEventListener(OPEN_PUBLISHER_TOGGLE_SIDEBAR_EVENT, onToggleSidebar);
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
      window.removeEventListener(
        OPEN_PUBLISHER_TOGGLE_SIDEBAR_EVENT,
        onToggleSidebar,
      );
    };
  }, []);
  useEffect(() => {
    function handleSidebarShortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'b'
      ) {
        event.preventDefault();
        if (!event.repeat) toggleSidebarCollapsed();
      }
    }
    window.addEventListener('keydown', handleSidebarShortcut);
    return () => window.removeEventListener('keydown', handleSidebarShortcut);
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
      document.querySelector<HTMLElement>('[data-channel-add]')?.focus();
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
    } else if (command === 'ai-suggest-channels' || command === 'ai-adapt-cascade') {
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent(CASCADE_AI_EVENT, { detail: command === 'ai-suggest-channels' ? 'suggest' : 'cascade' }));
      }, 120);
    } else if (command === 'ai-chat') {
      window.setTimeout(() => window.dispatchEvent(new Event(COMPOSER_CHAT_EVENT)), 120);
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
      if ((event.metaKey || event.ctrlKey) && (event.key.toLowerCase() === 'n' || event.key === '.') && !event.altKey && !event.shiftKey) {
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
      .catch((error: unknown) => {
        if (active && !isCancelledError(error)) setMessage(error instanceof Error ? error.message : 'Could not open this draft.');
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
    setPendingBrand(library.assignments[record.id] ?? '');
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
  const selectedDestinations = parseDestinations(channelSettings.destinations);
  const legacyChannels = channelSettings.destinations === undefined
    ? channelCatalog.filter((c) => versions[c.id] !== undefined || versions[postizVersionKey(c.id)] !== undefined).map((c) => c.id)
    : [];
  const tabChannels = [...new Set([...selectedDestinations.map((d) => d.channel), ...legacyChannels])];
  // #184: the selected channels are tabs. The primary channel (X when selected,
  // otherwise the first in MAU order) edits the original body; every other
  // channel mirrors it until edited separately (see lib/channel-sync.ts).
  const channelLabelOf = (id: string) => channelCatalog.find((c) => c.id === id)?.name ?? id;
  // Short names for compact UI text ("Synced with X", not "X / Twitter").
  const shortLabelOf = (id: string) => channelLabelOf(id).split(' / ')[0];
  const primaryChannel = primaryChannelOf(tabChannels, channelLabelOf);
  const activeTab = copyTab && copyTab.session === draftSessionKey && tabChannels.includes(copyTab.channel)
    ? copyTab.channel : primaryChannel;
  const editingOriginal = !activeTab || activeTab === primaryChannel;
  const channel = activeTab ?? storedChannel;
  function selectCopyTab(id: string | null) {
    setCopyTab(id === null ? null : { session: draftSessionKey, channel: id });
    if (id !== null) {
      setChannel(id);
      const key = selectedDestinations.find((destination) => destination.channel === id)?.accountKey;
      if (key) {
        window.localStorage.setItem(PREVIEW_ACCOUNT_STORAGE_KEY, key);
        window.dispatchEvent(new Event('open-publisher:preview-account'));
      }
    }
  }
  function changeDestinations(next: DestinationSelection[]) {
    const families = inferFamilies(next);
    setChannelSettings((prev) => ({ ...prev, destinations: serializeDestinations(next), content_type: families[0] }));
    setContentType(families[0]);
    if (!editingOriginal && !next.some((d) => d.channel === channel)) setCopyTab(null);
  }
  const channelIsCustom = (id: string) => id !== primaryChannel && isCustomCopy(versions, id, postizCopy && Object.hasOwn(postizFields, id));
  // The primary never keeps its own copy: when the primary changes to a channel
  // that was edited separately (or a legacy draft stored one), that copy becomes
  // the original and still-synced channels keep their previous text.
  const primaryCopyPending = primaryChannel !== null && versions[primaryChannel] !== undefined;
  // Adjusted during render (not in an effect) so the editor never shows a stale primary.
  const [lastPrimary, setLastPrimary] = useState<{ session: number; channel: string | null }>({ session: draftSessionKey, channel: primaryChannel });
  const previousPrimary = lastPrimary.session === draftSessionKey ? lastPrimary.channel : null;
  if (lastPrimary.session !== draftSessionKey || lastPrimary.channel !== primaryChannel) {
    setLastPrimary({ session: draftSessionKey, channel: primaryChannel });
  }
  if (primaryCopyPending) {
    const normalized = normalizePrimary(base, versions, tabChannels, primaryChannel, previousPrimary);
    if (normalized) {
      const clean = snapshot === saved;
      setBase(normalized.base);
      setVersions(normalized.versions);
      // Same effective text per channel, so a clean draft stays clean.
      if (clean) setSaved(JSON.stringify({ title, body: normalized.base, versions: normalized.versions, channelSettings, mediaIds, publicationSet }));
    }
  }
  function unsyncActive() {
    if (editingOriginal) return;
    setVersions((prev) => unsyncChannel(prev, base, channel, isPostizCopy));
  }
  function resyncActive() {
    if (editingOriginal) return;
    setVersions((prev) => resyncChannel(prev, channel, isPostizCopy));
  }
  function addSuggestedChannel(id: string) {
    if (channelCatalog.some((c) => c.id === id) && !selectedDestinations.some((d) => d.channel === id))
      changeDestinations([...selectedDestinations, { channel: id, format: formatsFor(id)[0].id }]);
  }
  const destination = channelCatalog.find((c) => c.id === channel) ?? channelCatalog.find((c) => c.id === 'X')!;
  const channelName = destination.name;
  const isPostizCopy = postizCopy && Object.hasOwn(postizFields, channel);
  const previewAccounts = collectChannelAccounts(library.brands, providerInstances);
  const previewChoices = selectedDestinations.flatMap((destination) => {
    const account = accountForDestination(destination, previewAccounts, (record ? library.assignments[record.id] : newDraftBrand) || null);
    return account ? [account] : [];
  });
  const previewChoice = previewChoices.find((account) => account.key === previewAccountKey)
    ?? previewChoices.find((account) => account.channel === channel)
    ?? previewChoices[0]
    ?? null;
  const previewInstanceRoute = (channelId: string) => {
    const chosen = previewChoices.find((account) => account.channel === channelId);
    if (chosen) return chosen.providerLabel + ' · ' + chosen.handle;
    const knownBrandId = record ? library.assignments[record.id] : newDraftBrand;
    if (knownBrandId) {
      const knownBrand = library.brands.find((b) => b.id === knownBrandId);
      if (knownBrand) return knownBrand.routes.find((r) => r.channel === channelId)?.routeText || null;
    }
    if (brandPreviewRoutes) return brandPreviewRoutes.routes[channelId] ?? null;
    const fallback = isPostizCopy
      ? 'postiz'
      : defaultConnectorFromCatalog(connectorCatalog, channelId, defaultFormat(channelId, channelSettings.destinations));
    if (fallback) return defaultInstanceRoute(channelId, fallback, providerInstances);
    const picked = pickInstanceRoute(channelId, providerInstances);
    return picked ? routeText(picked.providerLabel, picked.accountLabel) : null;
  };
  const versionKey = isPostizCopy ? postizVersionKey(channel) : channel;
  const custom = !editingOriginal && isCustomCopy(versions, channel, isPostizCopy),
    copy = editingOriginal ? base : channelCopy(versions, base, channel, isPostizCopy);
  // A synced channel shows the primary's text read-only and follows it live.
  const mirror = !editingOriginal && !custom;
  const locked = loading || mirror;
  const supportsThread = editingOriginal || threadChannels.includes(channel);
  const posts = supportsThread ? threadPosts(copy) : [copy];
  const stats = computeThreadStats(posts);
  const overLimit = posts.filter((post) => {
    const { charCount, maxChars } = editorCount(channel, post, parseDestinations(channelSettings.destinations));
    return maxChars && charCount > maxChars;
  }).length;
  const channelValidation = validationByChannel(
    selectedDestinations,
    (channelId, format): PostInput => ({
      body: limitCheckChannelCopy(
        versions,
        base,
        channelId,
        postizCopy && Object.hasOwn(postizFields, channelId),
      ),
      title,
      format,
      settings: channelSettings,
      media: previewMedia.filter((item) => mediaIds.includes(item.id)),
      firstComment: resolveFirstComment(channelSettings, channelId),
      url: channelSettings.hn_url,
      tagline: channelSettings.producthunt_tagline,
      subtitle: channelSettings.medium_subtitle ?? channelSettings.substack_subtitle,
    }),
  );
  const channelErrorMessages = Object.fromEntries(
    Object.entries(channelValidation).map(([id, result]) => [
      id,
      result.errors.map((item) => item.message),
    ]),
  );
  const hasBlockingErrors = Object.values(channelValidation).some((result) => result.blocking);
  const postBrand = library.brands.find((item) => item.id === (record ? library.assignments[record.id] : newDraftBrand));
  const postBrandInitials = !postBrand?.name ? 'OP'
    : postBrand.name === 'TheVeller' ? 'TV'
    : postBrand.name === 'DistilledBrew' ? 'DB'
    : postBrand.name.split(/\s+/).map((word) => word[0]).join('').slice(0, 2).toUpperCase();
  const destinationsForCount = parseDestinations(channelSettings.destinations);
  const limitOf = (id: string) => editorCount(id, '', destinationsForCount).maxChars;
  const overLimitText = (id: string) => {
    const max = limitOf(id);
    return shortLabelOf(id) + ' is over its ' + (max ? max.toLocaleString('en-US') + '-character ' : '') + 'limit';
  };
  // Schedule and Publish stay disabled while ANY selected channel has errors,
  // not only the one being edited; this is the visible reason.
  const blockedChannels = sortChannelIdsByPopularity(
    selectedDestinations.filter((d) => channelValidation[d.channel]?.blocking).map((d) => d.channel),
    channelLabelOf,
  );
  const publishBlockedReason = blockedChannels.length
    ? 'Schedule and Publish are disabled: ' + blockedChannels.map((id) =>
      channelValidation[id].errors.some((item) => item.code === 'text_limit')
        ? overLimitText(id)
        : shortLabelOf(id) + ' has ' + (channelValidation[id].errors.length === 1 ? 'an error' : 'errors')).join('; ') + '.'
    : '';
  const activeOverLimit = (channelValidation[channel]?.errors ?? []).some((item) => item.code === 'text_limit')
    || overLimit > 0;
  function autoSplitActive() {
    if (loading || !supportsThread) return;
    const parts = posts.map((post) => splitEditorPost(channel, post, destinationsForCount));
    const next = parts.flat();
    if (next.length === posts.length) return;
    const starts = parts.map((_, i) => parts.slice(0, i).reduce((sum, p) => sum + p.length, 0));
    changePostMedia((map) => remapPostMedia(map, (old) => starts[old] ?? old));
    const text = threadText(next);
    if (editingOriginal) setBase(text);
    else setVersions((prev) => ({ ...prev, [versionKey]: text }));
  }
  const primaryLabel = primaryChannel ? shortLabelOf(primaryChannel) : '';
  const activeLabel = shortLabelOf(channel);
  const syncedCount = tabChannels.filter((id) => id !== primaryChannel && !channelIsCustom(id)).length;
  const syncState = editingOriginal ? 'primary' : custom ? 'custom' : 'synced';
  const confirmingResync = resyncConfirm === channel && custom;
  // #184: one compact line above the post: which copy this is, the sync
  // control, and a remove control. Replaces the #182 copy switcher menu.
  const syncRow = activeTab ? (
    <div className="uc-sync-row" data-channel-sync-row={channel} data-sync-state={syncState}>
      {confirmingResync ? (
        <div className="uc-sync-confirm" role="alertdialog" aria-modal="false" aria-labelledby="resync-confirm-text" data-resync-dialog={channel}>
          <span id="resync-confirm-text">Re-sync {activeLabel} with {primaryLabel}? Your separate {activeLabel} edits will be replaced.</span>
          <button type="button" className="uc-sync-action" data-resync-cancel="true" onClick={() => setResyncConfirm(null)}>Cancel</button>
          <button type="button" className="uc-sync-action uc-sync-danger" data-resync-confirm="true" ref={(el) => el?.focus()}
            onClick={() => { resyncActive(); setResyncConfirm(null); }}>Re-sync</button>
        </div>
      ) : (
        <>
          <span className="uc-sync-status" data-sync-status={syncState}>
            {syncState === 'primary' ? <Feather size={12} aria-hidden="true" /> : syncState === 'synced' ? <Link2 size={12} aria-hidden="true" /> : <Unlink size={12} aria-hidden="true" />}
            {syncState === 'primary'
              ? activeLabel + ' · Original' + (syncedCount ? ' · ' + syncedCount + ' synced' : '')
              : syncState === 'synced' ? 'Synced with ' + primaryLabel : 'Edited separately'}
          </span>
          {mirror && (
            <button type="button" className="uc-sync-action" data-channel-unsync={channel} disabled={loading || role === 'approver'}
              title={'Give ' + activeLabel + ' its own copy'} onClick={unsyncActive}>Edit separately</button>
          )}
          {custom && (
            <button type="button" className="uc-sync-action" data-channel-resync={channel} disabled={loading || role === 'approver'}
              title={'Mirror ' + primaryLabel + ' again'} onClick={() => setResyncConfirm(channel)}>Re-sync with {primaryLabel}</button>
          )}
          <button type="button" className="uc-sync-action uc-sync-remove" data-channel-remove-inline={channel}
            disabled={loading || saving || role === 'approver'} aria-label={'Remove ' + activeLabel}
            title={'Remove ' + activeLabel} onClick={() => changeDestinations(selectedDestinations.filter((d) => d.channel !== channel))}>
            <X size={12} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  ) : null;
  const syncHints = activeTab && (activeOverLimit || publishBlockedReason) ? (
    <div className="uc-sync-hints">
      {activeOverLimit && (
        <p className="uc-sync-hint" data-over-limit-hint={channel}>
          <span>{overLimitText(channel)}.</span>
          {mirror && (
            <button type="button" className="uc-sync-link" disabled={loading || role === 'approver'} onClick={unsyncActive}>Edit separately</button>
          )}
          {supportsThread && (
            <button type="button" className="uc-sync-link" data-auto-split-channel={channel} disabled={loading || role === 'approver'}
              onClick={autoSplitActive}>Auto-split{mirror ? ' as a separate copy' : ''}</button>
          )}
        </p>
      )}
      {publishBlockedReason && (
        <output className="uc-sync-hint uc-sync-blocked" id="publish-blocked-reason" data-publish-blocked-reason="true">
          {publishBlockedReason}
        </output>
      )}
    </div>
  ) : null;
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
  const publicationsByDraft = new Map<string, LibraryPublication[]>();
  for (const publication of library.publications) {
    const list = publicationsByDraft.get(publication.draftId) ?? [];
    list.push(publication);
    publicationsByDraft.set(publication.draftId, list);
  }
  const mergedDrafts = [...drafts];
  for (const extra of library.extraDrafts) {
    if (!mergedDrafts.some((d) => d.id === extra.id)) mergedDrafts.push(extra);
  }
  const brandedDrafts = mergedDrafts.filter((d) => matchesBrand(library.active, d.id, library.assignments));
  const viewOf = (d: DraftSummary) => draftLibraryView(publicationsByDraft.get(d.id) ?? []);
  const matches = brandedDrafts.filter((d) => {
    if (viewOf(d) !== libraryView) return false;
    if (search && !(d.title.toLowerCase().includes(search) || d.body.toLowerCase().includes(search))) return false;
    if (libraryFilters.platform && !draftActiveChannels(d).includes(libraryFilters.platform)) return false;
    if (libraryFilters.tag && !draftTags(d).includes(libraryFilters.tag)) return false;
    return true;
  }).sort((a, b) => {
    if (libraryView === 'queue') {
      const due = (d: DraftSummary) => (publicationsByDraft.get(d.id) ?? []).filter((p) => p.status === 'scheduled').map((p) => p.due ?? '').sort()[0] ?? '';
      return due(a).localeCompare(due(b));
    }
    const key = libraryFilters.sort.startsWith('created') ? 'created_at' : 'updated_at';
    const order = (a[key] ?? '').localeCompare(b[key] ?? '');
    return libraryFilters.sort.endsWith('asc') ? order : -order;
  });
  const libraryPlatforms = sortChannelsByPopularity(
    [...new Set(brandedDrafts.flatMap(draftActiveChannels))]
      .map((id) => ({ id, name: channelCatalog.find((c) => c.id === id)?.name ?? id })),
    (item) => item.id,
    (item) => item.name,
  );
  const libraryTags = [...new Set(brandedDrafts.flatMap(draftTags))].sort();
  const changeLibraryView = useCallback((next: LibraryView) => setLibraryView(next), []);
  const libraryControls = (mobile: boolean) => (
    <>
      <StudioLibraryControls
        mobile={mobile}
        view={libraryView}
        onView={changeLibraryView}
        query={query}
        onQuery={setQuery}
        filters={libraryFilters}
        onFilters={setLibraryFilters}
        platforms={libraryPlatforms}
        tags={libraryTags}
        queueCount={library.active ? brandedDrafts.filter((d) => viewOf(d) === 'queue').length : queueCount}
        draftCount={brandedDrafts.filter((d) => viewOf(d) === 'drafts').length}
      />
    </>
  );
  function newChannelDraft(channelId: string, format: string) {
    if (!newDraft()) return;
    setMode('write');
    changeDestinations([{ channel: channelId, format }]);
    setMobileDraftsOpen(false);
  }
  const newDraftMenu = (
    <NewDraftChevron
      disabled={saving || loading || role === 'approver'}
      items={sortChannelsByPopularity(
        [
          { channel: 'X', format: 'standard', label: 'X (Twitter)' },
          { channel: 'X', format: 'article', label: 'X Article' },
          ...['Facebook', 'Instagram', 'YouTube', 'TikTok', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon', 'Substack'].map((id) => ({
            channel: id,
            format: formatsFor(id)[0].id,
            label: channelCatalog.find((c) => c.id === id)?.name ?? id,
          })),
        ],
        (item) => item.channel,
        (item) => item.label,
      )}
      onChoose={newChannelDraft}
      onManage={() => {
        setMobileDraftsOpen(false);
        setMode('write');
        window.setTimeout(() => {
          const add = document.querySelector<HTMLButtonElement>('[data-channel-add]');
          if (add && add.getAttribute('aria-expanded') !== 'true') add.click();
        }, 0);
      }}
    />
  );
  const resetLibraryFilters = () => {
    setQuery('');
    setLibraryFilters({ sort: 'updated-desc', platform: '', tag: '' });
  };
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
    changePostMedia((map) => shiftForInsert(map, index + 1, splitParts.length - 1));
    if (signedIn && role !== 'approver') {
      immediateAutosaveRef.current = true;
    }
    updatePosts(next);
  }
  function insertOrSplitPost(index: number, offset: number) {
    const current = posts[index];
    const next = [...posts];
    next.splice(index, 1, current.slice(0, offset).trimEnd(), current.slice(offset).trimStart());
    changePostMedia((map) => shiftForInsert(map, index + 1));
    updatePosts(next);
    focusThreadPost(index + 1, [0, 0]);
  }
  function moveThreadPost(from: number, to: number, keepFocus = false, selection?: [number, number]) {
    if (from === to || from < 0 || to < 0 || from >= posts.length || to >= posts.length) return;
    if (mirror) return;
    const next = [...posts];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    changePostMedia((map) => movePost(map, from, to));
    updatePosts(next);
    if (keepFocus) focusThreadPost(to, selection);
  }
  // #184: Schedule always opens a visible popover. An unsaved draft is saved
  // first; nothing is ever scheduled or published without the review dialog.
  async function openSchedule() {
    if (scheduleOpen) {
      setScheduleOpen(false);
      return;
    }
    if (focusMode) setFocusMode(false);
    if (view === 'preview') setView('write');
    setScheduleNote('');
    setScheduleOpen(true);
    if (!record || dirty) {
      if (!signedIn) {
        setScheduleNote('Sign in to save this draft before scheduling.');
        return;
      }
      if (role === 'approver') {
        setScheduleNote('Approvers cannot save or schedule drafts.');
        return;
      }
      const id = await save();
      if (!id) setScheduleNote('Could not save the draft. Try again before scheduling.');
    }
  }
  useEffect(() => {
    if (!scheduleOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (schedulePopoverRef.current && !schedulePopoverRef.current.contains(event.target as Node)) setScheduleOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setScheduleOpen(false);
      schedulePopoverRef.current?.querySelector<HTMLButtonElement>('[data-topbar-schedule]')?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [scheduleOpen]);
  function updatePosts(next: string[]) {
    if (mirror) return;
    const nextThread = threadText(next);
    if (editingOriginal) setBase(nextThread);
    else setVersions((prev) => ({ ...prev, [versionKey]: nextThread }));
  }
  // #184: per-post toolbar actions. A synced channel is read-only here; its
  // modifying actions explain why and offer "Edit separately" instead.
  const postReadOnly = mirror
    ? activeLabel + ' is synced with ' + primaryLabel + '. Choose Edit separately to change it here.'
    : undefined;
  const postEditBlocked = loading ? 'The draft is still loading'
    : role === 'approver' ? 'Approvers cannot edit posts' : undefined;
  const attachBlocked = !signedIn ? 'Sign in to attach media'
    : role === 'approver' ? 'Approvers cannot attach media'
    : loading || saving ? 'Wait until the draft finishes saving' : undefined;
  const refineBrand = library.brands.find((item) => item.id === (record ? library.assignments[record.id] : newDraftBrand))?.name;
  const inlineMedia = mediaIds.map((id) => previewMedia.find((m) => m.id === id) ?? { id, mime: '' });
  // #187: media belongs to a post (channelSettings.post_media, see lib/post-media.ts).
  // Indexes follow the original copy; a separately edited copy reuses them, clamped.
  const inlineMediaUrls = useMediaThumbnails(inlineMedia);
  const postMediaMap = parsePostMedia(channelSettings[POST_MEDIA_KEY]);
  const postMediaGroups = groupMediaByPost(mediaIds, postMediaMap, supportsThread ? posts.length : 1);
  const mediaOfPost = (index: number) => (postMediaGroups[index] ?? []).map((id) => inlineMedia.find((m) => m.id === id) ?? { id, mime: '' });
  const cloneMediaOfPost = (index: number): CloneMediaItem[] =>
    mediaOfPost(index).map((m) => ({ id: m.id, mime: m.mime, fileName: 'fileName' in m && typeof m.fileName === 'string' ? m.fileName : undefined, src: inlineMediaUrls[m.id] }));
  function setPostMediaMap(next: (map: PostMediaMap) => PostMediaMap) {
    setChannelSettings((prev) => {
      const value = serializePostMedia(next(parsePostMedia(prev[POST_MEDIA_KEY])));
      if ((prev[POST_MEDIA_KEY] ?? '') === value) return prev;
      const copy = { ...prev };
      if (value) copy[POST_MEDIA_KEY] = value;
      else delete copy[POST_MEDIA_KEY];
      return copy;
    });
  }
  // Post structure edits move media with their post, only on the original copy.
  function changePostMedia(next: (map: PostMediaMap) => PostMediaMap) {
    if (editingOriginal && supportsThread) setPostMediaMap(next);
  }
  function detachMedia(ids: string[]) {
    if (!ids.length) return;
    for (const id of ids) {
      const localUrl = localMediaUrlsRef.current[id];
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
        delete localMediaUrlsRef.current[id];
      }
    }
    setPreviewMedia((previous) => previous.filter((item) => !ids.includes(item.id)));
    setMediaIds((current) => current.filter((value) => !ids.includes(value)));
  }
  const postFileTargets = useRef(new WeakMap<File, number>());
  function insertPostAfter(index: number, text = '') {
    if (mirror) return;
    const next = [...posts];
    next.splice(index + 1, 0, text);
    changePostMedia((map) => shiftForInsert(map, index + 1));
    updatePosts(next);
    focusThreadPost(index + 1);
  }
  // Deleting a post drops its media from the draft (the file stays in the media library).
  function deletePost(index: number) {
    if (posts.length < 2 || mirror) return;
    if (editingOriginal && supportsThread) {
      const { dropped } = removePost(postMediaMap, mediaIds, index);
      setPostMediaMap((map) => removePost(map, mediaIds, index).map);
      detachMedia(dropped);
    }
    updatePosts(posts.filter((_, i) => i !== index));
    focusThreadPost(Math.max(0, index - 1));
  }
  // Same path as drag and drop: MediaManager saves an unsaved draft first (#165).
  // #187: the file remembers which post asked for it.
  function attachPostFile(file: File, index = 0) {
    postFileTargets.current.set(file, index);
    if (!droppedMediaFile && !slotUploadQueue.length) setDroppedMediaFile({ file, seq: Date.now() });
    else setSlotUploadQueue((queue) => [...queue, file]);
  }
  function postTools(index: number, post: string) {
    return (
      <PostTools
        index={index}
        count={posts.length}
        text={post}
        readOnly={postReadOnly}
        canThread={supportsThread}
        singleLabel={activeLabel}
        addBlocked={postEditBlocked}
        attachBlocked={attachBlocked}
        onAdd={() => insertPostAfter(index)}
        onFile={(file) => attachPostFile(file, index)}
        onDelete={() => deletePost(index)}
        onDuplicate={() => insertPostAfter(index, post)}
        onMove={(to) => moveThreadPost(index, to, true)}
        onUnsync={mirror && role !== 'approver' && !loading ? unsyncActive : undefined}
        refine={
          <RefinePost
            key={draftSessionKey + ':' + (editingOriginal ? 'original' : channel) + ':' + index + ':' + (record?.id ?? '')}
            icon
            postIndex={index}
            current={post}
            channel={channel}
            format={selectedDestinations.find((d) => d.channel === channel)?.format}
            brand={refineBrand}
            disabled={locked || role === 'approver'}
            blocked={postReadOnly || postEditBlocked}
            onApply={(text) => updatePosts(posts.map((value, i) => (i === index ? text : value)))}
          />
        }
      />
    );
  }
  // #187: the pieces of one editable post, shared by the channel clones and the
  // generic editor (channels without a clone).
  const cloneId = isCloneChannel(channel) ? channel : null;
  const cloneIdentityValue = cloneIdentity(postBrand?.name, postBrand?.handle);
  function postDragProps(index: number) {
    return {
      draggable: posts.length > 1 && !locked,
      'data-dragging': dragPostIndex === index ? 'true' : undefined,
      'data-drop-target': dropPostIndex === index && dragPostIndex !== null && dragPostIndex !== index ? 'true' : undefined,
      onDragStart: (event: ReactDragEvent<HTMLElement>) => {
        if (posts.length < 2 || locked || event.target instanceof HTMLTextAreaElement) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/x-open-publisher-post', String(index));
        setDragPostIndex(index);
        setDropPostIndex(index);
      },
      onDragOver: (event: ReactDragEvent<HTMLElement>) => {
        const hasPostDrag = dragPostIndex !== null || event.dataTransfer.types.includes('text/x-open-publisher-post');
        if (!hasPostDrag || dragPostIndex === index) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        if (dropPostIndex !== index) setDropPostIndex(index);
      },
      onDragLeave: (event: ReactDragEvent<HTMLElement>) => {
        if (dragPostIndex === null) return;
        if (!event.currentTarget.contains(event.relatedTarget as Node | null) && dropPostIndex === index) setDropPostIndex(null);
      },
      onDrop: (event: ReactDragEvent<HTMLElement>) => {
        const transferred = event.dataTransfer.getData('text/x-open-publisher-post');
        const parsed = transferred !== '' ? Number(transferred) : Number.NaN;
        const from = dragPostIndex ?? (Number.isInteger(parsed) ? parsed : null);
        if (from === null) return;
        event.preventDefault();
        event.stopPropagation();
        setDragPostIndex(null);
        setDropPostIndex(null);
        if (from !== index) moveThreadPost(from, index, true);
      },
      onDragEnd: () => {
        setDragPostIndex(null);
        setDropPostIndex(null);
      },
    };
  }
  function postHeading(index: number, post: string, brandHeader: boolean) {
    return (
      <div className="thread-post-heading">
        <div className="thread-post-title">
          {posts.length > 1 && (
            <button
              className="thread-drag-handle"
              type="button"
              disabled={locked}
              draggable={!locked}
              onClick={() => focusThreadPost(index)}
              aria-label={`Reorder post ${index + 1} with Alt and arrow keys`}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
              title="Drag or use Alt+Up/Down to reorder post"
              onKeyDown={(event) => {
                if (locked || !event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                event.preventDefault();
                const to = index + (event.key === 'ArrowUp' ? -1 : 1);
                moveThreadPost(index, to);
                document.querySelector<HTMLElement>(`[data-thread-post="${to}"] .thread-drag-handle`)?.focus();
              }}
            >
              <GripVertical size={14} />
            </button>
          )}
          {brandHeader && (
            <div className="thread-post-brand-header">
              <span className="thread-post-brand-name">{cloneIdentityValue.name}</span>
              <span className="thread-post-brand-handle">@{cloneIdentityValue.handle}</span>
              <span className="thread-post-counter">{index + 1}/{posts.length}</span>
            </div>
          )}
          <AiDraftPopover
            postIndex={index}
            current={post}
            channel={channel}
            title={title}
            contentType={contentType}
            disabled={locked}
            onApply={(text) => updatePosts(posts.map((value, i) => (i === index ? text : value)))}
            onExpand={(channelId, variant) => {
              setVersions((prev) => ({ ...prev, [channelId]: variant }));
              addSuggestedChannel(channelId);
            }}
          />
        </div>
        {posts.length > 1 && (
          <div className="thread-actions">
            <button type="button" disabled={locked || index === 0} aria-label={`Move post ${index + 1} up`} title="Move up (Alt+Up)"
              onClick={() => moveThreadPost(index, index - 1, true)}>↑</button>
            <button type="button" disabled={locked || index === posts.length - 1} aria-label={`Move post ${index + 1} down`} title="Move down (Alt+Down)"
              onClick={() => moveThreadPost(index, index + 1, true)}>↓</button>
            <button type="button" disabled={locked || posts.length === 1} aria-label={`Delete post ${index + 1}`}
              onClick={() => deletePost(index)}>Delete</button>
          </div>
        )}
      </div>
    );
  }
// #187: link cards in the editor clone, the same card the preview drawer shows.
// Visual channels (Instagram, TikTok) never show link cards, as on the platforms.
function cloneLinkCard(cloneId: CloneChannel | null, text: string, hasMedia: boolean) {
  if (!cloneId || hasMedia || cloneId === 'Instagram' || cloneId === 'TikTok') return undefined;
  const url = extractFirstUrl(text);
  if (!url) return undefined;
  return cloneId === 'LinkedIn'
    ? <div className="op-pv-li-double-card" data-linkedin-double-card="true"><CloneLinkCard url={url} variant="linkedin" /></div>
    : <CloneLinkCard url={url} variant={cloneId === 'X' ? 'x' : cloneId === 'Threads' ? 'threads' : cloneId === 'Bluesky' ? 'bluesky' : 'linkedin'} />;
}

  function postTextarea(index: number): CloneTextareaProps {
    return {
      id: `post-${index}`,
      rows: 1,
      placeholder: index ? 'Continue the thread…' : 'Start your post…',
      readOnly: locked,
      onKeyDown: (event) => {
        if (event.key === 'Enter' && event.shiftKey && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          if (!locked && !event.repeat) insertOrSplitPost(index, event.currentTarget.selectionStart);
          return;
        }
        if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || locked) return;
        const selection: [number, number] = [event.currentTarget.selectionStart, event.currentTarget.selectionEnd];
        if (event.key === 'ArrowUp' && index > 0) {
          event.preventDefault();
          moveThreadPost(index, index - 1, true, selection);
        } else if (event.key === 'ArrowDown' && index < posts.length - 1) {
          event.preventDefault();
          moveThreadPost(index, index + 1, true, selection);
        }
      },
      onChange: (e) => updatePosts(posts.map((text, i) => (i === index ? e.target.value : text))),
    };
  }
  function postMeta(index: number, post: string, heading?: ReactNode) {
    const { charCount, maxChars } = editorCount(channel, post, destinationsForCount);
    return (
      <div className="thread-post-meta ccl-chrome" role="toolbar" aria-label={'Post ' + (index + 1) + ' tools'}>
        {heading}
        <CharacterCount text={post} channel={channel} destinations={destinationsForCount} />
        {maxChars && charCount > maxChars && (
          <button type="button" className="split-long-post-btn" data-split-long-post={index} disabled={locked} onClick={() => splitLongPost(index)}>
            <Scissors size={12} aria-hidden="true" />
            Auto-split
          </button>
        )}
        {postTools(index, post)}
      </div>
    );
  }
  const singleCopyTextarea: CloneTextareaProps = {
    id: 'copy',
    placeholder: 'What would you like to share?',
    readOnly: locked,
    onChange: (e) => {
      const value = e.target.value;
      setVersions((prev) => ({ ...prev, [versionKey]: value }));
    },
  };
  const singleCopyMeta = (
    <div className="thread-post-meta ccl-chrome" role="toolbar" aria-label={'Post tools for ' + channelName}>
      <CharacterCount text={copy} channel={channel} destinations={destinationsForCount} />
      {postTools(0, copy)}
    </div>
  );
  return (
    <div
      className={`publisher${sidebar ? '' : ' compact'}${focusMode && mode === 'write' ? ' focus-mode' : ''}`}
      data-focus-mode={focusMode && mode === 'write' ? 'true' : undefined}
      data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'}
      data-sidebar-hydrated={sidebarHydrated ? 'true' : undefined}
    >
      <aside className="rail">
        <div className="sl-rail-top">
          <ModeSwitcher
            mode={mode}
            onChange={setMode}
            canNavigate={() =>
              !dirty ||
              window.confirm('You have unsaved changes. Leave the composer?')
            }
          />
          <div className="sl-rail-actions">
            <button type="button" aria-label="Search & Commands" title="Search & Commands (Cmd K)"
              onClick={() => document.querySelector<HTMLButtonElement>('[data-quick-jump-trigger]')?.click()}>
              <Search size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <BrandSwitcher onChange={switchActiveBrand} shortcut />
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
          {libraryControls(false)}
          <div className="sl-new-row">
            <button
              type="button"
              className="nav-item rail-new-draft"
              disabled={saving}
              aria-keyshortcuts="Meta+."
              title="New draft (Cmd .)"
              onClick={() => { newDraft(); setLibraryView('drafts'); }}
            >
              + {t('New draft')}
            </button>
            {newDraftMenu}
          </div>
          <ActiveLibraryFilters query={query} filters={libraryFilters} clear={resetLibraryFilters} />
          <div className="draft-list">
            {libraryView !== 'drafts' && (
              <div className="sl-list-heading">
                <span>America/Lima</span>
                <Link href={libraryView === 'queue' ? '/queue' : '/analytics'}>{libraryView === 'queue' ? 'Open queue' : 'Open analytics'}</Link>
              </div>
            )}
            {!matches.length && (brandedDrafts.length > 0 || search || libraryView !== 'drafts' || library.active) && (
              <small className="sl-empty">{search || libraryFilters.platform || libraryFilters.tag ? 'No results' : libraryView === 'queue' ? 'No scheduled drafts' : libraryView === 'posted' ? 'No posted drafts' : 'No drafts for this brand'}</small>
            )}
            {signedIn && drafts.length === 0 && !library.active && libraryView === 'drafts' && (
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
                            {(publicationsByDraft.get(d.id) ?? []).some((pub) => pub.status === 'failed' || pub.status === 'unknown') && (
                              <span className="sl-error" title="Publishing Failed"><AlertTriangle size={13} aria-hidden="true" /><span className="sl-sr">Publishing Failed</span></span>
                            )}
                            <span className="draft-card-channels">
                              {activeChannels.length > 0 && (
                                <span className="draft-card-dots">
                                  {activeChannels.slice(0, 8).map((ch) => (
                                    <span key={ch} title={channelCatalog.find((c) => c.id === ch)?.name ?? ch}><ChannelLogo id={ch} size={13} monochrome /><span className="sl-sr">{channelCatalog.find((c) => c.id === ch)?.name ?? ch}</span></span>
                                  ))}
                                  {activeChannels.length > 8 && <span>+{activeChannels.length - 8}</span>}
                                </span>
                              )}
                            </span>
                            {libraryView !== 'drafts' && (
                              <span className="sl-date">
                                {(() => {
                                  const pubs = publicationsByDraft.get(d.id) ?? [];
                                  const pub = libraryView === 'queue' ? pubs.find((v) => v.status === 'scheduled') : pubs.find((v) => v.status === 'sent');
                                  const time = libraryView === 'queue' ? pub?.due : pub?.updated;
                                  return time ? formatLimaStamp(time) : '';
                                })()}
                              </span>
                            )}
                            {d.status && d.status !== 'draft' && (
                              <span className="draft-card-status" data-status={statusMeta.tone}>{statusMeta.label}</span>
                            )}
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
        <ConnectAppsLink />
      </aside>
      <section className="desk">
        <header className="topbar">
          <div>
            <button
              type="button"
              className="icon-button sidebar-toggle-button"
              data-sidebar-toggle="true"
              aria-label={sidebar ? 'Collapse sidebar' : 'Expand sidebar'}
              aria-expanded={sidebar}
              aria-keyshortcuts="Meta+B Control+B"
              title={sidebar ? 'Collapse sidebar (⌘B)' : 'Expand sidebar (⌘B)'}
              onClick={() => toggleSidebarCollapsed()}
            >
              {sidebar ? <PanelLeftClose size={18} aria-hidden="true" /> : <PanelLeftOpen size={18} aria-hidden="true" />}
            </button>
            <span className="op-connect-apps-topbar">
              <ConnectAppsLink compact />
            </span>
            <div className="sl-header-channels" ref={setHeaderChannels} hidden={mode !== 'write'} />
            {mode !== 'write' && (
              <strong>{mode === 'plan' ? t('Plan') : t('Analyze')}</strong>
            )}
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
                className="topbar-icon-btn"
                aria-pressed={view === 'preview'}
                title={view === 'preview' ? 'Back to editor' : 'Preview'}
                onClick={() => setView(view === 'preview' ? 'write' : 'preview')}
              >
                <Eye size={15} aria-hidden="true" />
              </button>
            )}
            {mode === 'write' && (
              <button
                type="button"
                className="topbar-icon-btn"
                title="Open AI chat"
                aria-label="Open AI chat"
                onClick={() => document.dispatchEvent(new CustomEvent(COMPOSER_CHAT_EVENT))}
              >
                <MessageSquare size={15} aria-hidden="true" />
              </button>
            )}
            {mode === 'write' && (
              <button
                type="button"
                className="focus-toggle-button topbar-icon-btn"
                data-focus-toggle="true"
                aria-pressed={focusMode}
                title={focusMode ? 'Exit Focus mode (Esc)' : 'Toggle Focus mode (Cmd+Shift+F)'}
                onClick={() => setFocusMode((current) => !current)}
              >
                {focusMode ? (
                  <Minimize2 size={15} aria-hidden="true" />
                ) : (
                  <Maximize2 size={15} aria-hidden="true" />
                )}
              </button>
            )}
            <button
              className="save-button topbar-icon-btn"
              disabled={saving || !dirty || !signedIn}
              data-unsaved={dirty && !saving && !loading && signedIn ? 'true' : undefined}
              title={saving ? 'Saving…' : 'Save draft (⌘S)'}
              aria-label={saving ? 'Saving…' : 'Save draft'}
              onClick={save}
            >
              <Save size={15} aria-hidden="true" />
            </button>
            {mode === 'write' && (
              <div className="topbar-schedule-wrap" ref={schedulePopoverRef}>
                <button
                  type="button"
                  className="topbar-schedule-btn"
                  data-topbar-schedule="true"
                  disabled={hasBlockingErrors}
                  data-validation-blocked={hasBlockingErrors ? 'true' : undefined}
                  aria-describedby={hasBlockingErrors ? 'publish-blocked-reason' : undefined}
                  aria-haspopup="dialog"
                  aria-expanded={scheduleOpen}
                  aria-controls="schedule-popover"
                  title={hasBlockingErrors ? publishBlockedReason : 'Choose a time in America/Lima'}
                  onClick={() => void openSchedule()}
                >
                  <CalendarClock size={14} aria-hidden="true" />
                  <span>{t('Schedule')}</span>
                </button>
                {scheduleOpen && (
                  <dialog open className="schedule-popover" id="schedule-popover" aria-label="Schedule post" data-schedule-popover="true">
                    <strong>Schedule post</strong>
                    {saving ? (
                      <output data-schedule-status="saving">Saving draft…</output>
                    ) : (
                      <>
                        <label>
                          Date and time (America/Lima)
                          <input type="datetime-local" data-schedule-input="true" ref={(el) => el?.focus({ preventScroll: true })}
                            value={orchestrationAction.schedule ?? ''}
                            onChange={(event) => orchestrationRef.current?.setSchedule(event.target.value)} />
                        </label>
                        {(scheduleNote || orchestrationAction.blockedReason || orchestrationAction.error) && (
                          <output data-schedule-status="blocked">
                            {scheduleNote || orchestrationAction.error || orchestrationAction.blockedReason}
                          </output>
                        )}
                        <div className="schedule-popover-actions">
                          <button type="button" data-schedule-cancel="true" onClick={() => setScheduleOpen(false)}>Cancel</button>
                          <button type="button" className="schedule-popover-confirm" data-schedule-confirm="true"
                            disabled={!orchestrationAction.canPublish || hasBlockingErrors || !orchestrationAction.schedule}
                            title="Review the targets before anything is scheduled"
                            onClick={() => {
                              setScheduleOpen(false);
                              // Opens the review dialog; nothing is scheduled until it is confirmed there.
                              orchestrationRef.current?.publish();
                            }}>Review schedule</button>
                        </div>
                      </>
                    )}
                  </dialog>
                )}
              </div>
            )}
            {mode === 'write' && !orchestrationAction.scheduled && (
              <button type="button" data-topbar-publish="true" className="topbar-publish-btn"
                disabled={!orchestrationAction.canPublish || hasBlockingErrors}
                data-validation-blocked={hasBlockingErrors ? 'true' : undefined}
                aria-describedby={hasBlockingErrors ? 'publish-blocked-reason' : undefined}
                title={hasBlockingErrors ? publishBlockedReason : orchestrationAction.canPublish ? 'Publish now (asks for confirmation)' : orchestrationAction.blockedReason || undefined}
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
              <BrandSwitcher onChange={switchActiveBrand} shortcut />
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
              {libraryControls(true)}
              <div className="mobile-drafts-toolbar">
                <div className="sl-new-row">
                  <button
                    type="button"
                    className="rail-new-draft"
                    disabled={saving}
                    onClick={() => {
                      newDraft();
                      setLibraryView('drafts');
                      setMobileDraftsOpen(false);
                    }}
                  >
                    + {t('New draft')}
                  </button>
                  {newDraftMenu}
                </div>
              </div>
              <ActiveLibraryFilters query={query} filters={libraryFilters} clear={resetLibraryFilters} />
              <div className="mobile-drafts-list">
                {matches.length === 0 && <small className="sl-empty">{search || libraryFilters.platform || libraryFilters.tag ? 'No matching drafts' : 'No items in this view'}</small>}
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
                            {(publicationsByDraft.get(d.id) ?? []).some((pub) => pub.status === 'failed' || pub.status === 'unknown') && (
                              <span className="sl-error" title="Publishing Failed"><AlertTriangle size={13} aria-hidden="true" /><span className="sl-sr">Publishing Failed</span></span>
                            )}
                            <span className="draft-card-channels">
                              {activeChannels.length > 0 && (
                                <span className="draft-card-dots">
                                  {activeChannels.slice(0, 8).map((ch) => (
                                    <span key={ch} title={channelCatalog.find((c) => c.id === ch)?.name ?? ch}><ChannelLogo id={ch} size={13} monochrome /><span className="sl-sr">{channelCatalog.find((c) => c.id === ch)?.name ?? ch}</span></span>
                                  ))}
                                  {activeChannels.length > 8 && <span>+{activeChannels.length - 8}</span>}
                                </span>
                              )}
                            </span>
                            {libraryView !== 'drafts' && (
                              <span className="sl-date">
                                {(() => {
                                  const pubs = publicationsByDraft.get(d.id) ?? [];
                                  const pub = libraryView === 'queue' ? pubs.find((v) => v.status === 'scheduled') : pubs.find((v) => v.status === 'sent');
                                  const time = libraryView === 'queue' ? pub?.due : pub?.updated;
                                  return time ? formatLimaStamp(time) : '';
                                })()}
                              </span>
                            )}
                            {d.status && d.status !== 'draft' && (
                              <span className="draft-card-status" data-status={statusMeta.tone}>{statusMeta.label}</span>
                            )}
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
              {brandedDrafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title || 'Untitled'}
                </option>
              ))}
            </select>
            <Link href="/connectors">Channels</Link>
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
          <div className="composer-shell uc-shell" data-view={view} ref={setComposerShell}>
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
                  <output className={overLimit === 0 ? 'sr-only' : undefined} data-thread-preflight-pill="true" data-over-limit={overLimit > 0}>
                    {posts.length} {posts.length === 1 ? 'post' : 'posts'} ·{' '}
                    {overLimit ? `${overLimit} over limit` : 'All within limit'}
                  </output>
                  <div className="segmented uc-mobile-view">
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
              {headerChannels ? createPortal(
                <ComposerChannels
                  draftId={record?.id || null}
                  value={selectedDestinations}
                  disabled={loading || saving || role === 'approver'}
                  onChange={changeDestinations}
                  activeChannel={activeTab}
                  primaryChannel={primaryChannel}
                  onActivate={selectCopyTab}
                  isCustom={channelIsCustom}
                  errors={channelErrorMessages}
                />,
                headerChannels,
              ) : null}
              <div className="uc-brand-slot" hidden>
                <DraftBrandBar draftId={record?.id || null} channels={selectedDestinations.map((d) => d.channel)} pendingBrand={newDraftBrand} onPendingBrand={setPendingBrand} disabled={saving || loading || role === 'approver'} />
              </div>
              <div className="composer-panes" id="composer-copy-panel">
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
                  {syncRow}
                  {syncHints}
                  {activeTab && (
                    <ComposerChannelSettings
                      destination={selectedDestinations.find((d) => d.channel === channel) ?? { channel, format: formatsFor(channel)[0].id }}
                      draftId={record?.id || null}
                      defaultConnectors={connectorCatalog}
                      disabled={loading || saving || role === 'approver'}
                      onFormat={(format) => changeDestinations(selectedDestinations.some((d) => d.channel === channel)
                        ? selectedDestinations.map((d) => d.channel === channel ? { ...d, format } : d)
                        : [...selectedDestinations, { channel, format }])}
                      onRemove={() => {
                        changeDestinations(selectedDestinations.filter((d) => d.channel !== channel));
                        setCopyTab(null);
                      }}
                    />
                  )}
                  <label
                    htmlFor={supportsThread ? 'post-0' : 'copy'}
                    className="sr-only"
                  >
                    {editingOriginal ? 'Original copy' + (activeTab ? ' for ' + channelName : '') : 'Copy for ' + channelName + (isPostizCopy ? ' · Postiz' : '') + (mirror ? ', synced with ' + primaryLabel + ' (read-only)' : '')}
                  </label>
                  {supportsThread ? (
                    <div
                      className="thread-editor"
                      aria-label={`Posts for ${channelName}`}
                      data-synced-mirror={mirror ? 'true' : undefined}
                    >
                      {cloneId ? (
                        // #187: the editor IS the post: each post renders as the channel clone
                        // with its textarea exactly where the platform shows the text.
                        <CloneFrame channel={cloneId} attrs={{ 'data-editor-clone': cloneId }}>
                          {posts.map((post, index) => (
                            <ClonePost
                              key={index}
                              channel={cloneId}
                              identity={cloneIdentityValue}
                              index={index}
                              count={posts.length}
                              media={cloneMediaOfPost(index)}
                              mediaAttrs={{ 'data-post-inline-media': 'true', 'data-post-media-for': String(index) }}
                              afterMedia={cloneLinkCard(cloneId, post, cloneMediaOfPost(index).length > 0)}
                              attrs={{ className: 'ccl-editor-post', 'data-thread-post': String(index), ...postDragProps(index) }}
                              body={
                                <CloneEditor
                                  channel={cloneId}
                                  value={post}
                                  prefix={cloneId === 'Instagram' ? cloneIdentityValue.handle : undefined}
                                  textarea={postTextarea(index)}
                                />
                              }
                              footer={postMeta(index, post, postHeading(index, post, false))}
                            />
                          ))}
                        </CloneFrame>
                      ) : posts.map((post, index) => (
                        <div className="thread-post" key={index} data-thread-post={index} {...postDragProps(index)}>
                          <span className="thread-node" aria-hidden="true">{postBrandInitials}</span>
                          {postHeading(index, post, true)}
                          <textarea
                            {...postTextarea(index)}
                            value={post}
                            ref={(field) => {
                              if (!field || CSS.supports('field-sizing', 'content')) return;
                              field.style.height = 'auto';
                              field.style.height = `${field.scrollHeight}px`;
                            }}
                          />
                          <PostMedia items={mediaOfPost(index)} />
                          {postMeta(index, post)}
                        </div>
                      ))}
                      <button
                        type="button"
                        className="add-thread-post"
                        disabled={locked}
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
                  ) : cloneId ? (
                    <CloneFrame channel={cloneId} attrs={{ 'data-editor-clone': cloneId, 'data-single-copy': channel, 'data-synced-mirror': mirror ? 'true' : undefined }}>
                      <ClonePost
                        channel={cloneId}
                        identity={cloneIdentityValue}
                        media={cloneMediaOfPost(0)}
                        mediaAttrs={{ 'data-post-inline-media': 'true', 'data-post-media-for': '0' }}
                        afterMedia={cloneLinkCard(cloneId, copy, cloneMediaOfPost(0).length > 0)}
                        attrs={{ className: 'ccl-editor-post single-copy-post' }}
                        body={
                          <CloneEditor
                            channel={cloneId}
                            value={copy}
                            prefix={cloneId === 'Instagram' ? cloneIdentityValue.handle : undefined}
                            textarea={singleCopyTextarea}
                          />
                        }
                        footer={singleCopyMeta}
                      />
                    </CloneFrame>
                  ) : (
                    <div className="thread-post single-copy-post" data-single-copy={channel} data-synced-mirror={mirror ? 'true' : undefined}>
                      <span className="thread-node" aria-hidden="true">{postBrandInitials}</span>
                      <div className="thread-post-heading">
                        <div className="thread-post-title">
                          <div className="thread-post-brand-header">
                            <span className="thread-post-brand-name">{cloneIdentityValue.name}</span>
                            <span className="thread-post-brand-handle">@{cloneIdentityValue.handle}</span>
                          </div>
                        </div>
                      </div>
                      <textarea {...singleCopyTextarea} value={copy} />
                      <PostMedia items={mediaOfPost(0)} />
                      {singleCopyMeta}
                    </div>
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
                    onAttach={(id, attached, file) => {
                      const target = file ? postFileTargets.current.get(file) : undefined;
                      if (target !== undefined) {
                        postFileTargets.current.delete(file!);
                        setPostMediaMap((map) => ({ ...map, [id]: target }));
                      }
                      if (attached?.previewUrl) {
                        const existing = localMediaUrlsRef.current[id];
                        if (existing && existing !== attached.previewUrl) {
                          URL.revokeObjectURL(existing);
                        }
                        localMediaUrlsRef.current[id] = attached.previewUrl;
                      }
                      if (attached) {
                        setPreviewMedia((previous) => [
                          ...previous.filter((item) => item.id !== id),
                          attached,
                        ]);
                      }
                      setMediaIds((ids) =>
                        ids.includes(id) ? ids : [...ids, id],
                      );
                    }}
                    onRemove={(id) => {
                      const localUrl = localMediaUrlsRef.current[id];
                      if (localUrl) {
                        URL.revokeObjectURL(localUrl);
                        delete localMediaUrlsRef.current[id];
                      }
                      setPreviewMedia((previous) =>
                        previous.filter((item) => item.id !== id),
                      );
                      setMediaIds((ids) => ids.filter((value) => value !== id));
                      setPostMediaMap((map) => {
                        const next = { ...map };
                        delete next[id];
                        return next;
                      });
                      setVariantGroups(previous => {
                        const next = { ...previous };
                        delete next[id];
                        return next;
                      });
                    }}
                  />
                  <FanOutPanel
                    title={title}
                    body={base}
                    contentType={contentType}
                    onAccept={(channelId, variant) => {
                      setVersions((prev) => ({ ...prev, [channelId]: variant }));
                      addSuggestedChannel(channelId);
                    }}
                  />

                  {(selectedDestinations.length > 0 || !editingOriginal) && <>
                <DerivedFields
                    destinations={editingOriginal ? selectedDestinations : selectedDestinations.filter((d) => d.channel === channel)}
                    settings={channelSettings}
                    disabled={loading || saving || role === 'approver'}
                    onChange={(key, value) => setChannelSettings((prev) => ({ ...prev, [key]: value }))}
                  />
                  </>}
                  <details className="uc-secondary">
                    <summary>Checks and settings</summary>
                  <DraftLimitChecks
                    destinations={parseDestinations(channelSettings.destinations)}
                    title={title}
                    bodyFor={(destinationChannel) => limitCheckChannelCopy(versions, base, destinationChannel, postizCopy && Object.hasOwn(postizFields, destinationChannel))}
                    settings={channelSettings}
                    hasMedia={mediaIds.length > 0}
                    mediaIds={mediaIds}
                  />
                  {(editingOriginal ? inferFamilies(selectedDestinations) : selectedDestinations.filter((d) => d.channel === channel).map(familyForDestination))
                    .filter((family) => selectedDestinations.length > 0 || family !== 'social')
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

                  </details>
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
                  </div>
                </div>
              <div className="preview-area uc-preview">
                <div className="uc-preview-head">
                  <span>Preview</span>
                  {previewChoices.length > 0 && (
                    <label className="op-pv-all-channels">
                      <span className="sr-only">Preview account</span>
                      <select
                        aria-label="Preview account"
                        data-preview-account-select="true"
                        value={previewChoice?.key ?? ''}
                        onChange={(event) => {
                          const next = previewChoices.find((account) => account.key === event.target.value);
                          if (!next) return;
                          window.localStorage.setItem(PREVIEW_ACCOUNT_STORAGE_KEY, next.key);
                          window.dispatchEvent(new Event('open-publisher:preview-account'));
                          selectCopyTab(next.channel);
                        }}
                      >
                        {previewChoices.map((account) => (
                          <option key={account.key} value={account.key}>
                            {(channelCatalog.find((item) => item.id === account.channel)?.name ?? account.channel) + ' · ' + previewAccountLabel(account)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button type="button" title="Close preview" aria-label="Close preview" onClick={() => setView('write')}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
                {[previewChoice?.channel ?? channel].map((previewChannel) => {
                  const postiz = postizCopy && Object.hasOwn(postizFields, previewChannel);
                  const body = channelCopy(versions, base, previewChannel, !editingOriginal && postiz);
                  return (
                    <div className="uc-preview-item" key={previewChannel}>
                      <ChannelPreviewCard
                        channelId={previewChannel}
                        brandDraftId={record?.id ?? 'unsaved-composer-draft'}
                        accountLabel={previewChoice?.brandName}
                        accountHandle={previewChoice?.brandHandle}
                        keepConnectorRoute={Boolean(previewChoice) || (!editingOriginal && postiz)}
                        instanceRoute={previewChoice ? previewChoice.providerLabel + ' · ' + previewChoice.handle : previewInstanceRoute(previewChannel)}
                        connectorId={
                          !editingOriginal && postiz
                            ? 'postiz'
                            : defaultConnectorFromCatalog(connectorCatalog, previewChannel, defaultFormat(previewChannel, channelSettings.destinations))
                        }
                        title={title}
                        body={body}
                        settings={channelSettings}
                        media={
                          mediaIds.length
                            ? previewMedia
                                .filter((m) => mediaIds.includes(m.id))
                                .map((m) => ({
                                  ...m,
                                  variantGroup: variantGroups[m.id] ?? m.variantGroup,
                                }))
                            : []
                        }
                      />
                      {previewChannel === 'Quora' && (
                        <QuoraHandoff
                          title={title}
                          body={body}
                          getDraftId={async () => record && !dirty ? record.id : await save()}
                        />
                      )}
                      {previewChannel === 'Reddit' && !(!editingOriginal && postiz) && (
                        <RedditPreview
                          title={title}
                          body={body}
                          settings={channelSettings}
                          linked={!!notion}
                          signedIn={signedIn === true}
                          inherited={versions[previewChannel] === undefined}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
              {message && (
                <output className="composer-status" data-composer-status="true" aria-live="polite">
                  {message}
                </output>
              )}
            </section>
            <aside className="inspector">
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
                onInsertOriginal={editingOriginal ? (content) => setBase((prev) => prev.trim() ? prev.trimEnd() + '\n\n' + content : content) : undefined}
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
      {mode === 'write' && signedIn && (
        <ComposerAssistant
          draftId={record?.id ?? null}
          title={title}
          activeChannel={editingOriginal ? null : channel}
          activeText={copy}
          onApplyOriginal={(text) => setBase(text)}
          key={draftSessionKey}
          original={base}
          channels={selectedDestinations
            .filter((d, i, all) => all.findIndex((other) => other.channel === d.channel) === i)
            .map((d) => ({ id: d.channel, format: d.format, current: channelCopy(versions, base, d.channel, postizCopy && Object.hasOwn(postizFields, d.channel)) }))}
          family={contentType}
          brand={library.brands.find((item) => item.id === (record ? library.assignments[record.id] : newDraftBrand))?.name}
          disabled={loading || role === 'approver'}
          onAddChannels={(ids) => {
            const added = ids
              .filter((id) => channelCatalog.some((c) => c.id === id) && !selectedDestinations.some((d) => d.channel === id))
              .map((id) => ({ channel: id, format: formatsFor(id)[0].id }));
            if (added.length) changeDestinations([...selectedDestinations, ...added]);
          }}
          onApply={(next) => {
            const mapped = Object.fromEntries(Object.entries(next).map(([id, text]) => [
              postizCopy && Object.hasOwn(postizFields, id) ? postizVersionKey(id) : id,
              text,
            ]));
            setVersions((prev) => ({ ...prev, ...mapped }));
          }}
        />
      )}
      </section>
    </div>
  );
}
