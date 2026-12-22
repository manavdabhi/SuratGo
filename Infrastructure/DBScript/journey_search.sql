-- Buses from one stop to another.
--   results   : direct buses (no change), each with only the stops ridden through
--   transfers : when there is no direct bus, trips with ONE change of bus (best 5);
--               when there is none with one change, trips with TWO changes (best 3).
--               A change is at the same stop, or a short walk between a bus stop and the
--               BRT station of the same name (e.g. KATARGAM and KATARGAM BRT).
--   _date       : travel date (picks Weekday / Saturday / Sunday and Holiday)
--   _after_min  : minutes after midnight to look for the next bus from (NULL = from the first bus)
-- Needs journey_leg.sql.
-- SELECT journey_search(1, 5, current_date, 600);
CREATE OR REPLACE FUNCTION public.journey_search(
    _from_stop_id integer,
    _to_stop_id integer,
    _date date,
    _after_min integer)
    RETURNS jsonb
    LANGUAGE plpgsql
    VOLATILE    -- uses temp tables
AS $BODY$
DECLARE
    _day_type_id smallint;
    _day_type    varchar;
    _direct      jsonb;
    _transfers   jsonb := '[]'::jsonb;
    _opt         record;
    _legs        jsonb;
    _leg         jsonb;
    _changes     jsonb;
    _after       integer;
    _minutes     integer;
    _fare        numeric;
    i            integer;
BEGIN
    SELECT id, name INTO _day_type_id, _day_type
      FROM day_type
     WHERE name = CASE extract(isodow FROM _date)
                      WHEN 7 THEN 'Sunday and Holiday'
                      WHEN 6 THEN 'Saturday'
                      ELSE 'Weekday' END;

    -- 1. Direct buses
    SELECT COALESCE(jsonb_agg(x.leg ORDER BY x.leg->'next_buses'->>0 NULLS LAST,
                                           (x.leg->>'minutes')::int NULLS LAST,
                                           (x.leg->>'stops_count')::int,
                                           x.leg->>'route_number'), '[]'::jsonb)
      INTO _direct
      FROM (
        SELECT DISTINCT ON (a.route_id, a.direction)
               journey_leg(a.route_id, a.direction, a.stop_sequence, b.stop_sequence, _day_type_id, _date, _after_min) AS leg
          FROM route_stop a
          JOIN route_stop b ON b.route_id = a.route_id AND b.direction = a.direction AND b.stop_sequence > a.stop_sequence
          JOIN route r ON r.id = a.route_id AND r.is_active
          JOIN transport_mode tm ON tm.id = r.transport_mode_id AND tm.is_active
         WHERE a.stop_id = _from_stop_id
           AND b.stop_id = _to_stop_id
         ORDER BY a.route_id, a.direction, b.stop_sequence - a.stop_sequence    -- shortest ride on a looping route
      ) x;

    IF jsonb_array_length(_direct) > 0 OR _from_stop_id = _to_stop_id THEN
        RETURN jsonb_build_object('day_type', _day_type, 'results', _direct, 'transfers', _transfers);
    END IF;

    -- 2. Trips with changes. Every option is a list of legs: route, direction, board seq, leave seq, walk-before flag.
    IF to_regclass('pg_temp._journey_opt') IS NULL THEN
    CREATE TEMP TABLE _journey_opt (
        n int, score int, total_stops int,
        route_ids int[], dirs smallint[], s_from int[], s_to int[], walks boolean[]
    ) ON COMMIT DROP;
    END IF;
    TRUNCATE _journey_opt;

    -- Ridable segments on active routes, with the stop "change key" (name without a BRT/BRTS ending)
    IF to_regclass('pg_temp._journey_rs') IS NULL THEN
    CREATE TEMP TABLE _journey_rs ON COMMIT DROP AS
        SELECT rs.route_id, rs.direction, rs.stop_sequence, rs.stop_id, rs.minutes_from_start AS mins,
               regexp_replace(s.name, '\s+BRTS?$', '') AS ckey
          FROM route_stop rs
          JOIN route r ON r.id = rs.route_id AND r.is_active
          JOIN transport_mode tm ON tm.id = r.transport_mode_id AND tm.is_active
          JOIN stop s ON s.id = rs.stop_id
         WHERE false;
    END IF;
    TRUNCATE _journey_rs;
    INSERT INTO _journey_rs
        SELECT rs.route_id, rs.direction, rs.stop_sequence, rs.stop_id, rs.minutes_from_start,
               regexp_replace(s.name, '\s+BRTS?$', '')
          FROM route_stop rs
          JOIN route r ON r.id = rs.route_id AND r.is_active
          JOIN transport_mode tm ON tm.id = r.transport_mode_id AND tm.is_active
          JOIN stop s ON s.id = rs.stop_id;
    CREATE INDEX IF NOT EXISTS ix_journey_rs_route ON _journey_rs (route_id, direction, stop_sequence);
    CREATE INDEX IF NOT EXISTS ix_journey_rs_ckey  ON _journey_rs (ckey);
    ANALYZE _journey_rs;

    -- One change
    INSERT INTO _journey_opt
    WITH l1 AS (
        SELECT a.route_id, a.direction, a.stop_sequence AS s_from, x.stop_sequence AS s_x, x.stop_id AS x_id, x.ckey,
               COALESCE(x.mins - a.mins, (x.stop_sequence - a.stop_sequence) * 2) AS t, x.stop_sequence - a.stop_sequence AS st
          FROM _journey_rs a
          JOIN _journey_rs x ON x.route_id = a.route_id AND x.direction = a.direction AND x.stop_sequence > a.stop_sequence
         WHERE a.stop_id = _from_stop_id AND x.stop_id NOT IN (_from_stop_id, _to_stop_id)
    ),
    l2 AS (
        SELECT b.route_id, b.direction, y.stop_sequence AS s_y, b.stop_sequence AS s_to, y.stop_id AS y_id, y.ckey,
               COALESCE(b.mins - y.mins, (b.stop_sequence - y.stop_sequence) * 2) AS t, b.stop_sequence - y.stop_sequence AS st
          FROM _journey_rs b
          JOIN _journey_rs y ON y.route_id = b.route_id AND y.direction = b.direction AND y.stop_sequence < b.stop_sequence
         WHERE b.stop_id = _to_stop_id AND y.stop_id NOT IN (_from_stop_id, _to_stop_id)
    ),
    pairs AS (
        -- a change adds 5 minutes, a walk 3 more
        SELECT DISTINCT ON (l1.route_id, l1.direction, l2.route_id, l2.direction)
               l1.t + l2.t + 5 + CASE WHEN l1.x_id <> l2.y_id THEN 3 ELSE 0 END AS score,
               l1.st + l2.st AS total_stops,
               ARRAY[l1.route_id, l2.route_id] AS route_ids,
               ARRAY[l1.direction, l2.direction] AS dirs,
               ARRAY[l1.s_from, l2.s_y] AS s_from,
               ARRAY[l1.s_x, l2.s_to] AS s_to,
               ARRAY[false, l1.x_id <> l2.y_id] AS walks
          FROM l1 JOIN l2 ON l2.ckey = l1.ckey AND l2.route_id <> l1.route_id
         ORDER BY l1.route_id, l1.direction, l2.route_id, l2.direction,
                  l1.t + l2.t + CASE WHEN l1.x_id <> l2.y_id THEN 3 ELSE 0 END, l1.st + l2.st
    )
    SELECT 2, score, total_stops, route_ids, dirs, s_from, s_to, walks
      FROM pairs ORDER BY score, total_stops LIMIT 5;

    -- Two changes, only when one change is not possible
    IF NOT EXISTS (SELECT 1 FROM _journey_opt) THEN
        INSERT INTO _journey_opt
        WITH l1 AS (
            SELECT a.route_id, a.direction, a.stop_sequence AS s_from, x.stop_sequence AS s_x, x.stop_id AS x_id, x.ckey,
                   COALESCE(x.mins - a.mins, (x.stop_sequence - a.stop_sequence) * 2) AS t, x.stop_sequence - a.stop_sequence AS st
              FROM _journey_rs a
              JOIN _journey_rs x ON x.route_id = a.route_id AND x.direction = a.direction AND x.stop_sequence > a.stop_sequence
             WHERE a.stop_id = _from_stop_id AND x.stop_id NOT IN (_from_stop_id, _to_stop_id)
        ),
        l3 AS (
            SELECT b.route_id, b.direction, y.stop_sequence AS s_y, b.stop_sequence AS s_to, y.stop_id AS y_id, y.ckey,
                   COALESCE(b.mins - y.mins, (b.stop_sequence - y.stop_sequence) * 2) AS t, b.stop_sequence - y.stop_sequence AS st
              FROM _journey_rs b
              JOIN _journey_rs y ON y.route_id = b.route_id AND y.direction = b.direction AND y.stop_sequence < b.stop_sequence
             WHERE b.stop_id = _to_stop_id AND y.stop_id NOT IN (_from_stop_id, _to_stop_id)
        ),
        k1 AS (SELECT DISTINCT ckey FROM l1),
        k3 AS (SELECT DISTINCT ckey FROM l3),
        l2 AS (     -- middle bus: boards where a first bus can drop, leaves where a last bus can pick up
            SELECT p.route_id, p.direction, p.stop_sequence AS s_p, q.stop_sequence AS s_q,
                   p.stop_id AS p_id, q.stop_id AS q_id, p.ckey AS pkey, q.ckey AS qkey,
                   COALESCE(q.mins - p.mins, (q.stop_sequence - p.stop_sequence) * 2) AS t, q.stop_sequence - p.stop_sequence AS st
              FROM _journey_rs p
              JOIN k1 ON k1.ckey = p.ckey
              JOIN _journey_rs q ON q.route_id = p.route_id AND q.direction = p.direction AND q.stop_sequence > p.stop_sequence
              JOIN k3 ON k3.ckey = q.ckey
             WHERE p.stop_id NOT IN (_from_stop_id, _to_stop_id) AND q.stop_id NOT IN (_from_stop_id, _to_stop_id)
        ),
        trips AS (
            SELECT DISTINCT ON (l1.route_id, l1.direction, l2.route_id, l2.direction, l3.route_id, l3.direction)
                   l1.t + l2.t + l3.t + 10 + CASE WHEN l1.x_id <> l2.p_id THEN 3 ELSE 0 END
                                           + CASE WHEN l2.q_id <> l3.y_id THEN 3 ELSE 0 END AS score,
                   l1.st + l2.st + l3.st AS total_stops,
                   ARRAY[l1.route_id, l2.route_id, l3.route_id] AS route_ids,
                   ARRAY[l1.direction, l2.direction, l3.direction] AS dirs,
                   ARRAY[l1.s_from, l2.s_p, l3.s_y] AS s_from,
                   ARRAY[l1.s_x, l2.s_q, l3.s_to] AS s_to,
                   ARRAY[false, l1.x_id <> l2.p_id, l2.q_id <> l3.y_id] AS walks
              FROM l1
              JOIN l2 ON l2.pkey = l1.ckey AND l2.route_id <> l1.route_id
              JOIN l3 ON l3.ckey = l2.qkey AND l3.route_id NOT IN (l1.route_id, l2.route_id)
             ORDER BY l1.route_id, l1.direction, l2.route_id, l2.direction, l3.route_id, l3.direction,
                      l1.t + l2.t + l3.t, l1.st + l2.st + l3.st
        )
        SELECT 3, score, total_stops, route_ids, dirs, s_from, s_to, walks
          FROM trips ORDER BY score, total_stops LIMIT 3;
    END IF;

    -- 3. Build each option leg by leg; each bus's next departures are after the previous bus arrives
    FOR _opt IN SELECT * FROM _journey_opt ORDER BY score, total_stops LOOP
        _legs := '[]'::jsonb;
        _changes := '[]'::jsonb;
        _after := _after_min;
        _minutes := 0;
        _fare := 0;
        FOR i IN 1.._opt.n LOOP
            _leg := journey_leg(_opt.route_ids[i], _opt.dirs[i], _opt.s_from[i], _opt.s_to[i], _day_type_id, _date, _after);
            _legs := _legs || jsonb_build_array(_leg);
            IF i > 1 THEN
                _changes := _changes || jsonb_build_array(jsonb_build_object(
                    'change_at', _legs->(i - 2)->>'to_stop',
                    'walk_to', CASE WHEN _opt.walks[i] THEN _leg->>'from_stop' END));
            END IF;
            _minutes := _minutes + (_leg->>'minutes')::int;          -- stays NULL if any leg has no time
            _fare := _fare + (_leg->>'fare')::numeric;               -- stays NULL if any leg has no fare
            IF _leg->'next_buses'->>0 IS NOT NULL THEN
                _after := split_part(_leg->'next_buses'->>0, ':', 1)::int * 60
                        + split_part(_leg->'next_buses'->>0, ':', 2)::int
                        + COALESCE((_leg->>'minutes')::int, 0)
                        + CASE WHEN i < _opt.n AND _opt.walks[i + 1] THEN 3 ELSE 0 END;
            END IF;
        END LOOP;

        _transfers := _transfers || jsonb_build_array(jsonb_build_object(
            'changes', _changes,
            'total_stops', _opt.total_stops,
            'minutes', _minutes,
            'fare', _fare,
            'legs', _legs));
    END LOOP;

    RETURN jsonb_build_object('day_type', _day_type, 'results', _direct, 'transfers', _transfers);
END;
$BODY$;
