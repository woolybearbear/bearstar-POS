ALTER TABLE `products` ADD `variantGroupId` varchar(36);--> statement-breakpoint
ALTER TABLE `products` ADD `variantName` varchar(100);--> statement-breakpoint
CREATE INDEX `products_variant_group_idx` ON `products` (`variantGroupId`);