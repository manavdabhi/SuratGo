-- Admin notice list, newest first, with a status: Live, Scheduled, Ended or Off.
-- SELECT notice_selectall();
CREATE OR REPLACE FUNCTION public.notice_selectall()
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT COALESCE(jsonb_agg(x ORDER BY x.starts_at DESC), '[]'::jsonb)
      FROM (
        SELECT n.id, n.title, n.message, n.notice_type,
               r.route_number, s.name AS stop_name,
               n.starts_at, n.ends_at, n.is_active,
               CASE WHEN NOT n.is_active THEN 'Off'
                    WHEN n.starts_at > now() THEN 'Scheduled'
                    WHEN n.ends_at IS NOT NULL AND n.ends_at < now() THEN 'Ended'
                    ELSE 'Live' END AS status,
               n.modified_by, n.modified_date
          FROM notice n
          LEFT JOIN route r ON r.id = n.route_id
          LEFT JOIN stop s ON s.id = n.stop_id
      ) x;
$BODY$;
