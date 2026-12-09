CREATE TABLE `jewelry_requests` (
	`reference` text PRIMARY KEY NOT NULL,
	`payload_hash` text NOT NULL,
	`created_at` text NOT NULL,
	`customer` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`language` text NOT NULL,
	`items` text NOT NULL,
	`total` integer NOT NULL
);
