CREATE TABLE `practice_test` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`guest_id` text,
	`thread_id` text,
	`title` text DEFAULT '' NOT NULL,
	`topic` text DEFAULT '' NOT NULL,
	`exam` text DEFAULT '' NOT NULL,
	`questions` text NOT NULL,
	`model` text DEFAULT '' NOT NULL,
	`provider_millicredits` integer,
	`total_ms` integer,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_practice_test_user` ON `practice_test` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_practice_test_guest` ON `practice_test` (`guest_id`,`created_at`);