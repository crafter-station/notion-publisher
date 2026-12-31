CREATE TABLE `credential_vault` (
	`workspace_id` text NOT NULL,
	`env_var_name` text NOT NULL,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`hint` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`workspace_id`, `env_var_name`)
);
--> statement-breakpoint
CREATE TABLE `connect_oauth_state` (
	`state` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`provider` text NOT NULL,
	`instance_id` text NOT NULL,
	`code_verifier` text NOT NULL,
	`created_at` text NOT NULL
);
