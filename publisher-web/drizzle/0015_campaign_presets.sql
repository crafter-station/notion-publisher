CREATE TABLE `campaign_presets` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`channels_json` text NOT NULL,
	`preferred_connectors_json` text DEFAULT '{}' NOT NULL,
	`stagger_mode` text DEFAULT 'same' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "campaign_presets_stagger_mode" CHECK("campaign_presets"."stagger_mode" IN ('same','stagger_15m','stagger_30m','stagger_60m','lima_windows'))
);
--> statement-breakpoint
CREATE INDEX `campaign_presets_workspace_updated` ON `campaign_presets` (`workspace_id`,`updated_at`);
