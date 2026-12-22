-- Minutes after midnight -> 'HH:MM' (e.g. 75 -> '01:15'). Used by the public search functions.
CREATE OR REPLACE FUNCTION public.fn_minutes_to_hhmm(_minutes integer)
    RETURNS text
    LANGUAGE sql
    IMMUTABLE
AS $BODY$
    SELECT CASE WHEN _minutes IS NULL THEN NULL
                ELSE lpad((_minutes / 60)::text, 2, '0') || ':' || lpad((_minutes % 60)::text, 2, '0') END;
$BODY$;
