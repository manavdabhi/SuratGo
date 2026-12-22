-- Admin stop list.  SELECT stop_selectall(NULL::boolean);
CREATE OR REPLACE FUNCTION public.stop_selectall(_is_active boolean)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT COALESCE(jsonb_agg(x ORDER BY x.name), '[]'::jsonb)
      FROM (
        SELECT s.id, s.name, s.name_gu, s.stop_code,
               a.name AS area, s.latitude, s.longitude,
               (SELECT string_agg(tm.name, ', ' ORDER BY tm.name)
                  FROM stop_mode sm JOIN transport_mode tm ON tm.id = sm.transport_mode_id
                 WHERE sm.stop_id = s.id) AS modes,
               (SELECT count(DISTINCT rs.route_id) FROM route_stop rs WHERE rs.stop_id = s.id) AS route_count,
               ds.name AS data_source,
               s.is_active, s.last_verified_at, s.modified_by, s.modified_date
          FROM stop s
          LEFT JOIN area a ON a.id = s.area_id
          LEFT JOIN data_source ds ON ds.id = s.data_source_id
         WHERE _is_active IS NULL OR s.is_active = _is_active
      ) x;
$BODY$;
