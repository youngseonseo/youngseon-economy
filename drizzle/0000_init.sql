CREATE TABLE `articles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`link` text NOT NULL,
	`title` text NOT NULL,
	`rss_summary` text DEFAULT '' NOT NULL,
	`source` text NOT NULL,
	`feed_id` text NOT NULL,
	`rss_category` text,
	`published_at` integer,
	`fetched_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`section` text,
	`ai_summary` text,
	`processed_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `articles_link_unique` ON `articles` (`link`);--> statement-breakpoint
CREATE INDEX `articles_published_idx` ON `articles` (`published_at`);--> statement-breakpoint
CREATE INDEX `articles_section_idx` ON `articles` (`section`,`published_at`);--> statement-breakpoint
CREATE INDEX `articles_processed_idx` ON `articles` (`processed_at`);--> statement-breakpoint
CREATE TABLE `fetch_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer NOT NULL,
	`trigger` text NOT NULL,
	`feeds_ok` integer NOT NULL,
	`feeds_failed` integer NOT NULL,
	`items_seen` integer NOT NULL,
	`items_new` integer NOT NULL,
	`errors` text
);
