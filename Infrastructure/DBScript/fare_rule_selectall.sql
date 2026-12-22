-- Admin fare slab list.  SELECT fare_rule_selectall();
CREATE OR REPLACE FUNCTION public.fare_rule_selectall()
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT COALESCE(jsonb_agg(x ORDER BY x.mode, x.route_number NULLS FIRST, x.effective_from DESC, x.from_km), '[]'::jsonb)
      FROM (
        SELECT fr.id, tm.name AS mode, r.route_number, fr.from_km, fr.to_km, fr.fare_amount,
               fr.effective_from, fr.effective_to,
               (fr.effective_from <= current_date AND (fr.effective_to IS NULL OR fr.effective_to >= current_date)) AS is_current,
               ds.name AS data_source, fr.modified_by, fr.modified_date
          FROM fare_rule fr
          JOIN transport_mode tm ON tm.id = fr.transport_mode_id
          LEFT JOIN route r ON r.id = fr.route_id
          LEFT JOIN data_source ds ON ds.id = fr.data_source_id
      ) x;
$BODY$;
