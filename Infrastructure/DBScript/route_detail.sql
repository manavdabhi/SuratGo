-- One route with its stops (both directions) and its frequency table. NULL when not found.
-- SELECT route_detail(1);
CREATE OR REPLACE FUNCTION public.route_detail(_id integer)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT jsonb_build_object(
        'id', r.id,
        'route_number', r.route_number,
        'name', r.name,
        'name_gu', r.name_gu,
        'mode_id', tm.id,
        'mode', tm.name,
        'operator', op.name,
        'operator_phone', op.phone,
        'origin', o.name,
        'destination', d.name,
        'is_circular', r.is_circular,
        'total_distance_km', r.total_distance_km,
        'data_source', ds.name,
        'last_verified_at', r.last_verified_at,
        'stops', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object(
                       'direction', rs.direction,
                       'sequence', rs.stop_sequence,
                       'stop_id', s.id,
                       'name', s.name,
                       'name_gu', s.name_gu,
                       'distance_km', rs.distance_from_start_km,
                       'minutes', rs.minutes_from_start)
                   ORDER BY rs.direction, rs.stop_sequence), '[]'::jsonb)
              FROM route_stop rs
              JOIN stop s ON s.id = rs.stop_id
             WHERE rs.route_id = r.id),
        'frequencies', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object(
                       'day_type_id', f.day_type_id,
                       'day_type', dt.name,
                       'direction', f.direction,
                       'window_start', fn_minutes_to_hhmm((extract(epoch FROM f.window_start) / 60)::int),
                       'window_end', fn_minutes_to_hhmm((extract(epoch FROM f.window_end) / 60)::int),
                       'headway_minutes', f.headway_minutes)
                   ORDER BY f.day_type_id, f.direction, f.window_start), '[]'::jsonb)
              FROM route_frequency f
              JOIN day_type dt ON dt.id = f.day_type_id
             WHERE f.route_id = r.id)
    )
      FROM route r
      JOIN transport_mode tm ON tm.id = r.transport_mode_id
      JOIN operator op ON op.id = r.operator_id
      LEFT JOIN stop o ON o.id = r.origin_stop_id
      LEFT JOIN stop d ON d.id = r.destination_stop_id
      LEFT JOIN data_source ds ON ds.id = r.data_source_id
     WHERE r.id = _id AND r.is_active;
$BODY$;
