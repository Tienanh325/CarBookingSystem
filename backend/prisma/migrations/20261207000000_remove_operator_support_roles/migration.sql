-- Merge any remaining OPERATOR/SUPPORT users into ADMIN and remove the deprecated roles.
INSERT IGNORE INTO `user_roles` (`user_id`, `role_id`)
SELECT ur.`user_id`, admin_role.`id`
FROM `user_roles` ur
JOIN `roles` old_role ON old_role.`id` = ur.`role_id` AND old_role.`name` IN ('OPERATOR', 'SUPPORT')
JOIN `roles` admin_role ON admin_role.`name` = 'ADMIN';

DELETE FROM `roles` WHERE `name` IN ('OPERATOR', 'SUPPORT');
