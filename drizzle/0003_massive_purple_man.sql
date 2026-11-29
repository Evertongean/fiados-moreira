PRAGMA defer_foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_debts` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`description` text NOT NULL,
	`total_cents` integer NOT NULL,
	`service_date` text NOT NULL,
	`due_date` text,
	`notes` text,
	`canceled_at` text,
	`cancellation_reason` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`workspace_id`,`customer_id`) REFERENCES `customers`(`workspace_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "debts_total_cents_check" CHECK("__new_debts"."total_cents" > 0 and "__new_debts"."total_cents" <= 99999999999),
	CONSTRAINT "debts_cancellation_check" CHECK(("__new_debts"."canceled_at" is null and "__new_debts"."cancellation_reason" is null) or ("__new_debts"."canceled_at" is not null and length(trim("__new_debts"."cancellation_reason")) > 0))
);
--> statement-breakpoint
INSERT INTO `__new_debts`("id", "workspace_id", "customer_id", "description", "total_cents", "service_date", "due_date", "notes", "canceled_at", "cancellation_reason", "created_at", "updated_at") SELECT "id", "workspace_id", "customer_id", "description", "total_cents", "service_date", "due_date", "notes", "canceled_at", "cancellation_reason", "created_at", "updated_at" FROM `debts`;--> statement-breakpoint
DROP TABLE `debts`;--> statement-breakpoint
ALTER TABLE `__new_debts` RENAME TO `debts`;--> statement-breakpoint
CREATE UNIQUE INDEX `debts_workspace_id_unique` ON `debts` (`workspace_id`,`id`);--> statement-breakpoint
CREATE INDEX `debts_workspace_customer_idx` ON `debts` (`workspace_id`,`customer_id`);--> statement-breakpoint
CREATE INDEX `debts_workspace_due_date_idx` ON `debts` (`workspace_id`,`due_date`);--> statement-breakpoint
CREATE INDEX `debts_workspace_service_date_idx` ON `debts` (`workspace_id`,`service_date`);--> statement-breakpoint
CREATE INDEX `debts_workspace_canceled_idx` ON `debts` (`workspace_id`,`canceled_at`);--> statement-breakpoint
PRAGMA foreign_key_check;
