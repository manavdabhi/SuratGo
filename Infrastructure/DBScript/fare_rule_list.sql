-- Fare slabs in force on a date, per mode (route-specific slabs show their route number).
-- SELECT fare_rule_list(current_date);
CREATE OR REPLACE FUNCTION public.fare_rule_list(_date date)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
AS $BODY$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'mode_id', tm.id,
               'mode', tm.name,
               'route_number', r.route_number,
               'from_km', fr.from_km,
               'to_km', fr.to_km,
               'fare', fr.fare_amount,
               'effective_from', fr.effective_from,
               'effective_to', fr.effective_to,
               'source', ds.name,
               'source_note', ds.description)
           ORDER BY tm.name, r.route_number NULLS FIRST, fr.from_km), '[]'::jsonb)
      FROM fare_rule fr
      JOIN transport_mode tm ON tm.id = fr.transport_mode_id AND tm.is_active
      LEFT JOIN route r ON r.id = fr.route_id
      LEFT JOIN data_source ds ON ds.id = fr.data_source_id
     WHERE fr.effective_from <= COALESCE(_date, current_date)
       AND (fr.effective_to IS NULL OR fr.effective_to >= COALESCE(_date, current_date));
$BODY$;
