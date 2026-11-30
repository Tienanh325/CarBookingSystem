-- Merge any remaining ACCOUNTANT users into ADMIN and remove the deprecated ACCOUNTANT role.
INSERT IGNORE INTO `user_roles` (`user_id`, `role_id`)
SELECT ur.`user_id`, admin_role.`id`
FROM `user_roles` ur
JOIN `roles` acc_role ON acc_role.`id` = ur.`role_id` AND acc_role.`name` = 'ACCOUNTANT'
JOIN `roles` admin_role ON admin_role.`name` = 'ADMIN';

DELETE FROM `roles` WHERE `name` = 'ACCOUNTANT';
