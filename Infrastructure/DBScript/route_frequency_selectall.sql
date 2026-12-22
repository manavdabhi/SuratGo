-- Admin timetable rows for one route (or all routes when _route_id is NULL).
-- SELECT route_frequency_selectall(1);
CREATE OR REPLACE FUNCTION public.route_frequency_selectall(_route_id integer)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT COALESCE(jsonb_agg(x ORDER BY x.route_number, x.day_type_id, x.direction, x.window_start), '[]'::jsonb)
      FROM (
        SELECT f.id, f.route_id, r.route_number, f.day_type_id, dt.name AS day_type, f.direction,
               (SELECT st.name FROM route_stop rs JOIN stop st ON st.id = rs.stop_id
                 WHERE rs.route_id = f.route_id AND rs.direction = f.direction
                 ORDER BY rs.stop_sequence DESC LIMIT 1) AS towards,
               fn_minutes_to_hhmm((extract(epoch FROM f.window_start) / 60)::int) AS window_start,
               fn_minutes_to_hhmm((extract(epoch FROM f.window_end) / 60)::int) AS window_end,
               f.headway_minutes,
               ((extract(epoch FROM (f.window_end - f.window_start)) / 60)::int / f.headway_minutes) + 1 AS buses,
               f.modified_by, f.modified_date
          FROM route_frequency f
          JOIN route r ON r.id = f.route_id
          JOIN day_type dt ON dt.id = f.day_type_id
         WHERE _route_id IS NULL OR f.route_id = _route_id
      ) x;
$BODY$;
