CREATE TABLE `region_stats` (
	`lawd_cd` text PRIMARY KEY NOT NULL,
	`households` integer,
	`complexes` integer,
	`households_fetched_at` integer,
	`downturn_quarters` text DEFAULT '[]' NOT NULL,
	`downturn_depth` real,
	`quarters_covered` integer DEFAULT 0 NOT NULL,
	`computed_at` integer NOT NULL
);
