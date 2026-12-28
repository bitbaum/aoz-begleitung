-- An invented organisation of 100,000 people, for an EMPTY test database only.
-- 80,000 in care in 20,000 homes, 1,000 staff, years of history.
-- Used by tests/scale/pages.mjs to open every staff page. Never run it anywhere else.
\set ON_ERROR_STOP on
DO $$ BEGIN
  IF (SELECT count(*) FROM "Resident") > 0 THEN RAISE EXCEPTION 'This database has people in it.'; END IF;
END $$;

INSERT INTO "User" (id, "updatedAt", name, code, role)
SELECT 's' || i, now(), 'Person ' || i, 'SCALE-' || i,
  (ARRAY['BETREUUNG','SOZIALARBEIT','JOBCOACH','FREIWILLIGENARBEIT'])[1 + i % 4]::"StaffRole"
FROM generate_series(1, 1000) i;

INSERT INTO "HousingUnit" (id, "updatedAt", code, address, "totalBeds", "totalRooms", "sharedRooms",
  "privateRooms", "sharedBathrooms", "privateBathrooms", "buildingCode", status)
SELECT 'h' || i, now(), 'H-' || lpad(i::text, 5, '0'), 'Musterstrasse ' || i, 4, 5, 1, 4, 1, 0,
  'Haus ' || i / 20, (CASE WHEN i % 20 = 0 THEN 'CLOSED' WHEN i % 4 = 0 THEN 'AVAILABLE' ELSE 'FULL' END)::"HousingStatus"
FROM generate_series(1, 20000) i;

-- i % 5 = 0 has left; of the rest every 20th waits for a room.
INSERT INTO "Resident" (id, "createdAt", "updatedAt", code, "displayName", "ageRange", gender, languages, "supportLevel", status)
SELECT 'r' || i, now() - (i % 1500) * interval '1 day', now(), 'P-' || lpad(i::text, 6, '0'),
  (ARRAY['Amira','Bilal','Chiara','Daniel','Elif','Farid','Genet','Hanna','Ivo','Jelena'])[1 + i % 10] || ' ' ||
  (ARRAY['Aba','Bero','Cima','Dago','Ebur','Fano','Gila','Homa','Izer','Jota','Kelm'])[1 + i % 11] || ' ' || i,
  (ARRAY['YOUNG_ADULT','ADULT','MIDDLE_AGED','SENIOR'])[1 + i % 4]::"AgeRange",
  (ARRAY['MALE','FEMALE'])[1 + i % 2]::"Gender",
  ARRAY[(ARRAY['ar','fa','ti','uk','tr','so'])[1 + i % 6], 'de'],
  (ARRAY['STANDARD','ELEVATED','INTENSIVE'])[1 + i % 3]::"SupportLevel",
  (CASE WHEN i % 5 = 0 THEN 'EXITED' WHEN i % 20 = 1 THEN 'ACTIVE' ELSE 'PLACED' END)::"ResidentStatus"
FROM generate_series(1, 100000) i;

INSERT INTO "Placement" (id, "updatedAt", "residentId", "housingUnitId", "startDate", "compatibilityScore", status)
SELECT 'p' || i, now(), 'r' || i, 'h' || (1 + (i / 5) % 20000), now() - (i % 700) * interval '1 day', 40 + i % 60, 'ACTIVE'
FROM generate_series(1, 100000) i WHERE i % 5 <> 0 AND i % 20 <> 1;
INSERT INTO "Placement" (id, "updatedAt", "residentId", "housingUnitId", "startDate", "endDate", "compatibilityScore", status, "endReason")
SELECT 'q' || i, now(), 'r' || i, 'h' || (1 + (i * 7) % 20000), now() - (1000 + i % 500) * interval '1 day',
  now() - (720 + i % 200) * interval '1 day', 40 + i % 60, 'ENDED',
  (ARRAY['NATURAL','CONFLICT','REQUEST','UPGRADE'])[1 + i % 4]::"EndReason"
FROM generate_series(1, 100000) i;

INSERT INTO "SatisfactionCheckIn" (id, "createdAt", "placementId", "checkInType", "overallSatisfaction")
SELECT 'c' || k || p.id, now() - (k * 30 + length(p.id) + ascii(right(p.id, 1)) % 25) * interval '1 day', p.id, 'REGULAR', 1 + (k + ascii(right(p.id, 1))) % 5
FROM "Placement" p, generate_series(1, 3) k WHERE p.status = 'ACTIVE';

INSERT INTO "CareAssignment" (id, "updatedAt", "residentId", "staffId", role)
SELECT 'a' || r.i || d.n, now(), 'r' || r.i, 's' || (1 + ((r.i * 4 + d.n) % 1000)), d.role::"CareRole"
FROM generate_series(1, 100000) r(i),
  (VALUES (3, 'HOUSING'), (0, 'SOCIAL'), (1, 'JOB'), (2, 'VOLUNTEERING')) d(n, role) WHERE r.i % 5 <> 0;

INSERT INTO "ClientGoal" (id, "residentId", goal) SELECT 'g' || i, 'r' || i, 'WORK' FROM generate_series(1, 100000, 3) i;

INSERT INTO "Incident" (id, "updatedAt", "housingUnitId", "reportedById", "subjectId", date, category, type, severity, description, "resolvedAt", "nextFollowUpDate")
SELECT 'i' || i, now(), 'h' || (1 + i % 20000), 'r' || i, 'r' || (i + 1), now() - (i % 900) * interval '1 day',
  (ARRAY['INTERPERSONAL','SAFETY','WELLBEING'])[1 + i % 3]::"IncidentCategory", 'NOISE_COMPLAINT',
  (ARRAY['LOW','MEDIUM','HIGH','CRITICAL'])[1 + i % 4]::"IncidentSeverity", 'Laute Musik in der Nacht.',
  CASE WHEN i % 10 = 0 THEN NULL ELSE now() END, CASE WHEN i % 10 = 0 THEN now() - interval '1 day' END
FROM generate_series(1, 60000) i;

INSERT INTO "MaintenanceRequest" (id, "createdAt", "updatedAt", "housingUnitId", category, title, description, status, priority, "reportedById")
SELECT 'm' || i, now() - (i % 900) * interval '1 day', now(), 'h' || (1 + i % 20000), 'PLUMBING', 'Hahn tropft', 'Seit gestern.',
  (CASE WHEN i % 10 = 0 THEN 'OPEN' ELSE 'COMPLETED' END)::"MaintenanceStatus", 'NORMAL', 'r' || i
FROM generate_series(1, 60000) i;

INSERT INTO "TransferRequest" (id, "updatedAt", "residentId", "currentPlacementId", reason, status)
SELECT 't' || i, now(), 'r' || i, 'p' || i, 'Näher bei der Arbeit.', (CASE WHEN i % 4 = 2 THEN 'PENDING' ELSE 'DENIED' END)::"TransferRequestStatus"
FROM generate_series(2, 20000, 5) i WHERE i % 20 <> 1;

INSERT INTO "Appointment" (id, "updatedAt", "residentId", "staffId", domain, title, "startsAt")
SELECT 'z' || i, now(), 'r' || i, 's' || (1 + i % 1000), 'JOB', 'Gespräch', now() + (i % 60 - 30) * interval '1 day'
FROM generate_series(1, 50000) i;

INSERT INTO "Opportunity" (id, "updatedAt", kind, title, description, organisation, status)
SELECT 'o' || i, now(), (ARRAY['EMPLOYMENT','VOLUNTEERING','INTERNSHIP'])[1 + i % 3]::"OpportunityKind", 'Stelle ' || i, 'Mithelfen.', 'Betrieb ' || i, 'PUBLISHED'
FROM generate_series(1, 2000) i;
INSERT INTO "OpportunityApplication" (id, "updatedAt", "residentId", "opportunityId", stage, "createdBy")
SELECT 'b' || i, now(), 'r' || i, 'o' || (1 + i % 2000), (ARRAY['INTERESTED','APPLIED','INTERVIEW','STARTED','DECLINED'])[1 + i % 5]::"ApplicationStage", 'RESIDENT'
FROM generate_series(1, 60000) i;

INSERT INTO "MessageThread" (id, "updatedAt", "residentId", desk) SELECT 'n' || i, now(), 'r' || i, 'TEAM' FROM generate_series(1, 60000) i;
INSERT INTO "Message" (id, "threadId", "authorResidentId", body, "createdAt")
SELECT 'x' || k || '-' || i, 'n' || i, 'r' || i, 'Guten Tag, ich habe eine Frage.', now() - (i % 400) * interval '1 day' - k * interval '1 hour'
FROM generate_series(1, 60000) i, generate_series(1, 5) k;
ANALYZE;
