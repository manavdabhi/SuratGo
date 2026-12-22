-- One stop and every active route that stops there. NULL when the stop does not exist.
-- SELECT stop_detail(1);
CREATE OR REPLACE FUNCTION public.stop_detail(_id integer)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'name_gu', s.name_gu,
        'stop_code', s.stop_code,
        'area', a.name,
        'latitude', s.latitude,
        'longitude', s.longitude,
        'routes', (
            SELECT COALESCE(jsonb_agg(x ORDER BY x.mode, length(x.route_number), x.route_number, x.direction), '[]'::jsonb)
              FROM (
                SELECT DISTINCT r.id AS route_id, r.route_number, r.name, tm.name AS mode, rs.direction,
                       (SELECT st.name FROM route_stop l JOIN stop st ON st.id = l.stop_id
                         WHERE l.route_id = r.id AND l.direction = rs.direction
                         ORDER BY l.stop_sequence DESC LIMIT 1) AS towards
                  FROM route_stop rs
                  JOIN route r ON r.id = rs.route_id AND r.is_active
                  JOIN transport_mode tm ON tm.id = r.transport_mode_id
                 WHERE rs.stop_id = s.id
              ) x
        )
    )
      FROM stop s
      LEFT JOIN area a ON a.id = s.area_id
     WHERE s.id = _id AND s.is_active;
$BODY$;
