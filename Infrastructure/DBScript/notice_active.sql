-- Notices showing right now (active, started, not ended), newest first.
-- SELECT notice_active(10);
CREATE OR REPLACE FUNCTION public.notice_active(_limit integer)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT COALESCE(jsonb_agg(x ORDER BY x.starts_at DESC), '[]'::jsonb)
      FROM (
        SELECT n.id, n.title, n.message, n.notice_type,
               r.id AS route_id, r.route_number, s.name AS stop_name,
               n.starts_at, n.ends_at
          FROM notice n
          LEFT JOIN route r ON r.id = n.route_id
          LEFT JOIN stop s ON s.id = n.stop_id
         WHERE n.is_active
           AND n.starts_at <= now()
           AND (n.ends_at IS NULL OR n.ends_at >= now())
         ORDER BY n.starts_at DESC
         LIMIT LEAST(GREATEST(COALESCE(_limit, 20), 1), 100)
      ) x;
$BODY$;
