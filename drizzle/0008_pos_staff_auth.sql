CREATE TABLE `staffCredentials` (
	`id` int AUTO_INCREMENT NOT NULL,
	`staffId` int NOT NULL,
	`username` varchar(32) NOT NULL,
	`passwordHash` varchar(255) NOT NULL,
	`mustChangePassword` boolean NOT NULL DEFAULT true,
	`failedAttempts` int NOT NULL DEFAULT 0,
	`lockedUntil` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `staffCredentials_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_credentials_staff_unique` UNIQUE(`staffId`),
	CONSTRAINT `staff_credentials_username_unique` UNIQUE(`username`)
);
--> statement-breakpoint
CREATE TABLE `staffSessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`staffId` int NOT NULL,
	`tokenHash` varchar(64) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` timestamp NOT NULL,
	`revokedAt` timestamp,
	CONSTRAINT `staffSessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_sessions_token_hash_unique` UNIQUE(`tokenHash`)
);
--> statement-breakpoint
CREATE INDEX `staff_sessions_staff_idx` ON `staffSessions` (`staffId`);--> statement-breakpoint
CREATE INDEX `staff_sessions_expires_idx` ON `staffSessions` (`expiresAt`);