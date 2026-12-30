import { GET as listApprovals } from '../approvals/route';
import { approvalFilters } from '../../../../lib/server/a3-approvals';
import { POST as preflightDraft } from '../drafts/[id]/preflight/route';
import { GET as listConnectors } from '../connectors/route';
import { POST as probeConnectorHealth } from '../connectors/probe/route';
import { GET as listRoutingRules } from '../routing-rules/route';
import { GET as listPresets } from '../presets/route';
import { GET as listSnippets } from '../snippets/route';
import { GET as listSchedulingWindows } from '../scheduling-windows/route';
import { GET as listEvergreenRules } from '../evergreen/route';
import { POST as previewEvergreenSchedule } from '../evergreen/preview/route';
import { SNIPPET_CATEGORIES } from '../../../../lib/server/content-snippets';
import { GET as getAnalytics } from '../analytics/route';
import { GET as getSafetyAuditRoute } from '../safety-audit/route';
import { ANALYTICS_RANGES } from '../../../../lib/analytics-core';
import { GET as listQueue } from '../queue/route';
import { GET as listMediaAssets } from '../media/route';
import { DELETE as deleteUnusedMediaAsset } from '../media/[id]/route';
import { GET as planMediaVariants } from '../media/[id]/variant-plan/route';
import { GET as exportQueue } from '../queue/export/route';
import { HANDOFF_FORMATS } from '../../../../lib/campaign-handoff';
import { POST as orchestrate } from '../drafts/[id]/orchestrate/route';
import {
  connectorIds,
  selection,
} from '../../../../lib/server/orchestrator';
import { GET as verifySet } from '../sets/[id]/verify/route';
import { GET as listSets, POST as createSet } from '../sets/route';
import { GET as getSet, PATCH as updateSet } from '../sets/[id]/route';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { ApiError, context, handle } from '../../../../lib/server/context';
import { readInput } from '../../../../lib/server/drafts';
import { GET as session } from '../session/route';
import { GET as notionInventory } from '../notion/route';
import { GET as notionBridgePreview } from '../notion/bridge/route';
import { POST as notionImport } from '../notion/import/route';
import {
  GET as notionCompare,
  POST as notionPull,
  PUT as notionPush,
  PATCH as notionReconcile,
} from '../drafts/[id]/notion/route';
import {
  GET as typefullyStatus,
  POST as typefullyCreate,
} from '../drafts/[id]/typefully/route';
import { GET as channels } from '../channels/route';
import { GET as connections } from '../connections/route';
import { GET as listDrafts, POST as createDraft } from '../drafts/route';
import { GET as getDraft, PATCH as updateDraft } from '../drafts/[id]/route';
import { POST as reviewDraft } from '../drafts/[id]/review/route';
import {
  DELETE as removeTeamMember,
  GET as listTeamMembers,
  POST as inviteTeamMember,
} from '../team/route';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return handle(async () => {
    await context(request);
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin)
      throw new ApiError(403, 'origin_rejected', 'Origen no permitido.');
    const parsedBody = await readInput(request);
    const server = new McpServer({ name: 'open-publisher', version: '0.4.0' });
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    // Reuse the API handlers: authorization, optimistic concurrency and validation
    // remain identical across browser, CLI and MCP. No internal network hop.
    function apiRequest(path: string, method = 'GET', body?: unknown) {
      const headers = new Headers(request.headers);
      headers.delete('content-length');
      headers.set('content-type', 'application/json');
      return new Request(new URL('/api/v1/' + path, request.url), {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    }
    async function result(response: Promise<Response>) {
      const resolved = await response;
      const body = (await resolved.json()) as Record<string, unknown>;
      return {
        ...(resolved.ok ? { structuredContent: body } : { isError: true }),
        content: [{ type: 'text' as const, text: JSON.stringify(body) }],
      };
    }
    const read = {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    };
    const write = {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    };
    const content = {
      title: z.string().max(200),
      body: z.string().max(100000),
      publicationSet: z.object({ id: z.uuid(), revision: z.number().int().positive() }).nullable().optional().describe('Pin the account snapshot of a native publication set revision; null clears it, omission preserves it. Does not publish.'),
      mediaIds: z
        .array(z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/))
        .max(100)
        .optional()
        .describe(
          'Ordered IDs of completed private uploads belonging to this draft. Omit to preserve attachments; [] removes them. Create the draft before uploading; changes invalidate approval.',
        ),
      channelSettings: z
        .record(z.string(), z.string())
        .optional()
        .describe(
          'Channel-specific fields: reddit_title, reddit_subreddit, reddit_kind (self/link), reddit_link and reddit_flair. Local preview fields: devto_tags (comma separated), first_comment, first_comment_<Channel> (X, LinkedIn, Instagram, Threads, Bluesky, YouTube, Mastodon), gumroad_price_cents, gumroad_tags, github_repo, github_tag, event_start, event_end, event_location. Omission preserves existing settings on updates.',
        ),
      versions: z.record(
        z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
        z.string().max(100000),
      ),
    };
    const identity = { id: z.string().min(1).max(100) };
    const teamEmail = z.email().max(254);
    const revision = z.number().int().positive();
    const params = (id: string) => ({ params: Promise.resolve({ id }) });
    server.registerTool('list_approvals', {
      description: 'List one-time human decisions, including expired and superseded revisions. Never grants approval.',
      inputSchema: approvalFilters, annotations: read,
    }, (filters) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
      return result(listApprovals(apiRequest('approvals?' + query)));
    });
    server.registerTool('preflight_draft', {
      description: 'Check captions, media, alternatives, duplicates and one-time approvals without creating a dispatch or consuming approval.',
      inputSchema: { id: z.uuid(), ...selection }, annotations: read,
    }, ({ id, ...input }) => result(preflightDraft(apiRequest('drafts/' + id + '/preflight', 'POST', input), params(id))));
    server.registerTool('list_connectors', {
      description: 'List available channels, configuration presence and closed live gates.',
      inputSchema: {}, annotations: read,
    }, () => result(listConnectors(apiRequest('connectors'))));
    server.registerTool('probe_connector_health', {
      description: 'Run a read-only dry-run health probe for all 27 connectors or a single connectorId. Returns status (ready-dry-run | env-missing | configured-gated), required/missing env var NAMES only (never values), live-gate status (dry-run), fallback route, rate-limit/retry guidance, and read-only Postiz GET /integrations discovery when Postiz is configured. Never mutates or POSTs to any external service.',
      inputSchema: {
        connectorId: z
          .enum(connectorIds)
          .optional()
          .describe('Optional connector ID to probe; omit to probe all 27 connectors.'),
      },
      annotations: { ...read, openWorldHint: true },
    }, ({ connectorId }) =>
      result(
        probeConnectorHealth(
          apiRequest(
            'connectors/probe',
            'POST',
            connectorId ? { connectorId } : {},
          ),
        ),
      ),
    );
    server.registerTool('list_routing_rules', {
      description: 'List workspace connector routing priority rules per channel along with default fallback orders. Read-only; never publishes.',
      inputSchema: {}, annotations: read,
    }, () => result(listRoutingRules(apiRequest('routing-rules'))));
    server.registerTool('list_campaign_presets', {
      description: 'List built-in starter and workspace-saved campaign channel presets with preferred connectors and stagger modes. Read-only; never publishes.',
      inputSchema: {}, annotations: read,
    }, () => result(listPresets(apiRequest('presets'))));
    server.registerTool('list_content_snippets', {
      description: 'List built-in starter and workspace-saved reusable content snippets (CTAs, hashtags, first-comment templates, bios). Read-only; never publishes.',
      inputSchema: {
        category: z.enum(SNIPPET_CATEGORIES).optional(),
        channel: z.string().trim().min(1).max(80).optional(),
      },
      annotations: read,
    }, ({ category, channel }) => {
      const query = new URLSearchParams();
      if (category) query.set('category', category);
      if (channel) query.set('channel', channel);
      const suffix = query.toString();
      return result(
        listSnippets(apiRequest('snippets' + (suffix ? '?' + suffix : ''))),
      );
    });
    server.registerTool('get_publisher_analytics', {
      description: 'Read local dry-run orchestration analytics, channel and connector readiness breakdown, A3 approval funnel, preflight telemetry, and America/Lima daily volume. Never reports external social engagement or publishes.',
      inputSchema: { range: z.enum(ANALYTICS_RANGES).optional() },
      annotations: read,
    }, ({ range }) =>
      result(
        getAnalytics(
          apiRequest('analytics?range=' + encodeURIComponent(range ?? '30d')),
        ),
      ),
    );
    server.registerTool('get_safety_audit', {
      description: 'Read the local Safety & Live-Gate audit: enforced dry-run state, connector env key presence (names only, never secret values), D1 migration status, Notion Publisher DB invariants, root webhook dry-run routes, and MCP summary. Read-only; never publishes.',
      inputSchema: {},
      annotations: read,
    }, () => result(getSafetyAuditRoute(apiRequest('safety-audit'))));
    server.registerTool('list_queue', {
      description: 'List local dispatch previews. Use nextCursor as after.',
      inputSchema: { status: z.string().optional(), connector: z.string().optional(), after: z.uuid().optional() },
      annotations: read,
    }, (filters) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
      return result(listQueue(apiRequest('queue?' + query)));
    });
    server.registerTool('export_campaign_handoff', {
      description: 'Export a read-only dry-run campaign handoff checklist for human A3 review in Markdown or JSON. Includes workspace summary, per-item channel & connector route, America/Lima timestamps, dry-run/live-gate status, A3 approval status, dedup keys, and copy/UTM/first-comment summaries. Never includes secrets or publishes.',
      inputSchema: {
        format: z.enum(HANDOFF_FORMATS).optional().describe('Preferred export format: markdown (default) or json. Structured output always includes the normalized report and rendered markdown.'),
        status: z.enum(['queued', 'dry_run_verified', 'partial_stub', 'blocked_by_gate', 'canceled']).optional(),
        connector: z.enum(connectorIds).optional(),
        runId: z.uuid().optional().describe('Optional dispatch run UUID to export a single campaign handoff.'),
      },
      annotations: read,
    }, async (filters) => {
      const preferredFormat = filters.format ?? 'markdown';
      const query = new URLSearchParams({ format: 'json' });
      if (filters.status) query.set('status', filters.status);
      if (filters.connector) query.set('connector', filters.connector);
      if (filters.runId) query.set('runId', filters.runId);
      const resolved = await exportQueue(apiRequest('queue/export?' + query));
      const body = (await resolved.json()) as Record<string, unknown>;
      if (!resolved.ok) {
        return {
          isError: true,
          content: [{ type: 'text' as const, text: JSON.stringify(body) }],
        };
      }
      const payload = { ...body, format: preferredFormat };
      return {
        structuredContent: payload,
        content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
      };
    });
    server.registerTool('orchestrate_draft', {
      description: 'Persist a dry run. Duplicate destinations warn by default. Set dedupPolicy to block to prevent duplicates across connectors. Set autoFallback to simulate a compatible media route. Schedules are local metadata only. Never publishes or writes to Notion.',
      inputSchema: { id: z.uuid(), ...selection }, annotations: write,
    }, ({ id, ...input }) => result(orchestrate(apiRequest('drafts/' + id + '/orchestrate', 'POST', input), params(id))));
    const setAccounts = z
      .array(
        z.object({
          provider: z.string().regex(/^[a-z0-9_-]{1,80}$/),
          accountId: z.string().min(1).max(512),
          sourceGroupId: z.string().min(1).max(512).optional(),
        }),
      )
      .max(200);
    const setContent = {
      name: z.string().min(1).max(120),
      accounts: setAccounts,
    };
    server.registerTool(
      'publisher_list_sets',
      {
        description:
          'List native publication sets in this workspace. Follow nextCursor using after. References do not grant permissions or prove connected accounts.',
        inputSchema: { after: z.uuid().optional() },
        annotations: read,
      },
      ({ after }) =>
        result(
          listSets(
            apiRequest(
              'sets' + (after ? '?after=' + encodeURIComponent(after) : ''),
            ),
          ),
        ),
    );
    server.registerTool(
      'publisher_get_set',
      {
        description:
          'Read a native publication set and its revision. Account references still require provider verification before delivery.',
        inputSchema: { id: z.uuid() },
        annotations: read,
      },
      ({ id }) => result(getSet(apiRequest('sets/' + id), params(id))),
    );
    server.registerTool(
      'publisher_verify_set',
      {
        description: 'Read current provider inventories to verify this set’s account references and group membership. Reports disconnected, missing, hidden and unavailable accounts. This snapshot does not authorize publishing.',
        inputSchema: { id: z.uuid() },
        annotations: read,
      },
      ({ id }) => result(verifySet(apiRequest('sets/' + id + '/verify'), params(id))),
    );
    server.registerTool(
      'publisher_create_set',
      {
        description:
          'Create a workspace-visible native publication set. Generate and retain a lowercase UUID before calling; repeat that ID with identical content to recover a lost response. Does not create remote social sets, attach drafts or authorize publication.',
        inputSchema: { id: z.uuid(), ...setContent },
        annotations: { ...write, idempotentHint: true },
      },
      (input) => result(createSet(apiRequest('sets', 'POST', input))),
    );
    server.registerTool(
      'publisher_update_set',
      {
        description:
          'Replace a native set name and ordered account references using its current revision. Conflicts require rereading. Does not change draft destinations or provider permissions.',
        inputSchema: { id: z.uuid(), revision, ...setContent },
        annotations: write,
      },
      ({ id, ...input }) =>
        result(updateSet(apiRequest('sets/' + id, 'PATCH', input), params(id))),
    );
    server.registerTool(
      'publisher_session',
      {
        description: 'Read your workspace and current role.',
        inputSchema: {},
        annotations: read,
      },
      () => result(session(apiRequest('session'))),
    );
    server.registerTool(
      'publisher_list_connections',
      {
        description:
          'Read connected provider accounts and groups. Read verification does not prove publishing permissions.',
        inputSchema: {},
        annotations: { ...read, openWorldHint: true },
      },
      () => result(connections(apiRequest('connections'))),
    );
    server.registerTool(
      'publisher_list_channels',
      {
        description:
          'List all mapped destination channels, categories and provider routes. Coverage is not proof of a connected account or publishing readiness.',
        inputSchema: {},
        annotations: read,
      },
      () => result(channels(apiRequest('channels'))),
    );
    server.registerTool(
      'preview_notion_publisher_bridge',
      {
        description:
          'Read-only preview of the Notion Publisher DB compatibility bridge (collection://23bda243-5b46-81f8-9470-000b99ae1182). Returns collection metadata, protected invariants (X Post and Twitter Post strictly separate, zero schema changes), and computed publisherDiff without writing to Notion.',
        inputSchema: {
          fixtureId: z
            .string()
            .min(1)
            .max(120)
            .optional()
            .describe(
              'Optional local fixture ID (e.g. fixture-launch-thread, fixture-release-digest) or Notion page ID when live read-only Notion is configured.',
            ),
        },
        annotations: read,
      },
      ({ fixtureId }) =>
        result(
          notionBridgePreview(
            apiRequest(
              'notion/bridge' +
                (fixtureId ? '?fixtureId=' + encodeURIComponent(fixtureId) : ''),
            ),
          ),
        ),
    );
    server.registerTool(
      'publisher_list_notion',
      {
        description:
          'Read the Notion CMS inventory. Use nextCursor to paginate.',
        inputSchema: { cursor: z.string().max(4096).optional() },
        annotations: { ...read, openWorldHint: true },
      },
      ({ cursor }) =>
        result(
          notionInventory(
            apiRequest(
              'notion' +
                (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
            ),
          ),
        ),
    );
    server.registerTool(
      'publisher_import_notion',
      {
        description:
          'Open a Notion record as a linked native draft. Repeated imports preserve local edits. Does not write to Notion or publish.',
        inputSchema: { pageId: z.string().min(32).max(36) },
        annotations: { ...write, idempotentHint: true, openWorldHint: true },
      },
      ({ pageId }) =>
        result(notionImport(apiRequest('notion/import', 'POST', { pageId }))),
    );
    server.registerTool(
      'publisher_compare_notion',
      {
        description:
          'Compare original, local and current Notion text by field. Returns conflicts, an outbound field plan, remoteEditedAt and recent write attempts. Read before pulling or pushing.',
        inputSchema: identity,
        annotations: { ...read, openWorldHint: true },
      },
      ({ id }) =>
        result(
          notionCompare(
            apiRequest('drafts/' + encodeURIComponent(id) + '/notion'),
            params(id),
          ),
        ),
    );
    server.registerTool(
      'publisher_pull_notion',
      {
        description:
          'Incorporate current Notion text while preserving disjoint local changes. Requires explicit local/notion choices and the compared remoteEditedAt for conflicts; rejects stale revisions or changed Notion content. Does not write to Notion or publish. Content changes reset approval.',
        inputSchema: {
          ...identity,
          revision,
          resolutions: z
            .record(z.string(), z.enum(['local', 'notion']))
            .optional(),
          remoteEditedAt: z.string().optional(),
        },
        annotations: { ...write, openWorldHint: true },
      },
      ({ id, revision, resolutions, remoteEditedAt }) =>
        result(
          notionPull(
            apiRequest('drafts/' + encodeURIComponent(id) + '/notion', 'POST', {
              revision,
              resolutions,
              remoteEditedAt,
            }),
            params(id),
          ),
        ),
    );
    server.registerTool(
      'publisher_push_notion',
      {
        description:
          'Write saved draft text to its linked Notion CMS record. First compare; incorporate or resolve remote changes before pushing. Requires the saved draft revision and remoteEditedAt from comparison. Updates only mapped text fields, converting edited rich text to plain text. A durable attempt journal blocks retries after uncertain results; compare again and seek reconciliation instead. Does not set publication controls or schedule social posts. Direct concurrent edits in Notion cannot be locked by this API.',
        inputSchema: {
          ...identity,
          revision,
          remoteEditedAt: z.string().min(1).max(100),
        },
        annotations: { ...write, destructiveHint: true, openWorldHint: true },
      },
      ({ id, revision, remoteEditedAt }) =>
        result(
          notionPush(
            apiRequest('drafts/' + encodeURIComponent(id) + '/notion', 'PUT', {
              revision,
              remoteEditedAt,
            }),
            params(id),
          ),
        ),
    );
    server.registerTool(
      'publisher_reconcile_notion',
      {
        description:
          'Administrator only: close a specific uncertain Notion write after at least two minutes. Compare first and use its current remoteEditedAt and attempt id. confirm requires Notion to contain the attempted text; keep_notion acknowledges the current remote content and cancels the old attempt without resending. Neither action changes Notion or the local draft. Compare again before any later push. Never use keep_notion as an automatic retry mechanism.',
        inputSchema: {
          ...identity,
          attemptId: z.uuid(),
          remoteEditedAt: z.string().min(1).max(100),
          action: z.enum(['confirm', 'keep_notion']),
        },
        annotations: { ...write, openWorldHint: true },
      },
      ({ id, ...input }) =>
        result(
          notionReconcile(
            apiRequest(
              'drafts/' + encodeURIComponent(id) + '/notion',
              'PATCH',
              input,
            ),
            params(id),
          ),
        ),
    );
    server.registerTool(
      'publisher_list_drafts',
      {
        description:
          'List the most recent 100 team drafts, optionally filtered by review status.',
        inputSchema: {
          status: z.enum(['draft', 'in_review', 'approved']).optional(),
        },
        annotations: read,
      },
      ({ status }) =>
        result(
          listDrafts(
            apiRequest('drafts' + (status ? '?status=' + status : '')),
          ),
        ),
    );
    server.registerTool(
      'publisher_get_draft',
      {
        description: 'Read a draft and its revision before editing.',
        inputSchema: identity,
        annotations: read,
      },
      ({ id }) =>
        result(
          getDraft(apiRequest('drafts/' + encodeURIComponent(id)), params(id)),
        ),
    );
    server.registerTool(
      'publisher_create_draft',
      {
        description:
          'Create an unpublished draft. Does not publish or schedule.',
        inputSchema: content,
        annotations: write,
      },
      (input) => result(createDraft(apiRequest('drafts', 'POST', input))),
    );
    server.registerTool(
      'publisher_update_draft',
      {
        description:
          'Update using the current revision. On conflict read again and reconcile changes; never blindly retry. Editing resets approval.',
        inputSchema: { ...identity, revision, ...content },
        annotations: write,
      },
      ({ id, ...input }) =>
        result(
          updateDraft(
            apiRequest('drafts/' + encodeURIComponent(id), 'PATCH', input),
            params(id),
          ),
        ),
    );
    server.registerTool(
      'publisher_review_draft',
      {
        description:
          'Submit, approve or return a draft. Approval requires an approver or administrator. Does not publish.',
        inputSchema: {
          ...identity,
          revision,
          action: z.enum(['submit', 'approve', 'return']),
        },
        annotations: write,
      },
      ({ id, ...input }) =>
        result(
          reviewDraft(
            apiRequest(
              'drafts/' + encodeURIComponent(id) + '/review',
              'POST',
              input,
            ),
            params(id),
          ),
        ),
    );
    server.registerTool(
      'publisher_typefully_status',
      {
        description:
          'Read private Typefully draft receipts and uncertain creation attempts for a native draft.',
        inputSchema: identity,
        annotations: read,
      },
      ({ id }) =>
        result(
          typefullyStatus(
            apiRequest('drafts/' + encodeURIComponent(id) + '/typefully'),
            params(id),
          ),
        ),
    );
    server.registerTool(
      'publisher_create_typefully_draft',
      {
        description:
          'Create one private, unscheduled text draft in a verified Typefully social set through Composio. Rejects empty posts, unconnected channels, linked Notion media and stale revisions. A durable claim prevents duplicate creation; uncertain attempts require reconciliation. Later native edits do not update the existing Typefully copy. Does not publish.',
        inputSchema: {
          ...identity,
          revision,
          socialSetId: z.number().int().positive(),
          channels: z
            .array(z.enum(['X', 'LinkedIn', 'Threads', 'Bluesky', 'Mastodon']))
            .min(1)
            .max(5),
        },
        annotations: { ...write, openWorldHint: true, idempotentHint: true },
      },
      ({ id, ...input }) =>
        result(
          typefullyCreate(
            apiRequest(
              'drafts/' + encodeURIComponent(id) + '/typefully',
              'POST',
              input,
            ),
            params(id),
          ),
        ),
    );
    server.registerTool(
      'list_evergreen_and_windows',
      {
        description:
          'List per-channel America/Lima scheduling windows and evergreen recurring rules. Read-only dry-run; never publishes.',
        inputSchema: {},
        annotations: read,
      },
      async () => {
        const windowsResponse = await listSchedulingWindows(
          apiRequest('scheduling-windows'),
        );
        const rulesResponse = await listEvergreenRules(apiRequest('evergreen'));
        const windowsBody = (await windowsResponse.json()) as {
          windows?: unknown;
        };
        const rulesBody = (await rulesResponse.json()) as { rules?: unknown };
        const ok = windowsResponse.ok && rulesResponse.ok;
        const body = ok
          ? {
              timezone: 'America/Lima',
              windows: windowsBody.windows,
              rules: rulesBody.rules,
              dryRunOnly: true,
              liveAllowed: false,
              externalCallsMade: 0,
            }
          : windowsResponse.ok
            ? rulesBody
            : windowsBody;
        return {
          ...(ok ? { structuredContent: body } : { isError: true }),
          content: [{ type: 'text' as const, text: JSON.stringify(body) }],
        };
      },
    );
    server.registerTool(
      'simulate_evergreen_schedule',
      {
        description:
          'Simulate a dry-run recurring evergreen schedule that respects per-channel America/Lima windows. Never publishes.',
        inputSchema: {
          ruleId: z.string().trim().min(1).max(80).optional(),
          title: z.string().trim().min(1).max(160).optional(),
          cadence: z.enum(['daily', 'weekly', 'biweekly', 'monthly']).optional(),
          channels: z.array(z.string().trim().min(1).max(80)).min(1).max(12).optional(),
          maxRepeats: z.number().int().min(1).max(12).optional(),
          cooldownDays: z.number().int().min(1).max(60).optional(),
          preferredHourLima: z.number().int().min(0).max(23).optional(),
          startIsoUtc: z.string().min(16).max(40).optional(),
        },
        annotations: read,
      },
      (input) =>
        result(
          previewEvergreenSchedule(
            apiRequest('evergreen/preview', 'POST', input),
          ),
        ),
    );
    server.registerTool(
      'list_media_assets',
      {
        description:
          'List workspace media metadata, draft and channel usage, dry-run compatibility checks, and separate X and Threads dimension hints. Optionally filter by media kind and search text.',
        inputSchema: {
          kind: z.enum(['image', 'video']).optional(),
          q: z.string().trim().optional(),
        },
        annotations: read,
      },
      ({ kind, q }) => {
        const query = new URLSearchParams();
        if (kind) query.set('kind', kind);
        if (q) query.set('q', q);
        return result(listMediaAssets(apiRequest('media?' + query)));
      },
    );
    server.registerTool(
      'delete_unused_media_asset',
      {
        description:
          'Remove an unused asset from the workspace library. Requires write access. Drafts and active dispatches protect referenced assets. Private storage bytes are retained.',
        inputSchema: { id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/) },
        annotations: { ...write, destructiveHint: true },
      },
      ({ id }) =>
        result(deleteUnusedMediaAsset(apiRequest('media/' + id, 'DELETE'), params(id))),
    );
    server.registerTool(
      'list_team_members',
      {
        description:
          'List workspace members and invitations. Administrator only. Read-only. Does not send email or change roles.',
        inputSchema: {},
        annotations: read,
      },
      () => result(listTeamMembers(apiRequest('team'))),
    );
    server.registerTool(
      'invite_team_member',
      {
        description:
          'Locally authorize or update an editor or approver. Requires an administrator with write scope. Returns emailSent: false and does not send email. Cannot grant administrator. Does not publish.',
        inputSchema: {
          email: teamEmail,
          role: z.enum(['editor', 'approver']),
        },
        annotations: write,
      },
      (input) => result(inviteTeamMember(apiRequest('team', 'POST', input))),
    );
    server.registerTool(
      'remove_team_member',
      {
        description:
          'Remove a non-administrator member and invitation and revoke their API tokens. Requires an administrator with write scope. Refuses administrator removal. Does not publish.',
        inputSchema: { email: teamEmail },
        annotations: { ...write, destructiveHint: true },
      },
      ({ email }) =>
        result(removeTeamMember(apiRequest('team', 'DELETE', { email }))),
    );
    server.registerTool(
      'plan_media_variants',
      {
        description:
          'Plan dry-run media variants for one asset. Returns per-channel status and a local ffmpeg or ImageMagick command. Does not transcode, upload, or publish. X and Threads stay separate from each other and from X Post and Twitter Post.',
        inputSchema: {
          id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
          channels: z.array(z.string()).max(20).optional(),
        },
        annotations: read,
      },
      ({ id, channels }) => {
        const query = new URLSearchParams();
        if (channels?.length) query.set('channels', channels.join(','));
        const suffix = query.size ? '?' + query : '';
        return result(
          planMediaVariants(
            apiRequest('media/' + id + '/variant-plan' + suffix),
            params(id),
          ),
        );
      },
    );
    await server.connect(transport);
    try {
      return await transport.handleRequest(request, { parsedBody });
    } finally {
      await server.close();
    }
  });
}
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}
export function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}
