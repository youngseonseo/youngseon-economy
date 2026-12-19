CREATE TABLE `apt_trades` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lawd_cd` text NOT NULL,
	`apt_seq` text,
	`apt_name` text NOT NULL,
	`umd_name` text DEFAULT '' NOT NULL,
	`jibun` text DEFAULT '' NOT NULL,
	`build_year` integer,
	`area` real NOT NULL,
	`floor` integer,
	`deal_date` text NOT NULL,
	`price` integer NOT NULL,
	`cancelled` integer DEFAULT false NOT NULL,
	`dedupe_key` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `apt_trades_dedupe_key_unique` ON `apt_trades` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `apt_trades_complex_idx` ON `apt_trades` (`lawd_cd`,`apt_name`,`deal_date`);--> statement-breakpoint
CREATE INDEX `apt_trades_seq_idx` ON `apt_trades` (`apt_seq`,`deal_date`);--> statement-breakpoint
CREATE TABLE `my_complexes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lawd_cd` text NOT NULL,
	`region_name` text NOT NULL,
	`apt_seq` text,
	`apt_name` text NOT NULL,
	`umd_name` text DEFAULT '' NOT NULL,
	`jibun` text DEFAULT '' NOT NULL,
	`listing_url` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `trade_months` (
	`lawd_cd` text NOT NULL,
	`deal_ymd` text NOT NULL,
	`fetched_at` integer NOT NULL,
	`count` integer NOT NULL,
	PRIMARY KEY(`lawd_cd`, `deal_ymd`)
);
