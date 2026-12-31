'use client';
import { PublishAction } from './publications';
import { formatsFor, parseDestinations, serializeDestinations } from '../lib/destination-formats';
import { useTranslations } from '../lib/i18n';
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { brandConnector, draftBatchSelection } from '../lib/destination-route';
import { defaultConnectorFromCatalog, defaultFormat } from '../lib/default-provider-route';
import { getLatestBrandContext, getServerBrandContext, subscribeBrandContext } from './draft-brand-bar';
import Link from 'next/link';
import type { PublicationSetSnapshot } from './publication-set-picker';
import {
  Bookmark,
  BookmarkPlus,
  CalendarCheck,
  Check,
  Clock3,
  FileText,
  Link2,
  MessageSquarePlus,
  Play,
  Plus,
  Trash2,
  Wand2,
  Workflow,
} from 'lucide-react';
import {
  findNextFreeLimaSlot,
  suggestNextBestSlotLima,
} from '../lib/best-time-slots';
import {
  DEFAULT_SCHEDULING_WINDOWS,
  type SchedulingWindow,
} from '../lib/evergreen-windows';
import { validateChannelCaption } from '../lib/caption-validator';
import {
  FIRST_COMMENT_LIMITS,
  firstCommentSettingKey,
  resolveFirstComment,
  supportsFirstComment,
  type FirstCommentChannel,
} from '../lib/channel-settings';
import {
  adaptCopyForChannel,
  type CopyAdaptationResult,
} from '../lib/copy-adapter';
import { applyUtmToText, slugifyUtm } from '../lib/utm-builder';
import {
  mediaProfile,
  selectMediaVariantsForChannel,
  type MediaItem,
} from '../lib/media-preflight';
import { channelCopy, postizVersionKey } from '../lib/postiz-versions';
import {
  computeStaggeredSchedule,
  getLimaParts,
  LIMA_TIMEZONE_LABEL,
  limaInputFromIso,
  limaLocalInputToUtcIso,
  type StaggerMode,
} from '../lib/schedule-stagger';
import { sortChannelIdsByPopularity } from '../lib/channel-order';
import {
  channel as displayName,
  Badge,
  Caption,
  MediaStatus,
  ItemRow,
  Preview,
  provider,
  request,
  routes,
  useList,
  mode,
  type Connector,
  type Run,
  type PayloadPreview,
} from './dispatch-ui';

type CampaignPreset = {
  id: string;
  name: string;
  description: string;
  channels: string[];
  preferredConnectors: Record<string, string>;
  staggerMode: StaggerMode;
  builtIn: boolean;
};

function presetLabel(preset: CampaignPreset) {
  if (preset.id === 'builtin-product-launch') return 'Product launch';
  if (preset.id === 'builtin-community-events') return 'Community and events';
  return preset.name;
}

type SnippetCategory = 'cta' | 'hashtags' | 'first_comment' | 'bio' | 'general';

type ContentSnippet = {
  id: string;
  name: string;
  category: SnippetCategory;
  content: string;
  channelScope: string | null;
  builtIn: boolean;
};

const SNIPPET_CATEGORY_LABELS: Record<SnippetCategory, string> = {
  cta: 'CTA',
  hashtags: 'Hashtags',
  first_comment: 'First comment',
  bio: 'Bio',
  general: 'General',
};

type AdaptationPreview = {
  channelId: string;
  versionKey: string;
  originalText: string;
  result: CopyAdaptationResult;
};

export type OrchestrationPanelHandle = {
  preview: () => void;
  publish: () => void;
  focusSchedule: () => void;
};

export type OrchestrationActionState = {
  canPreview: boolean;
  canPublish: boolean;
  scheduled: boolean;
  previewing: boolean;
  batch: boolean;
};

type Props = {
  record: { id: string; revision: number } | null;
  disabled: boolean;
  canEdit?: boolean;
  channel: string;
  title: string;
  body: string;
  versions: Record<string, string>;
  settings: Record<string, string>;
  mediaIds: string[];
  groups: Record<string, string>;
  postiz: boolean;
  publicationSet: PublicationSetSnapshot | null;
  onSetting: (key: string, s: string) => void;
  onInsertOriginal?: (content: string) => void;
  onApplyAdaptedCopy?: (
    nextVersions: Record<string, string>,
    nextSettings?: Record<string, string>,
  ) => void;
  actionRef?: RefObject<OrchestrationPanelHandle | null>;
  onPreviewed?: () => void;
  onActionStateChange?: (state: OrchestrationActionState) => void;
};

const STAGGER_LABELS: Record<StaggerMode, string> = {
  same: 'Same time',
  stagger_15m: 'Every 15 min',
  stagger_30m: 'Every 30 min',
  stagger_60m: 'Every 60 min',
  lima_windows: 'Lima time slots',
};

export function OrchestrationPanel({
  record,
  disabled,
  canEdit = true,
  channel,
  title,
  body,
  versions,
  settings,
  mediaIds,
  groups,
  postiz,
  publicationSet,
  onSetting,
  onApplyAdaptedCopy,
  onInsertOriginal,
  actionRef,
  onActionStateChange,
  onPreviewed,
}: Props) {
  const t = useTranslations();
  const catalog = useList<Connector>('connectors');
  const storedBrand = useSyncExternalStore(subscribeBrandContext, getLatestBrandContext, getServerBrandContext);
  const brand = storedBrand && (record ? storedBrand.draftId === record.id : storedBrand.draftId === null) ? storedBrand : null;
  const scheduleInputRef = useRef<HTMLInputElement | null>(null);
  const publishRef = useRef<HTMLButtonElement | null>(null);
  const previewFnRef = useRef<() => void>(() => {});
  const onActionStateChangeRef = useRef(onActionStateChange);
  useEffect(() => {
    onActionStateChangeRef.current = onActionStateChange;
  }, [onActionStateChange]);
  const [initializedBatch, setInitializedBatch] = useState<string | null>(null);
  const [legacyBatch, toggle] = useState(false),
    [selected, select] = useState<string[]>([channel]),
    [labels, setLabels] = useState<Record<string, string>>({}),
    [overrides, choose] = useState<Record<string, string>>({}),
    [blockDuplicates, setBlockDuplicates] = useState(false),
    [autoFallback, setAutoFallback] = useState(false),
    [schedule, date] = useState(''),
    [bestSlotNotice, setBestSlotNotice] = useState(''),
    [nextFreeSlotChip, setNextFreeSlotChip] = useState(''),
    [findingFreeSlot, setFindingFreeSlot] = useState(false),
    [staggerMode, setStaggerMode] = useState<StaggerMode>('same'),
    [presets, setPresets] = useState<CampaignPreset[]>([]),
    [presetsError, setPresetsError] = useState(''),
    [selectedPresetId, setSelectedPresetId] = useState(''),
    [showSavePreset, setShowSavePreset] = useState(false),
    [presetName, setPresetName] = useState(''),
    [presetDescription, setPresetDescription] = useState(''),
    [presetBusy, setPresetBusy] = useState(false),
    [presetNotice, setPresetNotice] = useState(''),
    [adaptations, setAdaptations] = useState<AdaptationPreview[] | null>(null),
    [adaptNotice, setAdaptNotice] = useState(''),
    [snippets, setSnippets] = useState<ContentSnippet[]>([]),
    [snippetsError, setSnippetsError] = useState(''),
    [selectedSnippetId, setSelectedSnippetId] = useState(''),
    [showCreateSnippet, setShowCreateSnippet] = useState(false),
    [snippetName, setSnippetName] = useState(''),
    [snippetCategory, setSnippetCategory] = useState<SnippetCategory>('cta'),
    [snippetContent, setSnippetContent] = useState(''),
    [snippetBusy, setSnippetBusy] = useState(false),
    [snippetNotice, setSnippetNotice] = useState(''),
    [utmCampaign, setUtmCampaign] = useState(''),
    [utmNotice, setUtmNotice] = useState(''),
    [utmError, setUtmError] = useState(''),
    [mediaState, setMediaState] = useState<{
      key: string;
      items: MediaItem[];
      failed: boolean;
    }>({ key: '', items: [], failed: false }),
    [errorState, setErrorState] = useState<{ revision?: number; text: string }>({
      text: '',
    }),
    [busy, lock] = useState(false),
    [resultState, setResultState] = useState<{
      revision?: number;
      value: PayloadPreview | null;
    }>({ value: null });
  const error = errorState.revision === record?.revision ? errorState.text : '';
  const result =
    resultState.revision === record?.revision ? resultState.value : null;
  const set = (value: PayloadPreview | null) =>
    setResultState({ revision: record?.revision, value });
  const fail = (text: string) =>
    setErrorState({ revision: record?.revision, text });
  const mediaKey = `${record?.revision ?? 'none'}:${mediaIds.join(',')}`;
  const media =
    mediaIds.length === 0
      ? []
      : mediaState.key === mediaKey
        ? mediaState.items
        : [];
  const mediaError =
    mediaIds.length > 0 && mediaState.key === mediaKey && mediaState.failed;
  const eligible = (id: string) =>
    routes(catalog.data, id).filter(
      (c) =>
        !publicationSet ||
        publicationSet.accounts.some(
          (a) =>
            (a.provider === 'reddit' ? 'composio_reddit' : a.provider) ===
              c.id &&
            (c.id !== 'typefully' ||
              a.accountId.split(':')[1] === id.toLowerCase()),
        ),
    );
  const destinations = sortChannelIdsByPopularity(
    [...new Set(catalog.data.flatMap((c) => c.channels))].filter((id) => eligible(id).length),
    displayName,
  );
  const custom = destinations.filter(
    (id) => versions[id]?.trim() || versions['postiz_' + id]?.trim(),
  );
  const unified = settings.destinations !== undefined;
  const batch = unified || legacyBatch;
  const unifiedRequested = parseDestinations(settings.destinations).map((d) => d.channel);
  const channels = unified
    ? draftBatchSelection(unifiedRequested, destinations, brand, Boolean(publicationSet)).selected
    : batch
      ? selected.filter((id) => destinations.includes(id))
      : [channel];
  const connectorFor = (id: string) => {
    const options = eligible(id);
    return (
      options.find((c) => c.id === overrides[id])?.id ??
      (id === channel && postiz && options.some((c) => c.id === 'postiz')
        ? 'postiz'
        : (!publicationSet ? options.find((c) => c.id === brandConnector(id, brand))?.id : undefined)) ??
      (!publicationSet ? defaultConnectorFromCatalog(options, id, defaultFormat(id, settings.destinations)) : undefined) ??
      options[0]?.id
    );
  };
  const requestedDestinations = parseDestinations(settings.destinations).map((d) => d.channel);
  const draftBatch = draftBatchSelection(requestedDestinations, destinations, brand, Boolean(publicationSet));
  const draftBatchKey = JSON.stringify([settings.destinations ?? '', brand?.brand ?? null, publicationSet?.id ?? null]);
  const activePreset =
    presets.find((preset) => preset.id === selectedPresetId) ?? null;

  function change(ids: string[]) {
    select(ids);
    set(null);
    fail('');
    setAdaptations(null);
    setAdaptNotice('');
  }
  function fromSet() {
    const ids = destinations.filter(
      (id) =>
        custom.includes(id) ||
        eligible(id).some(
          (c) => c.channels.length === 1 || c.id === 'typefully',
        ),
    );
    choose({});
    setSelectedPresetId('');
    change(ids.length ? ids : destinations.filter((id) => id === channel));
  }

  async function refreshPresets() {
    try {
      const data = await request<{ items: CampaignPreset[] }>('presets');
      setPresets(Array.isArray(data.items) ? data.items : []);
      setPresetsError('');
    } catch (e) {
      setPresetsError((e as Error).message);
    }
  }

  async function refreshSnippets() {
    try {
      const data = await request<{ items: ContentSnippet[] }>('snippets');
      setSnippets(Array.isArray(data.items) ? data.items : []);
      setSnippetsError('');
    } catch (e) {
      setSnippetsError((e as Error).message);
    }
  }

  useEffect(() => {
    let active = true;
    request<{ items: CampaignPreset[] }>('presets')
      .then((data) => {
        if (!active) return;
        setPresets(Array.isArray(data.items) ? data.items : []);
        setPresetsError('');
      })
      .catch((e) => {
        if (active) setPresetsError((e as Error).message);
      });
    request<{ items: ContentSnippet[] }>('snippets')
      .then((data) => {
        if (!active) return;
        setSnippets(Array.isArray(data.items) ? data.items : []);
        setSnippetsError('');
      })
      .catch((e) => {
        if (active) setSnippetsError((e as Error).message);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mediaIds.length) return;
    let active = true;
    Promise.all(
      mediaIds.map(async (id) => {
        const data = await request<{
          declaredType: string;
          size: number;
          variantGroup?: string;
        }>('media/' + id);
        return {
          id,
          bytes: data.size,
          mime: data.declaredType,
          variantGroup: data.variantGroup,
        };
      }),
    )
      .then((items) => {
        if (active) setMediaState({ key: mediaKey, items, failed: false });
      })
      .catch(() => {
        if (active) setMediaState({ key: mediaKey, items: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, [mediaIds, mediaKey]);

  function applyPreset(presetId: string) {
    setSelectedPresetId(presetId);
    setPresetNotice('');
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    const validChannels = preset.channels.filter((id) =>
      destinations.includes(id),
    );
    const nextChannels = validChannels.length ? validChannels : preset.channels;
    const nextOverrides: Record<string, string> = {};
    for (const [channelId, connectorId] of Object.entries(
      preset.preferredConnectors,
    )) {
      if (nextChannels.includes(channelId)) {
        nextOverrides[channelId] = connectorId;
      }
    }
    select(nextChannels);
    if (unified) {
      const current = parseDestinations(settings.destinations);
      onSetting('destinations', serializeDestinations(nextChannels.map((id) =>
        current.find((d) => d.channel === id) ?? { channel: id, format: formatsFor(id)[0].id })));
    }
    choose(nextOverrides);
    setStaggerMode(preset.staggerMode);
    set(null);
    fail('');
    setAdaptations(null);
    setAdaptNotice('');
    setPresetNotice(
      `Preset "${presetLabel(preset)}" applied (${nextChannels.length} channels · ${STAGGER_LABELS[preset.staggerMode]}).`,
    );
  }

  async function saveCurrentPreset() {
    if (presetBusy || !canEdit) return;
    const trimmedName = presetName.trim();
    if (!trimmedName) {
      setPresetsError('Enter a name for this preset.');
      return;
    }
    if (!channels.length) {
      setPresetsError('Select at least one channel before saving.');
      return;
    }
    setPresetBusy(true);
    setPresetsError('');
    setPresetNotice('');
    try {
      const preferredConnectors = Object.fromEntries(
        channels
          .filter((id) => overrides[id])
          .map((id) => [id, overrides[id]]),
      );
      const created = await request<CampaignPreset>('presets', 'POST', {
        name: trimmedName,
        description: presetDescription.trim() || undefined,
        channels,
        preferredConnectors,
        staggerMode,
      });
      await refreshPresets();
      setSelectedPresetId(created.id);
      setShowSavePreset(false);
      setPresetName('');
      setPresetDescription('');
      setPresetNotice(`Preset "${created.name}" saved to this workspace.`);
    } catch (e) {
      setPresetsError((e as Error).message);
    } finally {
      setPresetBusy(false);
    }
  }

  async function removeSelectedPreset() {
    if (!activePreset || activePreset.builtIn || presetBusy || !canEdit) return;
    setPresetBusy(true);
    setPresetsError('');
    setPresetNotice('');
    try {
      await request('presets/' + encodeURIComponent(activePreset.id), 'DELETE');
      setSelectedPresetId('');
      await refreshPresets();
      setPresetNotice(`Preset "${activePreset.name}" deleted.`);
    } catch (e) {
      setPresetsError((e as Error).message);
    } finally {
      setPresetBusy(false);
    }
  }

  function runCopyAdapter() {
    const targets = channels.length ? channels : [channel];
    const items: AdaptationPreview[] = targets.map((id) => {
      const usePostizKey = id === channel && postiz;
      const versionKey = usePostizKey ? postizVersionKey(id) : id;
      const originalText = channelCopy(versions, body, id, usePostizKey);
      return {
        channelId: id,
        versionKey,
        originalText,
        result: adaptCopyForChannel({
          title,
          body: originalText,
          channelId: id,
        }),
      };
    });
    setAdaptations(items);
    setAdaptNotice('');
  }

  function applyAdaptations() {
    if (!adaptations?.length || !onApplyAdaptedCopy) return;
    const nextVersions: Record<string, string> = {};
    const nextSettings: Record<string, string> = {};
    for (const item of adaptations) {
      nextVersions[item.versionKey] = item.result.adaptedText;
      if (item.channelId === 'Devto' && item.result.suggestedTags?.length) {
        nextSettings.devto_tags = item.result.suggestedTags.join(', ');
      }
    }
    onApplyAdaptedCopy(nextVersions, nextSettings);
    setAdaptNotice(
      'Copy updated. Save the draft to keep your changes.',
    );
  }

  const activeSnippet =
    snippets.find((snippet) => snippet.id === selectedSnippetId) ?? null;
  const builtInSnippets = snippets.filter((snippet) => snippet.builtIn);
  const customSnippets = snippets.filter((snippet) => !snippet.builtIn);
  const firstCommentChannels = channels.filter(supportsFirstComment);
  const activeFirstCommentValue = firstCommentChannels.length
    ? resolveFirstComment(settings, firstCommentChannels[0])
    : '';
  const tightestFirstCommentChannel = firstCommentChannels.reduce<
    FirstCommentChannel | null
  >((tightest, id) => {
    if (!tightest) return id;
    return FIRST_COMMENT_LIMITS[id] < FIRST_COMMENT_LIMITS[tightest]
      ? id
      : tightest;
  }, null);
  const tightestFirstCommentLimit = tightestFirstCommentChannel
    ? FIRST_COMMENT_LIMITS[tightestFirstCommentChannel]
    : null;
  const normalizedUtmCampaign = slugifyUtm(utmCampaign);

  function updateFirstCommentForActiveChannels(value: string) {
    if (!firstCommentChannels.length) return;
    const patch: Record<string, string> = {};
    for (const id of firstCommentChannels) {
      patch[firstCommentSettingKey(id)] = value;
    }
    if (!value && settings.first_comment) {
      patch.first_comment = '';
    }
    if (onApplyAdaptedCopy) {
      onApplyAdaptedCopy({}, patch);
    } else {
      for (const [k, v] of Object.entries(patch)) {
        onSetting(k, v);
      }
    }
  }

  function appendSelectedSnippetToCopy() {
    if (!activeSnippet || !onApplyAdaptedCopy || !canEdit) return;
    if (onInsertOriginal) {
      onInsertOriginal(activeSnippet.content);
      setSnippetNotice('Snippet "' + activeSnippet.name + '" inserted into original copy.');
      setSnippetsError('');
      return;
    }
    const targets = channels.length ? channels : [channel];
    const nextVersions: Record<string, string> = {};
    for (const id of targets) {
      const usePostizKey = id === channel && postiz;
      const versionKey = usePostizKey ? postizVersionKey(id) : id;
      const currentText = channelCopy(versions, body, id, usePostizKey);
      nextVersions[versionKey] = currentText.trim()
        ? `${currentText.trimEnd()}\n\n${activeSnippet.content}`
        : activeSnippet.content;
    }
    onApplyAdaptedCopy(nextVersions);
    setSnippetNotice(
      `Snippet "${activeSnippet.name}" inserted. Channels updated: ${targets.length}.`,
    );
    setSnippetsError('');
  }

  function applySelectedSnippetAsFirstComment() {
    if (!activeSnippet || !firstCommentChannels.length || !canEdit) return;
    updateFirstCommentForActiveChannels(activeSnippet.content);
    setSnippetNotice(
      `Snippet "${activeSnippet.name}" set as the first comment. Channels updated: ${firstCommentChannels.length}.`,
    );
    setSnippetsError('');
  }

  async function saveNewSnippet() {
    if (snippetBusy || !canEdit) return;
    const trimmedName = snippetName.trim();
    const trimmedContent = snippetContent.trim();
    if (!trimmedName || !trimmedContent) {
      setSnippetsError('Enter a snippet name and text.');
      return;
    }
    setSnippetBusy(true);
    setSnippetsError('');
    setSnippetNotice('');
    try {
      const created = await request<ContentSnippet>('snippets', 'POST', {
        name: trimmedName,
        category: snippetCategory,
        content: trimmedContent,
      });
      await refreshSnippets();
      setSelectedSnippetId(created.id);
      setShowCreateSnippet(false);
      setSnippetName('');
      setSnippetContent('');
      setSnippetNotice(`Snippet "${created.name}" saved to this workspace.`);
    } catch (e) {
      setSnippetsError((e as Error).message);
    } finally {
      setSnippetBusy(false);
    }
  }

  async function removeSelectedSnippet() {
    if (!activeSnippet || activeSnippet.builtIn || snippetBusy || !canEdit)
      return;
    setSnippetBusy(true);
    setSnippetsError('');
    setSnippetNotice('');
    try {
      await request(
        'snippets/' + encodeURIComponent(activeSnippet.id),
        'DELETE',
      );
      setSelectedSnippetId('');
      await refreshSnippets();
      setSnippetNotice(`Snippet "${activeSnippet.name}" deleted.`);
    } catch (e) {
      setSnippetsError((e as Error).message);
    } finally {
      setSnippetBusy(false);
    }
  }

  function applyUtmToActiveChannels() {
    if (!onApplyAdaptedCopy || !canEdit) return;
    if (!normalizedUtmCampaign) {
      setUtmError('Enter a UTM campaign name or slug.');
      setUtmNotice('');
      return;
    }
    const targets = channels.length ? channels : [channel];
    const nextVersions: Record<string, string> = {};
    const nextSettings: Record<string, string> = {};
    let totalUpdatedUrls = 0;
    const touchedChannels = new Set<string>();

    for (const id of targets) {
      const usePostizKey = id === channel && postiz;
      const versionKey = usePostizKey ? postizVersionKey(id) : id;
      const currentText = channelCopy(versions, body, id, usePostizKey);
      const res = applyUtmToText(currentText, {
        channelId: id,
        campaign: normalizedUtmCampaign,
      });
      if (res.updatedUrls > 0) {
        nextVersions[versionKey] = res.text;
        totalUpdatedUrls += res.updatedUrls;
        touchedChannels.add(id);
      }
      const fc = resolveFirstComment(settings, id);
      if (fc) {
        const fcRes = applyUtmToText(fc, {
          channelId: id,
          campaign: normalizedUtmCampaign,
        });
        if (fcRes.updatedUrls > 0) {
          nextSettings[firstCommentSettingKey(id)] = fcRes.text;
          totalUpdatedUrls += fcRes.updatedUrls;
          touchedChannels.add(id);
        }
      }
    }

    setUtmError('');
    if (!totalUpdatedUrls) {
      setUtmNotice(
        'No HTTPS links to tag on the active channels.',
      );
      return;
    }
    onApplyAdaptedCopy(nextVersions, nextSettings);
    setUtmNotice(
      `Links tagged: ${totalUpdatedUrls} · Channels: ${touchedChannels.size} · utm_campaign=${normalizedUtmCampaign}.`,
    );
  }

  async function applyNextFreeLimaSlot() {
    if (busy || findingFreeSlot) return;
    setFindingFreeSlot(true);
    fail('');
    set(null);
    const targetChannel = channels[0] ?? channel;
    try {
      const [windowsResult, queueResult] = await Promise.allSettled([
        request<{ items?: SchedulingWindow[] }>('scheduling-windows'),
        request<{ items?: Run[] }>('queue'),
      ]);
      const windows =
        windowsResult.status === 'fulfilled' &&
        Array.isArray(windowsResult.value.items) &&
        windowsResult.value.items.length > 0
          ? windowsResult.value.items
          : DEFAULT_SCHEDULING_WINDOWS;
      const runs =
        queueResult.status === 'fulfilled' &&
        Array.isArray(queueResult.value.items)
          ? queueResult.value.items
          : [];
      const occupiedTimestamps: string[] = [];
      const countsByDate: Record<string, number> = {};
      for (const run of runs) {
        if (run.status === 'canceled') continue;
        for (const item of run.items) {
          if (item.status === 'canceled') continue;
          if (item.channelId !== targetChannel) continue;
          const effectiveAt = item.scheduledAt ?? run.scheduledAt;
          if (!effectiveAt) continue;
          occupiedTimestamps.push(effectiveAt);
          const limaDay = getLimaParts(effectiveAt).dateKey;
          countsByDate[limaDay] = (countsByDate[limaDay] ?? 0) + 1;
        }
      }
      const nextSlot = findNextFreeLimaSlot(targetChannel, {
        windows,
        occupiedTimestamps,
        countsByDate,
      });
      date(limaInputFromIso(nextSlot.iso));
      setBestSlotNotice('');
      setNextFreeSlotChip(nextSlot.chipLabel);
    } finally {
      setFindingFreeSlot(false);
    }
  }

  async function previewPayload() {
    if (!record || disabled || busy) return;
    let scheduledIso: string | null = null;
    if (schedule) {
      try {
        scheduledIso = limaLocalInputToUtcIso(schedule);
      } catch {
        return fail('Choose a valid date and time in America/Lima.');
      }
      const nowMs = new Date().getTime();
      if (Date.parse(scheduledIso) <= nowMs) {
        return fail('Choose a future date or leave the date blank.');
      }
    }
    lock(true);
    fail('');
    set(null);
    try {
      set(
        await request<PayloadPreview>(
          'drafts/' + record.id + '/orchestrate',
          'POST',
          {
            channels,
            dedupPolicy: blockDuplicates ? 'block' : 'warn',
            autoFallback,
            publicationSetId: publicationSet?.id,
            accountLabels: Object.fromEntries(
              channels
                .filter(
                  (id) =>
                    !publicationSet &&
                    ['native_x', 'native_telegram'].includes(
                      connectorFor(id),
                    ) &&
                    labels[id]?.trim(),
                )
                .map((id) => [id, labels[id].trim()]),
            ),
            preferredConnectors: Object.fromEntries(
              channels.map((id) => [id, connectorFor(id)]),
            ),
            scheduledAt: scheduledIso,
            ...(batch && scheduledIso ? { staggerMode } : {}),
          },
        ),
      );
      onPreviewed?.();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }

  const builtInPresets = presets.filter((p) => p.builtIn);
  const customPresets = presets.filter((p) => !p.builtIn);
  const hasAnyCopy = Boolean(
    body.trim() ||
      title.trim() ||
      channels.some((id) => versions[id]?.trim() || versions['postiz_' + id]?.trim()),
  );
  const canPreview = Boolean(
    channels.length &&
      !channels.some((id) => !connectorFor(id)) &&
      record &&
      !disabled &&
      !busy &&
      !mediaError &&
      media.length === mediaIds.length,
  );

  useEffect(() => {
    previewFnRef.current = () => {
      void previewPayload();
    };
  });

  useEffect(() => {
    function reveal(node: HTMLElement | null) {
      for (let el = node?.parentElement; el; el = el.parentElement) {
        if (el instanceof HTMLDetailsElement) el.open = true;
      }
      node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (!actionRef) return;
    actionRef.current = {
      publish: () => {
        reveal(publishRef.current);
        publishRef.current?.click();
      },
      preview: () => {
        reveal(scheduleInputRef.current);
        previewFnRef.current();
      },
      focusSchedule: () => {
        const input = scheduleInputRef.current;
        if (!input) return;
        reveal(input);
        input.focus({ preventScroll: true });
      },
    };
    return () => {
      actionRef.current = null;
    };
  }, [actionRef]);

  const previewOptions = Boolean(autoFallback || blockDuplicates ||
    (batch && schedule && staggerMode !== 'same') || channels.some((id) =>
      ['native_x', 'native_telegram'].includes(connectorFor(id)) && labels[id]?.trim()));
  const canPublish = canPreview && !previewOptions && hasAnyCopy;
  useEffect(() => {
    onActionStateChangeRef.current?.({
      canPreview,
      canPublish,
      scheduled: Boolean(schedule),
      previewing: busy,
      batch,
    });
  }, [canPreview, canPublish, schedule, busy, batch]);

  return (
    <section className="op op-panel op-card op-form" data-publication-panel="true">
      <h2>
        <Workflow size={17} />
        {unified ? 'Publishing' : batch ? 'Batch publishing' : 'Channel publishing'}
      </h2>
      {catalog.error && <p role="alert">{catalog.error}</p>}
      {unified ? (
        <div className="uc-publish-targets" data-publish-targets="true">
          <strong>Publishing to</strong>
          <span>{unifiedRequested.length ? unifiedRequested.map(displayName).join(', ') : 'No channels selected'}</span>
          {unifiedRequested.some((id) => !destinations.includes(id)) && (
            <small>No connector available: {unifiedRequested.filter((id) => !destinations.includes(id)).map(displayName).join(', ')}</small>
          )}
        </div>
      ) : (
        <details className="uc-secondary">
          <summary>Other publishing targets</summary>
      <div className="op-row">
        {['Active channel', 'Multi-channel batch'].map((name, i) => (
          <button
            key={name}
            aria-pressed={batch === !!i}
            disabled={busy}
            onClick={() => {
              if (i && !batch && requestedDestinations.length && catalog.data.length && initializedBatch !== draftBatchKey) {
                select(draftBatch.selected);
                setInitializedBatch(draftBatchKey);
              }
              toggle(!!i);
              set(null);
              fail('');
              setAdaptations(null);
              setAdaptNotice('');
            }}
          >
            {name}
          </button>
        ))}
      </div>

        </details>
      )}
      {catalog.busy ? (
        'Checking routes…'
      ) : (
        <>
          {batch && (
            <>
              <details className="uc-secondary">
                <summary>Campaign presets</summary>
              <div className="op-presets-box" data-presets-panel="true">
                <div className="op-presets-head">
                  <label>
                    <span>
                      <Bookmark size={14} /> Campaign presets
                    </span>
                    <select
                      aria-label="Campaign presets"
                      disabled={busy || presetBusy}
                      value={selectedPresetId}
                      onChange={(e) => applyPreset(e.target.value)}
                    >
                      <option value="">Choose a preset…</option>
                      {builtInPresets.length > 0 && (
                        <optgroup label="Built-in presets">
                          {builtInPresets.map((preset) => (
                            <option key={preset.id} value={preset.id}>
                              {presetLabel(preset)} ({preset.channels.length})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {customPresets.length > 0 && (
                        <optgroup label="Saved presets">
                          {customPresets.map((preset) => (
                            <option key={preset.id} value={preset.id}>
                              {presetLabel(preset)} ({preset.channels.length})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </label>
                  <div className="op-row op-presets-actions">
                    <button
                      type="button"
                      disabled={!canEdit || !channels.length || busy || presetBusy}
                      onClick={() => {
                        setShowSavePreset((open) => !open);
                        setPresetsError('');
                      }}
                    >
                      <BookmarkPlus size={14} /> Save current preset
                    </button>
                    {activePreset && !activePreset.builtIn && canEdit && (
                      <button
                        type="button"
                        disabled={busy || presetBusy}
                        onClick={() => void removeSelectedPreset()}
                      >
                        <Trash2 size={14} /> Delete preset
                      </button>
                    )}
                  </div>
                </div>
                {activePreset?.description && (
                  <small>{activePreset.description}</small>
                )}
                {showSavePreset && (
                  <div className="op-preset-save-form">
                    <input
                      aria-label="Preset name"
                      placeholder="Preset name (e.g. Weekly launch)"
                      maxLength={120}
                      value={presetName}
                      disabled={presetBusy}
                      onChange={(e) => setPresetName(e.target.value)}
                    />
                    <input
                      aria-label="Preset description"
                      placeholder="Short description (optional)"
                      maxLength={300}
                      value={presetDescription}
                      disabled={presetBusy}
                      onChange={(e) => setPresetDescription(e.target.value)}
                    />
                    <div className="op-row">
                      <button
                        type="button"
                        className="op-primary"
                        disabled={presetBusy || !presetName.trim()}
                        onClick={() => void saveCurrentPreset()}
                      >
                        {presetBusy ? 'Saving…' : 'Confirm preset'}
                      </button>
                      <button
                        type="button"
                        disabled={presetBusy}
                        onClick={() => {
                          setShowSavePreset(false);
                          setPresetsError('');
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {presetNotice && <small className="op-ok">{presetNotice}</small>}
                {presetsError && <p role="alert">{presetsError}</p>}
              </div>
              </details>
              {!unified && <>
              <div className="op-actions">
                {requestedDestinations.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSelectedPresetId('');
                      setInitializedBatch(draftBatchKey);
                      change(draftBatch.selected);
                    }}
                  >
                    Use draft destinations
                  </button>
                )}
                <button
                  disabled={!custom.length || busy}
                  onClick={() => change(custom)}
                >
                  Channels with custom copy
                </button>
                <button disabled={!publicationSet || busy} onClick={fromSet}>
                  Use publication set
                </button>
                <small>
                  {publicationSet
                    ? 'Accounts from ' +
                      publicationSet.name +
                      '. Suggested channels have copy or a matching account.'
                    : 'Choose and save a set in the composer to use its accounts.'}
                </small>
              </div>
              <div className="op-choices">
                {destinations.map((id) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={channels.includes(id)}
                      onChange={(e) =>
                        change(
                          e.target.checked
                            ? [...channels, id]
                            : channels.filter((x) => x !== id),
                        )
                      }
                    />
                    {displayName(id)}
                  </label>
                ))}
              </div>
              {initializedBatch === draftBatchKey && draftBatch.omitted.length > 0 && (
                <small data-batch-omitted="true">
                  Not preselected because these destinations need manual handoff or are unavailable:{' '}
                  {draftBatch.omitted.map(displayName).join(', ')}.
                </small>
              )}
              </>}
              <strong>{channels.length} {channels.length === 1 ? 'channel' : 'channels'} selected</strong>
            </>
          )}
          <div className="op-adapter-box">
            <div className="op-row">
              <button
                type="button"
                disabled={busy || !channels.length || !hasAnyCopy}
                onClick={runCopyAdapter}
              >
                <Wand2 size={14} /> Adapt copy by channel
              </button>
              <small>
                Runs locally with consistent results and no external requests.
              </small>
            </div>
            {adaptations && (
              <div className="op-adapter-panel" data-copy-adapter-preview="true">
                <div className="op-adapter-list">
                  {adaptations.map((item) => {
                    const beforeLen = Array.from(item.originalText).length;
                    const afterLen = Array.from(item.result.adaptedText).length;
                    const changed = item.originalText !== item.result.adaptedText;
                    return (
                      <article
                        key={item.channelId}
                        className="op-adapter-item"
                        data-adapted-channel={item.channelId}
                      >
                        <div className="op-row op-between">
                          <strong>{displayName(item.channelId)}</strong>
                          <span className="op-tag">
                            {beforeLen} → {afterLen} chars.
                            {item.result.threadParts
                              ? ` · ${item.result.threadParts.length} parts`
                              : ''}
                          </span>
                        </div>
                        {item.result.suggestedTags && (
                          <small>
                            Dev.to tags:{' '}
                            {item.result.suggestedTags.join(', ')}
                          </small>
                        )}
                        <ul className="op-adapter-changes">
                          {item.result.changes.map((c, idx) => (
                            <li key={idx}>{c}</li>
                          ))}
                        </ul>
                        {item.result.warnings.length > 0 && (
                          <ul className="op-adapter-warnings">
                            {item.result.warnings.map((w, idx) => (
                              <li key={idx}>{w}</li>
                            ))}
                          </ul>
                        )}
                        <details>
                          <summary>
                            {changed
                              ? 'View adapted copy'
                              : 'No changes'}
                          </summary>
                          <pre>{item.result.adaptedText || '(empty)'}</pre>
                        </details>
                      </article>
                    );
                  })}
                </div>
                <div className="op-row">
                  <button
                    type="button"
                    className="op-primary"
                    disabled={!canEdit || !onApplyAdaptedCopy}
                    onClick={applyAdaptations}
                  >
                    <Check size={14} /> Apply changes to draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdaptations(null);
                      setAdaptNotice('');
                    }}
                  >
                    Close
                  </button>
                </div>
                {adaptNotice && <small className="op-ok">{adaptNotice}</small>}
              </div>
            )}
          </div>
          <div className="op-tools-box" data-snippets-panel="true">
            <div className="op-presets-head">
              <label>
                <span>
                  <FileText size={14} /> Reusable snippets
                </span>
                <select
                  aria-label="Reusable snippets"
                  disabled={busy || snippetBusy}
                  value={selectedSnippetId}
                  onChange={(e) => {
                    setSelectedSnippetId(e.target.value);
                    setSnippetNotice('');
                    setSnippetsError('');
                  }}
                >
                  <option value="">Choose a snippet…</option>
                  {builtInSnippets.length > 0 && (
                    <optgroup label="Built-in snippets">
                      {builtInSnippets.map((snippet) => (
                        <option key={snippet.id} value={snippet.id}>
                          {snippet.name} ({SNIPPET_CATEGORY_LABELS[snippet.category]})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {customSnippets.length > 0 && (
                    <optgroup label="Saved snippets">
                      {customSnippets.map((snippet) => (
                        <option key={snippet.id} value={snippet.id}>
                          {snippet.name} ({SNIPPET_CATEGORY_LABELS[snippet.category]})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
              <div className="op-row op-presets-actions">
                <button
                  type="button"
                  disabled={
                    !activeSnippet || !canEdit || !onApplyAdaptedCopy || busy
                  }
                  onClick={appendSelectedSnippetToCopy}
                >
                  Insert into copy
                </button>
                {activeSnippet?.category === 'first_comment' &&
                  firstCommentChannels.length > 0 && (
                    <button
                      type="button"
                      disabled={!canEdit || busy}
                      onClick={applySelectedSnippetAsFirstComment}
                    >
                      Use as first comment
                    </button>
                  )}
                <button
                  type="button"
                  disabled={!canEdit || busy || snippetBusy}
                  onClick={() => {
                    setShowCreateSnippet((open) => !open);
                    setSnippetsError('');
                  }}
                >
                  <Plus size={14} /> New snippet
                </button>
                {activeSnippet && !activeSnippet.builtIn && canEdit && (
                  <button
                    type="button"
                    disabled={busy || snippetBusy}
                    onClick={() => void removeSelectedSnippet()}
                  >
                    <Trash2 size={14} /> Delete snippet
                  </button>
                )}
              </div>
            </div>
            {activeSnippet && (
              <small className="op-snippet-preview">
                {activeSnippet.content}
              </small>
            )}
            {showCreateSnippet && (
              <div className="op-preset-save-form">
                <input
                  aria-label="Snippet name"
                  placeholder="Snippet name (e.g. Demo CTA)"
                  maxLength={120}
                  value={snippetName}
                  disabled={snippetBusy}
                  onChange={(e) => setSnippetName(e.target.value)}
                />
                <select
                  aria-label="Snippet category"
                  value={snippetCategory}
                  disabled={snippetBusy}
                  onChange={(e) =>
                    setSnippetCategory(e.target.value as SnippetCategory)
                  }
                >
                  {Object.entries(SNIPPET_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <textarea
                  aria-label="Snippet text"
                  placeholder="Reusable text (up to 2,000 characters)"
                  rows={3}
                  maxLength={2000}
                  value={snippetContent}
                  disabled={snippetBusy}
                  onChange={(e) => setSnippetContent(e.target.value)}
                />
                <div className="op-row">
                  <button
                    type="button"
                    className="op-primary"
                    disabled={
                      snippetBusy ||
                      !snippetName.trim() ||
                      !snippetContent.trim()
                    }
                    onClick={() => void saveNewSnippet()}
                  >
                    {snippetBusy ? 'Saving…' : 'Save snippet'}
                  </button>
                  <button
                    type="button"
                    disabled={snippetBusy}
                    onClick={() => {
                      setShowCreateSnippet(false);
                      setSnippetsError('');
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {snippetNotice && <small className="op-ok">{snippetNotice}</small>}
            {snippetsError && <p role="alert">{snippetsError}</p>}
          </div>
          <div className="op-tools-box" data-utm-builder="true">
            <label className="op-tool-field">
              <span>
                <Link2 size={14} /> UTM builder by channel
              </span>
              <input
                aria-label="UTM campaign"
                placeholder="e.g. spring-launch"
                maxLength={120}
                value={utmCampaign}
                disabled={busy || !canEdit}
                onChange={(e) => {
                  setUtmCampaign(e.target.value);
                  setUtmError('');
                }}
              />
            </label>
            <div className="op-row op-presets-actions">
              <button
                type="button"
                disabled={
                  busy ||
                  !canEdit ||
                  !onApplyAdaptedCopy ||
                  !normalizedUtmCampaign
                }
                onClick={applyUtmToActiveChannels}
              >
                Apply UTM to active channels
              </button>
              <small>
                {normalizedUtmCampaign
                  ? `utm_campaign=${normalizedUtmCampaign} · no external requests`
                  : 'Tag HTTPS links with a utm_source for each channel'}
              </small>
            </div>
            {utmNotice && <small className="op-ok">{utmNotice}</small>}
            {utmError && <p role="alert">{utmError}</p>}
          </div>
          <div className="op-tools-box" data-first-comment-panel="true">
            <label className="op-tool-field">
              <span>
                <MessageSquarePlus size={14} /> First comment / Auto-plug
              </span>
              {firstCommentChannels.length > 0 ? (
                <textarea
                  aria-label="First comment / Auto-plug"
                  placeholder="Add a link, resource or call to action as the first comment…"
                  rows={2}
                  maxLength={2000}
                  disabled={busy || !canEdit}
                  value={activeFirstCommentValue}
                  onChange={(e) =>
                    updateFirstCommentForActiveChannels(e.target.value)
                  }
                />
              ) : (
                <small>
                  Available for X, LinkedIn, Instagram, Threads, Bluesky, YouTube and Mastodon.
                </small>
              )}
            </label>
            {firstCommentChannels.length > 0 && (
              <div className="op-row op-between">
                <small>
                  Active channels:{' '}
                  {firstCommentChannels.map(displayName).join(', ')}
                </small>
                {tightestFirstCommentLimit && (
                  <small
                    className={
                      Array.from(activeFirstCommentValue).length >
                      tightestFirstCommentLimit
                        ? 'op-pv-over'
                        : ''
                    }
                  >
                    {Array.from(activeFirstCommentValue).length} /{' '}
                    {tightestFirstCommentLimit} chars.
                  </small>
                )}
              </div>
            )}
          </div>
          {channels.map((id) => {
            const connector = connectorFor(id),
              options = eligible(id);
            if (!options.length)
              return (
                <p key={id}>
                  No route available for this channel and its accounts.
                </p>
              );
            const rawTags =
              id === 'Hashnode'
                ? settings.hashnode_tags
                : id === 'Medium'
                  ? settings.medium_tags
                  : id === 'Ghost'
                    ? settings.ghost_tags
                    : id === 'ProductHunt'
                      ? settings.producthunt_topics
                      : settings.devto_tags;
            const caption = validateChannelCaption(
              id,
              channelCopy(versions, body, id, connector === 'postiz'),
              {
                connectorId: connector,
                format: parseDestinations(settings.destinations).find((d) => d.channel === id)?.format,
                title: id === 'Reddit' ? settings.reddit_title || title : title,
                subreddit: settings.reddit_subreddit,
                tags: rawTags?.split(',').map((t) => t.trim()),
                tagline: settings.producthunt_tagline,
                subtitle:
                  id === 'Substack'
                    ? settings.substack_subtitle
                    : settings.medium_subtitle,
                url: settings.hn_url,
                firstComment: resolveFirstComment(settings, id) || undefined,
              },
            );
            const check = selectMediaVariantsForChannel(
              media.map((m) => ({
                ...m,
                variantGroup: groups[m.id] ?? m.variantGroup,
              })),
              id,
              connector,
            );
            const liAuthorValue = (settings.linkedin_author_urn ?? '').trim();
            const liAuthorInvalid =
              liAuthorValue !== '' &&
              !/^urn:li:(person|organization):[A-Za-z0-9_-]+$/.test(
                liAuthorValue,
              );
            const thUserValue = (settings.threads_user_id ?? '').trim();
            const thUserInvalid =
              thUserValue !== '' && !/^[A-Za-z0-9_.-]+$/.test(thUserValue);
            return (
              <div className="op-check" key={id}>
                <label>
                  {batch ? displayName(id) : 'Connector'}
                  <select
                    disabled={busy}
                    value={connector}
                    onChange={(e) => {
                      choose({ ...overrides, [id]: e.target.value });
                      set(null);
                      fail('');
                    }}
                  >
                    {options.map((c) => (
                      <option key={c.id} value={c.id}>
                        {provider(c.id)} ·{' '}
                        {c.primaryChannels.includes(id)
                          ? 'Primary'
                          : 'Fallback'}
                      </option>
                    ))}
                  </select>
                </label>
                {mode(connector) && <Badge value={mode(connector)} />}
                {connector === 'postiz' &&
                  ['LinkedIn', 'Instagram'].includes(id) && (
                    <label>
                      Account type
                      <select
                        value={settings['postiz_variant_' + id] ?? ''}
                        onChange={(e) =>
                          onSetting('postiz_variant_' + id, e.target.value)
                        }
                      >
                        <option value="">Choose a variant</option>
                        {id === 'LinkedIn' ? (
                          <>
                            <option value="linkedin">Profile</option>
                            <option value="linkedin-page">Page</option>
                          </>
                        ) : (
                          <>
                            <option value="instagram">With Facebook</option>
                            <option value="instagram-standalone">
                              Standalone
                            </option>
                          </>
                        )}
                      </select>
                    </label>
                  )}
                {connector === 'postiz' && id === 'TikTok' && (
                  <>
                    <label>
                      Delivery method
                      <select
                        value={settings.tiktok_method ?? ''}
                        onChange={(e) =>
                          onSetting('tiktok_method', e.target.value)
                        }
                      >
                        <option value="">Choose a method</option>
                        <option value="UPLOAD">TikTok inbox</option>
                        <option value="DIRECT_POST">Direct</option>
                      </select>
                    </label>
                    <label>
                      Privacy
                      <select
                        value={settings.tiktok_privacy ?? ''}
                        onChange={(e) =>
                          onSetting('tiktok_privacy', e.target.value)
                        }
                      >
                        <option value="">Choose a privacy setting</option>
                        <option value="SELF_ONLY">Only me</option>
                        <option value="MUTUAL_FOLLOW_FRIENDS">Friends</option>
                        <option value="FOLLOWER_OF_CREATOR">Followers</option>
                        <option value="PUBLIC_TO_EVERYONE">Everyone</option>
                      </select>
                    </label>
                    <small>
                      Inbox delivery ignores privacy settings.
                    </small>
                  </>
                )}
                {!publicationSet &&
                  ['native_x', 'native_telegram'].includes(connector) && (
                    <label>
                      {id === 'X' ? 'X account' : 'Telegram channel'}
                      <input
                        value={labels[id] ?? ''}
                        placeholder={
                          id === 'X' ? '@account' : '@channel or t.me/channel'
                        }
                        maxLength={100}
                        onChange={(e) => {
                          setLabels({ ...labels, [id]: e.target.value });
                          set(null);
                        }}
                      />
                    </label>
                  )}
                {connector === 'native_mastodon' && (
                  <label>
                    Visibility
                    <select
                      value={settings.mastodon_visibility || 'private'}
                      onChange={(e) =>
                        onSetting('mastodon_visibility', e.target.value)
                      }
                    >
                      <option value="private">Followers only</option>
                      <option value="unlisted">Unlisted</option>
                      <option value="public">Public</option>
                      <option value="direct">Direct</option>
                    </select>
                  </label>
                )}
                {connector === 'native_linkedin' && (
                  <fieldset
                    className="op-native-options"
                    data-native-options="linkedin"
                  >
                    <legend>LinkedIn native options</legend>
                    <label>
                      Author URN (optional)
                      <input
                        data-native-option="linkedin_author_urn"
                        value={settings.linkedin_author_urn ?? ''}
                        placeholder="urn:li:person or organization URN"
                        maxLength={120}
                        spellCheck={false}
                        autoComplete="off"
                        aria-invalid={
                          liAuthorInvalid ? true : undefined
                        }
                        disabled={busy}
                        onChange={(e) =>
                          onSetting('linkedin_author_urn', e.target.value)
                        }
                      />
                    </label>
                    {liAuthorInvalid && (
                      <small
                        className="op-native-options-error"
                        data-native-option-error="linkedin_author_urn"
                      >
                        Use urn:li:person:ID or urn:li:organization:ID.
                      </small>
                    )}
                    <label>
                      Visibility
                      <select
                        data-native-option="linkedin_visibility"
                        value={(
                          settings.linkedin_visibility || 'PUBLIC'
                        ).toUpperCase()}
                        disabled={busy}
                        onChange={(e) =>
                          onSetting(
                            'linkedin_visibility',
                            e.target.value === 'PUBLIC' ? '' : e.target.value,
                          )
                        }
                      >
                        <option value="PUBLIC">Public (anyone)</option>
                        <option value="CONNECTIONS">Connections only</option>
                      </select>
                    </label>
                    <small>
                      Optional. An empty author uses the LINKEDIN_AUTHOR_URN
                      placeholder in the preview payload.
                    </small>
                  </fieldset>
                )}
                {connector === 'native_threads' && (
                  <fieldset
                    className="op-native-options"
                    data-native-options="threads"
                  >
                    <legend>Threads native options</legend>
                    <label>
                      Threads user ID (optional)
                      <input
                        data-native-option="threads_user_id"
                        value={settings.threads_user_id ?? ''}
                        placeholder="Numeric Threads user ID"
                        maxLength={80}
                        spellCheck={false}
                        autoComplete="off"
                        aria-invalid={thUserInvalid ? true : undefined}
                        disabled={busy}
                        onChange={(e) =>
                          onSetting('threads_user_id', e.target.value)
                        }
                      />
                    </label>
                    {thUserInvalid && (
                      <small
                        className="op-native-options-error"
                        data-native-option-error="threads_user_id"
                      >
                        Use letters, numbers, dots, dashes, or underscores
                        only.
                      </small>
                    )}
                    <label>
                      Who can reply
                      <select
                        data-native-option="threads_reply_control"
                        value={settings.threads_reply_control || 'everyone'}
                        disabled={busy}
                        onChange={(e) =>
                          onSetting(
                            'threads_reply_control',
                            e.target.value === 'everyone' ? '' : e.target.value,
                          )
                        }
                      >
                        <option value="everyone">Everyone</option>
                        <option value="accounts_you_follow">
                          Profiles you follow
                        </option>
                        <option value="mentioned_only">
                          Profiles you mention
                        </option>
                      </select>
                    </label>
                    <small>
                      Optional. An empty user ID uses the THREADS_USER_ID
                      placeholder in the preview payload.
                    </small>
                  </fieldset>
                )}
                {id === 'Devto' && (
                  <label>
                    Dev.to tags
                    <input
                      value={settings.devto_tags ?? ''}
                      onChange={(e) => onSetting('devto_tags', e.target.value)}
                      placeholder="web, design"
                    />
                  </label>
                )}
                <div className="op-row">
                  <Caption value={caption} />
                  {mediaError ? (
                    'Could not read files.'
                  ) : media.length !== mediaIds.length ? (
                    'Checking files…'
                  ) : (
                    <MediaStatus value={check} />
                  )}
                  <small>
                    {connector === 'resend_email' ||
                    connector === 'native_hackernews'
                      ? 'Text only'
                      : mediaProfile(id, connector).maxBytes / 1048576 +
                        ' MB per file'}
                  </small>
                </div>
                {check.recommendedFallbackConnector && (
                  <small>
                    Suggested fallback ·{' '}
                    {provider(check.recommendedFallbackConnector)}
                  </small>
                )}
              </div>
            );
          })}
          <div className="op-schedule-row">
            <label>
              Date and time (America/Lima, optional)
              <input
                ref={scheduleInputRef}
                type="datetime-local"
                value={schedule}
                onChange={(e) => {
                  date(e.target.value);
                  setBestSlotNotice('');
                  setNextFreeSlotChip('');
                  set(null);
                }}
              />
            </label>
            <div className="op-schedule-quick-actions">
              <button
                type="button"
                className="op-next-free-btn"
                data-next-free-slot="true"
                disabled={busy || findingFreeSlot}
                onClick={() => void applyNextFreeLimaSlot()}
              >
                <CalendarCheck size={14} aria-hidden="true" />
                {findingFreeSlot ? 'Finding slot…' : 'Next free slot'}
              </button>
              <button
                type="button"
                className="op-best-time-btn"
                disabled={busy || findingFreeSlot}
                onClick={() => {
                  const targetChannel = channels[0] ?? channel;
                  const suggestion = suggestNextBestSlotLima(targetChannel);
                  date(limaInputFromIso(suggestion.iso));
                  setNextFreeSlotChip('');
                  setBestSlotNotice(
                    `${displayName(targetChannel)}: ${suggestion.limaLabel} - ${suggestion.rationale}`,
                  );
                  set(null);
                  fail('');
                }}
              >
                <Clock3 size={14} aria-hidden="true" />
                Suggest best time (Lima)
              </button>
            </div>
          </div>
          {nextFreeSlotChip && (
            <output
              className="op-next-free-chip"
              data-next-free-slot-chip="true"
            >
              <CalendarCheck size={13} aria-hidden="true" />
              {nextFreeSlotChip}
            </output>
          )}
          {bestSlotNotice && (
            <small className="op-best-slot-hint" data-best-slot-notice="true">
              {bestSlotNotice}
            </small>
          )}
          {batch && schedule && channels.length > 0 && (
            <div className="op-stagger-box">
              <label>
                Batch timing
                <select
                  aria-label="Stagger mode"
                  disabled={busy}
                  value={staggerMode}
                  onChange={(e) => {
                    setStaggerMode(e.target.value as StaggerMode);
                    set(null);
                  }}
                >
                  <option value="same">All at once</option>
                  <option value="stagger_15m">Every 15 min</option>
                  <option value="stagger_30m">Every 30 min</option>
                  <option value="stagger_60m">Every 60 min</option>
                  <option value="lima_windows">
                    Lima time slots (09:00, 13:00, 18:30)
                  </option>
                </select>
              </label>
              {(() => {
                let parsedIso: string;
                try {
                  parsedIso = limaLocalInputToUtcIso(schedule);
                } catch {
                  return null;
                }
                const previewSlots = computeStaggeredSchedule(
                  channels,
                  parsedIso,
                  staggerMode,
                );
                return (
                  <div
                    className="op-stagger-preview"
                    data-stagger-preview={staggerMode}
                  >
                    <small>
                      Planned schedule · {LIMA_TIMEZONE_LABEL}
                    </small>
                    <ul>
                      {previewSlots.map((slot) => (
                        <li key={`${slot.channelId}-${slot.index}`}>
                          <strong>{displayName(slot.channelId)}</strong>
                          <span>
                            {slot.limaDate} · {slot.limaTime} (-05:00)
                          </span>
                          <span className="op-tag">
                            {slot.offsetMinutes === 0
                              ? 'Base'
                              : `+${slot.offsetMinutes} min`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
            </div>
          )}
          <small>Preview options</small>
          <div className="op-choices">
            <label>
              <input
                type="checkbox"
                checked={blockDuplicates}
                disabled={busy}
                onChange={(e) => {
                  setBlockDuplicates(e.target.checked);
                  set(null);
                }}
              />
              Block duplicates across connectors
            </label>
            <label>
              <input
                type="checkbox"
                checked={autoFallback}
                disabled={busy}
                onChange={(e) => {
                  setAutoFallback(e.target.checked);
                  set(null);
                }}
              />
              Switch connectors for incompatible files
            </label>
          </div>
          <button
            className="op-schedule"
            disabled={!canPreview}
            onClick={previewPayload}
          >
            <Play size={14} />
            {busy
              ? 'Preparing…'
              : batch ? t('Preview batch') : t('Preview payload')}
          </button>
          {record && (
            <PublishAction buttonRef={publishRef} disabled={!canPublish} scheduled={Boolean(schedule)}
              plan={() => ({
                draftId: record.id,
                revision: record.revision,
                targets: (unified ? unifiedRequested : channels).map((id) => {
                  const provider = channels.includes(id) ? connectorFor(id) : undefined;
                  return provider ? { channel: id, provider } : { channel: id };
                }),
                scheduledAt: schedule ? limaLocalInputToUtcIso(schedule) : null,
              })} />
          )}
          {previewOptions && (
            <small>Custom account labels, staggered times, duplicate checks and fallback routes apply to previews only. Clear those options to publish to the confirmed accounts.</small>
          )}
          {(!record || disabled) && (
            <small>Save the draft before previewing or publishing.</small>
          )}
          {error && <p role="alert">{error}</p>}
          {result && !disabled && (
            <output className="op-result">
              {batch && (
                <div className="op-row op-counts">
                  {Object.entries({
                    ready: result.items.filter(
                      (i) => i.status === 'dry_run_ready',
                    ).length,
                    warnings: result.items.filter(
                      (i) =>
                        i.mediaPreflight.warnings.length ||
                        i.captionValidation.warnings.length ||
                        i.a3Status !== 'approved_once',
                    ).length,
                    blocked: result.items.filter(
                      (i) => !['dry_run_ready', 'stub_only'].includes(i.status),
                    ).length,
                    stubs: result.items.filter((i) => i.status === 'stub_only')
                      .length,
                    duplicates: result.items.filter((i) => i.duplicateWarning)
                      .length,
                  }).map(([label, n]) => (
                    <span key={label} className="op-tag">
                      {n} {label}
                    </span>
                  ))}
                </div>
              )}
              <Link href={'/queue#run-' + result.run.id}>
                View preview in queue →
              </Link>
              {result.items.map((item, i) => (
                <ItemRow key={i} item={item} catalog={catalog.data} />
              ))}
              <Preview
                detail={result}
                runItems={result.items}
                draftTitle={result.run.draftTitle}
              />
            </output>
          )}
        </>
      )}
    </section>
  );
}
