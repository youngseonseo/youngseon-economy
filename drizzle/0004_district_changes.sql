CREATE TABLE `district_changes` (
	`lawd_cd` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`recent_label` text NOT NULL,
	`qoq` real,
	`yoy` real,
	`pairs_qoq` integer DEFAULT 0 NOT NULL,
	`pairs_yoy` integer DEFAULT 0 NOT NULL,
	`deals_recent` integer DEFAULT 0 NOT NULL,
	`computed_at` integer NOT NULL
);
