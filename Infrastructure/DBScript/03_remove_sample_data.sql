-- =====================================================================
-- SuratGo  -  03_remove_sample_data.sql
-- Deletes everything that 02_sample_data.sql added (rows linked to the
-- data source "Sample data (testing only)"). Run before loading real data.
-- =====================================================================

BEGIN;

DELETE FROM notice
 WHERE modified_by = 'Sample data';

DELETE FROM fare_rule
 WHERE data_source_id = (SELECT id FROM data_source WHERE name = 'Sample data (testing only)');

-- route_stop and route_frequency are removed with their route (ON DELETE CASCADE)
DELETE FROM route
 WHERE data_source_id = (SELECT id FROM data_source WHERE name = 'Sample data (testing only)');

-- stop_mode is removed with its stop (ON DELETE CASCADE)
DELETE FROM stop
 WHERE data_source_id = (SELECT id FROM data_source WHERE name = 'Sample data (testing only)')
   AND id NOT IN (SELECT stop_id FROM route_stop);

DELETE FROM data_source
 WHERE name = 'Sample data (testing only)'
   AND NOT EXISTS (SELECT 1 FROM stop  WHERE data_source_id = data_source.id)
   AND NOT EXISTS (SELECT 1 FROM route WHERE data_source_id = data_source.id);

COMMIT;
