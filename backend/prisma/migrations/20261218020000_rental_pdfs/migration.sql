-- AlterTable
ALTER TABLE `rental_contracts` MODIFY `issued_by_id` CHAR(36) NULL;

-- CreateTable
CREATE TABLE `rental_pdfs` (
    `rental_id` CHAR(36) NOT NULL,
    `kind` ENUM('contract', 'handover', 'return', 'invoice', 'bundle') NOT NULL,
    `revision` CHAR(36) NOT NULL,
    `due_at` DATETIME(3) NULL,
    `generated_at` DATETIME(3) NULL,
    `source_hash` CHAR(64) NULL,
    `content` MEDIUMBLOB NULL,

    INDEX `rental_pdfs_due_at_idx`(`due_at`),
    PRIMARY KEY (`rental_id`, `kind`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `rental_pdfs` ADD CONSTRAINT `rental_pdfs_rental_id_fkey` FOREIGN KEY (`rental_id`) REFERENCES `rental_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
