CREATE TABLE `market_points` (
	`indicator` text NOT NULL,
	`date` text NOT NULL,
	`value` real NOT NULL,
	PRIMARY KEY(`indicator`, `date`)
);
--> statement-breakpoint
CREATE TABLE `market_sync` (
	`indicator` text PRIMARY KEY NOT NULL,
	`synced_at` integer NOT NULL,
	`error` text
);
