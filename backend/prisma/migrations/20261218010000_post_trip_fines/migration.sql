-- CreateTable
CREATE TABLE `traffic_fines` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `vehicle_id` CHAR(36) NOT NULL,
    `plate_number` VARCHAR(32) NOT NULL,
    `leg_sequence` INTEGER NULL,
    `issuer` VARCHAR(180) NOT NULL,
    `notice_no` VARCHAR(100) NOT NULL,
    `notice_key` CHAR(64) NOT NULL,
    `occurred_at` DATETIME(3) NOT NULL,
    `location` VARCHAR(255) NOT NULL,
    `violation` VARCHAR(500) NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `due_amount` DECIMAL(12, 2) NULL,
    `status` ENUM('VERIFY', 'NOTIFIED', 'APPEALED', 'ACCEPTED', 'PAYMENT_REVIEW', 'SETTLED', 'DISMISSED') NOT NULL DEFAULT 'VERIFY',
    `responsible` VARCHAR(20) NULL,
    `payee` VARCHAR(20) NULL,
    `payment_method` VARCHAR(20) NULL,
    `payment_ref` VARCHAR(120) NULL,
    `customer_ledger_id` CHAR(36) NULL,
    `owner_ledger_id` CHAR(36) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `settled_at` DATETIME(3) NULL,

    UNIQUE INDEX `traffic_fines_notice_key_key`(`notice_key`),
    UNIQUE INDEX `traffic_fines_payment_ref_key`(`payment_ref`),
    UNIQUE INDEX `traffic_fines_customer_ledger_id_key`(`customer_ledger_id`),
    UNIQUE INDEX `traffic_fines_owner_ledger_id_key`(`owner_ledger_id`),
    INDEX `traffic_fines_rental_id_created_at_idx`(`rental_id`, `created_at`),
    INDEX `traffic_fines_status_updated_at_idx`(`status`, `updated_at`),
    INDEX `traffic_fines_vehicle_id_occurred_at_idx`(`vehicle_id`, `occurred_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `traffic_fine_events` (
    `id` CHAR(36) NOT NULL,
    `fine_id` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL,
    `actor_id` CHAR(36) NOT NULL,
    `role` VARCHAR(20) NOT NULL,
    `action` VARCHAR(32) NOT NULL,
    `status` ENUM('VERIFY', 'NOTIFIED', 'APPEALED', 'ACCEPTED', 'PAYMENT_REVIEW', 'SETTLED', 'DISMISSED') NOT NULL,
    `note` TEXT NOT NULL,
    `amount` DECIMAL(12, 2) NULL,
    `responsible` VARCHAR(20) NULL,
    `payee` VARCHAR(20) NULL,
    `reference` VARCHAR(120) NULL,
    `object_key` VARCHAR(400) NULL,
    `mime_type` VARCHAR(40) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `traffic_fine_events_object_key_key`(`object_key`),
    UNIQUE INDEX `traffic_fine_events_fine_id_version_key`(`fine_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `traffic_fines` ADD CONSTRAINT `traffic_fines_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `traffic_fine_events` ADD CONSTRAINT `traffic_fine_events_fine_id_fkey` FOREIGN KEY (`fine_id`) REFERENCES `traffic_fines`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
