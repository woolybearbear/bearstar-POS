CREATE TABLE `preorderItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`preorderId` int NOT NULL,
	`productId` int NOT NULL,
	`productName` varchar(160) NOT NULL,
	`variantName` varchar(100),
	`sku` varchar(64) NOT NULL,
	`quantity` int NOT NULL DEFAULT 1,
	`unitPrice` int NOT NULL DEFAULT 0,
	`total` int NOT NULL DEFAULT 0,
	CONSTRAINT `preorderItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `preorders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderNo` varchar(32) NOT NULL,
	`customerName` varchar(80) NOT NULL,
	`customerPhone` varchar(32) NOT NULL,
	`status` enum('ordered','arrived','picked_up','cancelled') NOT NULL DEFAULT 'ordered',
	`total` int NOT NULL DEFAULT 0,
	`deposit` int NOT NULL DEFAULT 0,
	`expectedDate` varchar(10),
	`arrivedAt` timestamp,
	`pickedUpAt` timestamp,
	`cancelledAt` timestamp,
	`notes` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `preorders_id` PRIMARY KEY(`id`),
	CONSTRAINT `preorders_no_unique` UNIQUE(`orderNo`)
);
--> statement-breakpoint
CREATE INDEX `preorder_items_preorder_idx` ON `preorderItems` (`preorderId`);--> statement-breakpoint
CREATE INDEX `preorder_items_product_idx` ON `preorderItems` (`productId`);--> statement-breakpoint
CREATE INDEX `preorders_status_idx` ON `preorders` (`status`);--> statement-breakpoint
CREATE INDEX `preorders_phone_idx` ON `preorders` (`customerPhone`);--> statement-breakpoint
CREATE INDEX `preorders_expected_date_idx` ON `preorders` (`expectedDate`);