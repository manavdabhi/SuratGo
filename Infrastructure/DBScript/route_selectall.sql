-- Admin route list.  SELECT route_selectall(NULL::boolean);
CREATE OR REPLACE FUNCTION public.route_selectall(_is_active boolean)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT COALESCE(jsonb_agg(x ORDER BY x.mode, length(x.route_number), x.route_number), '[]'::jsonb)
      FROM (
        SELECT r.id, r.route_number, r.name, tm.name AS mode, op.name AS operator,
               o.name AS origin, d.name AS destination, r.total_distance_km, r.is_circular,
               (SELECT count(*) FROM route_stop rs WHERE rs.route_id = r.id AND rs.direction = 1) AS outbound_stops,
               (SELECT count(*) FROM route_stop rs WHERE rs.route_id = r.id AND rs.direction = 2) AS return_stops,
               (SELECT count(*) FROM route_frequency f WHERE f.route_id = r.id) AS timetable_rows,
               ds.name AS data_source,
               r.is_active, r.last_verified_at, r.modified_by, r.modified_date
          FROM route r
          JOIN transport_mode tm ON tm.id = r.transport_mode_id
          JOIN operator op ON op.id = r.operator_id
          LEFT JOIN stop o ON o.id = r.origin_stop_id
          LEFT JOIN stop d ON d.id = r.destination_stop_id
          LEFT JOIN data_source ds ON ds.id = r.data_source_id
         WHERE _is_active IS NULL OR r.is_active = _is_active
      ) x;
$BODY$;
