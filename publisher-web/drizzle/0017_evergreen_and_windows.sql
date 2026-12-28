CREATE TABLE `channel_scheduling_windows` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`channel` text NOT NULL,
	`timezone` text DEFAULT 'America/Lima' NOT NULL,
	`allowed_days_json` text NOT NULL,
	`start_hour` integer NOT NULL,
	`end_hour` integer NOT NULL,
	`quiet_hours_note` text DEFAULT '' NOT NULL,
	`max_per_day` integer NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "channel_scheduling_windows_timezone" CHECK("channel_scheduling_windows"."timezone" = 'America/Lima'),
	CONSTRAINT "channel_scheduling_windows_hours" CHECK("channel_scheduling_windows"."start_hour" >= 0 AND "channel_scheduling_windows"."start_hour" <= 23 AND "channel_scheduling_windows"."end_hour" >= 1 AND "channel_scheduling_windows"."end_hour" <= 24 AND "channel_scheduling_windows"."end_hour" > "channel_scheduling_windows"."start_hour"),
	CONSTRAINT "channel_scheduling_windows_max" CHECK("channel_scheduling_windows"."max_per_day" >= 1 AND "channel_scheduling_windows"."max_per_day" <= 24)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `channel_scheduling_windows_team_channel` ON `channel_scheduling_windows` (`team_id`,`channel`);
--> statement-breakpoint
CREATE TABLE `evergreen_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`draft_id` text,
	`title` text NOT NULL,
	`cadence` text NOT NULL,
	`channels_json` text NOT NULL,
	`max_repeats` integer NOT NULL,
	`cooldown_days` integer NOT NULL,
	`preferred_hour_lima` integer NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`dry_run_only` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "evergreen_rules_cadence" CHECK("evergreen_rules"."cadence" IN ('daily', 'weekly', 'biweekly', 'monthly')),
	CONSTRAINT "evergreen_rules_bounds" CHECK("evergreen_rules"."max_repeats" BETWEEN 1 AND 12 AND "evergreen_rules"."cooldown_days" BETWEEN 1 AND 60 AND "evergreen_rules"."preferred_hour_lima" BETWEEN 0 AND 23),
	CONSTRAINT "evergreen_rules_flags" CHECK("evergreen_rules"."active" IN (0, 1) AND "evergreen_rules"."dry_run_only" = 1)
);
--> statement-breakpoint
CREATE INDEX `evergreen_rules_team_updated` ON `evergreen_rules` (`team_id`,`updated_at`);
