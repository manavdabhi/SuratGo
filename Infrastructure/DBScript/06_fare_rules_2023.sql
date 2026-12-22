-- =====================================================================
-- SuratGo  -  06_fare_rules_2023.sql
-- City Bus and BRTS fares from the SMC fare revision of 1 September 2023
-- (one ticket for both services, fares Rs 5 to Rs 30 in steps of Rs 5).
--
-- Source of the revision: news report (Loktej, 01-09-2023).
-- The distance bands below are NOT published on an official page we could
-- reach (suratsitilink.org had an invalid certificate on 21-12-2026); they
-- are the bands reported by two unofficial sources. Over 10 km the fare is
-- Rs 25 or Rs 30, but the exact band was not reported, so it is left out.
-- Replace these rows when Sitilink's official fare chart is available.
-- Safe to run again.
-- =====================================================================

BEGIN;

INSERT INTO data_source (name, url, description)
VALUES ('SMC fare revision Sep 2023 (reported)',
        'https://english.loktej.com/article/5321/surat-municipal-corporation-hikes-bus-fares-encourages-digital-payments',
        'Fares Rs 5 to Rs 30 from 1 Sep 2023 (SMC). Distance bands as reported, not confirmed by Sitilink. Over 10 km: Rs 25 to Rs 30. 20% off when paying in the Sitilink app.')
ON CONFLICT (name) DO UPDATE SET url = EXCLUDED.url, description = EXCLUDED.description;

DELETE FROM fare_rule
 WHERE data_source_id = (SELECT id FROM data_source WHERE name = 'SMC fare revision Sep 2023 (reported)');

INSERT INTO fare_rule (transport_mode_id, from_km, to_km, fare_amount, effective_from, data_source_id, modified_by, modified_date)
SELECT tm.id, b.from_km, b.to_km, b.fare, DATE '2023-09-01',
       (SELECT id FROM data_source WHERE name = 'SMC fare revision Sep 2023 (reported)'), 'Fare import', now()
  FROM transport_mode tm
 CROSS JOIN (VALUES (0, 2, 5), (2, 4, 10), (4, 6, 15), (6, 10, 20)) AS b(from_km, to_km, fare)
 WHERE tm.name IN ('City Bus', 'BRTS');

COMMIT;
