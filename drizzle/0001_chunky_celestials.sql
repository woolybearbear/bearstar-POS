CREATE TABLE `categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`color` varchar(16) NOT NULL DEFAULT '#214E3B',
	`icon` varchar(32) NOT NULL DEFAULT 'Package',
	`sortOrder` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `categories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`birthday` varchar(10),
	`points` int NOT NULL DEFAULT 0,
	`totalSpent` int NOT NULL DEFAULT 0,
	`visitCount` int NOT NULL DEFAULT 0,
	`notes` text,
	`lastVisitAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `customers_id` PRIMARY KEY(`id`),
	CONSTRAINT `customers_phone_unique` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`sku` varchar(64) NOT NULL,
	`barcode` varchar(64),
	`categoryId` int,
	`price` int NOT NULL DEFAULT 0,
	`cost` int NOT NULL DEFAULT 0,
	`stock` int NOT NULL DEFAULT 0,
	`safetyStock` int NOT NULL DEFAULT 5,
	`unit` varchar(16) NOT NULL DEFAULT '個',
	`description` text,
	`emoji` varchar(16) NOT NULL DEFAULT '🐹',
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `products_sku_unique` UNIQUE(`sku`),
	CONSTRAINT `products_barcode_unique` UNIQUE(`barcode`)
);
--> statement-breakpoint
CREATE TABLE `purchaseOrderItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`purchaseOrderId` int NOT NULL,
	`productId` int NOT NULL,
	`productName` varchar(160) NOT NULL,
	`quantity` int NOT NULL DEFAULT 0,
	`unitCost` int NOT NULL DEFAULT 0,
	`total` int NOT NULL DEFAULT 0,
	CONSTRAINT `purchaseOrderItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchaseOrders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderNo` varchar(32) NOT NULL,
	`supplierId` int NOT NULL,
	`status` enum('draft','ordered','received','cancelled') NOT NULL DEFAULT 'ordered',
	`subtotal` int NOT NULL DEFAULT 0,
	`total` int NOT NULL DEFAULT 0,
	`expectedDate` varchar(10),
	`receivedAt` timestamp,
	`notes` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `purchaseOrders_id` PRIMARY KEY(`id`),
	CONSTRAINT `purchase_orders_no_unique` UNIQUE(`orderNo`)
);
--> statement-breakpoint
CREATE TABLE `saleItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`saleId` int NOT NULL,
	`productId` int,
	`productName` varchar(160) NOT NULL,
	`sku` varchar(64) NOT NULL,
	`quantity` int NOT NULL DEFAULT 0,
	`returnedQty` int NOT NULL DEFAULT 0,
	`unitPrice` int NOT NULL DEFAULT 0,
	`unitCost` int NOT NULL DEFAULT 0,
	`discountAmount` int NOT NULL DEFAULT 0,
	`lineTotal` int NOT NULL DEFAULT 0,
	CONSTRAINT `saleItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `saleReturnItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`returnId` int NOT NULL,
	`saleItemId` int NOT NULL,
	`productId` int,
	`quantity` int NOT NULL DEFAULT 0,
	`unitPrice` int NOT NULL DEFAULT 0,
	`total` int NOT NULL DEFAULT 0,
	CONSTRAINT `saleReturnItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `saleReturns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`returnNo` varchar(32) NOT NULL,
	`saleId` int NOT NULL,
	`staffId` int,
	`total` int NOT NULL DEFAULT 0,
	`refundMethod` enum('cash','card','linepay','transfer','store_credit') NOT NULL DEFAULT 'cash',
	`reason` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `saleReturns_id` PRIMARY KEY(`id`),
	CONSTRAINT `returns_no_unique` UNIQUE(`returnNo`)
);
--> statement-breakpoint
CREATE TABLE `sales` (
	`id` int AUTO_INCREMENT NOT NULL,
	`saleNo` varchar(32) NOT NULL,
	`customerId` int,
	`staffId` int,
	`shiftId` int,
	`subtotal` int NOT NULL DEFAULT 0,
	`discountAmount` int NOT NULL DEFAULT 0,
	`pointsDiscount` int NOT NULL DEFAULT 0,
	`pointsEarned` int NOT NULL DEFAULT 0,
	`taxAmount` int NOT NULL DEFAULT 0,
	`total` int NOT NULL DEFAULT 0,
	`costTotal` int NOT NULL DEFAULT 0,
	`paymentMethod` enum('cash','card','linepay','transfer') NOT NULL DEFAULT 'cash',
	`cashReceived` int NOT NULL DEFAULT 0,
	`changeDue` int NOT NULL DEFAULT 0,
	`status` enum('completed','partially_refunded','refunded','void') NOT NULL DEFAULT 'completed',
	`note` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sales_id` PRIMARY KEY(`id`),
	CONSTRAINT `sales_no_unique` UNIQUE(`saleNo`)
);
--> statement-breakpoint
CREATE TABLE `sequences` (
	`key` varchar(64) NOT NULL,
	`value` int NOT NULL DEFAULT 0,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sequences_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `shifts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`staffId` int,
	`openingFloat` int NOT NULL DEFAULT 0,
	`closingFloat` int,
	`expectedCash` int,
	`actualCash` int,
	`difference` int,
	`totalSales` int NOT NULL DEFAULT 0,
	`cashSales` int NOT NULL DEFAULT 0,
	`ordersCount` int NOT NULL DEFAULT 0,
	`status` enum('open','closed') NOT NULL DEFAULT 'open',
	`openedAt` timestamp NOT NULL DEFAULT (now()),
	`closedAt` timestamp,
	`note` text,
	CONSTRAINT `shifts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `staff` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`role` enum('owner','manager','cashier') NOT NULL DEFAULT 'cashier',
	`phone` varchar(32),
	`color` varchar(16) NOT NULL DEFAULT '#214E3B',
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `staff_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stockMovements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`type` enum('initial','sale','return','purchase','adjustment','damage') NOT NULL,
	`quantity` int NOT NULL,
	`beforeStock` int NOT NULL DEFAULT 0,
	`afterStock` int NOT NULL DEFAULT 0,
	`reference` varchar(64),
	`note` text,
	`staffId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `stockMovements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `storeSettings` (
	`id` int NOT NULL,
	`storeName` varchar(120) NOT NULL DEFAULT '熊星研所',
	`taxId` varchar(32) NOT NULL DEFAULT '',
	`phone` varchar(32) NOT NULL DEFAULT '',
	`address` varchar(255) NOT NULL DEFAULT '',
	`receiptFooter` text,
	`taxRate` int NOT NULL DEFAULT 5,
	`pointsRate` int NOT NULL DEFAULT 100,
	`pointsValue` int NOT NULL DEFAULT 1,
	`lowStockThreshold` int NOT NULL DEFAULT 5,
	`allowNegativeStock` boolean NOT NULL DEFAULT false,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `storeSettings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`contactName` varchar(80),
	`phone` varchar(32),
	`email` varchar(160),
	`address` varchar(255),
	`notes` text,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `suppliers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`categoryId`);--> statement-breakpoint
CREATE INDEX `products_active_idx` ON `products` (`active`);--> statement-breakpoint
CREATE INDEX `purchase_items_purchase_idx` ON `purchaseOrderItems` (`purchaseOrderId`);--> statement-breakpoint
CREATE INDEX `purchase_orders_supplier_idx` ON `purchaseOrders` (`supplierId`);--> statement-breakpoint
CREATE INDEX `purchase_orders_status_idx` ON `purchaseOrders` (`status`);--> statement-breakpoint
CREATE INDEX `sale_items_sale_idx` ON `saleItems` (`saleId`);--> statement-breakpoint
CREATE INDEX `sale_items_product_idx` ON `saleItems` (`productId`);--> statement-breakpoint
CREATE INDEX `return_items_return_idx` ON `saleReturnItems` (`returnId`);--> statement-breakpoint
CREATE INDEX `returns_sale_idx` ON `saleReturns` (`saleId`);--> statement-breakpoint
CREATE INDEX `sales_customer_idx` ON `sales` (`customerId`);--> statement-breakpoint
CREATE INDEX `sales_created_at_idx` ON `sales` (`createdAt`);--> statement-breakpoint
CREATE INDEX `sales_status_idx` ON `sales` (`status`);--> statement-breakpoint
CREATE INDEX `shifts_status_idx` ON `shifts` (`status`);--> statement-breakpoint
CREATE INDEX `stock_movements_product_idx` ON `stockMovements` (`productId`);--> statement-breakpoint
CREATE INDEX `stock_movements_created_at_idx` ON `stockMovements` (`createdAt`);