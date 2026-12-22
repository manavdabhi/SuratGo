-- Numbers for the admin dashboard.  SELECT dashboard_counts();
CREATE OR REPLACE FUNCTION public.dashboard_counts()
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT jsonb_build_object(
        'stops',            (SELECT count(*) FROM stop WHERE is_active),
        'routes',           (SELECT count(*) FROM route WHERE is_active),
        'routes_no_stops',  (SELECT count(*) FROM route r WHERE r.is_active AND NOT EXISTS (SELECT 1 FROM route_stop rs WHERE rs.route_id = r.id)),
        'routes_no_timetable', (SELECT count(*) FROM route r WHERE r.is_active AND NOT EXISTS (SELECT 1 FROM route_frequency f WHERE f.route_id = r.id)),
        'timetable_rows',   (SELECT count(*) FROM route_frequency),
        'fare_rules',       (SELECT count(*) FROM fare_rule WHERE effective_from <= current_date AND (effective_to IS NULL OR effective_to >= current_date)),
        'live_notices',     (SELECT count(*) FROM notice WHERE is_active AND starts_at <= now() AND (ends_at IS NULL OR ends_at >= now())),
        'new_feedback',     (SELECT count(*) FROM feedback WHERE status = 'New')
    );
$BODY$;
