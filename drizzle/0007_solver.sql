CREATE TABLE `funnel_event` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`user_id` text,
	`guest_id` text,
	`path` text DEFAULT '' NOT NULL,
	`meta` text,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_funnel_event_name` ON `funnel_event` (`name`,`created_at`);--> statement-breakpoint
CREATE TABLE `solve_message` (
	`id` text PRIMARY KEY NOT NULL,
	`thread_id` text NOT NULL,
	`user_id` text,
	`guest_id` text,
	`ip_hash` text DEFAULT '' NOT NULL,
	`role` text NOT NULL,
	`intent` text DEFAULT 'solve' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`block` text,
	`check_status` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'done' NOT NULL,
	`model` text DEFAULT '' NOT NULL,
	`provider` text DEFAULT '' NOT NULL,
	`provider_millicredits` integer,
	`first_token_ms` integer,
	`total_ms` integer,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	FOREIGN KEY (`thread_id`) REFERENCES `solve_thread`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_solve_message_thread` ON `solve_message` (`thread_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_solve_message_user` ON `solve_message` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_solve_message_guest` ON `solve_message` (`guest_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_solve_message_ip` ON `solve_message` (`ip_hash`,`created_at`);--> statement-breakpoint
CREATE TABLE `solve_thread` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`guest_id` text,
	`title` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_solve_thread_user` ON `solve_thread` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_solve_thread_guest` ON `solve_thread` (`guest_id`,`updated_at`);