-- Clean up legacy ride-hailing records before converting to unified rental schema
DELETE FROM `refund_requests`;
DELETE FROM `invoices`;
DELETE FROM `payments`;
DELETE FROM `ratings`;
DELETE FROM `promotion_usages`;
DELETE FROM `wallet_transactions`;
DELETE FROM `customer_wallet_transactions`;
UPDATE `support_tickets` SET `ride_id` = NULL;
UPDATE `sos_alerts` SET `ride_id` = NULL;
DELETE FROM `vehicles`;
-- DropForeignKey
ALTER TABLE `driver_offers` DROP FOREIGN KEY `driver_offers_driver_id_fkey`;

-- DropForeignKey
ALTER TABLE `driver_offers` DROP FOREIGN KEY `driver_offers_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `invoices` DROP FOREIGN KEY `invoices_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `payments` DROP FOREIGN KEY `payments_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `pricing_rules` DROP FOREIGN KEY `pricing_rules_vehicle_type_id_fkey`;

-- DropForeignKey
ALTER TABLE `promotion_usages` DROP FOREIGN KEY `promotion_usages_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `ratings` DROP FOREIGN KEY `ratings_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `ratings` DROP FOREIGN KEY `ratings_to_user_id_fkey`;

-- DropForeignKey
ALTER TABLE `ride_location_points` DROP FOREIGN KEY `ride_location_points_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `ride_messages` DROP FOREIGN KEY `ride_messages_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `ride_messages` DROP FOREIGN KEY `ride_messages_sender_id_fkey`;

-- DropForeignKey
ALTER TABLE `ride_rejections` DROP FOREIGN KEY `ride_rejections_driverId_fkey`;

-- DropForeignKey
ALTER TABLE `ride_rejections` DROP FOREIGN KEY `ride_rejections_rideId_fkey`;

-- DropForeignKey
ALTER TABLE `ride_share_links` DROP FOREIGN KEY `ride_share_links_created_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `ride_share_links` DROP FOREIGN KEY `ride_share_links_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `ride_status_logs` DROP FOREIGN KEY `ride_status_logs_changed_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `ride_status_logs` DROP FOREIGN KEY `ride_status_logs_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `ride_stops` DROP FOREIGN KEY `ride_stops_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `rides` DROP FOREIGN KEY `rides_customer_id_fkey`;

-- DropForeignKey
ALTER TABLE `rides` DROP FOREIGN KEY `rides_driver_id_fkey`;

-- DropForeignKey
ALTER TABLE `rides` DROP FOREIGN KEY `rides_promotion_id_fkey`;

-- DropForeignKey
ALTER TABLE `rides` DROP FOREIGN KEY `rides_vehicle_type_id_fkey`;

-- DropForeignKey
ALTER TABLE `sos_alerts` DROP FOREIGN KEY `sos_alerts_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `support_tickets` DROP FOREIGN KEY `support_tickets_ride_id_fkey`;

-- DropForeignKey
ALTER TABLE `vehicles` DROP FOREIGN KEY `vehicles_driver_id_fkey`;

-- DropForeignKey
ALTER TABLE `wallet_transactions` DROP FOREIGN KEY `wallet_transactions_ride_id_fkey`;

-- DropIndex
DROP INDEX `customer_wallet_transactions_ride_id_idx` ON `customer_wallet_transactions`;

-- DropIndex
DROP INDEX `invoices_ride_id_key` ON `invoices`;

-- DropIndex
DROP INDEX `payments_ride_id_key` ON `payments`;

-- DropIndex
DROP INDEX `promotion_usages_ride_id_fkey` ON `promotion_usages`;

-- DropIndex
DROP INDEX `ratings_ride_id_key` ON `ratings`;

-- DropIndex
DROP INDEX `ratings_to_user_id_fkey` ON `ratings`;

-- DropIndex
DROP INDEX `sos_alerts_ride_id_fkey` ON `sos_alerts`;

-- DropIndex
DROP INDEX `support_tickets_ride_id_fkey` ON `support_tickets`;

-- DropIndex
DROP INDEX `vehicles_driver_id_is_active_idx` ON `vehicles`;

-- DropIndex
DROP INDEX `wallet_transactions_ride_id_fkey` ON `wallet_transactions`;

-- AlterTable
ALTER TABLE `customer_wallet_transactions` DROP COLUMN `ride_id`,
    ADD COLUMN `rental_id` CHAR(36) NULL,
    MODIFY `type` ENUM('TOP_UP', 'HOLD', 'CAPTURE', 'RELEASE', 'RENTAL_PAYMENT', 'SETTLEMENT', 'RECEIVABLE', 'REFUND', 'ADJUSTMENT') NOT NULL;

-- AlterTable
ALTER TABLE `driver_documents` MODIFY `type` VARCHAR(80) NOT NULL,
    ALTER COLUMN `updated_at` DROP DEFAULT;

-- AlterTable
ALTER TABLE `driver_profiles` DROP COLUMN `total_rides`,
    ADD COLUMN `employment_type` ENUM('COMPANY_STAFF', 'FREELANCE_PARTNER') NOT NULL DEFAULT 'FREELANCE_PARTNER',
    ADD COLUMN `license_class` VARCHAR(20) NULL,
    ADD COLUMN `total_rentals` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `invoices` DROP COLUMN `ride_id`,
    DROP COLUMN `stop_fee`,
    DROP COLUMN `subtotal`,
    DROP COLUMN `waiting_fee`,
    ADD COLUMN `delivery_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `deposit_deducted` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `deposit_held` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `deposit_refunded` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `driver_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `extra_passthrough_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `extra_taxable_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `rental_id` CHAR(36) NOT NULL,
    ADD COLUMN `subtotal_before_tax` DECIMAL(12, 2) NOT NULL,
    ADD COLUMN `vat_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `vat_rate` DECIMAL(5, 4) NOT NULL DEFAULT 0.1;

-- AlterTable
ALTER TABLE `payments` DROP COLUMN `ride_id`,
    ADD COLUMN `deposit_hold_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `purpose` ENUM('RENTAL_INITIAL', 'EXTENSION', 'EXTRA_SETTLEMENT') NOT NULL DEFAULT 'RENTAL_INITIAL',
    ADD COLUMN `rental_component_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `rental_id` CHAR(36) NOT NULL;

-- AlterTable
ALTER TABLE `promotion_usages` DROP COLUMN `ride_id`,
    ADD COLUMN `rental_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `promotions` DROP COLUMN `min_ride_fare`,
    ADD COLUMN `min_order_amount` DECIMAL(12, 2) NULL,
    ADD COLUMN `platform_share_rate` DECIMAL(5, 4) NOT NULL DEFAULT 1.0,
    ADD COLUMN `sponsor_type` ENUM('PLATFORM', 'PARTNER', 'SPLIT') NOT NULL DEFAULT 'PLATFORM';

-- AlterTable
ALTER TABLE `ratings` DROP COLUMN `ride_id`,
    DROP COLUMN `score`,
    ADD COLUMN `rental_id` CHAR(36) NOT NULL,
    ADD COLUMN `service_score` INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN `vehicle_id` CHAR(36) NOT NULL,
    ADD COLUMN `vehicle_score` INTEGER NOT NULL,
    MODIFY `to_user_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `refund_requests` DROP COLUMN `ride_id`,
    ADD COLUMN `rental_id` CHAR(36) NOT NULL;

-- AlterTable
ALTER TABLE `sos_alerts` DROP COLUMN `ride_id`,
    ADD COLUMN `rental_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `support_tickets` DROP COLUMN `ride_id`,
    ADD COLUMN `owner_id` CHAR(36) NULL,
    ADD COLUMN `rental_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `surcharge_rules` MODIFY `type` ENUM('WEEKEND', 'HOLIDAY', 'OUT_OF_HOURS', 'PEAK_HOUR', 'LATE_NIGHT', 'WEATHER', 'CUSTOM') NOT NULL;

-- AlterTable
ALTER TABLE `vehicle_types` DROP COLUMN `base_fare`,
    DROP COLUMN `per_km_fare`,
    DROP COLUMN `per_minute_fare`,
    ADD COLUMN `category` ENUM('MOTORBIKE', 'CAR') NOT NULL DEFAULT 'CAR',
    ADD COLUMN `default_daily_rate` DECIMAL(12, 2) NOT NULL DEFAULT 700000,
    ADD COLUMN `default_deposit` DECIMAL(12, 2) NOT NULL DEFAULT 3000000,
    ADD COLUMN `default_hourly_rate` DECIMAL(12, 2) NOT NULL DEFAULT 100000,
    ADD COLUMN `required_license_class` VARCHAR(20) NOT NULL DEFAULT 'B1';

-- AlterTable
ALTER TABLE `vehicles` DROP COLUMN `driver_id`,
    ADD COLUMN `booking_deposit_rate` DECIMAL(5, 4) NOT NULL DEFAULT 0.3,
    ADD COLUMN `buffer_minutes` INTEGER NOT NULL DEFAULT 60,
    ADD COLUMN `daily_km_limit` INTEGER NULL DEFAULT 250,
    ADD COLUMN `daily_rate` DECIMAL(12, 2) NOT NULL,
    ADD COLUMN `delivery_fee_per_km` DECIMAL(12, 2) NOT NULL DEFAULT 15000,
    ADD COLUMN `description` TEXT NULL,
    ADD COLUMN `driver_daily_rate` DECIMAL(12, 2) NOT NULL DEFAULT 350000,
    ADD COLUMN `driver_hourly_rate` DECIMAL(12, 2) NOT NULL DEFAULT 50000,
    ADD COLUMN `features` JSON NULL,
    ADD COLUMN `fuel_type` ENUM('GASOLINE', 'DIESEL', 'ELECTRIC', 'HYBRID') NOT NULL DEFAULT 'GASOLINE',
    ADD COLUMN `hourly_rate` DECIMAL(12, 2) NOT NULL,
    ADD COLUMN `late_fee_per_hour` DECIMAL(12, 2) NOT NULL DEFAULT 100000,
    ADD COLUMN `overage_fee_per_km` DECIMAL(12, 2) NOT NULL DEFAULT 3000,
    ADD COLUMN `owner_id` CHAR(36) NULL,
    ADD COLUMN `ownership_type` ENUM('PLATFORM', 'PARTNER') NOT NULL DEFAULT 'PARTNER',
    ADD COLUMN `pickup_address` VARCHAR(191) NOT NULL,
    ADD COLUMN `pickup_lat` DECIMAL(10, 7) NOT NULL,
    ADD COLUMN `pickup_lng` DECIMAL(10, 7) NOT NULL,
    ADD COLUMN `rating_avg` DECIMAL(3, 2) NOT NULL DEFAULT 5.0,
    ADD COLUMN `seats` INTEGER NOT NULL DEFAULT 4,
    ADD COLUMN `security_deposit_amount` DECIMAL(12, 2) NOT NULL DEFAULT 3000000,
    ADD COLUMN `supported_modes` ENUM('SELF_DRIVE', 'WITH_DRIVER', 'BOTH') NOT NULL DEFAULT 'BOTH',
    ADD COLUMN `supports_delivery` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `total_rentals` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `transmission` ENUM('AUTO', 'MANUAL') NOT NULL DEFAULT 'AUTO',
    ADD COLUMN `year` INTEGER NOT NULL DEFAULT 2024,
    MODIFY `brand` VARCHAR(191) NOT NULL,
    MODIFY `model` VARCHAR(191) NOT NULL,
    MODIFY `registration_status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE `wallet_transactions` DROP COLUMN `ride_id`,
    ADD COLUMN `rental_id` CHAR(36) NULL,
    MODIFY `type` ENUM('RENTAL_EARNING', 'EXTRA_CHARGE_EARNING', 'COMMISSION', 'TAX_WITHHOLDING', 'CASH_COLLECTION', 'HOLD', 'CAPTURE', 'RELEASE', 'SETTLEMENT', 'RECEIVABLE', 'WITHDRAWAL', 'REFUND', 'ADJUSTMENT') NOT NULL;

-- AlterTable
ALTER TABLE `withdrawal_requests` ADD COLUMN `owner_id` CHAR(36) NULL,
    ADD COLUMN `payee_type` ENUM('OWNER', 'DRIVER') NOT NULL DEFAULT 'DRIVER',
    MODIFY `driver_id` CHAR(36) NULL;

-- DropTable
DROP TABLE `driver_offers`;

-- DropTable
DROP TABLE `pricing_rules`;

-- DropTable
DROP TABLE `ride_location_points`;

-- DropTable
DROP TABLE `ride_messages`;

-- DropTable
DROP TABLE `ride_rejections`;

-- DropTable
DROP TABLE `ride_share_links`;

-- DropTable
DROP TABLE `ride_status_logs`;

-- DropTable
DROP TABLE `ride_stops`;

-- DropTable
DROP TABLE `rides`;

-- CreateTable
CREATE TABLE `customer_documents` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `type` VARCHAR(80) NOT NULL,
    `document_number` VARCHAR(60) NOT NULL,
    `license_class` VARCHAR(20) NULL,
    `file_url` VARCHAR(1000) NOT NULL,
    `object_key` VARCHAR(500) NULL,
    `original_name` VARCHAR(255) NULL,
    `mime_type` VARCHAR(120) NULL,
    `file_size` INTEGER NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `expires_at` DATETIME(3) NULL,
    `rejection_reason` VARCHAR(500) NULL,
    `reviewed_by_id` CHAR(36) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `verified_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `customer_documents_user_id_type_status_expires_at_idx`(`user_id`, `type`, `status`, `expires_at`),
    INDEX `customer_documents_status_expires_at_idx`(`status`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `owner_profiles` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `business_name` VARCHAR(150) NULL,
    `identity_number` VARCHAR(40) NOT NULL,
    `tax_code` VARCHAR(40) NULL,
    `tax_profile_type` ENUM('INDIVIDUAL', 'BUSINESS') NOT NULL DEFAULT 'INDIVIDUAL',
    `commission_rate` DECIMAL(5, 4) NULL,
    `verification_status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'PENDING',
    `total_rentals` INTEGER NOT NULL DEFAULT 0,
    `rating_avg` DECIMAL(3, 2) NOT NULL DEFAULT 5.0,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `owner_profiles_user_id_key`(`user_id`),
    INDEX `owner_profiles_verification_status_idx`(`verification_status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vehicle_images` (
    `id` CHAR(36) NOT NULL,
    `vehicle_id` CHAR(36) NOT NULL,
    `angle` VARCHAR(40) NOT NULL DEFAULT 'EXTERIOR',
    `image_url` VARCHAR(1000) NOT NULL,
    `object_key` VARCHAR(500) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `vehicle_images_vehicle_id_sort_order_idx`(`vehicle_id`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vehicle_documents` (
    `id` CHAR(36) NOT NULL,
    `vehicle_id` CHAR(36) NOT NULL,
    `type` VARCHAR(80) NOT NULL,
    `file_url` VARCHAR(1000) NOT NULL,
    `object_key` VARCHAR(500) NULL,
    `original_name` VARCHAR(255) NULL,
    `mime_type` VARCHAR(120) NULL,
    `file_size` INTEGER NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `expires_at` DATETIME(3) NULL,
    `rejection_reason` VARCHAR(500) NULL,
    `reviewed_by_id` CHAR(36) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `vehicle_documents_vehicle_id_status_idx`(`vehicle_id`, `status`),
    INDEX `vehicle_documents_status_expires_at_idx`(`status`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vehicle_availability_blocks` (
    `id` CHAR(36) NOT NULL,
    `vehicle_id` CHAR(36) NOT NULL,
    `start_at` DATETIME(3) NOT NULL,
    `end_at` DATETIME(3) NOT NULL,
    `reason` ENUM('MAINTENANCE', 'OWNER_USE', 'REPAIR', 'OTHER') NOT NULL DEFAULT 'MAINTENANCE',
    `note` VARCHAR(255) NULL,
    `created_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `vehicle_availability_blocks_vehicle_id_start_at_end_at_idx`(`vehicle_id`, `start_at`, `end_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_bookings` (
    `id` CHAR(36) NOT NULL,
    `booking_code` VARCHAR(32) NOT NULL,
    `customer_id` CHAR(36) NOT NULL,
    `vehicle_id` CHAR(36) NOT NULL,
    `owner_id` CHAR(36) NULL,
    `driver_id` CHAR(36) NULL,
    `rental_mode` ENUM('SELF_DRIVE', 'WITH_DRIVER') NOT NULL,
    `pickup_method` ENUM('SELF_PICKUP', 'DELIVERY') NOT NULL DEFAULT 'SELF_PICKUP',
    `pickup_address` VARCHAR(191) NOT NULL,
    `pickup_lat` DECIMAL(10, 7) NOT NULL,
    `pickup_lng` DECIMAL(10, 7) NOT NULL,
    `return_address` VARCHAR(191) NOT NULL,
    `return_lat` DECIMAL(10, 7) NOT NULL,
    `return_lng` DECIMAL(10, 7) NOT NULL,
    `pickup_at` DATETIME(3) NOT NULL,
    `return_at` DATETIME(3) NOT NULL,
    `actual_start_at` DATETIME(3) NULL,
    `actual_return_at` DATETIME(3) NULL,
    `base_rental_fee` DECIMAL(12, 2) NOT NULL,
    `surcharge_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `surcharge_breakdown` JSON NULL,
    `driver_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `delivery_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `platform_service_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `trip_insurance_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `discount_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `promotion_id` CHAR(36) NULL,
    `promo_platform_cost` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `promo_partner_cost` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `subtotal_before_tax` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `vat_rate` DECIMAL(5, 4) NOT NULL DEFAULT 0.1,
    `vat_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `estimated_rental_total` DECIMAL(12, 2) NOT NULL,
    `booking_deposit_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `security_deposit_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `deposit_held_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `extra_charges_total` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `extra_taxable_total` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `extra_vat_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `extra_passthrough_total` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `cancellation_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `final_total` DECIMAL(12, 2) NULL,
    `deposit_deducted_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `deposit_refunded_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `commission_rate` DECIMAL(5, 4) NOT NULL DEFAULT 0.15,
    `platform_gross_revenue` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `platform_net_revenue` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `platform_commission_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `partner_net_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `driver_net_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `withholding_tax_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `pricing_snapshot` JSON NULL,
    `tax_snapshot` JSON NULL,
    `fare_breakdown` JSON NULL,
    `payment_method` ENUM('CASH', 'CARD', 'WALLET', 'VIETQR') NOT NULL DEFAULT 'WALLET',
    `status` ENUM('PENDING_PAYMENT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'DRIVER_ASSIGNED', 'READY_FOR_HANDOVER', 'IN_RENTAL', 'OVERDUE', 'RETURN_INSPECTION', 'DISPUTED', 'COMPLETED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_OWNER', 'CANCELLED_BY_SYSTEM', 'EXPIRED') NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    `payment_expires_at` DATETIME(3) NULL,
    `confirmed_at` DATETIME(3) NULL,
    `completed_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `cancel_reason` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `rental_bookings_booking_code_key`(`booking_code`),
    INDEX `rental_bookings_vehicle_id_status_pickup_at_return_at_idx`(`vehicle_id`, `status`, `pickup_at`, `return_at`),
    INDEX `rental_bookings_driver_id_status_pickup_at_return_at_idx`(`driver_id`, `status`, `pickup_at`, `return_at`),
    INDEX `rental_bookings_customer_id_created_at_idx`(`customer_id`, `created_at`),
    INDEX `rental_bookings_owner_id_status_pickup_at_idx`(`owner_id`, `status`, `pickup_at`),
    INDEX `rental_bookings_status_pickup_at_idx`(`status`, `pickup_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_status_logs` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `from_status` ENUM('PENDING_PAYMENT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'DRIVER_ASSIGNED', 'READY_FOR_HANDOVER', 'IN_RENTAL', 'OVERDUE', 'RETURN_INSPECTION', 'DISPUTED', 'COMPLETED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_OWNER', 'CANCELLED_BY_SYSTEM', 'EXPIRED') NULL,
    `to_status` ENUM('PENDING_PAYMENT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'DRIVER_ASSIGNED', 'READY_FOR_HANDOVER', 'IN_RENTAL', 'OVERDUE', 'RETURN_INSPECTION', 'DISPUTED', 'COMPLETED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_OWNER', 'CANCELLED_BY_SYSTEM', 'EXPIRED') NOT NULL,
    `note` VARCHAR(191) NULL,
    `changed_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `rental_status_logs_rental_id_created_at_idx`(`rental_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_inspections` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `type` ENUM('CHECK_IN', 'CHECK_OUT') NOT NULL,
    `inspector_id` CHAR(36) NOT NULL,
    `odometer_km` INTEGER NOT NULL,
    `fuel_level_pct` INTEGER NOT NULL,
    `condition_notes` TEXT NULL,
    `customer_confirmed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `rental_inspections_rental_id_type_key`(`rental_id`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_inspection_photos` (
    `id` CHAR(36) NOT NULL,
    `inspection_id` CHAR(36) NOT NULL,
    `angle` VARCHAR(40) NOT NULL,
    `file_url` VARCHAR(1000) NOT NULL,
    `object_key` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `rental_inspection_photos_inspection_id_idx`(`inspection_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_extra_charges` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `category` ENUM('EXTENSION_FEE', 'OVERAGE_KM', 'LATE_RETURN', 'FUEL_SHORTAGE', 'CLEANING_FEE', 'DAMAGE_FEE', 'TOLL_AND_FINE', 'CANCELLATION_FEE') NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `quantity` DECIMAL(10, 2) NOT NULL DEFAULT 1,
    `unit_price` DECIMAL(12, 2) NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `taxable` BOOLEAN NOT NULL DEFAULT true,
    `vat_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `beneficiary` ENUM('PLATFORM', 'OWNER', 'DRIVER', 'THIRD_PARTY') NOT NULL DEFAULT 'PLATFORM',
    `status` ENUM('PROPOSED', 'CONFIRMED', 'DISPUTED', 'WAIVED', 'RESOLVED') NOT NULL DEFAULT 'PROPOSED',
    `evidence_urls` JSON NULL,
    `proposed_by_id` CHAR(36) NULL,
    `resolved_by_id` CHAR(36) NULL,
    `resolution_note` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `rental_extra_charges_rental_id_status_idx`(`rental_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_extensions` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `previous_return_at` DATETIME(3) NOT NULL,
    `new_return_at` DATETIME(3) NOT NULL,
    `additional_base_fee` DECIMAL(12, 2) NOT NULL,
    `surcharge_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `driver_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `vat_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `total_amount` DECIMAL(12, 2) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `requested_by_id` CHAR(36) NOT NULL,
    `reviewed_by_id` CHAR(36) NULL,
    `note` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `rental_extensions_rental_id_status_idx`(`rental_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_location_points` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `rental_id` CHAR(36) NOT NULL,
    `lat` DECIMAL(10, 7) NOT NULL,
    `lng` DECIMAL(10, 7) NOT NULL,
    `speed` DECIMAL(6, 2) NULL,
    `recorded_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `rental_location_points_rental_id_recorded_at_idx`(`rental_id`, `recorded_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tax_rules` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `tax_type` ENUM('OUTPUT_VAT', 'PARTNER_VAT_WITHHOLD', 'PARTNER_PIT_WITHHOLD', 'DRIVER_WITHHOLDING') NOT NULL,
    `rate` DECIMAL(5, 4) NOT NULL,
    `applies_to` VARCHAR(80) NOT NULL,
    `tax_inclusive` BOOLEAN NOT NULL DEFAULT true,
    `effective_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `effective_to` DATETIME(3) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tax_rules_code_key`(`code`),
    INDEX `tax_rules_tax_type_is_active_idx`(`tax_type`, `is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tax_withholdings` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `payee_type` ENUM('OWNER', 'DRIVER') NOT NULL,
    `payee_user_id` CHAR(36) NOT NULL,
    `tax_rule_code` VARCHAR(60) NOT NULL,
    `taxable_base` DECIMAL(12, 2) NOT NULL,
    `tax_rate` DECIMAL(5, 4) NOT NULL,
    `tax_amount` DECIMAL(12, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `tax_withholdings_payee_user_id_created_at_idx`(`payee_user_id`, `created_at`),
    INDEX `tax_withholdings_rental_id_idx`(`rental_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `operating_expenses` (
    `id` CHAR(36) NOT NULL,
    `vehicle_id` CHAR(36) NULL,
    `rental_id` CHAR(36) NULL,
    `category` ENUM('VEHICLE_MAINTENANCE', 'VEHICLE_INSURANCE', 'VEHICLE_REGISTRATION', 'VEHICLE_REPAIR', 'VEHICLE_CLEANING', 'PARKING_FEE', 'PROMO_SUBSIDY', 'PAYMENT_GATEWAY_FEE', 'CLAIM_SUPPORT', 'OTHER') NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `incurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `description` VARCHAR(500) NOT NULL,
    `receipt_url` VARCHAR(1000) NULL,
    `recorded_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `operating_expenses_vehicle_id_category_incurred_at_idx`(`vehicle_id`, `category`, `incurred_at`),
    INDEX `operating_expenses_category_incurred_at_idx`(`category`, `incurred_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `owner_wallets` (
    `id` CHAR(36) NOT NULL,
    `owner_id` CHAR(36) NOT NULL,
    `available_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `held_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `pending_settlement` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `platform_receivable` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'VND',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `owner_wallets_owner_id_key`(`owner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `owner_wallet_transactions` (
    `id` CHAR(36) NOT NULL,
    `wallet_id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `available_delta` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `held_delta` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `pending_settlement_delta` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `platform_receivable_delta` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `type` ENUM('RENTAL_EARNING', 'EXTRA_CHARGE_EARNING', 'COMMISSION', 'TAX_WITHHOLDING', 'CASH_COLLECTION', 'HOLD', 'CAPTURE', 'RELEASE', 'SETTLEMENT', 'RECEIVABLE', 'WITHDRAWAL', 'REFUND', 'ADJUSTMENT') NOT NULL,
    `status` ENUM('PENDING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'COMPLETED',
    `description` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `owner_wallet_transactions_wallet_id_created_at_idx`(`wallet_id`, `created_at`),
    INDEX `owner_wallet_transactions_rental_id_idx`(`rental_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_share_links` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `created_by_id` CHAR(36) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `rental_share_links_token_hash_key`(`token_hash`),
    INDEX `rental_share_links_rental_id_expires_at_idx`(`rental_id`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rental_messages` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `sender_id` CHAR(36) NOT NULL,
    `body` VARCHAR(1000) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `rental_messages_rental_id_created_at_idx`(`rental_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `customer_wallet_transactions_rental_id_idx` ON `customer_wallet_transactions`(`rental_id`);

-- CreateIndex
CREATE UNIQUE INDEX `invoices_rental_id_key` ON `invoices`(`rental_id`);

-- CreateIndex
CREATE INDEX `payments_rental_id_purpose_idx` ON `payments`(`rental_id`, `purpose`);

-- CreateIndex
CREATE INDEX `promotion_usages_rental_id_idx` ON `promotion_usages`(`rental_id`);

-- CreateIndex
CREATE UNIQUE INDEX `ratings_rental_id_key` ON `ratings`(`rental_id`);

-- CreateIndex
CREATE INDEX `ratings_vehicle_id_created_at_idx` ON `ratings`(`vehicle_id`, `created_at`);

-- CreateIndex
CREATE INDEX `vehicles_registration_status_is_active_ownership_type_suppor_idx` ON `vehicles`(`registration_status`, `is_active`, `ownership_type`, `supported_modes`, `vehicle_type_id`);

-- CreateIndex
CREATE INDEX `vehicles_owner_id_idx` ON `vehicles`(`owner_id`);

-- CreateIndex
CREATE INDEX `wallet_transactions_rental_id_idx` ON `wallet_transactions`(`rental_id`);

-- CreateIndex
CREATE INDEX `withdrawal_requests_owner_id_status_created_at_idx` ON `withdrawal_requests`(`owner_id`, `status`, `created_at`);

-- AddForeignKey
ALTER TABLE `customer_documents` ADD CONSTRAINT `customer_documents_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `owner_profiles` ADD CONSTRAINT `owner_profiles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vehicles` ADD CONSTRAINT `vehicles_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `owner_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vehicle_images` ADD CONSTRAINT `vehicle_images_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vehicle_documents` ADD CONSTRAINT `vehicle_documents_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vehicle_availability_blocks` ADD CONSTRAINT `vehicle_availability_blocks_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vehicle_availability_blocks` ADD CONSTRAINT `vehicle_availability_blocks_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_bookings` ADD CONSTRAINT `rental_bookings_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_bookings` ADD CONSTRAINT `rental_bookings_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_bookings` ADD CONSTRAINT `rental_bookings_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `owner_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_bookings` ADD CONSTRAINT `rental_bookings_driver_id_fkey` FOREIGN KEY (`driver_id`) REFERENCES `driver_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_bookings` ADD CONSTRAINT `rental_bookings_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_status_logs` ADD CONSTRAINT `rental_status_logs_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_status_logs` ADD CONSTRAINT `rental_status_logs_changed_by_id_fkey` FOREIGN KEY (`changed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_inspections` ADD CONSTRAINT `rental_inspections_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_inspections` ADD CONSTRAINT `rental_inspections_inspector_id_fkey` FOREIGN KEY (`inspector_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_inspection_photos` ADD CONSTRAINT `rental_inspection_photos_inspection_id_fkey` FOREIGN KEY (`inspection_id`) REFERENCES `rental_inspections`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_extra_charges` ADD CONSTRAINT `rental_extra_charges_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_extensions` ADD CONSTRAINT `rental_extensions_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_extensions` ADD CONSTRAINT `rental_extensions_requested_by_id_fkey` FOREIGN KEY (`requested_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_location_points` ADD CONSTRAINT `rental_location_points_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tax_withholdings` ADD CONSTRAINT `tax_withholdings_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tax_withholdings` ADD CONSTRAINT `tax_withholdings_payee_user_id_fkey` FOREIGN KEY (`payee_user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operating_expenses` ADD CONSTRAINT `operating_expenses_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operating_expenses` ADD CONSTRAINT `operating_expenses_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operating_expenses` ADD CONSTRAINT `operating_expenses_recorded_by_id_fkey` FOREIGN KEY (`recorded_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_usages` ADD CONSTRAINT `promotion_usages_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `owner_wallets` ADD CONSTRAINT `owner_wallets_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `owner_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `owner_wallet_transactions` ADD CONSTRAINT `owner_wallet_transactions_wallet_id_fkey` FOREIGN KEY (`wallet_id`) REFERENCES `owner_wallets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `owner_wallet_transactions` ADD CONSTRAINT `owner_wallet_transactions_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wallet_transactions` ADD CONSTRAINT `wallet_transactions_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `withdrawal_requests` ADD CONSTRAINT `withdrawal_requests_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `owner_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ratings` ADD CONSTRAINT `ratings_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ratings` ADD CONSTRAINT `ratings_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ratings` ADD CONSTRAINT `ratings_to_user_id_fkey` FOREIGN KEY (`to_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `owner_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sos_alerts` ADD CONSTRAINT `sos_alerts_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_share_links` ADD CONSTRAINT `rental_share_links_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_share_links` ADD CONSTRAINT `rental_share_links_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_messages` ADD CONSTRAINT `rental_messages_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_messages` ADD CONSTRAINT `rental_messages_sender_id_fkey` FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER TABLE `payment_webhook_events` RENAME INDEX `pwe_class_status_created_idx` TO `payment_webhook_events_classification_reconciliation_status__idx`;


-- Seed new OWNER role and unified rental permissions
INSERT IGNORE INTO `roles` (`id`, `name`, `label`, `created_at`) VALUES
  (UUID(), 'OWNER', 'Chủ xe đối tác', CURRENT_TIMESTAMP(3));

INSERT IGNORE INTO `permissions` (`id`, `key`, `label`, `created_at`) VALUES
  (UUID(), 'rentals.view', 'Xem đơn thuê xe', CURRENT_TIMESTAMP(3)),
  (UUID(), 'rentals.manage', 'Điều phối & xử lý đơn thuê', CURRENT_TIMESTAMP(3)),
  (UUID(), 'owners.view', 'Xem chủ xe đối tác', CURRENT_TIMESTAMP(3)),
  (UUID(), 'owners.review', 'Duyệt chủ xe đối tác', CURRENT_TIMESTAMP(3)),
  (UUID(), 'kyc.view', 'Xem hồ sơ KYC khách thuê', CURRENT_TIMESTAMP(3)),
  (UUID(), 'kyc.review', 'Duyệt hồ sơ KYC khách thuê', CURRENT_TIMESTAMP(3)),
  (UUID(), 'taxes.manage', 'Quản lý cấu hình thuế', CURRENT_TIMESTAMP(3)),
  (UUID(), 'expenses.manage', 'Quản lý chi phí vận hành', CURRENT_TIMESTAMP(3));

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
JOIN `permissions` p ON (
  r.name = 'ADMIN'
  OR (r.name = 'OPERATOR' AND p.key IN ('dashboard.view', 'rentals.view', 'rentals.manage', 'owners.view', 'drivers.view', 'kyc.view', 'kyc.review', 'documents.view', 'vehicles.view', 'vehicles.review', 'safety.manage'))
  OR (r.name = 'SUPPORT' AND p.key IN ('rentals.view', 'kyc.view', 'kyc.review', 'support.manage', 'safety.manage', 'users.view', 'audit.view'))
  OR (r.name = 'ACCOUNTANT' AND p.key IN ('dashboard.view', 'rentals.view', 'finance.view', 'finance.manage', 'taxes.manage', 'expenses.manage', 'audit.view'))
);