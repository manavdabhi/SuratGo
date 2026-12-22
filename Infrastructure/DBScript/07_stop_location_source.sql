-- =====================================================================
-- SuratGo  -  07_stop_location_source.sql
-- Where a stop's map position came from: 'OpenStreetMap' (import) or
-- 'Admin' (placed by hand in Admin > Stop Locations). Imports never
-- overwrite 'Admin' positions. Safe to run again.
-- =====================================================================

ALTER TABLE stop ADD COLUMN IF NOT EXISTS location_source varchar(30);
