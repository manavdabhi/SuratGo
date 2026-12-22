-- One ride on one route: from stop sequence _from_seq to _to_seq in one direction.
-- Returns route details, ONLY the stops ridden through (both ends included), travel time,
-- distance, fare, and the next departures from the boarding stop.
--   _day_type_id : which timetable (Weekday / Saturday / Sunday and Holiday)
--   _after_min   : minutes after midnight to look for the next bus from (NULL = from the first bus)
-- Used by journey_search for direct trips and for each leg of a trip with a change.
-- SELECT journey_leg(1, 1::smallint, 1, 5, 1::smallint, current_date, 600);
CREATE OR REPLACE FUNCTION public.journey_leg(
    _route_id integer,
    _direction smallint,
    _from_seq integer,
    _to_seq integer,
    _day_type_id smallint,
    _date date,
    _after_min integer)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    WITH r AS (
        SELECT r.id, r.route_number, r.name, r.transport_mode_id, tm.name AS mode
          FROM route r JOIN transport_mode tm ON tm.id = r.transport_mode_id
         WHERE r.id = _route_id
    ),
    a AS (SELECT * FROM route_stop WHERE route_id = _route_id AND direction = _direction AND stop_sequence = _from_seq),
    b AS (SELECT * FROM route_stop WHERE route_id = _route_id AND direction = _direction AND stop_sequence = _to_seq),
    ridden AS (
        SELECT rs.stop_sequence, rs.stop_id, s.name, s.name_gu, s.latitude, s.longitude,
               rs.minutes_from_start - (SELECT minutes_from_start FROM a) AS minutes,
               rs.distance_from_start_km - (SELECT distance_from_start_km FROM a) AS km
          FROM route_stop rs JOIN stop s ON s.id = rs.stop_id
         WHERE rs.route_id = _route_id AND rs.direction = _direction
           AND rs.stop_sequence BETWEEN _from_seq AND _to_seq
    ),
    deps AS (
        -- Departures from the boarding stop: window start + k * headway + minutes from the first stop
        SELECT (extract(epoch FROM f.window_start) / 60)::int + k * f.headway_minutes
               + COALESCE((SELECT minutes_from_start FROM a), 0) AS dep_min
          FROM route_frequency f
          CROSS JOIN LATERAL generate_series(0, ((extract(epoch FROM (f.window_end - f.window_start)) / 60)::int) / f.headway_minutes) AS k
         WHERE f.route_id = _route_id AND f.direction = _direction AND f.day_type_id = _day_type_id
    ),
    calc AS (
        SELECT (SELECT distance_from_start_km FROM b) - (SELECT distance_from_start_km FROM a) AS distance_km,
               (SELECT minutes_from_start FROM b) - (SELECT minutes_from_start FROM a) AS minutes
    )
    SELECT jsonb_build_object(
        'route_id', r.id,
        'route_number', r.route_number,
        'name', r.name,
        'mode', r.mode,
        'direction', _direction,
        'towards', (SELECT st.name FROM route_stop l JOIN stop st ON st.id = l.stop_id
                     WHERE l.route_id = _route_id AND l.direction = _direction
                     ORDER BY l.stop_sequence DESC LIMIT 1),
        'from_stop_id', (SELECT stop_id FROM a),
        'from_stop', (SELECT s.name FROM a JOIN stop s ON s.id = a.stop_id),
        'to_stop_id', (SELECT stop_id FROM b),
        'to_stop', (SELECT s.name FROM b JOIN stop s ON s.id = b.stop_id),
        'stops_count', _to_seq - _from_seq,
        'distance_km', c.distance_km,
        'minutes', c.minutes,
        'fare', (SELECT fr.fare_amount FROM fare_rule fr
                  WHERE fr.transport_mode_id = r.transport_mode_id
                    AND (fr.route_id IS NULL OR fr.route_id = r.id)
                    AND c.distance_km >= fr.from_km AND c.distance_km < fr.to_km
                    AND fr.effective_from <= _date
                    AND (fr.effective_to IS NULL OR fr.effective_to >= _date)
                  ORDER BY fr.route_id NULLS LAST, fr.effective_from DESC
                  LIMIT 1),
        'first_bus', fn_minutes_to_hhmm((SELECT min(dep_min) FROM deps WHERE dep_min < 1440)),
        'last_bus', fn_minutes_to_hhmm((SELECT max(dep_min) FROM deps WHERE dep_min < 1440)),
        'next_buses', (SELECT COALESCE(jsonb_agg(fn_minutes_to_hhmm(m.dep_min) ORDER BY m.dep_min), '[]'::jsonb)
                         FROM (SELECT DISTINCT dep_min FROM deps
                                WHERE dep_min < 1440 AND dep_min >= COALESCE(_after_min, 0)
                                ORDER BY dep_min LIMIT 3) m),
        'stops', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                             'stop_id', x.stop_id, 'name', x.name, 'name_gu', x.name_gu,
                             'minutes', x.minutes, 'km', x.km, 'lat', x.latitude, 'lng', x.longitude) ORDER BY x.stop_sequence), '[]'::jsonb)
                    FROM ridden x))
      FROM r CROSS JOIN calc c;
$BODY$;
