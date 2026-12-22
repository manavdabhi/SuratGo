-- Public list of active routes. Filter by mode and/or text (route number, name or a stop on the route).
-- SELECT route_list(NULL, NULL);
CREATE OR REPLACE FUNCTION public.route_list(
    _transport_mode_id smallint,
    _q text)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    WITH term AS (
        SELECT NULLIF(replace(replace(replace(trim(coalesce(_q, '')), '\', '\\'), '%', '\%'), '_', '\_'), '') AS q
    )
    SELECT COALESCE(jsonb_agg(x ORDER BY x.mode, length(x.route_number), x.route_number), '[]'::jsonb)
      FROM (
        SELECT r.id, r.route_number, r.name, r.name_gu,
               tm.id AS mode_id, tm.name AS mode,
               o.name AS origin, d.name AS destination,
               r.is_circular, r.total_distance_km,
               (SELECT count(*) FROM route_stop rs WHERE rs.route_id = r.id AND rs.direction = 1) AS stop_count,
               (SELECT fn_minutes_to_hhmm((extract(epoch FROM min(f.window_start)) / 60)::int) FROM route_frequency f WHERE f.route_id = r.id) AS first_bus,
               (SELECT fn_minutes_to_hhmm((extract(epoch FROM max(f.window_end)) / 60)::int) FROM route_frequency f WHERE f.route_id = r.id) AS last_bus
          FROM route r
          CROSS JOIN term t
          JOIN transport_mode tm ON tm.id = r.transport_mode_id AND tm.is_active
          LEFT JOIN stop o ON o.id = r.origin_stop_id
          LEFT JOIN stop d ON d.id = r.destination_stop_id
         WHERE r.is_active
           AND (_transport_mode_id IS NULL OR r.transport_mode_id = _transport_mode_id)
           AND (t.q IS NULL
                OR r.route_number ILIKE t.q || '%'
                OR r.name ILIKE '%' || t.q || '%' OR r.name_gu ILIKE '%' || t.q || '%' OR r.name_hi ILIKE '%' || t.q || '%'
                OR EXISTS (SELECT 1 FROM route_stop rs JOIN stop s ON s.id = rs.stop_id
                            WHERE rs.route_id = r.id
                              AND (s.name ILIKE '%' || t.q || '%' OR s.name_gu ILIKE '%' || t.q || '%' OR s.name_hi ILIKE '%' || t.q || '%')))
      ) x;
$BODY$;
