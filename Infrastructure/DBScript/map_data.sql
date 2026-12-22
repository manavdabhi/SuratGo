-- Everything the transit map needs in one call:
--   stops  : every stop on an active route (lat/lng empty when not placed yet), its modes and route count
--   routes : every active route with its stop ids in order for each direction
-- SELECT map_data();
CREATE OR REPLACE FUNCTION public.map_data()
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    WITH active_rs AS (
        SELECT rs.*, r.transport_mode_id
          FROM route_stop rs
          JOIN route r ON r.id = rs.route_id AND r.is_active
          JOIN transport_mode tm ON tm.id = r.transport_mode_id AND tm.is_active
    )
    SELECT jsonb_build_object(
        'stops', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                       'id', s.id,
                       'name', s.name,
                       'name_gu', s.name_gu,
                       'lat', s.latitude,
                       'lng', s.longitude,
                       'loc', s.location_source,
                       'modes', (SELECT jsonb_agg(DISTINCT a.transport_mode_id) FROM active_rs a WHERE a.stop_id = s.id),
                       'routes', (SELECT count(DISTINCT a.route_id) FROM active_rs a WHERE a.stop_id = s.id))
                   ORDER BY s.name)
              FROM stop s
             WHERE s.is_active AND EXISTS (SELECT 1 FROM active_rs a WHERE a.stop_id = s.id)), '[]'::jsonb),
        'routes', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                       'id', r.id,
                       'number', r.route_number,
                       'name', r.name,
                       'mode_id', r.transport_mode_id,
                       'mode', tm.name,
                       'up', (SELECT COALESCE(jsonb_agg(rs.stop_id ORDER BY rs.stop_sequence), '[]'::jsonb) FROM route_stop rs WHERE rs.route_id = r.id AND rs.direction = 1),
                       'down', (SELECT COALESCE(jsonb_agg(rs.stop_id ORDER BY rs.stop_sequence), '[]'::jsonb) FROM route_stop rs WHERE rs.route_id = r.id AND rs.direction = 2))
                   ORDER BY tm.name, length(r.route_number), r.route_number)
              FROM route r
              JOIN transport_mode tm ON tm.id = r.transport_mode_id AND tm.is_active
             WHERE r.is_active), '[]'::jsonb),
        'modes', (SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY id) FROM transport_mode WHERE is_active));
$BODY$;
