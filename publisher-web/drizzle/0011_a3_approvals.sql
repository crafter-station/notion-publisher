CREATE TABLE `a3_approvals` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`draft_id` text NOT NULL,
	`draft_revision` integer NOT NULL,
	`campaign_label` text NOT NULL,
	`channel_id` text NOT NULL,
	`account_label` text DEFAULT '' NOT NULL,
	`status` text NOT NULL,
	`approved_by` text,
	`approved_at` text,
	`note` text DEFAULT '' NOT NULL,
	`expires_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`draft_id`) REFERENCES `drafts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "a3_status" CHECK("a3_approvals"."status" IN ('pending','approved_once','consumed','revoked'))
);
--> statement-breakpoint
CREATE INDEX `a3_draft_scope` ON `a3_approvals` (`workspace_id`,`draft_id`,`draft_revision`,`channel_id`,`account_label`);--> statement-breakpoint
CREATE UNIQUE INDEX `a3_active_scope` ON `a3_approvals` (`workspace_id`,`draft_id`,`draft_revision`,`channel_id`,`account_label`) WHERE "a3_approvals"."status" IN ('pending','approved_once');--> statement-breakpoint
ALTER TABLE `media_uploads` ADD `variant_group` text;--> statement-breakpoint
CREATE INDEX `dispatch_destination` ON `dispatch_items` (`channel_id`,`account_label`,`run_id`);--> statement-breakpoint
CREATE INDEX `dispatch_draft` ON `dispatch_runs` (`workspace_id`,`draft_id`);