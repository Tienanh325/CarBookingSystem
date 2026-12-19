ALTER TABLE support_tickets MODIFY description TEXT NOT NULL, MODIFY resolution TEXT NULL;
ALTER TABLE ratings
  MODIFY comment VARCHAR(500) NULL,
  MODIFY vehicle_score INTEGER NULL,
  MODIFY service_score INTEGER NULL DEFAULT NULL,
  ADD owner_id CHAR(36) NULL,
  ADD driver_id CHAR(36) NULL,
  ADD owner_score INTEGER NULL,
  ADD driver_score INTEGER NULL,
  ADD owner_comment VARCHAR(500) NULL,
  ADD driver_comment VARCHAR(500) NULL,
  ADD INDEX ratings_owner_id_idx (owner_id),
  ADD INDEX ratings_driver_id_idx (driver_id);

-- Legacy service scores belonged only to the recorded recipient, with driver precedence.
UPDATE ratings r JOIN rental_bookings b ON b.id=r.rental_id
LEFT JOIN driver_profiles d ON d.id=b.driver_id
LEFT JOIN owner_profiles o ON o.id=b.owner_id
SET r.driver_id=IF(r.to_user_id=d.user_id,d.id,NULL),
    r.driver_score=IF(r.to_user_id=d.user_id,r.service_score,NULL),
    r.owner_id=IF(r.to_user_id=o.user_id AND NOT (r.to_user_id <=> d.user_id),o.id,NULL),
    r.owner_score=IF(r.to_user_id=o.user_id AND NOT (r.to_user_id <=> d.user_id),r.service_score,NULL),
    r.vehicle_score=IF(r.vehicle_id IS NULL,NULL,r.vehicle_score);

ALTER TABLE vehicles MODIFY rating_avg DECIMAL(3,2) NOT NULL DEFAULT 0, ADD rating_count INTEGER NOT NULL DEFAULT 0;
UPDATE vehicles p LEFT JOIN (
  SELECT vehicle_id AS target_id, AVG(vehicle_score) AS avg_score, COUNT(vehicle_score) AS votes
  FROM ratings GROUP BY vehicle_id
) a ON a.target_id=p.id
SET p.rating_avg=COALESCE(a.avg_score,0), p.rating_count=COALESCE(a.votes,0);

ALTER TABLE owner_profiles MODIFY rating_avg DECIMAL(3,2) NOT NULL DEFAULT 0, ADD rating_count INTEGER NOT NULL DEFAULT 0;
UPDATE owner_profiles p LEFT JOIN (
  SELECT owner_id AS target_id, AVG(owner_score) AS avg_score, COUNT(owner_score) AS votes
  FROM ratings GROUP BY owner_id
) a ON a.target_id=p.id
SET p.rating_avg=COALESCE(a.avg_score,0), p.rating_count=COALESCE(a.votes,0);

ALTER TABLE driver_profiles MODIFY rating_avg DECIMAL(3,2) NOT NULL DEFAULT 0, ADD rating_count INTEGER NOT NULL DEFAULT 0;
UPDATE driver_profiles p LEFT JOIN (
  SELECT driver_id AS target_id, AVG(driver_score) AS avg_score, COUNT(driver_score) AS votes
  FROM ratings GROUP BY driver_id
) a ON a.target_id=p.id
SET p.rating_avg=COALESCE(a.avg_score,0), p.rating_count=COALESCE(a.votes,0);
