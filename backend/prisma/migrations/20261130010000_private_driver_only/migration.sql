-- Support DRIVER_ONLY private driver rental bookings (no platform/partner vehicle required)
ALTER TABLE `driver_profiles`
  ADD COLUMN `experience_years` INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN `bio` VARCHAR(500) NULL,
  ADD COLUMN `languages` VARCHAR(120) NULL DEFAULT 'Tiếng Việt',
  ADD COLUMN `supports_private_driver` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `transmission_supported` VARCHAR(20) NOT NULL DEFAULT 'BOTH',
  ADD COLUMN `private_hourly_rate` DECIMAL(12, 2) NOT NULL DEFAULT 150000.00,
  ADD COLUMN `private_daily_rate` DECIMAL(12, 2) NOT NULL DEFAULT 1200000.00,
  ADD COLUMN `private_intercity_rate` DECIMAL(12, 2) NOT NULL DEFAULT 1500000.00;

ALTER TABLE `rental_bookings`
  MODIFY COLUMN `vehicle_id` CHAR(36) NULL,
  MODIFY COLUMN `rental_mode` ENUM('SELF_DRIVE', 'WITH_DRIVER', 'DRIVER_ONLY') NOT NULL,
  ADD COLUMN `private_driver_package` ENUM('HOURLY', 'DAILY', 'INTERCITY') NULL,
  ADD COLUMN `customer_vehicle_info` JSON NULL,
  ADD COLUMN `driver_preferences` JSON NULL;

ALTER TABLE `ratings`
  MODIFY COLUMN `vehicle_id` CHAR(36) NULL;
