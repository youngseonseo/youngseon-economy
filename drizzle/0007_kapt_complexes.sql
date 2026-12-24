CREATE TABLE `kapt_complexes` (
	`kapt_code` text PRIMARY KEY NOT NULL,
	`lawd_cd` text NOT NULL,
	`kapt_name` text NOT NULL,
	`households` integer,
	`fetched_at` integer,
	`listed_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `kapt_complexes_lawd_idx` ON `kapt_complexes` (`lawd_cd`);