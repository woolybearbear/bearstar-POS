CREATE TABLE `expenses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`expenseDate` varchar(10) NOT NULL,
	`category` enum('rent','utilities','payroll','inventory','shipping','packaging','equipment','marketing','other') NOT NULL,
	`title` varchar(120) NOT NULL,
	`amount` int NOT NULL,
	`note` text,
	`staffId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `expenses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `expenses_date_idx` ON `expenses` (`expenseDate`);--> statement-breakpoint
CREATE INDEX `expenses_category_date_idx` ON `expenses` (`category`,`expenseDate`);