CREATE TABLE IF NOT EXISTS `local_connector_imports` (
	`workspace_id` text NOT NULL,
	`detection_id` text NOT NULL,
	`instance_id` text NOT NULL,
	`env_var_name` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`workspace_id`, `detection_id`)
);
