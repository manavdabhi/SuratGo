-- =====================================================================
-- SuratGo  -  02_sample_data.sql
--
-- SAMPLE DATA FOR DEVELOPMENT AND TESTING ONLY.
-- Stop names are real Surat places, but the routes, route numbers, stop order,
-- distances, timings and fares below are MADE UP so the website can be tested.
-- They are NOT the official Surat Sitilink City Bus / BRTS timetable.
--
-- Run after 00_create_tables.sql, 01_seed.sql and the function scripts.
-- Remove it all with 03_remove_sample_data.sql before loading real data.
-- Every row is linked to the data source "Sample data (testing only)".
-- =====================================================================

BEGIN;

INSERT INTO data_source (name, description)
VALUES ('Sample data (testing only)', 'Made-up routes, timings and fares for development. Not official data.')
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------
-- Stops (approximate coordinates)
-- ---------------------------------------------------------------------
INSERT INTO stop (name, name_gu, stop_code, latitude, longitude, data_source_id)
SELECT v.name, v.name_gu, v.code, v.lat, v.lng, ds.id
  FROM (VALUES
    ('Surat Railway Station', 'સુરત રેલવે સ્ટેશન', 'S01', 21.2050, 72.8406),
    ('Udhna Darwaja',         'ઉધના દરવાજા',       'S02', 21.1855, 72.8335),
    ('Majura Gate',           'મજુરા ગેટ',         'S03', 21.1844, 72.8170),
    ('Athwa Gate',            'અઠવા ગેટ',          'S04', 21.1820, 72.8100),
    ('Chowk Bazaar',          'ચોક બજાર',          'S05', 21.1959, 72.8205),
    ('Adajan Patiya',         'અડાજણ પાટિયા',      'S06', 21.1950, 72.7930),
    ('Pal RTO',               'પાલ આરટીઓ',         'S07', 21.2005, 72.7680),
    ('Althan',                'અલથાણ',             'S08', 21.1460, 72.8000),
    ('Bhatar',                'ભટાર',              'S09', 21.1630, 72.8030),
    ('Udhna',                 'ઉધના',              'S10', 21.1640, 72.8440),
    ('Bhestan',               'ભેસ્તાન',            'S11', 21.1300, 72.8550),
    ('Sachin GIDC',           'સચિન જીઆઈડીસી',     'S12', 21.0900, 72.8800),
    ('Varachha (Hirabaug)',   'વરાછા (હીરાબાગ)',   'S13', 21.2130, 72.8650),
    ('Kapodra',               'કાપોદ્રા',           'S14', 21.2160, 72.8800),
    ('Sarthana Jakatnaka',    'સરથાણા જકાતનાકા',   'S15', 21.2320, 72.9060),
    ('Piplod',                'પીપલોદ',            'S16', 21.1590, 72.7720),
    ('VNSGU',                 'વીએનએસજીયુ',        'S17', 21.1560, 72.7830),
    ('Dumas Road',            'ડુમસ રોડ',          'S18', 21.1180, 72.7450),
    ('Kadodara',              'કડોદરા',            'S19', 21.1700, 72.9600),
    ('Limbayat',              'લિંબાયત',           'S20', 21.1720, 72.8650),
    ('Ichchhanath',           'ઇચ્છાનાથ',          'S21', 21.1505, 72.7710),
    ('Rander',                'રાંદેર',            'S22', 21.2210, 72.7980),
    ('Jahangirpura',          'જહાંગીરપુરા',       'S23', 21.2350, 72.7850),
    ('Katargam Darwaja',      'કતારગામ દરવાજા',    'S24', 21.2100, 72.8300),
    ('Sahara Darwaja',        'સહારા દરવાજા',      'S25', 21.1890, 72.8480)
  ) AS v(name, name_gu, code, lat, lng)
 CROSS JOIN (SELECT id FROM data_source WHERE name = 'Sample data (testing only)') ds;

-- ---------------------------------------------------------------------
-- Routes: number, mode, then the stops in order with km and minutes from the first stop.
-- The return direction (2) is the same stops in reverse.
-- ---------------------------------------------------------------------
DO $$
DECLARE
    _ds   integer  := (SELECT id FROM data_source WHERE name = 'Sample data (testing only)');
    _op   integer  := (SELECT id FROM operator ORDER BY id LIMIT 1);
    _city smallint := (SELECT id FROM transport_mode WHERE name = 'City Bus');
    _brts smallint := (SELECT id FROM transport_mode WHERE name = 'BRTS');
    _route_id integer;
    _total numeric;
    _total_min integer;
    _n integer;
    r record;
    s record;
BEGIN
    FOR r IN
        SELECT * FROM (VALUES
          ('1',   'brts', 'Udhna Darwaja - Sachin GIDC',
              ARRAY['Udhna Darwaja','Udhna','Bhestan','Sachin GIDC'],                                ARRAY[0, 3.1, 7.4, 12.6],          ARRAY[0, 9, 20, 34]),
          ('2',   'brts', 'Surat Railway Station - Sarthana Jakatnaka',
              ARRAY['Surat Railway Station','Varachha (Hirabaug)','Kapodra','Sarthana Jakatnaka'],  ARRAY[0, 3.2, 5.0, 8.4],           ARRAY[0, 10, 16, 27]),
          ('3',   'brts', 'Pal RTO - Udhna Darwaja',
              ARRAY['Pal RTO','Adajan Patiya','Athwa Gate','Majura Gate','Udhna Darwaja'],          ARRAY[0, 2.8, 5.0, 5.9, 7.6],      ARRAY[0, 8, 15, 18, 23]),
          ('4',   'brts', 'Jahangirpura - Althan',
              ARRAY['Jahangirpura','Rander','Adajan Patiya','Athwa Gate','Bhatar','Althan'],        ARRAY[0, 1.9, 5.1, 7.3, 10.1, 12.2], ARRAY[0, 6, 15, 22, 30, 36]),
          ('101', 'city', 'Surat Railway Station - Dumas Road',
              ARRAY['Surat Railway Station','Chowk Bazaar','Athwa Gate','Piplod','VNSGU','Dumas Road'], ARRAY[0, 2.4, 4.3, 8.0, 9.3, 14.5], ARRAY[0, 9, 16, 28, 32, 46]),
          ('102', 'city', 'Katargam Darwaja - Kadodara',
              ARRAY['Katargam Darwaja','Surat Railway Station','Sahara Darwaja','Limbayat','Kadodara'], ARRAY[0, 1.5, 3.4, 5.9, 16.2],   ARRAY[0, 6, 13, 21, 45]),
          ('103', 'city', 'Ichchhanath - Udhna',
              ARRAY['Ichchhanath','VNSGU','Bhatar','Majura Gate','Udhna Darwaja','Udhna'],          ARRAY[0, 1.3, 3.6, 6.1, 7.8, 10.9], ARRAY[0, 5, 13, 21, 26, 36])
        ) AS t(route_number, mode, name, stops, km, mins)
    LOOP
        _n := array_length(r.stops, 1);
        _total := r.km[_n];
        _total_min := r.mins[_n];

        INSERT INTO route (route_number, name, transport_mode_id, operator_id, origin_stop_id, destination_stop_id,
                           total_distance_km, data_source_id, last_verified_at)
        VALUES (r.route_number, r.name, CASE r.mode WHEN 'brts' THEN _brts ELSE _city END, _op,
                (SELECT id FROM stop WHERE name = r.stops[1]  AND data_source_id = _ds),
                (SELECT id FROM stop WHERE name = r.stops[_n] AND data_source_id = _ds),
                _total, _ds, now())
        RETURNING id INTO _route_id;

        FOR i IN 1.._n LOOP
            -- Outbound
            INSERT INTO route_stop (route_id, stop_id, direction, stop_sequence, distance_from_start_km, minutes_from_start)
            VALUES (_route_id, (SELECT id FROM stop WHERE name = r.stops[i] AND data_source_id = _ds), 1, i, r.km[i], r.mins[i]);
            -- Return (reverse order)
            INSERT INTO route_stop (route_id, stop_id, direction, stop_sequence, distance_from_start_km, minutes_from_start)
            VALUES (_route_id, (SELECT id FROM stop WHERE name = r.stops[_n - i + 1] AND data_source_id = _ds), 2, i,
                    _total - r.km[_n - i + 1], _total_min - r.mins[_n - i + 1]);
        END LOOP;

        -- Timetable (both directions). BRTS runs more often than City Bus.
        INSERT INTO route_frequency (route_id, day_type_id, direction, window_start, window_end, headway_minutes, modified_by, modified_date)
        SELECT _route_id, dt.id, dir, w.ws::time, w.we::time,
               CASE WHEN r.mode = 'brts' THEN w.h ELSE w.h + 5 END,
               'Sample data', now()
          FROM day_type dt
         CROSS JOIN (VALUES (1), (2)) AS d(dir)
          JOIN (VALUES
                ('Weekday',            '06:00', '10:00', 10),
                ('Weekday',            '10:00', '17:00', 15),
                ('Weekday',            '17:00', '21:00', 10),
                ('Weekday',            '21:00', '22:30', 20),
                ('Saturday',           '06:30', '22:00', 15),
                ('Sunday and Holiday', '07:00', '22:00', 20)
               ) AS w(day_name, ws, we, h) ON w.day_name = dt.name;
    END LOOP;

    -- Which modes stop at each stop
    INSERT INTO stop_mode (stop_id, transport_mode_id)
    SELECT DISTINCT rs.stop_id, ro.transport_mode_id
      FROM route_stop rs
      JOIN route ro ON ro.id = rs.route_id
     WHERE ro.data_source_id = _ds
    ON CONFLICT DO NOTHING;

    -- Fare slabs by distance (same for both modes in this sample)
    INSERT INTO fare_rule (transport_mode_id, from_km, to_km, fare_amount, effective_from, data_source_id, modified_by, modified_date)
    SELECT m.id, f.from_km, f.to_km, f.fare, DATE '2026-01-01', _ds, 'Sample data', now()
      FROM (VALUES (_city), (_brts)) AS m(id)
     CROSS JOIN (VALUES (0, 3, 5), (3, 6, 10), (6, 10, 15), (10, 15, 20), (15, 25, 25), (25, 60, 30)) AS f(from_km, to_km, fare);

    -- Notices
    INSERT INTO notice (title, message, notice_type, route_id, starts_at, ends_at, modified_by, modified_date)
    VALUES
      ('Holiday timetable',
       'BRTS services will operate as per schedule on upcoming holidays.',
       'General', NULL, now() - interval '2 days', now() + interval '60 days', 'Sample data', now()),
      ('Route 101 diversion near Chowk Bazaar',
       'Because of road work, Route 101 buses will skip one stop near Chowk Bazaar for the next two weeks.',
       'Diversion', (SELECT id FROM route WHERE route_number = '101' AND data_source_id = _ds),
       now() - interval '1 day', now() + interval '14 days', 'Sample data', now());
END $$;

COMMIT;
