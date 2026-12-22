-- =====================================================================
-- SuratGo  -  04_stop_location_optional.sql
-- Stop latitude / longitude become optional: Sitilink's official route
-- list has stop names but no locations. Add them later in Admin > Stops.
-- (Already in 00_create_tables.sql for new databases; safe to run again.)
-- =====================================================================

ALTER TABLE stop ALTER COLUMN latitude  DROP NOT NULL;
ALTER TABLE stop ALTER COLUMN longitude DROP NOT NULL;
