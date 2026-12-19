-- AlterTable
ALTER TABLE `rental_extra_charges` ADD COLUMN `leg_sequence` INTEGER NULL;

-- CreateTable
CREATE TABLE `rental_legs` (
    `id` CHAR(36) NOT NULL,
    `rental_id` CHAR(36) NOT NULL,
    `vehicle_id` CHAR(36) NOT NULL,
    `vehicle_label` VARCHAR(500) NOT NULL,
    `sequence` INTEGER NOT NULL,
    `start_at` DATETIME(3) NOT NULL,
    `end_at` DATETIME(3) NULL,
    `start_km` INTEGER NOT NULL,
    `end_km` INTEGER NULL,
    `start_fuel` INTEGER NOT NULL,
    `end_fuel` INTEGER NULL,
    `fuel_unit_price` DECIMAL(12, 2) NULL,
    `rental_amount` DECIMAL(14, 2) NULL,
    `extra_amount` DECIMAL(14, 2) NULL,
    `revenue` DECIMAL(14, 2) NULL,
    `subsidy` DECIMAL(14, 2) NULL,

    INDEX `rental_legs_vehicle_id_start_at_end_at_idx`(`vehicle_id`, `start_at`, `end_at`),
    UNIQUE INDEX `rental_legs_rental_id_sequence_key`(`rental_id`, `sequence`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `rental_legs` ADD CONSTRAINT `rental_legs_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rental_legs` ADD CONSTRAINT `rental_legs_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
