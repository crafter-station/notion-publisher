CREATE TABLE `dispatch_items` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`channel_id` text NOT NULL,
	`connector_id` text NOT NULL,
	`account_label` text,
	`status` text NOT NULL,
	`gate_reasons_json` text NOT NULL,
	`payload_preview_json` text NOT NULL,
	`external_ref` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `dispatch_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "dispatch_item_status" CHECK("dispatch_items"."status" IN ('dry_run_ready','blocked_by_gate','missing_config','stub_only','error'))
);
--> statement-breakpoint
CREATE INDEX `dispatch_run_connector` ON `dispatch_items` (`run_id`,`connector_id`);--> statement-breakpoint
CREATE TABLE `dispatch_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`draft_id` text NOT NULL,
	`draft_revision` integer NOT NULL,
	`publication_set_id` text,
	`targets_json` text NOT NULL,
	`mode` text NOT NULL,
	`status` text NOT NULL,
	`scheduled_at` text,
	`requested_by` text NOT NULL,
	`notion_writeback_status` text NOT NULL,
	`notion_writeback_plan_json` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`draft_id`) REFERENCES `drafts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "dispatch_mode" CHECK("dispatch_runs"."mode" IN ('dry_run','live_blocked')),
	CONSTRAINT "dispatch_status" CHECK("dispatch_runs"."status" IN ('queued','dry_run_verified','partial_stub','blocked_by_gate','canceled'))
);
--> statement-breakpoint
CREATE INDEX `dispatch_workspace_created` ON `dispatch_runs` (`workspace_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `dispatch_workspace_schedule` ON `dispatch_runs` (`workspace_id`,`status`,`scheduled_at`);