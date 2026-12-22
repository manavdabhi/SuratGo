-- =====================================================================
-- SuratGo  -  10_transit_map.sql
-- Saved versions of the transit map (Admin > Transit Map). The newest row
-- is the map on the website. data = NULL means the original Sitilink map.
-- Safe to run again.
-- =====================================================================

CREATE TABLE IF NOT EXISTS transit_map (
    id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    data            jsonb,                       -- place names and BRTS / City Bus / HMC lines
    note            varchar(200),
    modified_by     varchar(100),
    modified_date   timestamptz NOT NULL DEFAULT now()
);
