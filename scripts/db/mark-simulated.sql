-- Fold the seven invented placeholder residents at WIT-426 into the simulated
-- world (owner decision 2026-12). Apply ONCE on the box, by hand, AFTER the
-- generated drizzle migration that adds "isSimulated" to "Resident",
-- "HousingUnit" and "User" has been applied (this file holds no DDL):
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/db/mark-simulated.sql
--
-- What it does and does not touch:
-- - Only these seven codes, and only while "isPlaceholder" is still true: a
--   placeholder somebody has claimed since is a real person and stays real.
-- - The flat WIT-426 itself is NOT marked. It is real AOZ stock (from AOZ's own
--   stock import); only the invented people placed in it are simulated. Their
--   placements stay where they are and drop out of every KPI with them.
-- - WIT-458 and its people are real and are not named here.
-- - Idempotent: a second run updates nothing.

BEGIN;

SELECT 'before' AS step,
       count(*) FILTER (WHERE "isSimulated") AS simulated,
       count(*) FILTER (WHERE NOT "isSimulated") AS not_simulated
FROM "Resident"
WHERE "code" IN ('KL-22BG6H', 'KL-AACCW4', 'KL-T2XF54', 'KL-YDPCY2', 'KL-BC3DUX', 'KL-AVJD9Q', 'KL-HG4DW8');

UPDATE "Resident"
SET "isSimulated" = true,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" IN ('KL-22BG6H', 'KL-AACCW4', 'KL-T2XF54', 'KL-YDPCY2', 'KL-BC3DUX', 'KL-AVJD9Q', 'KL-HG4DW8')
  AND "isPlaceholder" = true
  AND "isSimulated" = false;

SELECT 'after' AS step,
       count(*) FILTER (WHERE "isSimulated") AS simulated,
       count(*) FILTER (WHERE NOT "isSimulated") AS not_simulated
FROM "Resident"
WHERE "code" IN ('KL-22BG6H', 'KL-AACCW4', 'KL-T2XF54', 'KL-YDPCY2', 'KL-BC3DUX', 'KL-AVJD9Q', 'KL-HG4DW8');

-- Guard: no row outside these seven may have become simulated here, and the
-- real flat stays real. Either check failing rolls the whole file back.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "HousingUnit" WHERE "code" IN ('WIT-426', 'WIT-458') AND "isSimulated") THEN
    RAISE EXCEPTION 'a real flat is marked simulated — refusing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Resident" r
    JOIN "Placement" p ON p."residentId" = r."id" AND p."status" = 'ACTIVE'
    JOIN "HousingUnit" u ON u."id" = p."housingUnitId"
    WHERE u."code" = 'WIT-458' AND r."isSimulated"
  ) THEN
    RAISE EXCEPTION 'a resident of WIT-458 is marked simulated — refusing';
  END IF;
END $$;

COMMIT;
