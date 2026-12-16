CREATE TABLE `rental_contracts` (
  `id` CHAR(36) NOT NULL,
  `rental_id` CHAR(36) NOT NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `snapshot` JSON NOT NULL,
  `content_hash` CHAR(64) NOT NULL,
  `issued_by_id` CHAR(36) NOT NULL,
  `issued_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `acknowledged_by_id` CHAR(36) NULL,
  `acknowledged_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `rental_contracts_rental_id_key` (`rental_id`),
  CONSTRAINT `rental_contracts_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
