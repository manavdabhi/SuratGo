-- Names of stops and routes in another language: { "UDHNA ACADEMY": "ઉધના એકેડેમી", ... }
-- SELECT language_names('gu');   -- gu or hi
CREATE OR REPLACE FUNCTION public.language_names(_lang text)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT COALESCE(jsonb_object_agg(x.name, x.local), '{}'::jsonb)
      FROM (
        SELECT DISTINCT ON (n.name) n.name, n.local
          FROM (
            SELECT 1 AS k, s.id, s.name, CASE _lang WHEN 'gu' THEN s.name_gu WHEN 'hi' THEN s.name_hi END AS local FROM stop s
            UNION ALL
            SELECT 2, r.id, r.name, CASE _lang WHEN 'gu' THEN r.name_gu WHEN 'hi' THEN r.name_hi END FROM route r
          ) n
         WHERE n.name IS NOT NULL AND n.local IS NOT NULL AND n.local <> ''
         ORDER BY n.name, n.k, n.id
      ) x;
$BODY$;
