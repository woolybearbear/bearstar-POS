ALTER TABLE `sales` ADD `paymentFee` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `sales` ADD `paymentFeeRateBps` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `storeSettings` ADD `linePayFeeRateBps` int DEFAULT 231 NOT NULL;