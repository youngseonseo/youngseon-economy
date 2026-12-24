CREATE TABLE `trend_keywords` (
	`keyword` text NOT NULL,
	`traffic` integer DEFAULT 0 NOT NULL,
	`started_at` integer NOT NULL,
	`fetched_at` integer NOT NULL,
	PRIMARY KEY(`keyword`, `started_at`)
);
