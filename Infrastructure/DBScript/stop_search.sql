-- Public stop search (English, Gujarati or Hindi name, or stop code). Best matches first.
-- SELECT stop_search('udhna', 10);
CREATE OR REPLACE FUNCTION public.stop_search(
    _q text,
    _limit integer)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    WITH term AS (
        -- Escape LIKE wildcards typed by the user
        SELECT replace(replace(replace(trim(coalesce(_q, '')), '\', '\\'), '%', '\%'), '_', '\_') AS q
    ),
    found AS (
        SELECT s.id, s.name, s.name_gu, s.name_hi, s.stop_code, a.name AS area,
               (SELECT COALESCE(jsonb_agg(tm.name ORDER BY tm.name), '[]'::jsonb)
                  FROM stop_mode sm
                  JOIN transport_mode tm ON tm.id = sm.transport_mode_id
                 WHERE sm.stop_id = s.id) AS modes,
               CASE WHEN lower(s.name) = lower(t.q) OR s.name_gu = t.q OR s.name_hi = t.q THEN 0
                    WHEN s.name ILIKE t.q || '%' OR s.name_gu ILIKE t.q || '%' OR s.name_hi ILIKE t.q || '%' THEN 1
                    ELSE 2 END AS rank
          FROM stop s
          CROSS JOIN term t
          LEFT JOIN area a ON a.id = s.area_id
         WHERE s.is_active
           AND t.q <> ''
           AND (s.name ILIKE '%' || t.q || '%' OR s.name_gu ILIKE '%' || t.q || '%' OR s.name_hi ILIKE '%' || t.q || '%' OR s.stop_code ILIKE t.q)
         ORDER BY rank, s.name
         LIMIT LEAST(GREATEST(COALESCE(_limit, 10), 1), 50)
    )
    SELECT COALESCE(jsonb_agg(to_jsonb(f) - 'rank' ORDER BY f.rank, f.name), '[]'::jsonb) FROM found f;
$BODY$;
