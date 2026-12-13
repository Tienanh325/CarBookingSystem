-- AlterTable: add username to users
ALTER TABLE `users`
    ADD COLUMN `username` VARCHAR(60) NULL,
    ADD UNIQUE INDEX `users_username_key`(`username`);

-- AlterTable: extend operating_expenses.category with FUEL_AND_ENERGY
ALTER TABLE `operating_expenses`
    MODIFY COLUMN `category` ENUM(
        'VEHICLE_MAINTENANCE',
        'VEHICLE_INSURANCE',
        'VEHICLE_REGISTRATION',
        'VEHICLE_REPAIR',
        'VEHICLE_CLEANING',
        'PARKING_FEE',
        'PROMO_SUBSIDY',
        'PAYMENT_GATEWAY_FEE',
        'CLAIM_SUPPORT',
        'OTHER',
        'FUEL_AND_ENERGY'
    ) NOT NULL;

-- CreateTable: fuel_prices
CREATE TABLE `fuel_prices` (
    `id` CHAR(36) NOT NULL,
    `fuel_type` ENUM('GASOLINE', 'DIESEL', 'ELECTRIC', 'HYBRID') NOT NULL,
    `label` VARCHAR(100) NOT NULL,
    `unit` VARCHAR(30) NOT NULL DEFAULT 'Lít',
    `market_unit_price` DECIMAL(12, 2) NOT NULL,
    `shortage_fee_per_pct_car` DECIMAL(12, 2) NOT NULL DEFAULT 15000,
    `shortage_fee_per_pct_motorbike` DECIMAL(12, 2) NOT NULL DEFAULT 3000,
    `note` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `updated_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fuel_prices_fuel_type_key`(`fuel_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable: supply_entries
CREATE TABLE `supply_entries` (
    `id` CHAR(36) NOT NULL,
    `vehicle_id` CHAR(36) NULL,
    `operating_expense_id` CHAR(36) NULL,
    `category` ENUM('FUEL', 'ELECTRIC_CHARGING', 'LUBRICANT', 'SPARE_PARTS', 'CLEANING_SUPPLY', 'OTHER') NOT NULL DEFAULT 'FUEL',
    `fuel_type` ENUM('GASOLINE', 'DIESEL', 'ELECTRIC', 'HYBRID') NULL,
    `item_name` VARCHAR(150) NOT NULL,
    `unit` VARCHAR(30) NOT NULL DEFAULT 'Lít',
    `quantity` DECIMAL(12, 2) NOT NULL,
    `unit_price` DECIMAL(12, 2) NOT NULL,
    `total_cost` DECIMAL(12, 2) NOT NULL,
    `supplier` VARCHAR(150) NULL,
    `imported_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `note` VARCHAR(500) NULL,
    `recorded_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `supply_entries_operating_expense_id_key`(`operating_expense_id`),
    INDEX `supply_entries_category_imported_at_idx`(`category`, `imported_at`),
    INDEX `supply_entries_vehicle_id_imported_at_idx`(`vehicle_id`, `imported_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fuel_prices`
    ADD CONSTRAINT `fuel_prices_updated_by_id_fkey`
    FOREIGN KEY (`updated_by_id`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supply_entries`
    ADD CONSTRAINT `supply_entries_vehicle_id_fkey`
    FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supply_entries`
    ADD CONSTRAINT `supply_entries_operating_expense_id_fkey`
    FOREIGN KEY (`operating_expense_id`) REFERENCES `operating_expenses`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supply_entries`
    ADD CONSTRAINT `supply_entries_recorded_by_id_fkey`
    FOREIGN KEY (`recorded_by_id`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
