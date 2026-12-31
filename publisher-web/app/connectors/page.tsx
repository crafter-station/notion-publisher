'use client';
import { useTranslations } from '../../lib/i18n';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { ProviderLogo } from '../../components/brand-logo';
import { ProviderInstancesPanel } from '../../components/provider-instances-panel';
import { BrandsPanel } from '../../components/brands-panel';
import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Search,
  ShieldCheck,
  Plug,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  RotateCcw,
  Save,
  SlidersHorizontal,
  FileCode2,
  ShieldAlert,
  RefreshCw,
  Copy,
  Check,
  Terminal,
  Clock3,
  Compass,
} from 'lucide-react';
import { channelCatalog } from '../../lib/channels';
import { CoverageMeter } from '../../components/coverage-meter';
import { channelCoverageState, coverageLabels } from '../../lib/coverage';
import { postizIntegrations } from '../../lib/postiz-integrations';
import {
  inspectPostizDryRun,
  type PostizDryRunInspectorResult,
} from '../../lib/postiz-dry-run-inspector';
import type { MediaItem } from '../../lib/media-preflight';
import type { DryRunReadiness, NotionReadiness } from '../../lib/connector-readiness';
import {
  request,
  Badge,
  Logo,
  provider,
  channel,
  routes,
  useList,
  type Connector,
} from '../../components/dispatch-ui';

const reasons: Record<string, string> = {
  global_live_gate_off: 'Live publishing is off',
  missing_config: 'Missing variables',
  stub_only: 'Publishing unavailable',
  discover_only: 'Discovery only',
  dry_run_only: 'Dry-Run only',
};
const layers = [
  ['Social', 'social', 'video', 'community'],
  ['Products', 'products'],
  ['Events', 'events'],
  ['Music & podcasts', 'music_podcast'],
];
// Slice N2-25: representative dry-run request shapes for the native LinkedIn
// and Threads adapters, mirroring lib/server/native-previews.ts. Placeholders
// only; no credentials are included.
const NATIVE_PAYLOAD_SAMPLES: Record<string, object> = {
  native_linkedin: {
    method: 'POST',
    endpoint: '/rest/posts',
    headers: {
      'LinkedIn-Version': '202501',
      'X-Restli-Protocol-Version': '2.0.0',
    },
    author: 'urn:li:organization:555',
    commentary: 'Launch copy from the Composer.',
    visibility: 'CONNECTIONS',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  },
  native_threads: {
    endpoint: '/v1.0/17841400000000009/threads',
    steps: [
      {
        step: 1,
        method: 'POST',
        endpoint: '/v1.0/17841400000000009/threads',
        body: {
          media_type: 'TEXT',
          text: 'Launch copy from the Composer.',
          reply_control: 'mentioned_only',
        },
      },
      {
        step: 2,
        method: 'POST',
        endpoint: '/v1.0/17841400000000009/threads_publish',
        body: { creation_id: '{{THREAD_CONTAINER_1}}' },
      },
    ],
  },
};

const notes: Record<string, string> = {
  native_x: 'Up to 280 characters. Uses your X identity.',
  native_linkedin:
    'Posts API (/rest/posts) up to 3,000 characters with member or organization URN.',
  native_threads:
    'Threads Graph API two-step container and publish up to 500 characters per post with thread replies.',
  native_telegram: 'One video up to 50 MB or one photo up to 10 MB.',
  native_bluesky: 'Up to 300 characters per post.',
  native_mastodon: 'Up to 500 characters. Private by default.',
  native_devto: 'Markdown and 1 to 4 tags. Images only.',
  native_hashnode:
    'GraphQL publishPost draft with a title, Markdown and up to 5 tags.',
  native_medium:
    'Draft at /v1/users/.../posts (publishStatus: draft). Markdown and up to 5 tags.',
  native_ghost:
    'Admin API draft (status: draft) with a title, Markdown, cover image and tags.',
  native_substack:
    'Draft newsletter (draft: true) with a subject, subtitle and Markdown.',
  native_producthunt:
    'Launch draft with a 60-character tagline, a 260-character description and up to 3 topics.',
  native_hackernews:
    'Local Show HN and submission checks. Titles up to 80 characters. No clickbait or files.',
  resend_email:
    'Simulate one Crafter newsletter per subscriber without loading recipients.',
  postly: '5 MB per file. Dev.to accepts images only.',
  postiz:
    'GET /integrations and local draft compilation only.',
  typefully:
    '10 MB without Pro on Bluesky and Mastodon. X video requires Pro.',
  composio_linkedin: 'Mentions appear as plain text.',
  skool: 'MySkool post route, dry-run only.',
  restream: 'Simulate without starting a stream.',
  once: 'Audio distribution is not available yet.',
};
const healthLabels: Record<string, string> = {
  connected: 'Connected',
  disconnected: 'Connection unverified',
  missing_config: 'Setup required',
  read_only: 'Read-only',
  stub_only: 'Publishing unavailable',
};
const primaryProviders = [
  { name: 'Typefully', id: 'typefully' },
  { name: 'Postly', id: 'postly' },
  { name: 'Composio', id: 'composio' },
  { name: 'Native APIs', id: 'native' },
] as const;

type WizardProviderId = (typeof primaryProviders)[number]['id'];

const wizardProviderMeta: Record<
  WizardProviderId,
  {
    name: string;
    defaultConnectorId: string;
    summary: string;
    fallbackChannels: readonly string[];
    fallbackEnvVars: readonly string[];
  }
> = {
  typefully: {
    name: 'Typefully',
    defaultConnectorId: 'typefully',
    summary: 'Threads, social sets, and draft queues via Composio dry-run.',
    fallbackChannels: ['X', 'Threads', 'LinkedIn', 'Bluesky', 'Mastodon'],
    fallbackEnvVars: [
      'COMPOSIO_API_KEY',
      'COMPOSIO_USER_ID',
      'COMPOSIO_TYPEFULLY_CONNECTED_ACCOUNT_ID',
    ],
  },
  postly: {
    name: 'Postly',
    defaultConnectorId: 'postly',
    summary: 'Broad multi-channel social routing with 5 MB media preflight.',
    fallbackChannels: channelCatalog
      .filter((entry) => entry.routes.some((route) => route === 'Postly'))
      .map((entry) => entry.id),
    fallbackEnvVars: ['POSTLY_API_KEY', 'POSTLY_WORKSPACE_ID'],
  },
  composio: {
    name: 'Composio',
    defaultConnectorId: 'composio_linkedin',
    summary: 'Managed OAuth connectors for LinkedIn, Reddit, Telegram, Discord, YouTube, and Eventbrite.',
    fallbackChannels: ['LinkedIn', 'Reddit', 'Telegram', 'Discord', 'YouTube', 'Eventbrite'],
    fallbackEnvVars: [
      'COMPOSIO_API_KEY',
      'COMPOSIO_USER_ID',
      'COMPOSIO_LINKEDIN_CONNECTED_ACCOUNT_ID',
    ],
  },
  native: {
    name: 'Native APIs',
    defaultConnectorId: 'native_x',
    summary: 'Direct channel adapters for X, LinkedIn, Threads, Bluesky, Mastodon, Telegram, Dev.to, Hashnode, Medium, Ghost, Substack, Product Hunt, and Resend.',
    fallbackChannels: ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon', 'Telegram', 'Devto', 'Hashnode', 'Medium', 'Ghost', 'Substack', 'ProductHunt', 'HackerNews', 'Email'],
    fallbackEnvVars: ['X_USER_ACCESS_TOKEN'],
  },
};

const SAMPLE_MEDIA: Record<string, MediaItem[]> = {
  none: [],
  photo: [
    {
      id: 'sample-photo-01',
      mime: 'image/jpeg',
      bytes: 420_000,
    },
  ],
  video: [
    {
      id: 'sample-video-01',
      mime: 'video/mp4',
      bytes: 4_800_000,
    },
  ],
};

type Health = {
  summary: Record<string, number>;
  warnings: string[];
  items: { id: string; status: string }[];
};
type RoutingRule = {
  id: string;
  channelId: string;
  connectorOrder: string[];
  effectiveOrder: string[];
  updatedBy: string;
  updatedAt: string;
};
type RoutingResponse = {
  items: RoutingRule[];
  defaults: Record<string, string[]>;
};
type ProbeStatus = 'ready-dry-run' | 'env-missing' | 'configured-gated';
const probeLabels: Record<ProbeStatus, string> = {
  'ready-dry-run': 'Ready for dry-run',
  'env-missing': 'Missing variables',
  'configured-gated': 'Ready for dry-run',
};
const dryRunReadinessLabels: Record<DryRunReadiness, string> = {
  ready: 'Ready for dry-run',
  'missing-config': 'Missing variables',
  'not-applicable': 'Unavailable',
};
type ProbeItem = {
  connectorId: string;
  layer: string;
  channels: string[];
  primaryChannels: string[];
  capabilityMode: string;
  status: ProbeStatus;
  dryRunReadiness?: DryRunReadiness;
  configured: boolean;
  requiredEnvVars: string[];
  missingEnvVars: string[];
  liveGate: 'dry-run';
  liveAllowed: false;
  fallbackRoute: {
    primaryAlternative: string | null;
    alternatives: string[];
    byChannel: Record<string, string[]>;
    note: string;
  };
  rateLimitGuidance: {
    limitSummary: string;
    retryPolicy: string;
    maxRetries: number;
    backoffStrategy: string;
  };
  postizDiscovery?: {
    performed: boolean;
    method: 'GET';
    endpoint: '/api/public/v1/integrations';
    configured: boolean;
    reachable: boolean;
    statusCode: number | null;
    accountCount: number;
    accounts: {
      id: string;
      name: string;
      identifier: string;
      disabled: boolean;
    }[];
  };
};
type ProbeReport = {
  probedAt: string;
  workspaceId: string;
  scope: string;
  liveGate: 'dry-run';
  liveAllowed: false;
  dryRunEnforced: true;
  externalMutationsPerformed: false;
  summary: {
    total: number;
    'ready-dry-run': number;
    'configured-gated': number;
    'env-missing': number;
  };
  dryRunSummary?: {
    ready: number;
    'missing-config': number;
    'not-applicable': number;
  };
  notion?: NotionReadiness;
  items: ProbeItem[];
};

export default function Connectors() {
  const t = useTranslations();
  const [health, setHealth] = useState<Health | null>(null);
  const [failure, setFailure] = useState('');
  const [probeReport, setProbeReport] = useState<ProbeReport | null>(null);
  const [probeMap, setProbeMap] = useState<Record<string, ProbeItem>>({});
  const [probeBusy, setProbeBusy] = useState(false);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [probeError, setProbeError] = useState('');
  const [probeNotice, setProbeNotice] = useState('');

  const [routing, setRouting] = useState<RoutingResponse | null>(null);
  const [routingChannel, setRoutingChannel] = useState('Telegram');
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [routingNotice, setRoutingNotice] = useState('');
  const [routingError, setRoutingError] = useState('');

  const runDryRunProbe = useCallback(async (connectorId?: string) => {
    setProbeError('');
    setProbeNotice('');
    if (connectorId) {
      setProbingId(connectorId);
    } else {
      setProbeBusy(true);
    }
    try {
      const report = await request<ProbeReport>(
        'connectors/probe',
        'POST',
        connectorId ? { connectorId } : {},
      );
      if (connectorId) {
        setProbeMap((prev) => {
          const next = { ...prev };
          for (const item of report.items) {
            next[item.connectorId] = item;
          }
          return next;
        });
        setProbeNotice(
          `Checked ${provider(connectorId)} locally without external writes.`,
        );
      } else {
        setProbeReport(report);
        const mapped: Record<string, ProbeItem> = {};
        for (const item of report.items) {
          mapped[item.connectorId] = item;
        }
        setProbeMap(mapped);
        setProbeNotice(
          `Checked ${report.summary.total} connectors in dry-run mode.`,
        );
      }
    } catch (e) {
      setProbeError((e as Error).message);
    } finally {
      setProbeBusy(false);
      setProbingId(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    request<Health>('accounts/health')
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch((e) => {
        if (active) setFailure(e.message);
      });
    request<RoutingResponse>('routing-rules')
      .then((data) => {
        if (active) setRouting(data);
      })
      .catch((e) => {
        if (active) setRoutingError(e.message);
      });
    request<ProbeReport>('connectors/probe', 'POST', {})
      .then((report) => {
        if (!active) return;
        setProbeReport(report);
        const mapped: Record<string, ProbeItem> = {};
        for (const item of report.items) {
          mapped[item.connectorId] = item;
        }
        setProbeMap(mapped);
      })
      .catch((e) => {
        if (active) setProbeError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const catalog = useList<Connector>('connectors');
  const [category, choose] = useState('All');
  const [query, search] = useState('');
  const [view, setView] = useState('Connectors');

  // Interactive Clean-Room Postiz Dry-Run Payload Inspector state
  const [postizVariantId, setPostizVariantId] = useState<string>('x');
  const [postizAccountId, setPostizAccountId] = useState(
    'dry-run-local-account',
  );
  const [postizTitle, setPostizTitle] = useState(
    'Local launch · Open Publisher',
  );
  const [postizText, setPostizText] = useState(
    'Local Postiz draft preview. Nothing will be published.',
  );
  const [postizExtra, setPostizExtra] = useState('web, typescript');
  const [postizScheduleLima, setPostizScheduleLima] =
    useState('2026-12-29T09:00');
  const [postizMediaPreset, setPostizMediaPreset] = useState<
    'none' | 'photo' | 'video'
  >('none');
  const [postizServerResult, setPostizServerResult] =
    useState<PostizDryRunInspectorResult | null>(null);
  const [postizBusy, setPostizBusy] = useState(false);
  const [postizApiError, setPostizApiError] = useState('');
  const [curlCopied, setCurlCopied] = useState(false);

  const selectedPostizIntegration =
    postizIntegrations.find((item) => item.id === postizVariantId) ??
    postizIntegrations[0];
  const postizInspectorSettings: Record<string, string> = {
    ['postiz_variant_' + selectedPostizIntegration.channelId]:
      selectedPostizIntegration.id,
  };
  if (selectedPostizIntegration.channelId === 'Devto') {
    postizInspectorSettings.devto_tags = postizExtra;
  } else if (selectedPostizIntegration.channelId === 'Medium') {
    postizInspectorSettings.medium_subtitle = postizExtra;
  } else if (selectedPostizIntegration.channelId === 'Hashnode') {
    postizInspectorSettings.hashnode_publication = 'pub-demo';
    postizInspectorSettings.hashnode_tags = 'tag1:webdev';
  } else if (selectedPostizIntegration.channelId === 'TikTok') {
    postizInspectorSettings.tiktok_method = 'UPLOAD';
    postizInspectorSettings.tiktok_privacy = 'SELF_ONLY';
  } else if (selectedPostizIntegration.channelId === 'Reddit') {
    postizInspectorSettings.reddit_subreddit = 'webdev';
  } else if (selectedPostizIntegration.channelId === 'Discord') {
    postizInspectorSettings.discord_channel = 'general';
  } else if (selectedPostizIntegration.channelId === 'Slack') {
    postizInspectorSettings.slack_channel = 'releases';
  } else if (selectedPostizIntegration.channelId === 'Pinterest') {
    postizInspectorSettings.pinterest_board = 'launches';
  } else if (selectedPostizIntegration.channelId === 'Listmonk') {
    postizInspectorSettings.listmonk_list = 'newsletter';
    postizInspectorSettings.listmonk_preview = postizExtra;
  }

  const localPostizCheck = inspectPostizDryRun({
    channelId: selectedPostizIntegration.channelId,
    variantId: selectedPostizIntegration.id,
    integrationId: postizAccountId,
    title: postizTitle,
    text: postizText,
    media: SAMPLE_MEDIA[postizMediaPreset],
    settings: postizInspectorSettings,
    scheduleLima: postizScheduleLima,
  });

  const activePostizResult =
    postizServerResult &&
    postizServerResult.variantId === selectedPostizIntegration.id &&
    postizServerResult.schedule.input === postizScheduleLima
      ? postizServerResult
      : localPostizCheck.ok
        ? localPostizCheck.data
        : null;

  async function compilePostizViaApi() {
    if (postizBusy) return;
    setPostizBusy(true);
    setPostizApiError('');
    try {
      const response = await request<PostizDryRunInspectorResult>(
        'postiz/dry-run',
        'POST',
        {
          channelId: selectedPostizIntegration.channelId,
          variantId: selectedPostizIntegration.id,
          integrationId: postizAccountId,
          title: postizTitle,
          text: postizText,
          media: SAMPLE_MEDIA[postizMediaPreset],
          settings: postizInspectorSettings,
          scheduleLima: postizScheduleLima,
        },
      );
      setPostizServerResult(response);
    } catch (e) {
      setPostizApiError((e as Error).message);
    } finally {
      setPostizBusy(false);
    }
  }

  async function copyCurlPreview() {
    if (!activePostizResult?.curlPreview) return;
    try {
      await navigator.clipboard.writeText(activePostizResult.curlPreview);
      setCurlCopied(true);
      setTimeout(() => setCurlCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in headless contexts.
    }
  }

  const configurableChannels = routing
    ? Object.keys(routing.defaults).sort((a, b) =>
        channel(a).localeCompare(channel(b), 'en'),
      )
    : [];
  const savedRule = routing?.items.find((r) => r.channelId === routingChannel);
  const defaultOrder = routing?.defaults[routingChannel] ?? [];
  const baseOrder = savedRule ? savedRule.effectiveOrder : defaultOrder;
  const activeOrder = draftOrder ?? baseOrder;
  const isDirty =
    draftOrder !== null &&
    JSON.stringify(draftOrder) !== JSON.stringify(baseOrder);

  function selectRoutingChannel(nextChannel: string) {
    setRoutingChannel(nextChannel);
    setDraftOrder(null);
    setRoutingNotice('');
    setRoutingError('');
  }

  function moveConnector(index: number, delta: number) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= activeOrder.length) return;
    const next = [...activeOrder];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    setDraftOrder(next);
    setRoutingNotice('');
    setRoutingError('');
  }

  function promotePrimary(index: number) {
    if (index <= 0 || index >= activeOrder.length) return;
    const next = [...activeOrder];
    const [picked] = next.splice(index, 1);
    next.unshift(picked);
    setDraftOrder(next);
    setRoutingNotice('');
    setRoutingError('');
  }

  async function saveRoutingOrder() {
    if (!activeOrder.length || routingBusy) return;
    setRoutingBusy(true);
    setRoutingError('');
    setRoutingNotice('');
    try {
      await request('routing-rules', 'PUT', {
        channelId: routingChannel,
        connectorOrder: activeOrder,
      });
      const fresh = await request<RoutingResponse>('routing-rules');
      setRouting(fresh);
      setDraftOrder(null);
      catalog.reload();
      void runDryRunProbe();
      setRoutingNotice(
        `Saved routing for ${channel(routingChannel)}: ${provider(activeOrder[0])} is the primary route.`,
      );
    } catch (e) {
      setRoutingError((e as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  }

  async function resetRoutingOrder() {
    if (routingBusy) return;
    setRoutingBusy(true);
    setRoutingError('');
    setRoutingNotice('');
    try {
      await request('routing-rules', 'PUT', {
        channelId: routingChannel,
        reset: true,
      });
      const fresh = await request<RoutingResponse>('routing-rules');
      setRouting(fresh);
      setDraftOrder(null);
      catalog.reload();
      void runDryRunProbe();
      setRoutingNotice(
        `Restored the default order for ${channel(routingChannel)}.`,
      );
    } catch (e) {
      setRoutingError((e as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  }

  const visible = channelCatalog.filter(
    (c) =>
      (category === 'All' || category === c.category) &&
      [c.name, ...routes(catalog.data, c.id).map((i) => provider(i.id))]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );

  const [selectedAccounts, setSelectedAccounts] = useState<Record<string, string>>({});
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizardProvider, setWizardProvider] = useState<WizardProviderId>('typefully');
  const [wizardSubConnector, setWizardSubConnector] = useState<Record<string, string>>({});
  const [wizardEnvCopied, setWizardEnvCopied] = useState(false);
  const [wizardSnippetFormat, setWizardSnippetFormat] = useState<'env' | 'export' | 'names'>('env');
  const [copiedEnvKey, setCopiedEnvKey] = useState<string | null>(null);

  const wizardMeta = wizardProviderMeta[wizardProvider];
  const wizardGroupConnectors = catalog.data.filter((entry) =>
    wizardProvider === 'native'
      ? entry.id.startsWith('native_') || entry.id === 'resend_email'
      : entry.id === wizardProvider || entry.id.startsWith(wizardProvider + '_'),
  );
  const selectedAdapter = wizardSubConnector[wizardProvider] ?? wizardMeta.defaultConnectorId;
  const activeWizardConnector =
    wizardGroupConnectors.find((entry) => entry.id === selectedAdapter) ?? wizardGroupConnectors[0];
  const activeWizardConnectorId = activeWizardConnector?.id ?? wizardMeta.defaultConnectorId;
  const activeWizardProbe = probeMap[activeWizardConnectorId];
  const wizardSupportedChannels = wizardGroupConnectors.length
    ? [...new Set(wizardGroupConnectors.flatMap((c) => c.channels))]
    : [...wizardMeta.fallbackChannels];
  const wizardRequiredEnvVars =
    activeWizardProbe?.requiredEnvVars ??
    activeWizardConnector?.configKeys ??
    [...wizardMeta.fallbackEnvVars];
  const wizardMissingEnvVars = activeWizardProbe?.missingEnvVars ?? wizardRequiredEnvVars;
  const activeWizardReadiness: DryRunReadiness =
    activeWizardProbe?.dryRunReadiness ??
    (wizardMissingEnvVars.length === 0 ? 'ready' : 'missing-config');
  const getGroupReadiness = (groupId: WizardProviderId) => {
    const groupProbes = Object.values(probeMap).filter((entry) =>
      groupId === 'native'
        ? entry.connectorId.startsWith('native_') || entry.connectorId === 'resend_email'
        : entry.connectorId === groupId || entry.connectorId.startsWith(groupId + '_'),
    );
    const defaultId = wizardProviderMeta[groupId].defaultConnectorId;
    const picked =
      groupProbes.find((entry) => entry.connectorId === (wizardSubConnector[groupId] ?? defaultId)) ??
      groupProbes[0];
    const readiness: DryRunReadiness =
      picked?.dryRunReadiness ??
      (picked && picked.missingEnvVars.length === 0 ? 'ready' : 'missing-config');
    const missingCount = picked
      ? picked.missingEnvVars.length
      : wizardProviderMeta[groupId].fallbackEnvVars.length;
    return { picked, readiness, missingCount };
  };
  const wizardEnvTemplate =
    wizardSnippetFormat === 'names'
      ? wizardRequiredEnvVars.join('\n')
      : wizardSnippetFormat === 'export'
        ? [
            `# Shell snippet (${wizardMeta.name}: ${activeWizardConnectorId}) - variable names only, no secret values`,
            ...wizardRequiredEnvVars.map((envKey) => `export ${envKey}="<${envKey}>"`),
          ].join('\n')
        : [
            `# Open Publisher (${wizardMeta.name}: ${activeWizardConnectorId})`,
            '# Dry-run only: variable name placeholders only, zero secret values.',
            ...wizardRequiredEnvVars.map((envKey) => `${envKey}=<${envKey}>`),
          ].join('\n');

  async function copyWizardEnvTemplate() {
    try {
      await navigator.clipboard.writeText(wizardEnvTemplate);
      setWizardEnvCopied(true);
      setTimeout(() => setWizardEnvCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in headless contexts.
    }
  }

  async function copySingleEnvVarName(envKey: string) {
    try {
      await navigator.clipboard.writeText(envKey);
      setCopiedEnvKey(envKey);
      setTimeout(() => {
        setCopiedEnvKey((current) => (current === envKey ? null : current));
      }, 1500);
    } catch {
      // Clipboard API may be unavailable in headless contexts.
    }
  }

  const isPostizConnector = (id: string) =>
    id === 'postiz' || id.startsWith('postiz_');
  const isPrimaryProviderConnector = (id: string) =>
    id === 'typefully' ||
    id === 'postly' ||
    id === 'composio' ||
    id.startsWith('composio_') ||
    id.startsWith('native_') ||
    id === 'resend_email';

  function renderConnectorCard(c: Connector, tier: 'primary' | 'catalog' | 'compat') {
    const probe = probeMap[c.id];
    const fallbackList = probe?.fallbackRoute.alternatives ?? [];
    return (
      <article
        className={
          'op-card op-connector-card' +
          (tier === 'primary'
            ? ' op-connector-primary'
            : tier === 'compat'
              ? ' op-connector-compat'
              : '')
        }
        key={c.id}
        data-connector-card={c.id}
        data-connector-tier={tier}
      >
        <div className="op-between">
          <div className="op-row">
            <Plug size={17} />
            <h3>{provider(c.id)}</h3>
          </div>
          <button
            type="button"
            className="op-probe-mini-btn"
            aria-label={`Check ${provider(c.id)}`}
            disabled={probingId === c.id || probeBusy}
            onClick={() => void runDryRunProbe(c.id)}
          >
            <RefreshCw
              size={12}
              className={probingId === c.id ? 'op-spin' : ''}
            />
            Check
          </button>
        </div>
        <div className="op-row">
          {probe && (
            <span
              className={'op-probe-pill ' + probe.status}
              data-probe-status={probe.status}
            >
              {probeLabels[probe.status]}
            </span>
          )}
          <span className="op-probe-gate" data-live-gate="dry-run">
            Dry-Run only
          </span>
          <Badge value={c.capabilityMode} />
          <small>
            {c.channels.length}{' '}
            {c.channels.length === 1 ? 'channel' : 'channels'}
          </small>
        </div>
        <p>
          {notes[c.id] ??
            'Up to ' +
              Object.values(c.mediaLimits)[0].maxBytes / 1048576 +
              ' MB per file in dry-run mode.'}
        </p>

        {probe && (
          <div className="op-connector-readiness">
            <div className="op-env-pill-row" data-missing-env="true">
              {probe.missingEnvVars.length > 0 ? (
                probe.missingEnvVars.map((envKey) => (
                  <code key={envKey} className="op-env-pill missing">
                    {envKey}
                  </code>
                ))
              ) : (
                <span className="op-env-pill ok">All variables set</span>
              )}
            </div>
            <small data-fallback-route="true">
              <strong>Fallback:</strong>{' '}
              {fallbackList.length > 0
                ? fallbackList
                    .slice(0, 3)
                    .map((alt) => provider(alt))
                    .join(' · ')
                : 'Manual dry-run only'}
            </small>
            {probe.postizDiscovery && (
              <small className="op-postiz-probe-note">
                <strong>Postiz GET request:</strong>{' '}
                {probe.postizDiscovery.performed
                  ? probe.postizDiscovery.reachable
                    ? `OK (${probe.postizDiscovery.accountCount} integrations)`
                    : `HTTP ${probe.postizDiscovery.statusCode ?? 502}`
                  : 'Requires POSTIZ_API_KEY and POSTIZ_BASE_URL'}
              </small>
            )}
          </div>
        )}

        <details>
          <summary>
            <ShieldCheck size={15} />
            {healthLabels[
              health?.items.find((i) => i.id === c.id)?.status ?? ''
            ] ?? (c.configured ? 'Configured' : 'Setup required')}
          </summary>
          <small>
            {c.gateReasons.map((r) => reasons[r] ?? r).join(' · ')}. Configured
            variables do not confirm a connection.
          </small>
          {probe && (
            <div className="op-rate-guidance">
              <small>
                <strong>Rate limit:</strong>{' '}
                {probe.rateLimitGuidance.limitSummary}
              </small>
              <small>
                <strong>
                  Retries ({probe.rateLimitGuidance.backoffStrategy}, maximum{' '}
                  {probe.rateLimitGuidance.maxRetries}):
                </strong>{' '}
                {probe.rateLimitGuidance.retryPolicy}
              </small>
            </div>
          )}
          <code>{c.configKeys.join('\n')}</code>
        </details>
      </article>
    );
  }

  const needsSignIn = [catalog.error, probeError, routingError].includes(SIGN_IN_REQUIRED);
  return (
    <div className="op op-page">
      {needsSignIn && <LocalSignIn />}
      <div className="coverage-meter-row">
        <CoverageMeter />
        <Link href="/onboarding" className="coverage-setup-link">Set up sources and providers</Link>
      </div>
      <div className="op-heading op-between">
        <div>
          <span className="op-kicker">Distribution</span>
          <h1>{t('Connectors')}</h1>
          <p>Check credentials and choose a route for each channel without publishing.</p>
        </div>
        <div className="op-row">
          {['Connectors', 'Channels'].map((v, i) => (
            <button
              type="button"
              key={v}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v} · {i ? channelCatalog.length : catalog.data.length}
            </button>
          ))}
        </div>
      </div>

      <section
        className="op-card op-wizard"
        data-setup-wizard="true"
        aria-label="Guided Dry-Run Setup Wizard"
      >
        <div className="op-between op-wizard-head">
          <div className="op-row">
            <Compass size={17} aria-hidden="true" />
            <div>
              <h2>Guided Dry-Run Setup Wizard</h2>
              <p>Prepare a primary provider locally in 3 steps without entering secrets or sending live posts.</p>
            </div>
          </div>
          <span className="op-probe-gate" data-live-gate="dry-run">
            Dry-Run only
          </span>
        </div>

        <ol className="op-wizard-steps" aria-label="Setup steps">
          {(
            [
              [1, 'Choose provider'],
              [2, 'Env checklist'],
              [3, 'Probe & handoff'],
            ] as const
          ).map(([stepNum, label]) => (
            <li key={stepNum}>
              <button
                type="button"
                className="op-wizard-step-btn"
                aria-current={wizardStep === stepNum ? 'step' : undefined}
                data-wizard-step={stepNum}
                onClick={() => setWizardStep(stepNum)}
              >
                <span className="op-wizard-step-num">{stepNum}</span>
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ol>

        {wizardStep === 1 && (
          <div className="op-wizard-pane" data-wizard-pane="1">
            <fieldset className="op-wizard-providers" aria-label="Primary providers">
              {primaryProviders.map(({ id, name }) => {
                const meta = wizardProviderMeta[id];
                const isSelected = wizardProvider === id;
                const groupStatus = getGroupReadiness(id);
                const pillTone =
                  groupStatus.readiness === 'ready'
                    ? 'ready-dry-run'
                    : groupStatus.readiness === 'missing-config'
                      ? 'env-missing'
                      : 'configured-gated';
                const pillText =
                  groupStatus.readiness === 'ready'
                    ? 'Ready for dry-run'
                    : groupStatus.missingCount > 0
                      ? `${groupStatus.missingCount} missing var${groupStatus.missingCount === 1 ? '' : 's'}`
                      : dryRunReadinessLabels[groupStatus.readiness];
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={isSelected}
                    data-wizard-provider={id}
                    data-dry-run-readiness={groupStatus.readiness}
                    className={`op-wizard-provider-card${isSelected ? ' active' : ''}`}
                    onClick={() => {
                      setWizardProvider(id);
                      setWizardEnvCopied(false);
                    }}
                  >
                    <strong className="op-provider-heading">
                      <ProviderLogo id={id === 'native' ? 'native_x' : id} size={16} />
                      {name}
                    </strong>
                    <small>{meta.summary}</small>
                    <span
                      className="op-wizard-provider-status"
                      data-wizard-provider-readiness={id}
                    >
                      <span className={'op-probe-pill ' + pillTone}>
                        {pillText}
                      </span>
                      <span className="op-probe-gate" data-live-gate="dry-run">
                        Live gate off
                      </span>
                    </span>
                  </button>
                );
              })}
            </fieldset>

            <div className="op-wizard-provider-detail">
              {wizardGroupConnectors.length > 1 && (
                <label className="op-wizard-subselect">
                  <span>Adapter to inspect</span>
                  <select
                    aria-label={`Adapter for ${wizardMeta.name}`}
                    value={activeWizardConnectorId}
                    onChange={(event) => {
                      setWizardSubConnector({
                        ...wizardSubConnector,
                        [wizardProvider]: event.target.value,
                      });
                      setWizardEnvCopied(false);
                    }}
                  >
                    {wizardGroupConnectors.map((item) => (
                      <option key={item.id} value={item.id}>
                        {provider(item.id)} ({item.id})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="op-wizard-channels">
                <small>
                  Supported channels ({wizardSupportedChannels.length})
                </small>
                <div className="op-env-pill-row">
                  {wizardSupportedChannels.map((ch) => (
                    <span key={ch} className="op-tag">
                      {channel(ch)}
                    </span>
                  ))}
                </div>
              </div>

              <p className="op-wizard-note" data-x-threads-note="true">
                X and Threads stay separate: each channel keeps its own copy, character limits, and routing rules.
              </p>
              {NATIVE_PAYLOAD_SAMPLES[activeWizardConnectorId] && (
                <div
                  className="op-native-payload-sample"
                  data-native-payload-sample={activeWizardConnectorId}
                >
                  <div className="op-between op-payload-head">
                    <div className="op-row">
                      <b>Dry-run payload shape</b>
                      <span className="op-tag approved_once">
                        Dry-Run only · no live request
                      </span>
                    </div>
                    <small>
                      Example built from the Composer options for{' '}
                      {provider(activeWizardConnectorId)}
                    </small>
                  </div>
                  <pre className="op-payload-pre">
                    {JSON.stringify(
                      NATIVE_PAYLOAD_SAMPLES[activeWizardConnectorId],
                      null,
                      2,
                    )}
                  </pre>
                </div>
              )}
            </div>

            <div className="op-wizard-footer">
              <small>Postiz compatibility remains available in the advanced collapsible section below.</small>
              <button
                type="button"
                className="op-primary"
                onClick={() => setWizardStep(2)}
              >
                Continue to env checklist
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {wizardStep === 2 && (
          <div className="op-wizard-pane" data-wizard-pane="2">
            <div className="op-between op-wizard-env-head">
              <div>
                <strong>
                  Required environment variables for {provider(activeWizardConnectorId)}
                </strong>
                <small>
                  {wizardMissingEnvVars.length === 0
                    ? `All ${wizardRequiredEnvVars.length} variables detected in local runtime.`
                    : `${wizardRequiredEnvVars.length - wizardMissingEnvVars.length} of ${wizardRequiredEnvVars.length} set · dry-run only`}
                </small>
              </div>
              <div className="op-row op-wizard-snippet-actions">
                <span
                  className={
                    'op-probe-pill ' +
                    (activeWizardReadiness === 'ready'
                      ? 'ready-dry-run'
                      : activeWizardReadiness === 'missing-config'
                        ? 'env-missing'
                        : 'configured-gated')
                  }
                  data-wizard-env-readiness={activeWizardReadiness}
                >
                  {activeWizardReadiness === 'ready'
                    ? 'Ready for dry-run'
                    : `${wizardMissingEnvVars.length} missing var${wizardMissingEnvVars.length === 1 ? '' : 's'}`}
                </span>
                <span className="op-probe-gate" data-live-gate="dry-run">
                  Live gate off
                </span>
                <span className="op-tag approved_once" data-wizard-no-secrets="true">
                  No secret values
                </span>
                <button
                  type="button"
                  className="op-safety-copy-btn"
                  data-wizard-copy-env="true"
                  onClick={() => void copyWizardEnvTemplate()}
                >
                  {wizardEnvCopied ? <Check size={13} /> : <Copy size={13} />}
                  {wizardEnvCopied
                    ? 'Copied snippet'
                    : wizardSnippetFormat === 'env'
                      ? 'Copy .env.local template'
                      : 'Copy snippet'}
                </button>
              </div>
            </div>

            <ul className="op-wizard-env-list" data-wizard-env-list="true">
              {wizardRequiredEnvVars.map((envKey) => {
                const isMissing = wizardMissingEnvVars.includes(envKey);
                const isCopied = copiedEnvKey === envKey;
                return (
                  <li key={envKey} className="op-wizard-env-item">
                    <code>{envKey}</code>
                    <div className="op-row op-wizard-env-item-meta">
                      <span className={isMissing ? 'op-env-pill missing' : 'op-env-pill ok'}>
                        {isMissing ? 'Missing in runtime' : 'Set in runtime'}
                      </span>
                      <button
                        type="button"
                        className="op-wizard-copy-var-btn"
                        data-wizard-copy-var={envKey}
                        aria-label={`Copy variable name ${envKey}`}
                        onClick={() => void copySingleEnvVarName(envKey)}
                      >
                        {isCopied ? <Check size={12} /> : <Copy size={12} />}
                        {isCopied ? 'Copied' : 'Copy name'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <fieldset className="op-wizard-format-bar" aria-label="Snippet format">
              {(
                [
                  ['env', '.env.local'],
                  ['export', 'Shell export'],
                  ['names', 'Var names only'],
                ] as const
              ).map(([fmt, label]) => (
                <button
                  key={fmt}
                  type="button"
                  aria-pressed={wizardSnippetFormat === fmt}
                  data-wizard-snippet-format={fmt}
                  onClick={() => {
                    setWizardSnippetFormat(fmt);
                    setWizardEnvCopied(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </fieldset>

            <pre className="op-wizard-template" data-wizard-env-template="true">
              {wizardEnvTemplate}
            </pre>

            <p className="op-wizard-note">
              Secrets are never entered or stored in the browser UI. Add placeholders to your local <code>.env.local</code> file; all live publish gates remain off.
            </p>

            <div className="op-wizard-footer">
              <button type="button" onClick={() => setWizardStep(1)}>
                Back to providers
              </button>
              <button
                type="button"
                className="op-primary"
                onClick={() => setWizardStep(3)}
              >
                Continue to dry-run probe
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {wizardStep === 3 && (
          <div className="op-wizard-pane" data-wizard-pane="3">
            <div className="op-between op-wizard-probe-bar">
              <div>
                <strong>Dry-run probe for {provider(activeWizardConnectorId)}</strong>
                <small>Runs POST /api/v1/connectors/probe locally with zero external mutations.</small>
              </div>
              <button
                type="button"
                className="op-primary"
                data-wizard-run-probe="true"
                disabled={probingId === activeWizardConnectorId || probeBusy}
                onClick={() => void runDryRunProbe(activeWizardConnectorId)}
              >
                <RefreshCw
                  size={14}
                  className={probingId === activeWizardConnectorId ? 'op-spin' : ''}
                />
                {probingId === activeWizardConnectorId ? 'Probing…' : 'Run dry-run probe'}
              </button>
            </div>

            <div className="op-wizard-summary" data-wizard-probe-summary="true">
              <div>
                <small>Dry-run readiness</small>
                {activeWizardProbe ? (
                  <span
                    className={
                      'op-probe-pill ' +
                      (activeWizardReadiness === 'ready'
                        ? 'ready-dry-run'
                        : activeWizardReadiness === 'missing-config'
                          ? 'env-missing'
                          : 'configured-gated')
                    }
                    data-wizard-dry-run-readiness={activeWizardReadiness}
                  >
                    {dryRunReadinessLabels[activeWizardReadiness]}
                  </span>
                ) : (
                  <span className="op-tag">Not probed yet</span>
                )}
              </div>
              <div>
                <small>Live publishing gate</small>
                <strong data-live-gate="dry-run">Live gate off (dry-run only)</strong>
              </div>
              <div>
                <small>Missing variables</small>
                <strong data-wizard-missing-vars={wizardMissingEnvVars.length}>
                  {wizardMissingEnvVars.length === 0
                    ? 'None (all set)'
                    : `${wizardMissingEnvVars.length} missing`}
                </strong>
              </div>
              <div>
                <small>Fallback route</small>
                <strong>
                  {activeWizardProbe?.fallbackRoute.primaryAlternative
                    ? provider(activeWizardProbe.fallbackRoute.primaryAlternative)
                    : 'Manual dry-run'}
                </strong>
              </div>
            </div>

            {activeWizardProbe && (
              <p className="op-wizard-note">
                <strong>Rate limit guidance:</strong>{' '}
                {activeWizardProbe.rateLimitGuidance.limitSummary}
              </p>
            )}

            <div className="op-wizard-footer">
              <button type="button" onClick={() => setWizardStep(2)}>
                Back to env checklist
              </button>
              <Link
                href="/"
                className="op-wizard-composer-link"
                data-wizard-open-composer="true"
              >
                {t('Open in Composer')}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </section>

      <section
        className="op-card op-health op-readiness-panel"
        data-health-readiness="true"
      >
        <div className="op-between op-readiness-head">
          <div className="op-row">
            <ShieldCheck size={18} />
            <strong>Accounts and credentials</strong>
            <span className="op-probe-gate" data-live-gate="dry-run">
              Dry-Run only
            </span>
          </div>
          <button
            type="button"
            className="op-primary"
            data-run-probe="true"
            disabled={probeBusy}
            onClick={() => void runDryRunProbe()}
          >
            <RefreshCw size={14} className={probeBusy ? 'op-spin' : ''} />
            {probeBusy ? 'Checking…' : t('Check connections')}
          </button>
        </div>

        <div className="op-row op-readiness-pills">
          {probeReport ? (
            <>
              <span
                className="op-probe-pill ready-dry-run"
                data-probe-summary="ready-dry-run"
              >
                {probeReport.summary['ready-dry-run']} · ready for dry-run
              </span>
              <span
                className="op-probe-pill configured-gated"
                data-probe-summary="configured-gated"
              >
                {probeReport.summary['configured-gated']} · ready for dry-run, live gate off
              </span>
              <span
                className="op-probe-pill env-missing"
                data-probe-summary="env-missing"
              >
                {probeReport.summary['env-missing']} · setup required
              </span>
            </>
          ) : (
            <small>Checking connections in read-only mode…</small>
          )}
          {health ? (
            Object.entries(health.summary).map(([key, n]) => (
              <span key={key} className={'op-tag ' + key}>
                {n} · {healthLabels[key]}
              </span>
            ))
          ) : (
            <small>{failure || 'Checking connections…'}</small>
          )}
        </div>

        {probeReport && (
          <div className="op-readiness-grid" data-readiness-spotlight="true">
            {primaryProviders.map(({ name, id }) => {
              const accounts = Object.values(probeMap).filter(
                (entry) => entry.connectorId === id || entry.connectorId.startsWith(id + '_'),
              );
              const item =
                accounts.find((entry) => entry.connectorId === selectedAccounts[id]) ??
                accounts[0];
              if (!item) return null;
              return (
                <div
                  key={id}
                  className="op-readiness-card"
                  data-readiness-card={item.connectorId}
                  data-dry-run-readiness={item.dryRunReadiness ?? (item.missingEnvVars.length === 0 ? 'ready' : 'missing-config')}
                >
                  <div className="op-between">
                    <strong className="op-readiness-title">
                      <ProviderLogo id={item.connectorId} size={16} />
                      {name}
                    </strong>
                    <span
                      className={'op-probe-pill ' + item.status}
                      data-probe-status={item.status}
                    >
                      {probeLabels[item.status]}
                    </span>
                  </div>
                  {accounts.length > 1 && (
                    <select
                      aria-label={`Connector for ${name}`}
                      value={item.connectorId}
                      onChange={(event) => setSelectedAccounts({
                        ...selectedAccounts,
                        [id]: event.target.value,
                      })}
                    >
                      {accounts.map(({ connectorId }) => (
                        <option key={connectorId} value={connectorId}>
                          {provider(connectorId)}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="op-row op-readiness-meta">
                    <span className="op-probe-gate" data-live-gate={item.liveGate}>
                      Live gate off
                    </span>
                    <small data-fallback-route="true">
                      Fallback:{' '}
                      {item.fallbackRoute.primaryAlternative
                        ? provider(item.fallbackRoute.primaryAlternative)
                        : 'Manual dry-run'}
                    </small>
                  </div>
                  <div className="op-env-pill-row" data-missing-env="true">
                    {item.missingEnvVars.length > 0 ? (
                      item.missingEnvVars.map((envName) => (
                        <code key={envName} className="op-env-pill missing">
                          {envName}
                        </code>
                      ))
                    ) : (
                      <span className="op-env-pill ok">
                        All variables set
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {probeReport?.notion && (
          <div
            className="op-notion-readiness-strip"
            data-connectors-notion-readiness={probeReport.notion.dryRunReadiness}
          >
            <div className="op-row">
              <strong>Notion Publisher DB</strong>
              <span
                className={
                  'op-probe-pill ' +
                  (probeReport.notion.dryRunReadiness === 'ready'
                    ? 'ready-dry-run'
                    : 'env-missing')
                }
                data-dry-run-readiness={probeReport.notion.dryRunReadiness}
              >
                {probeReport.notion.dryRunReadiness === 'ready'
                  ? 'Ready for dry-run'
                  : `Missing ${probeReport.notion.missingEnvVars.length} vars`}
              </span>
              <span className="op-probe-gate" data-live-gate="dry-run">
                Writeback blocked
              </span>
            </div>
            <div className="op-row op-env-pill-row">
              {probeReport.notion.missingEnvVars.length > 0 ? (
                probeReport.notion.missingEnvVars.map((envName) => (
                  <code key={envName} className="op-env-pill missing">
                    {envName}
                  </code>
                ))
              ) : (
                <span className="op-env-pill ok">All variables set</span>
              )}
              <Link href="/sources#notion-bridge" className="op-inline-link">
                Open Sources bridge
              </Link>
            </div>
          </div>
        )}

        {probeNotice && (
          <output className="op-notice" data-probe-notice="true">
            {probeNotice}
          </output>
        )}
        {!needsSignIn && probeError && <p role="alert">{probeError}</p>}
        {health && <small>{health.warnings.join(' ')}</small>}
      </section>

      <section className="op-card op-routing-editor">
        <div className="op-between">
          <div>
            <h2>
              <SlidersHorizontal size={17} />
              Channel routing
            </h2>
            <p>
              Choose a primary connector and fallbacks for this workspace. Individual requests can override this order.
            </p>
          </div>
          {routing && routing.items.length > 0 && (
            <div className="op-row">
              <small>Custom routes:</small>
              {routing.items.map((rule) => (
                <button
                  type="button"
                  key={rule.channelId}
                  aria-pressed={routingChannel === rule.channelId}
                  onClick={() => selectRoutingChannel(rule.channelId)}
                >
                  {channel(rule.channelId)} · {provider(rule.effectiveOrder[0])}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="op-row op-routing-controls">
          <label className="op-routing-select">
            Channel
            <select
              aria-label="Routing rule channel"
              value={routingChannel}
              disabled={!configurableChannels.length || routingBusy}
              onChange={(e) => selectRoutingChannel(e.target.value)}
            >
              {configurableChannels.map((id) => {
                const customized = routing?.items.some(
                  (r) => r.channelId === id,
                );
                return (
                  <option key={id} value={id}>
                    {channel(id)}
                    {customized ? ' · Custom' : ''}
                  </option>
                );
              })}
            </select>
          </label>
          <div className="op-row">
            <button
              type="button"
              className="op-primary"
              disabled={routingBusy || !activeOrder.length || !isDirty}
              onClick={() => void saveRoutingOrder()}
            >
              <Save size={14} />
              {t('Save order')}
            </button>
            <button
              type="button"
              disabled={routingBusy || (!savedRule && !isDirty)}
              onClick={() => void resetRoutingOrder()}
            >
              <RotateCcw size={14} />
              Restore defaults
            </button>
          </div>
        </div>

        {activeOrder.length > 0 ? (
          <ol className="op-routing-list">
            {activeOrder.map((connectorId, index) => {
              const info = catalog.data.find((c) => c.id === connectorId);
              return (
                <li key={connectorId} className="op-routing-item">
                  <div className="op-row">
                    <span className={'op-tag ' + (index === 0 ? 'route' : '')}>
                      {index === 0 ? '#1 Primary' : `#${index + 1} Fallback`}
                    </span>
                    <strong>{provider(connectorId)}</strong>
                    <code className="op-inline-code">{connectorId}</code>
                    {info && <Badge value={info.capabilityMode} />}
                  </div>
                  <div className="op-row">
                    {index > 0 && (
                      <button
                        type="button"
                        disabled={routingBusy}
                        onClick={() => promotePrimary(index)}
                      >
                        Make primary
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Move up ${provider(connectorId)}`}
                      disabled={routingBusy || index === 0}
                      onClick={() => moveConnector(index, -1)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move down ${provider(connectorId)}`}
                      disabled={routingBusy || index === activeOrder.length - 1}
                      onClick={() => moveConnector(index, 1)}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <small>Loading available connectors…</small>
        )}

        {routingNotice && <output className="op-notice">{routingNotice}</output>}
        {!needsSignIn && routingError && <p role="alert">{routingError}</p>}
      </section>

      <details className="op-disclosure">
        <summary>
          <strong>Postiz compatibility (advanced · drafts only · AGPL isolation)</strong>
        </summary>
        <section
          className="op-card op-postiz-inspector"
          data-postiz-inspector="true"
        >
          <div className="op-between">
            <div>
              <h2>
                <FileCode2 size={17} />
                Local Postiz request preview
              </h2>
              <p>
                Build and check a draft locally for{' '}
                <code>/api/public/v1/posts</code> across all{' '}
                {postizIntegrations.length} Postiz integrations. Convert Lima time to UTC and preview a curl command without sending a POST request.
              </p>
            </div>
            <div className="op-row">
              <span className="op-tag dry_run">Draft only · type: draft</span>
              <span className="op-tag read_only">AGPL isolation</span>
            </div>
          </div>

          <div className="op-postiz-boundary">
            <ShieldAlert size={15} />
            <small>
              Open Publisher uses the public Postiz REST API to read integrations with GET{' '}
              <code>/api/public/v1/integrations</code> and builds drafts locally. It includes no AGPL source code, sends no POST requests and uses the placeholder <code>&lt;POSTIZ_API_KEY&gt;</code>.
            </small>
          </div>

          <div className="op-postiz-grid">
            <div className="op-postiz-controls">
              <label>
                Postiz integration ({postizIntegrations.length})
                <select
                  aria-label="Postiz integration"
                  value={postizVariantId}
                  onChange={(e) => {
                    setPostizVariantId(e.target.value);
                    setPostizServerResult(null);
                  }}
                >
                  {postizIntegrations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.id} ({channel(item.channelId)})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Postiz account ID (integrationId)
                <input
                  aria-label="Postiz account ID"
                  value={postizAccountId}
                  onChange={(e) => {
                    setPostizAccountId(e.target.value);
                    setPostizServerResult(null);
                  }}
                  maxLength={120}
                />
              </label>
              <label>
                Schedule in America/Lima (UTC-5)
                <input
                  type="datetime-local"
                  aria-label="Postiz schedule (America/Lima)"
                  value={postizScheduleLima}
                  onChange={(e) => {
                    setPostizScheduleLima(e.target.value);
                    setPostizServerResult(null);
                  }}
                />
              </label>
              <label>
                Test media (local validation)
                <select
                  aria-label="Postiz test media"
                  value={postizMediaPreset}
                  onChange={(e) => {
                    setPostizMediaPreset(
                      e.target.value as 'none' | 'photo' | 'video',
                    );
                    setPostizServerResult(null);
                  }}
                >
                  <option value="none">No attachments (text only)</option>
                  <option value="photo">Sample photo (image/jpeg)</option>
                  <option value="video">Sample video (video/mp4)</option>
                </select>
              </label>
              <label>
                Sample title
                <input
                  aria-label="Postiz preview title"
                  value={postizTitle}
                  onChange={(e) => {
                    setPostizTitle(e.target.value);
                    setPostizServerResult(null);
                  }}
                  maxLength={140}
                />
              </label>
              <label>
                Sample text
                <textarea
                  aria-label="Postiz preview text"
                  rows={3}
                  value={postizText}
                  onChange={(e) => {
                    setPostizText(e.target.value);
                    setPostizServerResult(null);
                  }}
                />
              </label>
              {['Devto', 'Medium', 'Listmonk'].includes(
                selectedPostizIntegration.channelId,
              ) && (
                <label>
                  {selectedPostizIntegration.channelId === 'Devto'
                    ? 'Dev.to tags (comma-separated)'
                    : selectedPostizIntegration.channelId === 'Medium'
                      ? 'Medium subtitle'
                      : 'Listmonk preview text'}
                  <input
                    aria-label="Additional Postiz metadata"
                    value={postizExtra}
                    onChange={(e) => {
                      setPostizExtra(e.target.value);
                      setPostizServerResult(null);
                    }}
                    maxLength={200}
                  />
                </label>
              )}
              <button
                type="button"
                className="op-primary"
                data-postiz-compile="true"
                disabled={postizBusy}
                onClick={() => void compilePostizViaApi()}
              >
                <Terminal size={14} />
                {postizBusy
                  ? 'Validating on server…'
                  : 'Compile and validate via API'}
              </button>
              {postizApiError && <p role="alert">{postizApiError}</p>}
            </div>

            <div className="op-postiz-output">
              <div className="op-row op-between">
                <strong>
                  Request ready{' '}
                  {postizServerResult ? '(API /api/v1/postiz/dry-run)' : '(local)'}
                </strong>
                <div className="op-row">
                  <span className="op-tag route">
                    __type:{' '}
                    {activePostizResult?.postizType ??
                      (selectedPostizIntegration.id === 'wrapcast'
                        ? 'warpcast'
                        : selectedPostizIntegration.id)}
                  </span>
                  {activePostizResult && (
                    <span
                      className="op-tag read_only"
                      data-postiz-utc={activePostizResult.schedule.utcIso}
                    >
                      <Clock3 size={12} />
                      UTC: {activePostizResult.schedule.utcIso}
                    </span>
                  )}
                  {activePostizResult &&
                  activePostizResult.validation.issues.length === 0 ? (
                    <span className="op-tag approved_once">
                      No local issues
                    </span>
                  ) : (
                    activePostizResult?.validation.issues.map((issue) => (
                      <span key={issue} className="op-tag pending">
                        {issue}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <pre data-postiz-payload="true">
                {activePostizResult
                  ? JSON.stringify(activePostizResult.payload, null, 2)
                  : '{}'}
              </pre>

              <div className="op-row op-between op-curl-head">
                <strong>
                  curl preview (<code>&lt;POSTIZ_API_KEY&gt;</code>{' '}
                  placeholder · no POST request sent)
                </strong>
                <button
                  type="button"
                  className="op-safety-copy-btn"
                  onClick={() => void copyCurlPreview()}
                >
                  {curlCopied ? <Check size={13} /> : <Copy size={13} />}
                  {curlCopied ? 'Copied' : 'Copy curl'}
                </button>
              </div>
              <pre data-postiz-curl="true" className="op-postiz-curl">
                {activePostizResult?.curlPreview ?? ''}
              </pre>
            </div>
          </div>
        </section>
      </details>

      {!needsSignIn && catalog.error && <p role="alert">{catalog.error}</p>}
      {view === 'Connectors' ? (
        <>
          <section
            className="op-group op-primary-providers-band"
            data-primary-providers-band="true"
            aria-label="Primary providers"
          >
            <div className="op-between op-band-head">
              <div>
                <span className="op-kicker">Recommended stack</span>
                <h2>Primary providers (Typefully, Postly, Composio & Native APIs)</h2>
              </div>
              <span className="op-tag route">Primary · Default routes</span>
            </div>
            <div className="op-providers">
              {catalog.data
                .filter((c) => isPrimaryProviderConnector(c.id))
                .map((c) => renderConnectorCard(c, 'primary'))}
            </div>
          </section>

          {layers.map(([title, ...keys]) => {
            const extraConnectors = catalog.data.filter(
              (c) =>
                keys.includes(c.layer) &&
                !isPrimaryProviderConnector(c.id) &&
                !isPostizConnector(c.id),
            );
            if (!extraConnectors.length) return null;
            return (
              <section key={title} className="op-group">
                <h2>{title} · Additional adapters</h2>
                <div className="op-providers">
                  {extraConnectors.map((c) => renderConnectorCard(c, 'catalog'))}
                </div>
              </section>
            );
          })}

          {catalog.data.some((c) => isPostizConnector(c.id)) && (
            <section
              className="op-group op-postiz-compat-band"
              data-postiz-compat-band="true"
              aria-label="Postiz compatibility layer"
            >
              <div className="op-between op-band-head">
                <div>
                  <span className="op-kicker">Optional compatibility</span>
                  <h2>Postiz compatibility layer (drafts only · AGPL isolation)</h2>
                </div>
                <span className="op-tag read_only">Secondary · Not required</span>
              </div>
              <div className="op-providers">
                {catalog.data
                  .filter((c) => isPostizConnector(c.id))
                  .map((c) => renderConnectorCard(c, 'compat'))}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <div className="op-tools op-row">
            <Link href="/formats" className="op-inline-link" data-formats-link="true">View channel formats and limits</Link>
            <label className="op-search">
              <Search size={16} />
              <input
                type="search"
                aria-label="Search channels or connectors"
                placeholder="Search channels or connectors"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => choose(e.target.value)}
            >
              {['All', ...new Set(channelCatalog.map((c) => c.category))].map(
                (c) => (
                  <option key={c}>{c}</option>
                ),
              )}
            </select>
            <small>
              {visible.length} of {channelCatalog.length} channels
            </small>
          </div>
          <section className="op-card op-matrix">
            <div>
              <b>Channel</b>
              <b>Primary route</b>
              <b>Alternatives</b>
              <b>Coverage</b>
            </div>
            {visible.map((c) => {
              const [primary, ...others] = routes(catalog.data, c.id);
              return (
                <div key={c.id}>
                  <strong>
                    <Logo id={c.id} />
                    {c.name}
                    {channelCoverageState(c) !== 'covered' && (
                      <em className="gap-label" data-gap-label={channelCoverageState(c)}>
                        {coverageLabels[channelCoverageState(c)]}
                      </em>
                    )}
                  </strong>
                  <span>
                    {primary ? provider(primary.id) : 'No available route'}
                  </span>
                  <span>
                    {others.map((o) => provider(o.id)).join(' · ') ||
                      'No fallback'}
                  </span>
                  {primary ? (
                    <Badge value={primary.capabilityMode} />
                  ) : (
                    <span className="op-tag">Catalog only</span>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}
      <ProviderInstancesPanel />
      <BrandsPanel />
    </div>
  );
}
