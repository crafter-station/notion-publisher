import { sql } from 'drizzle-orm';
import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  check,
  uniqueIndex,
  primaryKey,
} from 'drizzle-orm/sqlite-core';

export const members = sqliteTable(
  'members',
  {
    workspaceId: text('workspace_id').notNull(),
    userId: text('user_id').notNull(),
    email: text('email').notNull(),
    role: text('role', {
      enum: ['administrator', 'editor', 'approver'],
    }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.userId] })],
);

export const drafts = sqliteTable(
  'drafts',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    versions: text('versions').notNull().default('{}'),
    channelSettings: text('channel_settings').notNull().default('{}'),
    mediaIds: text('media_ids').notNull().default('[]'),
    publicationSet: text('publication_set').notNull().default('null'),
    status: text('status', { enum: ['draft', 'in_review', 'approved'] })
      .notNull()
      .default('draft'),
    revision: integer('revision').notNull().default(1),
    createdBy: text('created_by').notNull(),
    updatedBy: text('updated_by').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('drafts_workspace_updated').on(table.workspaceId, table.updatedAt),
  ],
);

export const invitations = sqliteTable(
  'invitations',
  {
    workspaceId: text('workspace_id').notNull(),
    email: text('email').notNull(),
    role: text('role', { enum: ['editor', 'approver'] }).notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.email] })],
);

export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: text('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    workspaceId: text('workspace_id').notNull(),
    userId: text('user_id').notNull(),
    name: text('name').notNull(),
    access: text('access', { enum: ['read', 'write'] }).notNull(),
    createdAt: text('created_at').notNull(),
    expiresAt: text('expires_at').notNull(),
    revokedAt: text('revoked_at'),
  },
  (t) => [index('tokens_workspace_user').on(t.workspaceId, t.userId)],
);

export const notionLinks = sqliteTable(
  'notion_links',
  {
    workspaceId: text('workspace_id').notNull(),
    pageId: text('page_id').notNull(),
    draftId: text('draft_id')
      .notNull()
      .references(() => drafts.id),
    notionUrl: text('notion_url').notNull(),
    remoteEditedAt: text('remote_edited_at').notNull(),
    remoteSnapshot: text('remote_snapshot').notNull(),
    importedAt: text('imported_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.pageId] })],
);

export const typefullyDrafts = sqliteTable(
  'typefully_drafts',
  {
    workspaceId: text('workspace_id').notNull(),
    draftId: text('draft_id')
      .notNull()
      .references(() => drafts.id),
    socialSetId: integer('social_set_id').notNull(),
    revision: integer('revision').notNull(),
    state: text('state', { enum: ['creating', 'created'] }).notNull(),
    receipt: text('receipt'),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.draftId, t.socialSetId] })],
);

export const notionWrites = sqliteTable(
  'notion_writes',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id').notNull(),
    pageId: text('page_id').notNull(),
    draftId: text('draft_id')
      .notNull()
      .references(() => drafts.id),
    revision: integer('revision').notNull(),
    state: text('state', {
      enum: ['writing', 'uncertain', 'confirmed', 'cancelled'],
    }).notNull(),
    beforeSnapshot: text('before_snapshot').notNull(),
    desiredContent: text('desired_content').notNull(),
    patch: text('patch').notNull(),
    receipt: text('receipt'),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('notion_writes_active_page')
      .on(t.workspaceId, t.pageId)
      .where(sql`${t.state} IN ('writing', 'uncertain')`),
  ],
);

export const mediaUploads = sqliteTable('media_uploads', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  draftId: text('draft_id').notNull().references(() => drafts.id),
  idempotencyKey: text('idempotency_key').notNull(),
  fileName: text('file_name').notNull(),
  size: integer('size').notNull(),
  declaredType: text('declared_type').notNull(),
  variantGroup: text('variant_group'),
  width: integer('width'),
  height: integer('height'),
  durationSec: real('duration_sec'),
  uploadId: text('upload_id'),
  state: text('state', { enum: ['creating', 'uploading', 'completing', 'ready', 'aborted'] }).notNull(),
  etag: text('etag'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
}, t => [uniqueIndex('media_upload_idempotency').on(t.workspaceId, t.idempotencyKey)]);

export const mediaUploadParts = sqliteTable('media_upload_parts', {
  uploadId: text('upload_id').notNull().references(() => mediaUploads.id),
  partNumber: integer('part_number').notNull(),
  size: integer('size').notNull(),
  sha256: text('sha256').notNull(),
  etag: text('etag'),
}, t => [primaryKey({ columns: [t.uploadId, t.partNumber] })]);

export const publicationSets = sqliteTable('publication_sets', {
  id: text('id').notNull(),
  workspaceId: text('workspace_id').notNull(),
  name: text('name').notNull(),
  accounts: text('accounts').notNull().default('[]'),
  revision: integer('revision').notNull().default(1),
  createdBy: text('created_by').notNull(),
  updatedBy: text('updated_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, t => [primaryKey({ columns: [t.workspaceId, t.id] })]);

export const dispatchRuns = sqliteTable('dispatch_runs', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  draftId: text('draft_id').notNull().references(() => drafts.id),
  draftRevision: integer('draft_revision').notNull(),
  publicationSetId: text('publication_set_id'),
  targetsJson: text('targets_json').notNull(),
  mode: text('mode', { enum: ['dry_run', 'live_blocked'] }).notNull(),
  status: text('status', { enum: ['queued', 'dry_run_verified', 'partial_stub', 'blocked_by_gate', 'canceled'] }).notNull(),
  scheduledAt: text('scheduled_at'),
  requestedBy: text('requested_by').notNull(),
  notionWritebackStatus: text('notion_writeback_status').notNull(),
  notionWritebackPlanJson: text('notion_writeback_plan_json').notNull(),
  revision: integer('revision').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, t => [
  index('dispatch_draft').on(t.workspaceId,t.draftId),
  index('dispatch_workspace_created').on(t.workspaceId,t.createdAt,t.id),
  index('dispatch_workspace_schedule').on(t.workspaceId,t.status,t.scheduledAt),
  check('dispatch_mode', sql`${t.mode} IN ('dry_run','live_blocked')`),
  check('dispatch_status', sql`${t.status} IN ('queued','dry_run_verified','partial_stub','blocked_by_gate','canceled')`),
]);

export const dispatchItems = sqliteTable('dispatch_items', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => dispatchRuns.id, { onDelete: 'cascade' }),
  channelId: text('channel_id').notNull(),
  connectorId: text('connector_id').notNull(),
  accountLabel: text('account_label'),
  status: text('status', { enum: ['dry_run_ready', 'blocked_by_gate', 'missing_config', 'stub_only', 'error'] }).notNull(),
  gateReasonsJson: text('gate_reasons_json').notNull(),
  payloadPreviewJson: text('payload_preview_json').notNull(),
  diagnosticsJson: text('diagnostics_json'),
  scheduledAt: text('scheduled_at'),
  externalRef: text('external_ref'),
  createdAt: text('created_at').notNull(),
}, t => [
  index('dispatch_destination').on(t.channelId,t.accountLabel,t.runId),
  index('dispatch_run_connector').on(t.runId,t.connectorId),
  check('dispatch_item_status', sql`${t.status} IN ('dry_run_ready','blocked_by_gate','missing_config','stub_only','error')`),
]);

export const a3Approvals = sqliteTable('a3_approvals', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  draftId: text('draft_id').notNull().references(() => drafts.id),
  draftRevision: integer('draft_revision').notNull(),
  campaignLabel: text('campaign_label').notNull(),
  channelId: text('channel_id').notNull(),
  accountLabel: text('account_label').notNull().default(''),
  status: text('status', {enum:['pending','approved_once','consumed','revoked']}).notNull(),
  approvedBy: text('approved_by'),
  approvedAt: text('approved_at'),
  note: text('note').notNull().default(''),
  expiresAt: text('expires_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, t => [
  index('a3_draft_scope').on(t.workspaceId,t.draftId,t.draftRevision,t.channelId,t.accountLabel),
  uniqueIndex('a3_active_scope').on(t.workspaceId,t.draftId,t.draftRevision,t.channelId,t.accountLabel).where(sql`${t.status} IN ('pending','approved_once')`),
  check('a3_status',sql`${t.status} IN ('pending','approved_once','consumed','revoked')`),
]);

export const routingRules = sqliteTable(
  'routing_rules',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id').notNull(),
    channelId: text('channel_id').notNull(),
    connectorOrderJson: text('connector_order_json').notNull(),
    updatedBy: text('updated_by').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('routing_rules_workspace_channel').on(
      t.workspaceId,
      t.channelId,
    ),
  ],
);

export const campaignPresets = sqliteTable(
  'campaign_presets',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    channelsJson: text('channels_json').notNull(),
    preferredConnectorsJson: text('preferred_connectors_json')
      .notNull()
      .default('{}'),
    staggerMode: text('stagger_mode', {
      enum: [
        'same',
        'stagger_15m',
        'stagger_30m',
        'stagger_60m',
        'lima_windows',
      ],
    })
      .notNull()
      .default('same'),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('campaign_presets_workspace_updated').on(t.workspaceId, t.updatedAt),
    check(
      'campaign_presets_stagger_mode',
      sql`${t.staggerMode} IN ('same','stagger_15m','stagger_30m','stagger_60m','lima_windows')`,
    ),
  ],
);

export const contentSnippets = sqliteTable(
  'content_snippets',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id').notNull(),
    name: text('name').notNull(),
    category: text('category', {
      enum: ['cta', 'hashtags', 'first_comment', 'bio', 'general'],
    })
      .notNull()
      .default('general'),
    content: text('content').notNull(),
    channelScope: text('channel_scope').notNull().default(''),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('content_snippets_workspace_updated').on(t.workspaceId, t.updatedAt),
    check(
      'content_snippets_category',
      sql`${t.category} IN ('cta','hashtags','first_comment','bio','general')`,
    ),
  ],
);

export const channelSchedulingWindows = sqliteTable(
  'channel_scheduling_windows',
  {
    id: text('id').primaryKey(),
    teamId: text('team_id').notNull(),
    channel: text('channel').notNull(),
    timezone: text('timezone').notNull().default('America/Lima'),
    allowedDaysJson: text('allowed_days_json').notNull(),
    startHour: integer('start_hour').notNull(),
    endHour: integer('end_hour').notNull(),
    quietHoursNote: text('quiet_hours_note').notNull().default(''),
    maxPerDay: integer('max_per_day').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('channel_scheduling_windows_team_channel').on(
      t.teamId,
      t.channel,
    ),
    check(
      'channel_scheduling_windows_timezone',
      sql`${t.timezone} = 'America/Lima'`,
    ),
    check(
      'channel_scheduling_windows_hours',
      sql`${t.startHour} >= 0 AND ${t.startHour} <= 23 AND ${t.endHour} >= 1 AND ${t.endHour} <= 24 AND ${t.endHour} > ${t.startHour}`,
    ),
    check(
      'channel_scheduling_windows_max',
      sql`${t.maxPerDay} >= 1 AND ${t.maxPerDay} <= 24`,
    ),
  ],
);

export const evergreenRules = sqliteTable(
  'evergreen_rules',
  {
    id: text('id').primaryKey(),
    teamId: text('team_id').notNull(),
    draftId: text('draft_id'),
    title: text('title').notNull(),
    cadence: text('cadence', {
      enum: ['daily', 'weekly', 'biweekly', 'monthly'],
    }).notNull(),
    channelsJson: text('channels_json').notNull(),
    maxRepeats: integer('max_repeats').notNull(),
    cooldownDays: integer('cooldown_days').notNull(),
    preferredHourLima: integer('preferred_hour_lima').notNull(),
    active: integer('active').notNull().default(1),
    dryRunOnly: integer('dry_run_only').notNull().default(1),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('evergreen_rules_team_updated').on(t.teamId, t.updatedAt),
    check(
      'evergreen_rules_cadence',
      sql`${t.cadence} IN ('daily','weekly','biweekly','monthly')`,
    ),
    check(
      'evergreen_rules_bounds',
      sql`${t.maxRepeats} BETWEEN 1 AND 12 AND ${t.cooldownDays} BETWEEN 1 AND 60 AND ${t.preferredHourLima} BETWEEN 0 AND 23`,
    ),
    check(
      'evergreen_rules_flags',
      sql`${t.active} IN (0, 1) AND ${t.dryRunOnly} = 1`,
    ),
  ],
);
