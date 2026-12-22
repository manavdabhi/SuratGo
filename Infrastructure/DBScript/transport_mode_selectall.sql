CREATE OR REPLACE FUNCTION public.transport_mode_selectall(
    _id smallint,
    _is_active boolean)
    RETURNS jsonb
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$
/*
    SELECT transport_mode_selectall(NULL::smallint, NULL::boolean)
*/
BEGIN
    RETURN (
        SELECT
            JSON_AGG ( transport_mode )
        FROM ( SELECT
                transport_mode.id,
                transport_mode.name,
                transport_mode.name_gu,
                transport_mode.is_active,
                transport_mode.modified_by,
                transport_mode.modified_date
            FROM public.transport_mode
            WHERE
                ( _id IS NULL OR transport_mode.id = _id )
                AND ( _is_active IS NULL OR transport_mode.is_active = _is_active )
            ORDER BY
                transport_mode.name ASC
    ) AS transport_mode );
END
$BODY$;
