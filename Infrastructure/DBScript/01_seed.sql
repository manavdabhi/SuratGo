/*
    SuratGo - reference data (run after 00_create_tables.sql)
    The first Admin user is NOT created here: the API creates it on first start
    from the "SeedAdmin" settings, because the password must be hashed by ASP.NET Identity.
*/

INSERT INTO aspnet_roles (id, name, normalized_name, concurrency_stamp) VALUES
    ('a1f0c2e4-0000-4000-8000-000000000001', 'Admin', 'ADMIN', 'a1f0c2e4-0000-4000-8000-000000000001'),
    ('a1f0c2e4-0000-4000-8000-000000000002', 'User',  'USER',  'a1f0c2e4-0000-4000-8000-000000000002');

INSERT INTO transport_mode (name, name_gu) VALUES
    ('City Bus', 'સિટી બસ'),
    ('BRTS',     'બીઆરટીએસ');

INSERT INTO day_type (name) VALUES
    ('Weekday'),
    ('Saturday'),
    ('Sunday and Holiday');

INSERT INTO operator (name, website) VALUES
    ('Surat Sitilink Ltd', 'https://www.suratsitilink.org');

INSERT INTO data_source (name, url, description) VALUES
    ('OpenStreetMap',              'https://www.openstreetmap.org',   'Stops and city services (Overpass API)'),
    ('Surat Sitilink website',     'https://www.suratsitilink.org',   'Routes, route stops, timings and fares'),
    ('Surat Municipal Corporation','https://www.suratmunicipal.gov.in','Areas, zones and pincodes'),
    ('Entered by admin',           NULL,                              'Typed in by the SuratGo admin');

INSERT INTO service_category (name, name_gu, icon) VALUES
    ('Hospital',        'હોસ્પિટલ',        'hospital'),
    ('Police Station',  'પોલીસ સ્ટેશન',     'police-box'),
    ('Fire Station',    'ફાયર સ્ટેશન',      'fire-flame-curved'),
    ('Railway Station', 'રેલ્વે સ્ટેશન',     'train'),
    ('Blood Bank',      'બ્લડ બેંક',        'droplet');
