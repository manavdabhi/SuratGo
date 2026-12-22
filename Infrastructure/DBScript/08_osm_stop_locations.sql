-- =====================================================================
-- SuratGo  -  08_osm_stop_locations.sql
-- Stop positions from OpenStreetMap (c) OpenStreetMap contributors, ODbL.
-- Made by DBScript/import/osm_stop_locations.py: only safe name matches
-- (22 stops). Positions set by the admin are never overwritten.
-- =====================================================================

BEGIN;

INSERT INTO data_source (name, url, description)
VALUES ('OpenStreetMap', 'https://www.openstreetmap.org', 'Stops and city services (Overpass API)')
ON CONFLICT (name) DO NOTHING;

CREATE TEMP TABLE imp_loc (name varchar(150), lat double precision, lng double precision, osm_name text, osm_ref text) ON COMMIT DROP;
INSERT INTO imp_loc VALUES
    ('DUTCH GARDEN', 21.191461, 72.813341, 'dutch garden', 'way/469333396'),
    ('GOLDEN POINT', 21.198688, 72.842138, 'Golden Point', 'way/1314619636'),
    ('GOPI TALAV', 21.18856, 72.829399, 'Gopi Talav', 'way/150681564'),
    ('JYOTINDRA DAVE GARDEN', 21.20215, 72.791349, 'Jyotindra Dave Garden', 'node/4723890662'),
    ('KATHOR GAAM', 21.288457, 72.94037, 'Kathor', 'node/1601252476'),
    ('KAVI KALAPI GARDEN', 21.189122, 72.794032, 'Kavi Kalapi Garden', 'way/426004983'),
    ('KIRAN HOSPITAL', 21.218442, 72.837085, 'Kiran Hospital', 'node/7604817241'),
    ('LASKANA GAM', 21.249417, 72.926559, 'Laskana', 'node/8000925108'),
    ('MANGADH CHOWK', 21.211318, 72.851157, 'Mangadh chowk', 'node/6181163792'),
    ('RUSTAMPURA SWIMMING POOL', 21.185548, 72.829448, 'Rustampura swimming pool', 'way/455137000'),
    ('SAMARPAN HOSPITAL', 21.213611, 72.889472, 'Samarpan Hospital', 'node/7595333105'),
    ('SAMRAT VIDHYALAY', 21.187377, 72.857853, 'Samrat Vidhyalay', 'way/825934722'),
    ('SARDAR COMPLEX', 21.220691, 72.851682, 'Sardar Complex', 'way/794507324'),
    ('SARGAM SHOPPING CENTRE', 21.171942, 72.790109, 'Sargam Shopping Centre', 'way/257584714'),
    ('SHREE SWAMI DAYANAND SARASWATI BRIDGE', 21.230399, 72.866309, 'Shree Swami Dayanand Saraswati Bridge', 'node/13640955513'),
    ('SHREE SWAMINARAYAN MANDIR', 21.210651, 72.790681, 'Shree Swaminarayan Mandir', 'node/4294695450'),
    ('SHYAMDHAM MANDIR', 21.237059, 72.909701, 'Shyamdham Mandir BRTS', 'node/13630108499'),
    ('SURAT AIRPORT', 21.11541, 72.745525, 'Surat Airport', 'way/91677201'),
    ('SURAT DIAMOND BOURSE', 21.109648, 72.795449, 'Surat Diamond Bourse', 'node/11126378946'),
    ('UNIQUE HOSPITAL', 21.174271, 72.826147, 'Unique Hospital', 'node/7590363984'),
    ('UTRAN-R.O.B BRIDGE', 21.233175, 72.863258, 'Utran R.O.B. Bridge', 'node/13640908896'),
    ('VICHAR KRANTI CIRCLE', 21.211348, 72.790209, 'VICHARE KRANTI CIRCLE', 'node/4187473971');

UPDATE stop s SET latitude = i.lat, longitude = i.lng, location_source = 'OpenStreetMap',
       modified_by = 'OSM location import', modified_date = now()
  FROM imp_loc i
 WHERE upper(s.name) = i.name
   AND (s.location_source IS NULL OR s.location_source = 'OpenStreetMap');

COMMIT;
