CREATE TABLE `content_snippets` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`category` text DEFAULT 'general' NOT NULL,
	`content` text NOT NULL,
	`channel_scope` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "content_snippets_category" CHECK("content_snippets"."category" IN ('cta','hashtags','first_comment','bio','general'))
);
--> statement-breakpoint
CREATE INDEX `content_snippets_workspace_updated` ON `content_snippets` (`workspace_id`,`updated_at`);
